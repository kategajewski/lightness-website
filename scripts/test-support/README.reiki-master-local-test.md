# Isolated Reiki Master connected test

This checklist prepares a local test. It does not publish the site or authorize live payments. No hosted setup, migration, email or payment is performed by reading this file or generating the seed SQL.

## 1. Confirm the isolated services

- Use a new, empty hosted Supabase project. Verify its dashboard project ref and API URL before opening its SQL editor. Do not copy production data or use the live ref `gsdnogcziofykbwqteli`.
- Obtain the URL, anon key and service-role key from that same isolated project. Do not reuse production credentials.
- Select a Stripe sandbox and its matching `sk_test_` or `rk_test_` key and `pk_test_` key. Do not use `--live` in CLI commands.
- Choose real email addresses controlled by Kate for these tests. Every student and owner notification recipient must be explicitly allowlisted. Use a test delivery account where available.
- Install any missing tools separately. This workstation currently has Node/npm but no `psql`, Stripe CLI, Supabase CLI or Docker on PATH. The hosted SQL editor can replace `psql`.

## 2. Set a dedicated local test environment

Keep credentials in a private ignored environment file or the test process environment. Do not print them, commit them or add these settings to Vercel. Both `VERCEL` and `VERCEL_ENV` must be entirely absent, including empty values.

Required values:

| Variable | Test value or purpose |
| --- | --- |
| `REIKI_MASTER_LOCAL_TEST_MODE` | `true`, explicitly |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3047` |
| `REIKI_MASTER_LOCAL_TEST_SUPABASE_REF` | The isolated 20-character project ref |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<isolated-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | That project's anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | That project's service-role key |
| `STRIPE_SECRET_KEY` | Matching sandbox `sk_test_` or `rk_test_` key |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Matching sandbox `pk_test_` key |
| `REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET` | A new dedicated random secret of at least 32 characters |
| `REIKI_MASTER_LOCAL_TEST_RECIPIENTS` | Comma-separated controlled email addresses |
| `EMAIL_FROM` | Verified sender for the selected delivery account |
| `RESEND_API_KEY` | Test delivery credential; alternatively configure `GMAIL_AUTH_USER` and `GMAIL_APP_PASSWORD` |
| `CONTACT_FORWARD_TO` | A controlled owner address also on the allowlist |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `1x00000000000000000000AA` |
| `TURNSTILE_SECRET_KEY` | `1x0000000000000000000000000000000AA` |

The Turnstile values are Cloudflare's public always-pass test keys. Use its failure keys for rejection tests. See [Cloudflare's testing reference](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).

Installment and card-update tests additionally require `REIKI_MASTER_LOCAL_TEST_PAYMENT_PORTAL_CONFIGURATION_ID`: a sandbox `bpc_` configuration with only `payment_method_update` enabled. Keep cancellation, subscription changes, invoice history and the public portal login page disabled. Paid-in-full testing does not require this configuration.

Use exactly `http://localhost:3047` throughout the browser, callback URLs and environment. Next.js normalizes local request URLs to `localhost`, so using a numeric loopback browser address would fail the existing strict Origin check. The helper rejects numeric loopback addresses, HTTPS, other ports, mismatched Supabase refs, the known live database and live Stripe keys. Credentials alone cannot enable it. All production approval constants remain false and the production Stripe mode remains `null`.

## 3. Prepare only the empty test database

After verifying the selected isolated project, paste these statements immediately above the contents of `reiki-master-base-tables.sql` in its SQL editor and execute them together in one session:

```sql
set reiki_master_test.confirmation = 'fresh-isolated-test-only';
set reiki_master_test.expected_project_ref = '<isolated-ref>';
```

The session ref is an operator assertion. SQL cannot independently establish the selected hosted project ref, so the external dashboard/API URL check is required. The bootstrap rejects the known live ref, any existing public base table, Auth user, Storage bucket/object or test marker. It then creates the test base tables and a private `reiki_master_test_support.environment` marker for the asserted ref, port 3047 origin and synthetic-only scope. It is not a production migration. If a check fails, stop and inspect the selected project. Do not remove a guard to force it through.

Apply the following seven Master migrations in order. There is no missing Master `003` file. Do not apply the unrelated holiday migrations for this test.

1. `supabase/migrations/202612020001_reiki_master_founding_enrollment.sql`
2. `supabase/migrations/202612020002_reiki_master_admission_reservations.sql`
3. `supabase/migrations/202612020004_reiki_master_bridge.sql`
4. `supabase/migrations/202612020005_reiki_master_payment_care.sql`
5. `supabase/migrations/202612020006_reiki_master_payment_notifications_portal.sql`
6. `supabase/migrations/202612020007_reiki_master_bridge_operations.sql`
7. `supabase/migrations/202612030008_reiki_master_certificate_self_enrollment.sql`

