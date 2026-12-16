# Launch UI readiness: December 15, 2026

Current checkpoint: Master ceremony spacing is confirmed by Kate. The seven production database migrations have been applied and their closed gates, private storage and permissions verified. The self-enrollment HMAC and dedicated live Stripe connections are configured. The temporary restricted live setup key was expired and its local RAM receiver stopped. No deployment or enrollment activation has occurred. Final financial policies remain unapproved. The release is being reconciled with fresh production and Kate's separately requested Master branding refresh. Do not rerun the installed migrations. Historical checkpoints below are retained as history; the latest provider facts are in `2026-12-15-production-provider-setup.md`.

Completed the enrollment availability UI preparation:

- The public Master page now follows configured self-service availability and the enrollment cutoff. Available enrollment leads to certificate upload, tuition review and the agreement before payment. Closed enrollment leads to the question form with accurate availability wording.
- Monthly payment cards, the installment table and certificate-page plan totals appear only when the payment-care workflow is approved.
- The protected tuition route passes trusted installment availability to the form. Unavailable plans are hidden, including when stale client state previously selected a plan. The form then displays the paid-in-full quote and resets the corresponding acknowledgment inputs.
- The private owner review continues to show explicitly proposed payment plans with submission disabled and no payment action.
- The participation page’s “Ask Kate a Question” link now opens `/reiki-master-program/questions`.

Paid-in-full-only capability is prepared, but that launch configuration has not been chosen. Tuition amounts, financial terms, migrations and activation flags were unchanged. No build, deployment or connected-service operation was performed for this UI change. The active local review still uses its previous build.

Verification passed:

- **39 focused tests:** 28 existing access/review tests and 11 new availability tests in `scripts/test-reiki-master-availability.mjs`.
- TypeScript: `tsc --noEmit --incremental false`.
- Scoped ESLint for the changed UI, route and test files.
- `git diff --check`.

Availability coverage includes configured/closed/cutoff states, unchanged early bird and regular tuition, approved installment totals, stale plan selection, disabled owner previews and the trusted server availability prop. The new test log is `/private/tmp/reiki-master-availability-tests.txt`.
# Root release-build check

After these UI changes, `npm run build` passed on December 15, 2026. Compilation, TypeScript, prerendering and build traces completed successfully. The Master sales page and authenticated enrollment routes remain dynamic. This is a local build result, not production deployment or activation.

## Production preparation after the build

The worktree was linked to the existing `bethelightness/lightness-website` Vercel project using only ignored, nonsecret project metadata. A names-only production environment check confirmed the missing self-enrollment token secret. Exactly one new sensitive production variable, `REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET`, was added using 48 random bytes generated in process memory and passed through stdin. No secret value was printed or written to a local file. A second names-only check confirmed that addition and no removed names. Evidence: `/private/tmp/reiki-master-production-token-secret-configuration.json`.

Dedicated live webhook secrets, final agreement configuration, provider setup and activation remain outstanding. The production migrations were subsequently applied and verified; see `2026-12-15-production-db-preflight.md`. No deployment, live enrollment, real charge or student broadcast occurred.

The owner asked what checking the teaching manual means. The pending factual question was clarified using the actual draft dates: Master Placement February 17, 2027, then Ignitions February 24, March 17, March 24 and April 14. One additional free group make-up per Placement/Ignition is already approved; the unresolved point is whether ceremony spacing and make-up sequence match the teaching guidance Kate follows. No official-manual comparison has been claimed and no new licensing approval gate has been introduced.

## Owner confirmation of Master ceremony timing: December 15, 2026

Kate confirmed that there are no spacing restrictions for these Master ceremonies and explained that they are normally given within hours. This resolves the Master timing question recorded above. The curriculum comment and student-facing guidance now reflect her confirmation without claiming an independent official-manual comparison or ICRT approval of the program.

Master Placements, Ignitions and make-ups must continue to follow the applicable teaching guidelines, sequence and timing. The existing make-up policy is unchanged: one additional complimentary group date for each required Placement or Ignition, with an optional private 45-minute appointment at $75 per Placement or Ignition. Private make-ups remain separate from the included 45-minute Personal Integration Session.

This confirmation concerns Master training only. The alternative Bridge Placement delivery method remains pending, with private and recorded Bridge purchase approvals unchanged. These copy changes did not activate flags, alter ceremony dates, change tuition or deploy the application.

Verification for this copy update: all 18 focused practice/access tests passed, scoped ESLint passed and `git diff --check` passed. No full build or full regression suite was repeated.

## Live Stripe access checkpoint

The authenticated live Stripe account is The Lightness Of Being (`acct_1BnIMmElTVNK9O7p`). Its built-in Workbench Shell is read-only for live operations; the portal-configuration list returned no entries. Stripe's documented additional portal configurations require an API connection rather than editing the shared Dashboard default.

Automatic approval review rejected clicking the live `Create secret key` control because it could create persistent credentials without specific authorization. No key was created and this rejection must not be bypassed with a different grant path. A narrow local credential check found only a test key in the Desktop local environment, no usable Stripe secret in the existing production environment files and no configured CLI API key. No secret value was printed.

An asynchronous owner question is pending for a temporary restricted LIVE key limited to the needed portal/webhook setup permissions, used only during local setup and revoked afterward. Do not treat elapsed time as approval. The existing production website key must remain untouched. If approved, inspect the available scopes and create only the required restricted credential, keep values out of chat and revoke/delete its local copy after setup. If a new scope or credential-storage arrangement becomes necessary, resolve that concrete difference before proceeding.

