import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { ReikiMasterClassCalendar } from "@/components/reiki-master-class-calendar";
import type { ReikiMasterStudentBonus } from "@/lib/reiki-master-student-bonus-server";
import {
  reikiMasterBonusLibrary,
  reikiMasterCurriculum,
} from "@/lib/reiki-master-curriculum";
import {
  reikiMasterAccessPolicies,
  reikiMasterCertificationRequirements,
  reikiMasterLogSubmissionPolicy,
  reikiMasterMakeupGuidance,
  reikiMasterPracticeGuidelines,
  reikiMasterPracticeRequirements,
  reikiMasterRequiredLiveEvents,
} from "@/lib/reiki-master-practice";

const preparationItems = [
  {
    title: "Optional Holy Fire® III Bridge Training",
    status: "An additional choice, not a program requirement",
    description:
      "If you trained in another Reiki lineage, you may choose the Bridge for an introduction to Holy Fire® III and its Level I & II Placements before Master training. It is not required for Master Program enrollment or certification. If you choose it, complete its preparation and Placements by January 25, 2027, under the arrangements confirmed with Kate.",
  },
  {
    title: "Your live sessions",
    status: "Thursday teachings and Wednesday gatherings",
    description:
      "Prerecorded teachings release on Thursdays beginning January 28, 2027. Live gatherings take place on Wednesdays at approximately 7–8 PM ET beginning February 3. Your final live gathering and graduation circle are June 2, 2027. Joining details will be emailed about a week before the first live gathering and posted here.",
  },
  {
    title: "Teachings and course materials",
    status: "Materials not yet released",
    description:
      "This will be your home for the weekly teachings, practice guidance and bonus library. Course materials have not been released here yet.",
  },
  {
    title: "Your Telegram community",
    status: "Invitation coming soon",
    description:
      "Your private community invitation will be shared here when the group is ready. Please wait for your cohort's invitation before joining a group.",
  },
  {
    title: "Your Reiki practice logs",
    status: "Requirements confirmed; submission setup coming soon",
    description:
      "Your confirmed practice-log requirements appear below. Complete and submit outstanding logs by December 2, 2027, six months after the program concludes, with extensions at Kate's discretion. Certificates follow Kate's manual review and approval. The submission format and tool are still being prepared.",
  },
  {
    title: "Your personal integration session",
    status: "Booking not yet open",
    description:
      "Your program includes one private 45-minute Reiki or coaching session with Kate during weeks 12–20, including time after the program concludes. Booking instructions will be shared here when appointments open.",
  },
] as const;

