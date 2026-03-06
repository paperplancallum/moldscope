export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    // Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);

    // Health check endpoint
    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ status: "ok" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Save quiz lead to Loops.so
    if (url.pathname === "/save-lead" && request.method === "POST") {
      try {
        const body = await request.json();
        const { email, name, score, answers, source } = body;

        if (!email) {
          return new Response(JSON.stringify({ error: "Email is required" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Format answers for Loops custom fields
        const symptomsList = answers?.symptoms?.map(s => s.value).join(", ") || "";
        const warningSignsList = answers?.warningSigns?.map(s => s.value).join(", ") || "";

        // Determine risk level
        let riskLevel = "low";
        if (score > 75) riskLevel = "critical";
        else if (score > 50) riskLevel = "high";
        else if (score > 25) riskLevel = "moderate";

        // Send to Loops API
        const loopsResponse = await fetch("https://app.loops.so/api/v1/contacts/create", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.LOOPS_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email,
            firstName: name || "",
            source: source || "quiz",
            userGroup: "quiz_leads",
            moldRiskScore: score || 0,
            riskLevel: riskLevel,
            symptoms: symptomsList,
            warningSigns: warningSignsList,
            homeAge: answers?.homeAge?.value || "",
            waterDamage: answers?.waterDamage?.value || "",
            symptomsImproveAway: answers?.location?.value || "",
            symptomDuration: answers?.duration?.value || "",
          }),
        });

        const loopsResult = await loopsResponse.json();

        if (!loopsResponse.ok) {
          console.error("Loops API error:", loopsResult);
          // Don't fail the request - lead was still captured in the quiz
          return new Response(JSON.stringify({ success: true, warning: "Lead captured but email sync failed" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Send quiz_completed event to trigger automation
        try {
          await fetch("https://app.loops.so/api/v1/events/send", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${env.LOOPS_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              email: email,
              eventName: "quiz_completed",
              eventProperties: {
                moldRiskScore: score || 0,
                riskLevel: riskLevel,
                symptoms: symptomsList,
                source: source || "quiz",
              },
            }),
          });
        } catch (eventError) {
          console.error("Failed to send Loops event:", eventError);
          // Don't fail the main request
        }

        return new Response(JSON.stringify({ success: true, loops_response: loopsResult }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });

      } catch (error) {
        console.error("Error saving lead:", error);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Track Purchase via Conversion API (called from success page)
    if (url.pathname === "/track-purchase" && request.method === "POST") {
      try {
        const body = await request.json();
        const { session_id, user_agent, source_url } = body;

        if (!session_id) {
          return new Response(JSON.stringify({ error: "Missing session_id" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Get session details from Stripe
        const stripeResponse = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${session_id}`,
          {
            headers: {
              "Authorization": `Bearer ${env.STRIPE_SECRET_KEY}`,
            },
          }
        );

        if (!stripeResponse.ok) {
          console.error("Failed to fetch Stripe session");
          return new Response(JSON.stringify({ error: "Invalid session" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const session = await stripeResponse.json();

        // Only track completed payments
        if (session.payment_status !== "paid") {
          return new Response(JSON.stringify({ error: "Payment not completed" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Get client IP from request headers
        const clientIP = request.headers.get("CF-Connecting-IP") ||
                         request.headers.get("X-Forwarded-For")?.split(",")[0] ||
                         "";

        // Send to Meta Conversion API
        const metaEvent = {
          data: [
            {
              event_name: "Purchase",
              event_time: Math.floor(Date.now() / 1000),
              event_id: session_id, // For deduplication with client-side pixel
              event_source_url: source_url || env.SUCCESS_URL,
              action_source: "website",
              user_data: {
                em: session.customer_details?.email
                  ? await hashSHA256(session.customer_details.email.toLowerCase())
                  : undefined,
                ph: session.customer_details?.phone
                  ? await hashSHA256(session.customer_details.phone.replace(/\D/g, ""))
                  : undefined,
                client_ip_address: clientIP,
                client_user_agent: user_agent || "",
                fn: session.customer_details?.name
                  ? await hashSHA256(session.customer_details.name.split(" ")[0].toLowerCase())
                  : undefined,
                ln: session.customer_details?.name
                  ? await hashSHA256(session.customer_details.name.split(" ").slice(-1)[0].toLowerCase())
                  : undefined,
                ct: session.customer_details?.address?.city
                  ? await hashSHA256(session.customer_details.address.city.toLowerCase().replace(/\s/g, ""))
                  : undefined,
                st: session.customer_details?.address?.state
                  ? await hashSHA256(session.customer_details.address.state.toLowerCase())
                  : undefined,
                zp: session.customer_details?.address?.postal_code
                  ? await hashSHA256(session.customer_details.address.postal_code)
                  : undefined,
                country: session.customer_details?.address?.country
                  ? await hashSHA256(session.customer_details.address.country.toLowerCase())
                  : undefined,
              },
              custom_data: {
                currency: "USD",
                value: session.amount_total / 100,
                content_name: "MoldScope 10-Pack Kit",
                content_ids: ["prod_TjIvsoC2Au68Rt"],
                content_type: "product",
                num_items: 1,
              },
            },
          ],
        };

        // Remove undefined values from user_data
        Object.keys(metaEvent.data[0].user_data).forEach(key => {
          if (metaEvent.data[0].user_data[key] === undefined) {
            delete metaEvent.data[0].user_data[key];
          }
        });

        const metaResponse = await fetch(
          `https://graph.facebook.com/v18.0/${env.META_PIXEL_ID}/events?access_token=${env.META_ACCESS_TOKEN}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(metaEvent),
          }
        );

        const metaResult = await metaResponse.json();

        if (!metaResponse.ok) {
          console.error("Meta API error:", metaResult);
          return new Response(JSON.stringify({ error: "Failed to track event", details: metaResult }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ success: true, meta_response: metaResult }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });

      } catch (error) {
        console.error("Error tracking purchase:", error);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Create checkout session
    if (url.pathname === "/create-checkout" && request.method === "POST") {
      try {
        const body = await request.json().catch(() => ({}));

        // Create Stripe checkout session
        const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.STRIPE_SECRET_KEY}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            "mode": "payment",
            "success_url": env.SUCCESS_URL + "?session_id={CHECKOUT_SESSION_ID}",
            "cancel_url": env.CANCEL_URL,
            "line_items[0][price]": env.PRICE_ID,
            "line_items[0][quantity]": "1",
            "shipping_address_collection[allowed_countries][0]": "US",
            "phone_number_collection[enabled]": "true",
            "billing_address_collection": "required",
            "allow_promotion_codes": "true",
            "custom_text[submit][message]": "Your kit ships within 1-2 business days!",
          }).toString(),
        });

        if (!stripeResponse.ok) {
          const error = await stripeResponse.text();
          console.error("Stripe error:", error);
          return new Response(JSON.stringify({ error: "Failed to create checkout session" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const session = await stripeResponse.json();

        return new Response(JSON.stringify({ url: session.url }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });

      } catch (error) {
        console.error("Error:", error);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Direct redirect (for simple link clicks)
    if (url.pathname === "/checkout" || url.pathname === "/") {
      try {
        const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.STRIPE_SECRET_KEY}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            "mode": "payment",
            "success_url": env.SUCCESS_URL + "?session_id={CHECKOUT_SESSION_ID}",
            "cancel_url": env.CANCEL_URL,
            "line_items[0][price]": env.PRICE_ID,
            "line_items[0][quantity]": "1",
            "shipping_address_collection[allowed_countries][0]": "US",
            "phone_number_collection[enabled]": "true",
            "billing_address_collection": "required",
            "allow_promotion_codes": "true",
            "custom_text[submit][message]": "Your kit ships within 1-2 business days!",
          }).toString(),
        });

        if (!stripeResponse.ok) {
          const error = await stripeResponse.text();
          console.error("Stripe error:", error);
          return Response.redirect(env.CANCEL_URL + "?error=checkout_failed", 302);
        }

        const session = await stripeResponse.json();
        return Response.redirect(session.url, 302);

      } catch (error) {
        console.error("Error:", error);
        return Response.redirect(env.CANCEL_URL + "?error=checkout_failed", 302);
      }
    }

    return new Response("Not found", { status: 404 });
  },
};

// Helper function to hash data for Meta Conversion API
async function hashSHA256(data) {
  if (!data) return undefined;
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest("SHA-256", dataBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}