With the complete test environment stored privately at `/private/tmp/reiki-master-connected-test.env`, generate the seed locally. The generator does not automatically load `.env.local`:

```sh
node --env-file=/private/tmp/reiki-master-connected-test.env scripts/test-support/generate-reiki-master-test-seed.mjs > /private/tmp/reiki-master-test-seed.sql
```

This command only writes SQL to a local file. Inspect it, confirm the project selection again then execute it in the isolated SQL editor. It checks the private marker against the expected ref/origin, retains the current agreement version/hash and enables only the marked test database's checkout and certificate gates. Payment care, online card updates and every Bridge gate remain closed by default. It must not be run against production. The generator does not connect to a database.

For the next separately prepared tests, generate a reviewed seed with `--payment-care` to enable both isolated database gates: `payment_care_approved` for installment care and `payment_portal_approved` for authenticated card updates. The flag requires the reviewed sandbox `bpc_` configuration in the local environment. Both gates stay false when the flag is omitted. Use `--bridge-group` separately to enable only the optional group Bridge path. Private and recorded Bridge arrangements and alternative Placement delivery remain closed; the group flag does not approve them.

If `psql` is installed later, use a task-specific private connection variable and `-v ON_ERROR_STOP=1` for each reviewed SQL file. Do not echo the connection URL or put credentials in this document.

## 4. Configure Auth and webhook forwarding

In the isolated project's Auth settings, allow the exact local callback URLs used for `/create-password` and `/reset-password`, including their `/auth/callback?next=...` paths. Keep the local hostname consistent. See [Supabase redirect URL guidance](https://supabase.com/docs/guides/auth/redirect-urls).

Authenticate Stripe CLI to the chosen sandbox. In separate terminals, forward the actual snapshot events:

```sh
stripe listen --latest --events checkout.session.completed,checkout.session.expired,invoice.paid,invoice.payment_failed --forward-to http://localhost:3047/api/reiki-master/webhook
```

```sh
stripe listen --latest --events checkout.session.completed --forward-to http://localhost:3047/api/reiki-master/bridge-webhook
```

Keep each listener's signing secret private. Set `REIKI_MASTER_STRIPE_WEBHOOK_SECRET` for Master and `STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET` for Bridge using the secret from the corresponding listener. Restart the local app after changing its environment. Do not point these listeners at the shared checkout webhook. The verified December 15 transport test used `--latest`; this changes the event payload API version. The earlier default listener reconnected repeatedly, but its root cause was not confirmed. See [Stripe CLI event forwarding](https://docs.stripe.com/cli/listen).

Start the local app with that same private environment file:

```sh
node --env-file=/private/tmp/reiki-master-connected-test.env node_modules/next/dist/bin/next dev --webpack --hostname localhost --port 3047
```

## 5. Use synthetic fixtures and verify the connected journey

- Give each test identity a unique PDF/JPG/PNG up to 3 MiB, clearly marked as a synthetic integration test document. Do not upload a real student's certificate. The identical file under another email deliberately triggers reconciliation.
- Use one controlled address absent from isolated Auth for new-account setup. Use another isolated Auth account with a known test password for existing-account login. Existing accounts must keep their password.
- For the recent Reiki Rising student exception, seed only synthetic active `member_access` with canonical email and exact slug `reiki-rising` or `reiki-rising-fall-2026`. Other courses do not qualify. This exception affects the six-month practice period only; every student still uploads a certificate.
- Complete certificate upload, training questions, agreement and a genuine Stripe sandbox Checkout through the browser. Confirm private storage, retained agreement, exact amount, webhook result, welcome attachment, inbox receipt and protected account access. A return URL alone proves none of these.
- Replay the actual completion event and confirm one enrollment, one welcome and one entitlement. Generic `stripe trigger` fixtures do not prove the full flow because the handlers independently retrieve and validate the payment resources.
- Test invalid/missing certificates, wrong recipients, duplicate submissions, the July 28 cutoff, capacity and bonus allocation. Verify installment schedules, final cents, ending, failed-payment notice and card update separately. Verify optional group Bridge purchase/access separately; it must not grant Master access. Private and recorded Bridge branches remain outside the group test seed.
- Record evidence with secret tokens and personal data removed. Provider acceptance is distinct from inbox delivery. Local rendering is distinct from connected verification.

When finished, stop the local app and listeners, remove test credentials from the running environment and retain the isolated test records only as needed for reconciliation. No production flag, database gate, deployment or live payment has been approved by this checklist.