export function ReikiMasterStudentHome({ enrollmentBonus = null }: { enrollmentBonus?: ReikiMasterStudentBonus | null } = {}) {
  return (
    <PageShell
      eyebrow="Reiki Rising Master Teacher Program"
      title="A space to grow into your next chapter."
      description="Welcome to your Reiki Rising Usui / Holy Fire® III Reiki Master Teacher Program student portal. This is where your course guidance and community details come together."
    >
      <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-8">
        <h2 className="display-section-title">Begin here.</h2>
        <p className="mt-4 max-w-[45rem] text-[var(--color-muted)]">
          Your portal access is connected to the email you use to sign in.
          Your confirmed participation and access policies are below. Kate
          will share your live-session links, community invitation and
          released course materials as they become available.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/account" className="button-pill">
            Back to Your Account
          </Link>
          <Link
            href="/contact?inquiryType=training&subject=Reiki%20Rising%20Master%20Teacher%20Program"
            className="button-pill button-pill-secondary"
          >
            Ask Kate a Question
          </Link>
        </div>
      </section>

      {(enrollmentBonus === "group_bridge" || enrollmentBonus === "private_30_minutes") && (
        <section aria-labelledby="master-enrollment-bonus-heading" className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-rose-soft)] p-6 sm:p-8">
          <h2 id="master-enrollment-bonus-heading" className="display-section-title">Your enrollment bonus.</h2>
          {enrollmentBonus === "group_bridge" ? <>
            <p className="mt-4 text-[var(--color-muted)]">Your confirmed founding enrollment bonus includes complimentary live group Holy Fire® III Bridge Training, if you choose to attend. The Bridge is optional and is separate from the private 45-minute Personal Integration Session included in your program.</p>
            <p className="mt-4 text-[var(--color-muted)]">This bonus applies to the group option. It does not include private Bridge Training or automatically convert to recorded training. Registration details will be shared here when ready.</p>
          </> : <>
            <p className="mt-4 text-[var(--color-muted)]">Your confirmed founding enrollment bonus includes an additional private 30-minute Reiki or coaching session with Kate. This is separate from your included 45-minute Personal Integration Session.</p>
            <p className="mt-4 text-[var(--color-muted)]">Booking instructions will be shared here when appointments open.</p>
          </>}
        </section>
      )}

      <section aria-labelledby="program-preparation-heading">
        <h2 id="program-preparation-heading" className="display-section-title">
          Preparing for your program.
        </h2>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {preparationItems.map((item) => (
            <article
              key={item.title}
              className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-8"
            >
              <h3 className="display-card-title">{item.title}</h3>
              <p className="mt-3 text-sm font-bold text-[var(--color-text)]">
                {item.status}
              </p>
              <p className="mt-3 text-[var(--color-muted)]">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <ReikiMasterClassCalendar />

      <section aria-labelledby="master-practice-log-heading">
        <h2 id="master-practice-log-heading" className="display-section-title">
          Your practice-log requirements.
        </h2>
        <p className="mt-4 max-w-[45rem] text-[var(--color-muted)]">
          Complete and document each category below after its corresponding
          educational module and any required Placement or Ignition. These are
          the practice logs Kate will review for certification.
        </p>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {reikiMasterPracticeRequirements.map((requirement) => (
            <article
              key={requirement.key}
              className="rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6"
            >
              <h3 className="display-card-title">
                {requirement.count} {requirement.label}
              </h3>
              <p className="mt-3 text-[var(--color-muted)]">
                {requirement.description}
              </p>
            </article>
          ))}
        </div>
        <div className="mt-6 rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-8">
          <h3 className="display-card-title">How eligible practice can count.</h3>
          <ul className="mt-4 list-disc space-y-3 pl-5 text-[var(--color-muted)]">
            {reikiMasterPracticeGuidelines.map((guideline) => (
              <li key={guideline}>{guideline}</li>
            ))}
          </ul>
        </div>
        <div className="mt-6 rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-8">
          <h3 className="display-card-title">Submitting logs and receiving your certificate.</h3>
          <p className="mt-4 text-[var(--color-muted)]">
            {reikiMasterLogSubmissionPolicy.description}
          </p>
          <ul className="mt-4 list-disc space-y-3 pl-5 text-[var(--color-muted)]">
            {reikiMasterCertificationRequirements.map((requirement) => (
              <li key={requirement}>{requirement}</li>
            ))}
          </ul>
          <p className="mt-4 text-[var(--color-muted)]">
            {reikiMasterLogSubmissionPolicy.review}
          </p>
          <p className="mt-4 text-[var(--color-muted)]">
            {reikiMasterLogSubmissionPolicy.paymentPlan}
          </p>
          <p className="mt-4 text-sm text-[var(--color-muted)]">
            The log format and submission instructions will be shared here
            when they are ready.
          </p>
        </div>
      </section>

      <section aria-labelledby="master-attendance-heading">
        <h2 id="master-attendance-heading" className="display-section-title">
          Live attendance and make-up sessions.
        </h2>
        <p className="mt-4 max-w-[45rem] text-[var(--color-muted)]">
          The following must be received live. Recordings cannot be used as a
          substitute for the Master Practitioner Placement or any of the four
          Ignitions.
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-[var(--color-muted)]">
          {reikiMasterRequiredLiveEvents.map((event) => <li key={event}>{event}</li>)}
        </ul>
        <ul className="mt-6 list-disc space-y-3 rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] py-6 pl-11 pr-6 text-[var(--color-muted)] sm:pl-12 sm:pr-8">
          {reikiMasterMakeupGuidance.map((guideline) => <li key={guideline}>{guideline}</li>)}
        </ul>
      </section>

      <section aria-labelledby="master-access-heading">
        <h2 id="master-access-heading" className="display-section-title">
          Recordings, resources and program support.
        </h2>
        <dl className="mt-6 grid gap-5 md:grid-cols-2">
          {reikiMasterAccessPolicies.map((policy) => (
            <div key={policy.title} className="rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6">
              <dt className="font-bold text-[var(--color-text)]">{policy.title}</dt>
              <dd className="mt-3 text-[var(--color-muted)]">{policy.description}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="master-course-outline-heading">
        <h2 id="master-course-outline-heading" className="display-section-title">
          Your 18-week course outline.
        </h2>
        <p className="mt-4 max-w-[45rem] text-[var(--color-muted)]">
          Explore the planned teachings, live sessions and practice assignments
          for each week. This is your course outline. Recordings, lesson
          materials and submission tools have not been released here yet.
        </p>
        <div className="mt-6 overflow-hidden rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)]">
          {reikiMasterCurriculum.map((week) => (
            <details
              key={week.number}
              className="group border-b border-[var(--color-line)] last:border-b-0"
            >
              <summary className="flex min-h-[80px] cursor-pointer list-none items-center gap-4 rounded-[20px] px-5 py-5 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[var(--color-text)] sm:px-8 [&::-webkit-details-marker]:hidden">
                <span className="w-12 shrink-0 text-sm font-bold text-[var(--color-muted)]">
                  Week {week.number}
                </span>
                <h3 className="display-card-title flex-1">{week.title}</h3>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-2xl leading-none text-[var(--color-text)] group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <div className="grid gap-6 px-5 pb-6 text-[var(--color-muted)] sm:px-8 sm:pb-8 lg:grid-cols-2">
                {week.independentExchange ? (
                  <p className="rounded-[18px] bg-[var(--color-bg)] p-4 lg:col-span-2">
                    This is an independent Reiki exchange week. There is no new
                    prerecorded material or scheduled live group class.
                  </p>
                ) : null}
                {week.prerecorded.length > 0 ? (
                  <div>
                    <h4 className="font-bold text-[var(--color-text)]">
                      Prerecorded education
                    </h4>
                    <ul className="mt-3 list-disc space-y-2 pl-5">
                      {week.prerecorded.map((lesson) => (
                        <li key={lesson}>{lesson}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {week.live.length > 0 ? (
                  <div>
                    <h4 className="font-bold text-[var(--color-text)]">
                      {week.liveTitle}
                    </h4>
                    <ul className="mt-3 list-disc space-y-2 pl-5">
                      {week.live.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {week.assignment.length > 0 ? (
                  <div className="rounded-[18px] bg-[var(--color-bg)] p-4 lg:col-span-2">
                    <h4 className="font-bold text-[var(--color-text)]">
                      {week.independentExchange
                        ? "Independent Reiki exchange"
                        : "Practice assignment"}
                    </h4>
                    <ul className="mt-3 list-disc space-y-2 pl-5">
                      {week.assignment.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {week.optionalPractice?.length ? (
                  <div className="rounded-[18px] bg-[var(--color-bg)] p-4 lg:col-span-2">
                    <h4 className="font-bold text-[var(--color-text)]">
                      Optional integration practice
                    </h4>
                    <ul className="mt-3 list-disc space-y-2 pl-5">
                      {week.optionalPractice.map((practice) => <li key={practice}>{practice}</li>)}
                    </ul>
                    <p className="mt-3 text-sm">
                      This optional practice is not a practice-log or certification requirement.
                    </p>
                  </div>
                ) : null}
              </div>
            </details>
          ))}
        </div>
        <p className="mt-4 max-w-[45rem] text-sm text-[var(--color-muted)]">
          The Master Practitioner Placement, Ignitions and any make-up sessions
          follow applicable Holy Fire® III teaching guidelines, including their
          required sequence and timing.
        </p>
      </section>

      <section aria-labelledby="master-bonus-library-heading">
        <h2 id="master-bonus-library-heading" className="display-section-title">
          Your bonus library outline.
        </h2>
        <p className="mt-4 max-w-[45rem] text-[var(--color-muted)]">
          These ten supplemental teachings support the core course. This is a
          preview of the topics in your private library. The teaching materials
          have not been released here yet.
        </p>
        <ol className="mt-6 grid list-inside list-decimal gap-5 md:grid-cols-2">
          {reikiMasterBonusLibrary.map((bonus) => (
            <li
              key={bonus.title}
              className="rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 text-[var(--color-muted)]"
            >
              <h3 className="inline text-base font-bold text-[var(--color-text)]">
                {bonus.title}
              </h3>
              <p className="mt-3">{bonus.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-[var(--color-muted)]">
        You can return to the{" "}
        <Link
          href="/reiki-master-program"
          className="font-bold underline decoration-[var(--color-line)] underline-offset-4"
        >
          program overview
        </Link>{" "}
        at any time.
      </p>
    </PageShell>
  );
}