Later checkpoint: Kate explicitly approved this exact temporary restricted LIVE key request. The new-key wizard is open in live Stripe with only **Customer Portal: Write** and **Webhook Endpoints, Event Destinations: Write** selected. The permissions review displayed exactly two write permissions; all other resource permissions remain None. No key has been created yet at this checkpoint. A one-shot local RAM-only receiver is being prepared before clicking Create key so the credential and new signing secrets need not be saved to a local file. Do not ask Kate to repeat the same approval.

The private preview was rebuilt after the ceremony confirmation and safely refreshed on the same port 3017. New runtime `/private/tmp/reiki-master-review-confirmed-t0m1ugt1`, PID45074, replaces the verified owned PID18069. HTTP and browser checks confirmed the 18-week outline is present and the old official-manual-pending sentence is absent. No connected credentials or test override were supplied to the preview process. Evidence: `/private/tmp/reiki-master-review-confirmed-runtime.json` and `/private/tmp/reiki-master-confirmed-outline.jpg`.

The separate installment-contract proposal is available at `http://localhost:3053/installment-agreement-proposal` for owner review. It is an unaccepted standalone draft with no submission or payment controls. A specific owner question is pending for the three new financial/accounting, early-payoff and paper-delivery/mail-address terms. Do not change the approved prices or treat this pending question as approval. The draft page is not part of the production site.

## Stripe identity-verification handoff

After Kate's explicit approval, Root clicked Create key with the two reviewed permissions. Stripe stopped creation at its **Verification required** prompt, offering a passkey or email plus further verification. The key has not been shown or submitted. The Chrome API keys tab is marked for handoff; Kate must complete verification herself and leave any new key on the Stripe page, never in chat. Do not restart the wizard, grant more permissions or ask her to repeat approval of the same temporary key.

The scoped RAM-only receiver is ready at localhost3054, PID50590, exec session15485. Its private URL is in `/private/tmp/reiki-master-live-setup-url.txt`; source `/private/tmp/reiki-master-live-setup-receiver.mjs`; sanitized state `/private/tmp/reiki-master-live-setup-evidence.json`. No key or signing secret has been saved locally. Once the form is submitted with the newly created visible restricted key, it can create the dedicated live portal, create then immediately disable the two exact dedicated webhooks and add only their two absent sensitive Vercel production signing-secret names. It must preserve the default portal. If the newly created portal unexpectedly has `is_default:true`, stop and review the actual facts; the first-create default behavior is undocumented and `is_default` is not an API create/update parameter. No workaround or broad access is authorized.

Kate queried the $300 difference because she was comparing the $200 early-bird/regular difference. Root checked the original uploaded Final Pricing Update and confirmed **$1,997/$2,197 cash and $2,297/$2,497 installment totals**. Kate replied "got it yeah" to that price explanation. This confirms the explanation, not an explicit approval of every new early-payoff/electronic-delivery proposal. The new financial terms remain a review draft pending clear final approval.

## Verified provider completion and current release integration

Following Kate's Stripe verification, the explicitly authorized restricted key created the dedicated live card-update portal and two disabled webhook destinations. Both signing secrets were added once as sensitive production Vercel variables. The self-enrollment HMAC was preserved. No shared key, existing webhook or customer record changed. Stripe made its first portal configuration the default because no previous configuration existed; Root verified that fact and the exact card-update-only features before continuing. See the provider note for resource IDs and sanitized evidence.

The temporary key was expired through Stripe's UI, its named row disappeared from the All listing and the original website key remained. The owned receiver stopped and port3054 closed. No raw secret value was retained in project files or chat. Provider setup did not create a charge, send student mail, deploy code or enable enrollment.

Fresh production is now `81ee612561ba25811269a38140f01326bb850607`, READY deployment `dpl_5EcxuFpYiQDykABQ88UnkyjEzosC`. It includes newer main-site branding, event removal, rosary icons and holiday promotion closure. The committed Master source is23 commits ahead and4 behind that baseline. Integration is in a new owned worktree, `work/reiki-master-release-2027`, branch `codex/reiki-master-launch-2026-12-15`; do not deploy the older Master tree over those main-site updates.

Kate's separate website chat completed a private Master brand refresh in the active source. Its exact scope, tests and loopback preview on3069 are in `2026-12-15-master-brand-refresh.md`. Those edits are owner-authorized and must be preserved while integrating the current main. The older3017 preview remains a historical snapshot with previous styling. Browser checks confirmed the3069 journey and3053 installment-policy draft both load. Sandbox HTTP failures alone do not mean those owned review servers stopped.

All code and production database enrollment gates remain closed. Both dedicated live webhook destinations remain disabled. Final installment policies and correspondence-address use still await explicit owner approval. There is no new generic launch-permission, school-license or lawyer-approval gate. Existing launch authorization persists; final implementation, coordinated deployment and production checks remain to be completed after the specific outstanding decisions.

The standalone financial viewer caches its HTML at startup. Root caught that the first post-refresh browser check still served the older style snapshot and its strict CSP blocked embedded fonts. After verifying the owned PID45483 command, Root stopped it and restarted the same read-only loopback viewer with `font-src data:` added. Scripts, connections and submissions remain blocked. Current PID57437, exec session90346, serves the frozen updated artifact (121595 bytes, SHA-256 `7cff1eabcd550213bced20e328539f018f1c57bc1342077fcc6d49f1547baa6a`). Browser screenshot `/private/tmp/reiki-master-proposed-policies-branded.jpg` now shows the actual forest/cream/rose styling and embedded brand typography. The words and numbers did not change. Future artifact edits require an owned viewer restart, not just browser reload.
