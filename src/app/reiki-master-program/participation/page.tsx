import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { ReikiMasterClassCalendar } from "@/components/reiki-master-class-calendar";
import { createPageMetadata } from "@/lib/seo";
import { reikiMasterBridgePolicy, reikiMasterCertificationScope, reikiMasterMilestones, reikiMasterProgram } from "@/lib/reiki-master-program";
import {
  reikiMasterAccessPolicies,
  reikiMasterCertificationRequirements,
  reikiMasterLogSubmissionPolicy,
  reikiMasterMakeupGuidance,
  reikiMasterPracticeGuidelines,
  reikiMasterPracticeRequirements,
  reikiMasterRequiredLiveEvents,
} from "@/lib/reiki-master-practice";

export const metadata = {
  ...createPageMetadata({
    title: "Reiki Rising Master Teacher | Participation and Access",
    description: "Schedule, attendance, make-up sessions, certification practice logs and course access for the Reiki Rising Master Teacher Program.",
    path: "/reiki-master-program/participation",
  }),
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

const sectionClass = "rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10";
const listClass = "mt-5 list-disc space-y-3 pl-5 leading-relaxed text-[var(--color-muted)]";

export default function ReikiMasterParticipationPage() {
  return (
    <PageShell eyebrow="Reiki Rising Master Teacher Program" title="Participation and course access." description="The practical details to help you understand the commitment, prepare for the training and know what support is included.">
      <p className="rounded-[18px] border border-[var(--color-line)] bg-[var(--color-rose-soft)] p-5 text-sm leading-relaxed">
        Begin by uploading your Reiki II certificate and answering the training questions. Then review the complete tuition options and enrollment agreement before paying. Six months of Reiki II practice by January 28, 2027 is required, with a practice-period exception for Kate’s Reiki Rising students matched to their existing record. All students must still upload their certificates, including Reiki Rising students. If you do not have a certificate or are unsure you qualify, contact Kate before paying. Optional Bridge Training has its own separate arrangements and agreement.
      </p>

      <section className={sectionClass} aria-labelledby="program-dates-title">
        <h2 id="program-dates-title" className="display-section-title">Your dates at a glance.</h2>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">The founding cohort has a maximum of {reikiMasterProgram.maximumStudents} students. Prerecorded teachings are released on Thursdays and live gatherings take place on Wednesdays at approximately 7–8 PM ET. The final live gathering and graduation circle is June 2, 2027.</p>
        <dl className="mt-6 divide-y divide-[var(--color-line)]">
          {reikiMasterMilestones.map((milestone) => (
            <div key={milestone.title} className="grid gap-2 py-4 sm:grid-cols-2 sm:gap-6">
              <dt className="font-bold">{milestone.title}</dt>
              <dd className="leading-relaxed text-[var(--color-muted)]">{milestone.detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <ReikiMasterClassCalendar />

      <section className={sectionClass} aria-labelledby="bridge-details-title">
        <h2 id="bridge-details-title" className="display-section-title">Optional Holy Fire® III Bridge Training.</h2>
        <ul className={listClass}>{reikiMasterBridgePolicy.map((item) => <li key={item}>{item}</li>)}</ul>
        <p className="mt-5 leading-relaxed text-[var(--color-muted)]">Founding cohort bridge tuition is $111 for the live group training, $111 for recorded educational training with approved Placement arrangements or $222 for private training by appointment. These are separate, optional purchases for students who would like the additional Holy Fire® III preparation. The alternative Placement delivery method remains pending confirmation.</p>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">For students choosing the Bridge, the January 19, 5 PM ET deadline applies to live registration. Recorded education is available January 20, with Bridge preparation and Placements completed by January 25. Kate will confirm appropriate Placement arrangements before a Bridge purchase if you cannot attend the group training. Declining the Bridge does not affect Master Program enrollment or certification.</p>
      </section>

      <section className={sectionClass} aria-labelledby="live-attendance-title">
        <h2 id="live-attendance-title" className="display-section-title">Live attendance and missed sessions.</h2>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">Students are encouraged to attend all live gatherings. If you miss an educational session, watch the eligible recording and complete its corresponding assignments. Missed partner practice may be completed independently with another student. Questions can be shared in the Telegram community throughout the active program.</p>
        <h3 className="display-card-title mt-7">These must be received live.</h3>
        <ul className={listClass}>{reikiMasterRequiredLiveEvents.map((event) => <li key={event}>{event}</li>)}</ul>
        <p className="mt-5 font-bold leading-relaxed">Recordings cannot substitute for the Master Practitioner Placement or any of the four Ignitions.</p>
      </section>

      <section className={sectionClass} aria-labelledby="makeup-details-title">
        <h2 id="makeup-details-title" className="display-section-title">Make-up support.</h2>
        <ul className={listClass}>{reikiMasterMakeupGuidance.slice(1).map((item) => <li key={item}>{item}</li>)}</ul>
      </section>

      <section className={sectionClass} aria-labelledby="personal-session-window-title">
        <h2 id="personal-session-window-title" className="display-section-title">Your Personal Integration Session.</h2>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">Every student receives one private 45-minute Reiki or coaching session with Kate during weeks 12–20, including time after the program concludes. Booking instructions will be shared in the private student portal. This window applies to the included Personal Integration Session; the additional founding enrollment bonus is a separate session.</p>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">The complete cancellation, missed-payment and private-session policies will be provided with your enrollment agreement before payment.</p>
      </section>

      <section className={sectionClass} aria-labelledby="practice-requirements-title">
        <h2 id="practice-requirements-title" className="display-section-title">Your practice-log commitment.</h2>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">Complete and document each category below. These requirements describe the practical commitment for certification; your detailed weekly teaching plan is held in the private student portal.</p>
        <dl className="mt-6 divide-y divide-[var(--color-line)]">
          {reikiMasterPracticeRequirements.map((requirement) => (
            <div key={requirement.key} className="py-4">
              <dt className="font-bold">{requirement.count} {requirement.label}{requirement.minimumMinutes ? `, at least ${requirement.minimumMinutes} minutes each` : ""}</dt>
              <dd className="mt-2 leading-relaxed text-[var(--color-muted)]">{requirement.description}</dd>
            </div>
          ))}
        </dl>
        <ul className={listClass}>{reikiMasterPracticeGuidelines.map((item) => <li key={item}>{item}</li>)}</ul>
        <p className="mt-5 leading-relaxed text-[var(--color-muted)]">{reikiMasterLogSubmissionPolicy.description}</p>
      </section>

      <section className={sectionClass} aria-labelledby="certification-title">
        <h2 id="certification-title" className="display-section-title">Certification follows completion and review.</h2>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">{reikiMasterCertificationScope}</p>
        <ul className={listClass}>{reikiMasterCertificationRequirements.map((item) => <li key={item}>{item}</li>)}</ul>
        <p className="mt-5 leading-relaxed text-[var(--color-muted)]">{reikiMasterLogSubmissionPolicy.review}</p>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">{reikiMasterLogSubmissionPolicy.paymentPlan}</p>
      </section>

      <section className={sectionClass} aria-labelledby="access-details-title">
        <h2 id="access-details-title" className="display-section-title">Recordings, resources and program support.</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {reikiMasterAccessPolicies.map((policy) => (
            <article key={policy.title}>
              <h3 className="text-base font-bold">{policy.title}</h3>
              <p className="mt-3 leading-relaxed text-[var(--color-muted)]">{policy.description}</p>
            </article>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href="/reiki-master-program" className="button-pill">Back to the Program</Link>
        <Link href="/reiki-master-program/questions" className="button-pill button-pill-secondary">Ask Kate a Question</Link>
      </div>
    </PageShell>
  );
}
