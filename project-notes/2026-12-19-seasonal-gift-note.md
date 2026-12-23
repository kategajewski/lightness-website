# Seasonal gift-bag note

- Branch: `codex/seasonal-blessings`, based on refreshed `origin/main` at `a18c942`.
- Permanent route: `/a-little-light`. Keep this address when updating the season so the same QR code and printed cards continue to work.
- This is an unlisted page, not an authenticated page. Its metadata requests no indexing, including Googlebot. It is intentionally absent from navigation and the sitemap; robots.txt continues to allow crawlers to read the noindex instruction.
- Update the copy in `src/app/a-little-light/seasonal-note.ts`. The page title, metadata, letter and closing invitation use that content object. Layout is in `page.tsx` and scoped CSS is in `seasonal-note.module.css`.
- Kate supplied the complete Capricorn copy in chat. It is preserved, with her later instruction to keep only the first heart, in the title. Do not rewrite it without her approval.
- Public review URL: `https://search.google.com/local/writereview?placeid=ChIJC6gm6uRJ6IkRuCwbr4QYA1E`. Verified against the Patchogue studio listing and review dialog. The existing shared `site.social.googleReviews` value is an owner-dashboard link and was not changed by this task.
- Booking uses the existing `site.links.calendly`. Confirmed it opens Kate's current scheduling page. No review was submitted and no appointment was booked.

## Design and verification

Existing website brand application: a personal letter on cream, Cormorant headings, Karla body type, a quiet oracle-note inset and a forest closing invitation with rose actions. Uses the existing Next.js server-page stack, PageShell, header, footer and brand motif. No dependencies added, no new animation library and no changes to shared styles.

Layout: shared header, seasonal title, welcome, letter with oracle note, signature, review and booking invitation, shared footer. The long-form copy is limited to a readable 680px column. Buttons stack on phones. Native links have visible keyboard focus and reduced-motion support.

Validated with ESLint on the new TypeScript files and a full Next.js production build. Browser checks covered the desktop view, 390px and 320px mobile widths without horizontal overflow, one remaining heart, both CTA destinations, keyboard focus, robots metadata and the existing Writing page. The header retains Writing; the footer does not include it.

## December 19 preview status (historical)

Preview only. Production has not been changed. Review the page before a production release. Refresh production again before release and retain newer updates. The printed QR must eventually target `https://bethelightness.com/a-little-light`, not a localhost or Vercel preview address.

Hosted preview: `https://lightness-website-kgh9w82zq-bethelightness.vercel.app/a-little-light`. The project protects previews with Vercel authentication; protection was retained. An authenticated CLI request confirmed the deployed heading, noindex directives and both CTA destinations. The local browser preview is `http://127.0.0.1:3016/a-little-light` while the preview server is running. A final full-page screenshot is saved at `output/seasonal-blessings-preview/capricorn-page.jpg` in the original project checkout.

## December 23 button update

Kate requested buttons that match the rest of the website. The local version now uses the shared `button-pill` and `marketing-redesign.module.css` `compactButton` classes, as verified against live Services. Supplied headings remain above the compact blush buttons. All supplied wording and destinations are unchanged. ESLint passed and the browser confirmed the shared color, font, padding and corners, visible keyboard focus and no horizontal overflow at 390px. The detail screenshot is `output/seasonal-blessings-preview/capricorn-buttons.jpg` in the original checkout. The hosted December 19 preview and full-page screenshot above precede this change. This button review preceded production publication.

## December 23 production release

Kate explicitly authorized making the page live and designing a business card with its permanent QR code. The release uses `https://bethelightness.com/a-little-light`. Keep that address when replacing the seasonal content.

The initial fresh `origin/main` and live Vercel deployment both identified source commit `a18c942cb1f66c238bfb9de282e74c7e006666ba`; the prior live deployment is `dpl_GeVeqyfSqVxckDMuaSRcynZJETPM`. The non-force push detected newer upstream work before publication. A second fetch brought in `5884873` (owner alerts for successful charges) and `9b943cf` (returning Master student enrollment recovery), which were merged without conflict and retained in full. The seasonal change adds only this route and its implementation note relative to the refreshed production branch. Shared pages, checkout, email delivery, navigation and existing offer configuration are not modified by the seasonal change.

The production build, TypeScript, scoped ESLint and whitespace check passed. All 110 existing focused email, confirmation, event-capacity and preflight tests passed with mocked providers. Read-only live baseline checks confirmed Events and its detail route, Writing, Courses, signed-out account/login access, checkout/success/cancel and the paused Reiki quiz redirect. Writing remains in the header and absent from the footer. No real transaction or confirmation email was sent. Verify the public route and deployed metadata after the release finishes.

After merging the two newer production commits, the full production build passed again. The expanded set of 214 existing mocked regression tests passed, including successful-charge owner alerts, Master enrollment/payment recovery and the affected gift/confirmation flows. The final diff against the refreshed production source contains only the three seasonal route files and this note.
