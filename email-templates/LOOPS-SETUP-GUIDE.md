# Loops.so Setup Guide for MoldScope Quiz Drip Sequence

## What's Already Done (via API)
- Contact is created when someone completes the quiz
- Contact properties are saved: `firstName`, `moldRiskScore`, `riskLevel`, `symptoms`, etc.
- A `quiz_completed` event is fired to trigger your automation

## What You Need to Do in Loops Dashboard

### Step 1: Verify Contact Properties Exist

Go to **Settings → Contact Properties** and ensure these exist:
- `moldRiskScore` (Number)
- `riskLevel` (Text)
- `symptoms` (Text)
- `warningSigns` (Text)
- `homeAge` (Text)
- `waterDamage` (Text)
- `symptomsImproveAway` (Text)
- `symptomDuration` (Text)
- `source` (Text)

If any are missing, create them with the correct types.

---

### Step 2: Create the 5 Email Templates

Go to **Emails → New Email** for each:

#### Email 1: Results Recap
- **Name:** Quiz - Results Recap
- **Subject:** Your Mold Risk Score: {{moldRiskScore}} - Here's What It Means
- **Type:** Loop Email
- Copy content from: `email-templates/email-1-results-recap.md`

#### Email 2: Inspector Mistake
- **Name:** Quiz - Inspector Mistake
- **Subject:** The $2,000 mistake most homeowners make
- **Type:** Loop Email
- Copy content from: `email-templates/email-2-inspector-mistake.md`

#### Email 3: Hidden Mold
- **Name:** Quiz - Hidden Mold
- **Subject:** 3 places mold hides that you'd never check
- **Type:** Loop Email
- Copy content from: `email-templates/email-3-hidden-mold.md`

#### Email 4: Discount Expiring
- **Name:** Quiz - Discount Expiring
- **Subject:** {{firstName}}, your 10% discount expires soon
- **Type:** Loop Email
- Copy content from: `email-templates/email-4-discount-expiring.md`

#### Email 5: Last Chance
- **Name:** Quiz - Last Chance
- **Subject:** Last chance: Your exclusive quiz offer
- **Type:** Loop Email
- Copy content from: `email-templates/email-5-last-chance.md`

**Tip:** Use plain text styling, not fancy HTML. It feels more personal.

---

### Step 3: Create the Loop (Automation)

Go to **Loops → Create Loop**

#### Trigger
- **Type:** Event Received
- **Event Name:** `quiz_completed`

#### Sequence

```
[Trigger: quiz_completed event]
    ↓
[Send Email: Quiz - Results Recap]
    ↓
[Wait: 2 days]
    ↓
[Send Email: Quiz - Inspector Mistake]
    ↓
[Wait: 2 days]
    ↓
[Send Email: Quiz - Hidden Mold]
    ↓
[Wait: 3 days]
    ↓
[Send Email: Quiz - Discount Expiring]
    ↓
[Wait: 7 days]
    ↓
[Send Email: Quiz - Last Chance]
    ↓
[End]
```

#### Settings
- **Name:** Quiz Lead Nurture Sequence
- **Status:** Active (once you're ready)

---

### Step 4: Test the Flow

1. Go to your quiz: https://getmoldscope.com/quiz.html
2. Complete it with a test email (use youremail+test1@gmail.com)
3. Check Loops dashboard:
   - Contact should appear with all properties
   - Event should show in activity
   - First email should send immediately

---

## Personalization Variables Available

Use these in your email templates:
- `{{firstName}}` - Their first name (falls back to "there")
- `{{moldRiskScore}}` - Quiz score (0-100)
- `{{riskLevel}}` - LOW, MODERATE, HIGH, or CRITICAL
- `{{symptoms}}` - Comma-separated list of symptoms
- `{{email}}` - Their email address

---

## Optional: Add Exit Condition

If you want to stop emailing people who purchase:
1. Update your Stripe webhook or success page to call Loops
2. Set a `hasPurchased: true` property on the contact
3. Add a branch in your Loop: "If hasPurchased is true → Exit"

---

## DNS Records (If Not Done)

For sending emails from your domain, add these in Cloudflare:

| Type | Name | Value |
|------|------|-------|
| MX | envelope | feedback-smtp.us-east-1.amazonses.com (priority 10) |
| TXT | envelope | v=spf1 include:amazonses.com ~all |
| TXT | _dmarc | v=DMARC1; p=none; |
| CNAME | (DKIM key 1) | (from Loops dashboard) |
| CNAME | (DKIM key 2) | (from Loops dashboard) |
| CNAME | (DKIM key 3) | (from Loops dashboard) |

Check Loops Settings → Sending Domain for exact DKIM values.
