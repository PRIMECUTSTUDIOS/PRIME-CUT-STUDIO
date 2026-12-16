# Photography reservations: isolated test branch
Target: existing Prime Cut Studios Next.js app and HGM GROUP LLC Stripe sandbox. This branch is not production-ready. No Stripe API operations, webhook registration, payment activation, production database migration, or website release are performed by these changes.

## Pricing and booking foundation
- Current fixed-price Photography catalogue only (13 packages at the production commit used as the branch base); custom quotes and selective promotions require individual approval.
- Compute all amounts on the server from an approved full USD total, including applicable taxes. Deposit = ceil(total cents / 2), balance = total - deposit. No client-submitted amounts.
- One studio availability calendar, start/end in UTC, display America/Chicago. Staff choose the approved package, final total, time interval and setup buffer for each opening; no invented business hours. Existing external/production calendar commitments must be reviewed before publishing slots.
- Migration is for a separate preview/test database ONLY. It drafts private tables, non-overlapping slots, atomic booking holds, a unique active booking per slot, immutable-at-reservation quote snapshots, and payment-status bookkeeping. Do not apply to production. Its SQL must still be validated in an isolated database.
- Local policy tests: from the app directory, run `node --test scripts/test-photography-booking-policy.cjs`. They test the 13 current packages and the amount/interval helpers, not Stripe, the DB migration or the whole application.

## Required before real integration
1. Connect a sandbox belonging to HGM GROUP LLC, not the live account. Complete Stripe's integration planner in that sandbox.
2. Provide restricted sandbox credentials to the existing Vercel project's Preview-only sensitive variables. Never expose them in the browser, repo, or chat. The implementation must reject live keys and events until a separately approved launch.
3. Configure an isolated test database (no real customer data) and apply/review the migration there.
4. Implement staff availability and schedule controls; bilingual booking form, terms acceptance, server rate-limit and package validation; signed private booking access and admin records. The current public quote flow stays unchanged while the booking feature is disabled.
5. Use two on-session Stripe Checkout Sessions, one for the validated deposit, one for the remaining balance on the session date. Use server idempotency keys and immutable amounts. No automatic card charge. Handle success, delayed completion, failure and expiration; verify webhook signatures and mode, booking IDs, amount, currency and intended installment. Fulfill only after verified payment, deduplicate repeated events. Never release a held slot while a checkout may settle.
6. Configure a sandbox-only webhook signing secret and trusted preview webhook endpoint. Test accepted/declined payments, concurrent slot requests, duplicate events, invalid signatures, cancellation, payment expiry, the two exact 50% installments, and receipt/confirmation. Verify preview booking and admin flows.
7. No production credentials, production migrations, deployment promotion, or real charges without separate user approval after evidence of the complete sandbox tests.

No final deposits have been collected. The booking UI and Stripe integration are intentionally not implemented on the live website while sandbox access is unavailable.
