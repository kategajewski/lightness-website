# Opt-in Master production build preflight

The Next configuration calls `scripts/reiki-master-release-preflight.js`. It checks the production environment only when `REIKI_MASTER_RELEASE_PREFLIGHT` is exactly `true`. Ordinary builds and deployments retain their existing behavior when the flag is absent or false.

For an authorized Master production deployment, pass `--build-env REIKI_MASTER_RELEASE_PREFLIGHT=true` to the existing Vercel deploy command. This makes incorrect or missing production configuration fail the build before deployment can complete. Do not add this flag to unrelated deployments.

The guard checks the production environment and canonical site/project, distinct Supabase credentials, live Stripe key prefixes, dedicated distinct Master/Bridge webhook secrets, enrollment token secret, production Turnstile keys, sender/delivery credentials and disabled local-test/review overrides. Official dummy Turnstile keys and a leftover local-test project reference fail the checks.

The helper makes no network requests and retrieves no credentials from Vercel or Stripe. It uses only values already supplied to the build process. Returned checks are booleans; errors name failed checks without including values. It does not create a public health endpoint, change terms, enable payment flags or deploy anything.

These checks establish expected formats and project/environment identities. Provider permissions, endpoint delivery and account behavior still require the separate connected launch verification.

Validation: all 13 synthetic preflight tests passed, including opt-out safety, named-only failures and Next configuration wiring. TypeScript, scoped ESLint, the `next.config.ts` diff check and direct whitespace checks for the owned text files passed. No full build or provider request was run for this change.
