# Reiki Master production database preflight

Recorded December 15, 2026 (America/New_York). Root verified this metadata using a read-only query in the already authenticated Supabase Dashboard. No migration, activation or other database mutation had occurred at this checkpoint.

## Current status: applied and verified with all gates closed

After the initial read-only checkpoint, Root verified both `sha256(bytea)` and UUID support, confirmed executor `postgres` and managed storage owner `supabase_storage_admin`, then applied the exact closed seven-migration bundle through the independently verified production Supabase SQL editor. The editor reported **Success. No rows returned.** with no error.

The applied bundle was 127,815 bytes with SHA256 `e866852f3ef315af97bfd248382692cb2f6114e237fb401ee44c58821263989a`. No activation or test bootstrap was added. Do not rerun these migrations.

Root completed the post-installation read-only verification in the same independently selected production Dashboard on December 15, 2026 ET. All seven migrations are complete and verified:

- All 18 Master tables have RLS enabled, no effective `anon` or `authenticated` table privileges and service-role CRUD access. Explicit browser-role table grants are empty.
- All 38 Master functions deny effective `anon` and `authenticated` execution and allow service-role execution. The expected main RPC list has no missing functions.
- Both certificate review and checkout hold guard triggers are enabled (`O`).
- `reiki-master-certificates` has `public=false`, size limit 3,145,728 bytes and the PDF/JPEG/PNG MIME allowlist. Its restrictive `ALL` policy applies to `anon` and `authenticated` with `bucket_id <> 'reiki-master-certificates'`.
- The cohort has enrollment count 0, capacity 12 and bonus limit 3. Checkout, certificate enrollment, payment care and payment portal flags are all false. Agreement version and hash remain null. Stored tuition is 199700/219700 paid in full and 229700/249700 installment totals.
- Every Bridge checkout, messaging, group, private, formal arrangement, operations, live operations and webhook flag is false. Group/private/recorded prices are 11100/22200/11100. Its agreement version remains `2026-12-02-bridge-proposed-3`.
- SHA256 and UUID builtin support were separately verified before installation.

Sanitized post-installation evidence is retained at `/private/tmp/reiki-master-production-db-verified.json`. This checkpoint installed the closed database foundation; it did not activate enrollment, deploy code, create payments or send messages.

The independently selected project was `gsdnogcziofykbwqteli`, **The Lightness Website / main / Production**. The query executor was `postgres`. This is separate from the isolated synthetic test project.

## Verified metadata

- No `public.reiki_master_*` relations or Master functions exist.
- No `supabase_migrations.schema_migrations` relation exists.
- No `reiki-master-certificates` storage bucket exists.
- Managed `auth.users`, `storage.buckets` and `storage.objects` exist with row level security enabled.
- `anon` and `authenticated` do not bypass RLS. `service_role` does bypass RLS.
- No `storage.objects` policies were returned by the preflight query.

`public.member_access` has these columns:

| Column | Reported definition |
| --- | --- |
| `id` | UUID, default `gen_random_uuid()` |
| `email` | text, not null |
| `offer_slug` | text, not null |
| `access_status` | text, not null, default `active` |
| `stripe_customer_id` | nullable text |
| `stripe_subscription_id` | nullable text |
| `stripe_checkout_session_id` | nullable text |
| `created_at` | default `now()` |

Its reported policies are `Service role can manage member access` (`ALL`, true) and `Users can view their own member access` (`auth.email() = email`).

`public.contact_inquiries` has UUID `id` with default `gen_random_uuid()`, required `name`, `email` and `message`, nullable `phone`, `inquiry_type` default `general`, `source` default `website`, `status` default `new` and `created_at` default `now()`. Its reported policy is `Service role can manage contact inquiries` (`ALL`, true).

The initial read-only query did **not** check the SHA256 builtin. Root verified it separately before applying the migration bundle, as recorded above.

## Remaining prerequisites

1. Preserve the verified database state and exact applied source/byte manifest. Do not rerun the applied bundle, unrelated historical migrations or the synthetic test bootstrap.
2. Confirm the final source/build and production provider configuration described below before coordinated activation. The database foundation and its private-storage/grant checks are complete.
3. Freeze the final release agreement/version and its exact `JSON.stringify` SHA256, then configure the cohort and separate Bridge agreement version without resetting counts or importing synthetic records.
4. Configure the fresh stable production self-enrollment HMAC, dedicated live Master and Bridge webhook secrets/destinations and dedicated live card-update-only portal configuration. Keep existing unrelated website settings intact.
5. Complete the coordinated final source/build/deployment checks, then open only the approved code and database gates in the agreed rollout order. Recorded/private Bridge Placement delivery remains separately gated until its arrangements are confirmed.

The exact closed migration bundle and its byte-verification manifest are prepared in private temporary files for Root's coordinated execution. Creating those files does not apply migrations or open enrollment.
