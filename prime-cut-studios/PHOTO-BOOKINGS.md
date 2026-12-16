# Prime Cut Studios photo reservations — sandbox only

This branch adds a test-only bilingual photo booking page (/reserve), admin availability and balance tool (/admin/reservations), two sandbox Checkout Sessions, signed Stripe webhook handling, and private Postgres tables. Existing site, public quote flow, payment accounts and production database are unchanged. This branch cannot charge real money: it requires VERCEL_ENV=preview and refuses live Stripe keys, live account ID, live events, production database hosts and production website origin.

## Set up Preview environment

Create or select an isolated Supabase preview database without production data. Apply db/photography-reservations-preview.sql then db/photography-payments-preview.sql there; do not apply them to the production database. Set the following sensitive Preview-only variables scoped to feature/photo-reservations-sandbox in the existing Vercel project:

- PHOTO_BOOKING_SANDBOX=true
- PHOTO_STRIPE_TEST_KEY: restricted sandbox key with Account read and Checkout Sessions read/write.
- PHOTO_STRIPE_TEST_ACCOUNT_ID: ID of HGM GROUP LLC's actual sandbox (not the live account).
- PHOTO_STRIPE_TEST_WEBHOOK_SECRET: signing secret from the sandbox webhook endpoint.
- PHOTO_BOOKING_TEST_DB_URL: URL of separate preview database.
- PHOTO_BOOKING_TEST_DB_KEY: server-only service role or secret key for that preview database.
- PHOTO_BOOKING_PREVIEW_ORIGIN: exact HTTPS origin of the existing project's preview URL.
- SUPABASE_URL must remain configured to the existing production host as a guard; booking operations use only PHOTO_BOOKING_TEST_DB_URL.

No credentials should be committed or pasted in chat. Configure the webhook destination in the Stripe sandbox at the preview origin plus /api/reservations/webhook (if Vercel deployment protection is enabled, configure a securely scoped automation access mechanism for Stripe's webhook; do not make the whole protected app public). Subscribe to checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed and checkout.session.expired. Never use the live endpoint or key. Redeploy preview after configuring variables.

## Test workflow

1. Sign into /admin/reservations. Create a test slot with an approved full total and explicit Central time offset; dates and final totals remain controlled by the administrator. For packages use current base rate as reference; travel, promotional pricing and taxes require a confirmed quote. Open a same-day slot to test both payments.
2. Open /reserve; enter fixture name, email and phone. Choose the test slot, accept test terms and pay the 50% deposit using a test card. No real appointment or automatic charge.
3. Verify signed Stripe events update only that booking: deposited state permits the balance. The balance link is generated from admin on the calendar day of the appointment (Central time) and charged separately at Checkout.
4. Verify exactly two installments, correct amounts/currency, failed and expired checkouts, duplicate events, invalid signatures, concurrent attempts, no duplicate slot, and final paid state. Do not manually release a hold when a processor may still settle. Uncertain or timed-out creates require reconciliation.
5. The public page shows submitted status only, not a confirmation before webhook verification. Copy the balance link for test use from the admin record. Public email/receipt delivery, production agreement/refund policy, real calendar integration, live keys, production data migration and rollout require further review and explicit approval; they are not included in sandbox release.

Local tests (no Stripe network): node --test scripts/test-photography-booking-policy.cjs scripts/test-photo-sandbox.cjs. The embedded PGlite instance exercises both migrations and payment transitions; the official Stripe SDK verifies signed sample events. These are local simulations, NOT completed Stripe sandbox transactions. Preview-only API configuration and live webhook delivery still require account access. A real sandbox test is a release gate.
