# Reiki Master production provider setup

Recorded December 15, 2026 ET. Root confirmed completion through the authenticated Stripe/Vercel workflow and the receiver's sanitized evidence. This setup created no purchase, charge, customer, email or database change and did not deploy or open enrollment.

## Verified dedicated live resources

The payment-method portal configuration is `bpc_1Un9ceElTVNK9O7piyavm4fU`. It is active and live, enables only payment-method updates, disables its hosted login page and returns to `https://bethelightness.com/account/reiki-master-payments`. Every other portal feature is disabled.

Root and the original setup preflight confirmed there was no prior portal configuration/default. Stripe automatically assigned this first newly created configuration as the account default. Root accepted that specific owned result. The continuation adopted only this exact ID after rechecking its name, ownership metadata, live mode, features and return URL. It did not create another portal or update its settings. The adopted default settings remained unchanged during the rest of setup.

The website's Master payment flow will use the explicit configuration ID and independently validate the enabled features on each card-update request. Root's source audit found no other website customer-portal flow. The default status was provider assigned; it was not an overwrite of an existing default or a separate approval decision by Kate.

| Dedicated destination | Stripe ID | Events |
| --- | --- | --- |
| `https://bethelightness.com/api/reiki-master/webhook` | `we_1Un9hyElTVNK9O7pcZsSVpKj` | `checkout.session.completed`, `checkout.session.expired`, `invoice.paid`, `invoice.payment_failed` |
| `https://bethelightness.com/api/reiki-master/bridge-webhook` | `we_1Un9hzElTVNK9O7p7ozMIdJv` | `checkout.session.completed` |

Both destinations are live Snapshot endpoints, use API version `2026-02-25.clover` and remain **disabled** until the matching release is deployed. Existing unrelated endpoints were not changed.

The following Vercel production variables were added once with sensitive storage through authenticated CLI stdin, without force or overwrite:

- `REIKI_MASTER_STRIPE_WEBHOOK_SECRET`
- `STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET`

The existing `REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET` was left untouched. No credential or signing-secret value appears in this note. The temporary restricted live key and newly returned signing secrets were retained only in process memory during setup; the key was never saved locally. Only nonsecret IDs, status and feature metadata were written to the private evidence/log files.

## Cleanup and remaining release steps

Root observed the temporary restricted key's expiry through Stripe UI: **More actions → Expire key → Expire** completed, its modal closed and the temporary named row disappeared from the All listing. The original shared `Secret key` row remained, with one result in that listing. The Inactive listing was empty; no inactive entry was shown and no remote401 authentication probe was performed. The temporary key metadata ID was `mk_1Un9ahElTVNK9O7pzrImHZ8b`; Root retained the private observation screenshot at `/private/tmp/reiki-master-live-key-expired.jpg`.

After that observed result, the owned receiver PID52930 was verified by command, working directory and its `127.0.0.1:3054` binding, then stopped. Port3054 closed. Only its URL capability file and PID file were removed. The receiver source, sanitized evidence and original log remain private. No key or signing-secret files were created. Both review servers on3017 and3053 were preserved.

An authenticated Vercel CLI names/types-only check after expiry confirmed exactly one sensitive production entry for each dedicated webhook secret and the existing self-enrollment HMAC. No value was retrieved or printed. There was no Stripe API call after expiry and the shared production API key was not revoked.

The current database foundation remains the separately verified closed installation. The final release must use the explicit live portal ID, matching endpoint secrets, finalized agreement/version/hash and coordinated code/database gates. Enable the two dedicated destinations only after the matching production code is deployed. Provider setup alone does not activate checkout.

Sanitized completion evidence is `/private/tmp/reiki-master-live-setup-evidence.json`. Its attribution is corrected to `initialAbsenceConfirmedByRootAndOriginalPreflight`; the original receiver source/log preserve their historical wording rather than being rewritten as past evidence.

Sanitized expiry, cleanup and production environment-name verification evidence is `/private/tmp/reiki-master-live-setup-cleanup.json`.
