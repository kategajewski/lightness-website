# Reiki Master private brand refresh

Updated December 15, 2026 to match the approved LOB 2027 website design.

## Visual changes

- Shared Cormorant Garamond, Karla and Cinzel fonts, cream masthead, forest footer, gold Flower of Life motif and compact matching rose buttons.
- Full-width forest sales-page photo sections with gold arches and cream reading sections.
- Program review navigation, certificate and tuition forms, supporting screens, student portal and account-entry screens use the same palette and typography.
- Master email HTML previews use forest headers and footers, cream reading areas and matching rose action buttons. Message wording and link handling are unchanged.

The sales TSX remains byte-identical. Operational and review audits preserve non-style source, including words, prices, dates, terms, eligibility, preview guards and access checks. This branding task did not modify service settings, payment logic, migrations or release flags and did not publish the program.

## Private preview

- Program: http://127.0.0.1:3069/reiki-master-program
- Complete journey: http://127.0.0.1:3069/reiki-master-program/review
- Supporting screens: http://127.0.0.1:3069/reiki-master-program/review/screens
- Actual student-home preview: http://127.0.0.1:3069/reiki-master-program/review/student-home
- Runtime snapshot: /var/folders/n4/6rk9162x1vg9jdbbjh4pjb600000gn/T/reiki-master-brand-preview-bp9ho25j

The preview listens on loopback only and was launched with a restricted environment that supplies no connected-service credentials. It is separate from the older port 3017 preview. Source changes are saved in this project. No remote push or program launch was performed.

## Verification

- Final production build, TypeScript and full-source ESLint passed.
- Browser checks covered all nine review steps, the local payment-option display, email frame branding, the sales page and the supporting/student screens.
- Desktop width 1454 and phone width 390 had no page overflow. Preview selects now use 16px text. Disabled payment and upload preview controls remain disabled.
- Shared account/footer audits and email-template audits preserve non-style source and exact message wording.
- Focused suites: 45 of 46 tests passed. The remaining legacy-redirect test fixture does not allow the concurrently added next.config preflight dependency. The actual legacy redirects separately passed an isolated in-memory check using the real helper. No production source was changed to accommodate that fixture.

## Concurrent work preserved

Separate launch-preparation changes appeared during this task in next.config.ts, scripts/reiki-master-release-preflight.js, src/lib/reiki-master-payment-care.ts, the local-test/release-preflight tests and new launch/provider project notes. These belong to the ongoing provider setup and were left intact. Branding edits have not been staged or committed over that work.

A complete stale Git index lock was checksum-verified and restored after a local metadata refresh interruption. No project source was removed. Subsequent Git reads intermittently reported SIGBUS; source audits also used the frozen existing review snapshot. Avoid broad staging or resetting the project while concurrent launch work is active.
