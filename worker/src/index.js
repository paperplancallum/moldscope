export default {
  async fetch(request, env) {
    // Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }

    try {
      const formData = await request.formData();

      const name = formData.get("name") || "Unknown";
      const email = formData.get("email") || "No email provided";
      const subject = formData.get("subject") || "General Inquiry";
      const orderNumber = formData.get("order-number") || "N/A";
      const message = formData.get("message") || "No message";

      // Format the email
      const emailHtml = `
        <h2>New Contact Form Submission</h2>
        <p><strong>From:</strong> ${name} (${email})</p>
        <p><strong>Subject:</strong> ${subject}</p>
        <p><strong>Order Number:</strong> ${orderNumber}</p>
        <hr>
        <p><strong>Message:</strong></p>
        <p>${message.replace(/\n/g, "<br>")}</p>
      `;

      // Send via Resend
      const resendResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "MoldScope Contact Form <onboarding@resend.dev>",
          to: [env.RECIPIENT_EMAIL],
          reply_to: email,
          subject: `[MoldScope] ${subject} - from ${name}`,
          html: emailHtml,
        }),
      });

      if (!resendResponse.ok) {
        const error = await resendResponse.text();
        console.error("Resend error:", error);
        throw new Error("Failed to send email");
      }

      // Return success - redirect back to contact page with success message
      return new Response(null, {
        status: 302,
        headers: {
          "Location": request.headers.get("Referer") + "?success=true",
          "Access-Control-Allow-Origin": "*",
        },
      });

    } catch (error) {
      console.error("Error:", error);
      return new Response(null, {
        status: 302,
        headers: {
          "Location": request.headers.get("Referer") + "?error=true",
        },
      });
    }
  },
};
