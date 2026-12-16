# Verified release integration: December 16, 2026

This is a locally prepared release candidate. No publication, push, payment activation, provider write or policy approval happened during integration. The three proposed financial policies remain pending Kate's response. All 23 approval flags, delivery approval and expected Stripe mode retain their closed source values.

## Exact source and release history

- Production parent: `81ee612561ba25811269a38140f01326bb850607`.
- Committed Master source: `3d546af95e272092a5d7a7b09a5fe5c8383449ec`.
- Computed committed merge tree before conflict resolution and frozen styling: `4e1a799b307c3bc34207b3d6dc15b567117555ce`.
- Authoritative release tree: `/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-release-2027-isolated` on `codex/reiki-master-launch-2026-12-15`.
- Independent Git store is copied with buffered SHA-256 verification outside temporary storage to `/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-release-git-2027`. It is independent of the original object store and will become this release worktree's Git directory.
- Original Master source, its branch and its dirty frozen brand edits remain untouched. The failed first worktree at `work/reiki-master-release-2027` is preserved.
- Local Git loose-object reads intermittently failed with SIGBUS or ENOENT. Only required objects were buffered and SHA-1 verified into the independent store. Some historical Master ancestors still reference unavailable local objects. No claim is made that the whole historical store was recovered or is clean.
- Root authorized one integration/squash commit with production 81ee612 as its sole parent, rather than publishing unhydrated private Master ancestry. Partial imported historical objects and the original history remain preserved. They are not release parents.
- Frozen input and result SHA-256 values are retained in `2026-12-16-release-source-manifest.json` (manifest SHA-256 `a491a262b9587e80267cc2575ff5d6c75444e6eecd4f2a96e1dfe28643cc8be5`).

## Reconciliation

The Courses conflict preserves the Master Program card and current production Returning Fall 2027 enrollment closure. It retains Sound Training January 29–31 pricing and does not mount the Reiki quiz. The password form keeps the production cream styling plus Master review-only controls, session readiness, duplicate-submission protection and durable success state.

Frozen brand edits were adopted with a three-way merge against committed Master 3d546af. Account and login retain production portal CSS modules. Password inputs retain the approved forest styling. The shared globals, layout, header, footer, page shell, motif and portal-setup match current production. All approved Master wording, dates, prices, curriculum, calendar and access guards remain intact.

The holiday promotion remains closed for new purchases while honoring promised vouchers. December Circle stays inactive, the Rooted Vision page remains unavailable and Writing stays in the header, absent from the footer. The current Events and account access behavior remain preserved.

The eight launch configuration/readiness files, brand note, private financial draft and updated standing brand guides were brought forward. The draft remains private and unapproved. No credential files were copied. The release owns freshly installed dependencies because the shared temporary runtime returned ENOENT for dependency manifests.

## Verification

- 368 distinct focused regression tests passed:97 Master/account/auth/calendar/PDF/preflight/availability checks, 150 shared gift/email/tracking checks and 121 functional/payment/enrollment/event checks. Four initial failures were CSS-import test fixture omissions introduced by the approved branding; the affected 28 tests then passed. The redirect fixture now runs the real opt-in preflight helper with a synthetic empty environment.
- TypeScript passed. Full-source ESLint reported zero errors and 41 existing image warnings. Git whitespace checking passed.
- Production build passed after network access was allowed for the approved Google Fonts. The initial sandboxed attempt failed only to download fonts. The successful build used an allowlisted credential-free environment with no `.env` files, no local-test flag and no review flag.
- `/create-password` and `/reset-password` are dynamic server routes. Master webhook, Bridge webhook and complimentary Bridge traces each include both DejaVu fonts and the hand logo.
- A source literal scan found only explicitly synthetic Stripe-shaped test fixtures and no credential literals in application source.
- Root's independent read-only review confirmed current offers, Events, Writing and shared branding; Master sales/curriculum/schedule are byte-identical to 3d546af. No `origin/main` tracking ref existed in the independent clone, so the verified exact production SHA was used.
- Clean build and focused test logs are retained outside temporary storage at `/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-release-evidence-2026-12-16`. No browser, connected-service or live-payment test was performed during this integration.
