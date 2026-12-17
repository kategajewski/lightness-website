import Image from "next/image";
import Link from "next/link";
import { FlowerOfLife } from "@/components/brand-motif";
import { createPageMetadata } from "@/lib/seo";
import { formatReikiMasterMoney, getReikiMasterEnrollmentWindow, reikiMasterProgram, reikiMasterTuition, splitReikiMasterTuition } from "@/lib/reiki-master-program";
import { isReikiMasterSelfServiceConfigured } from "@/lib/reiki-master-self-service-server";
import { isReikiMasterPaymentCareApproved } from "@/lib/reiki-master-payment-care";
import styles from "./page.module.css";

export const metadata = {
  ...createPageMetadata({
    title: "Reiki Rising | Usui / Holy Fire III Reiki Master Teacher Program",
    description:
      "An intimate 18-week Usui / Holy Fire III Reiki Master Teacher Program with Kate Gajewski. Explore Founding Cohort Tuition, experiential learning and personalized guidance.",
    path: "/reiki-master-program",
    image: "/homepage-images/reiki-rising-kate-hands-raised-soft.png",
  }),
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export const dynamic = "force-dynamic";

const inquiryHref = "/reiki-master-program/inquire";

const inclusions = [
  ["18 weeks", "A steady rhythm of learning, practice and integration in a cohort of up to 12 students"],
  ["17 live sessions", "One hour together each session, with space for guidance and questions"],
  ["Independent exchange", "One dedicated week to share Reiki and reflect on your practice"],
  ["Personal support", "A private 45-minute Reiki or coaching session with Kate"],
  ["Telegram community", "Support throughout the 18-week program"],
  ["Beyond the live calls", "Prerecorded teachings, two business weeks and a bonus library"],
] as const;

const curriculumThemes = [
  {
    title: "Deepen your Master practice",
    description: "Explore Usui / Holy Fire® III Master teachings, symbols and advanced Reiki practices as you develop a more grounded relationship with the work.",
  },
  {
    title: "Experience and integrate",
    description: "Receive four Holy Fire Ignitions, six Holy Fire Experiences and a Master Practitioner Placement, with guided reflection and time for personal practice.",
  },
  {
    title: "Practice with confidence",
    description: "Bring the teachings into experience through supported partner practice, personal feedback and a dedicated independent Reiki exchange week.",
  },
  {
    title: "Grow into teaching",
    description: "Prepare to share Reiki with students of your own. Explore how to create a supportive learning environment, guide a class and develop your voice as a teacher.",
  },
  {
    title: "Create a thoughtful Reiki business",
    description: "Two dedicated business weeks offer guidance around your services, pricing, client experience and authentic ways to share your practice and teaching.",
  },
  {
    title: "Care for the practitioner",
    description: "Strengthen your discernment, boundaries and self-care while exploring consent, professional responsibility and ways to support your own continued growth.",
  },
] as const;

const tuition = [
  { key: "early_bird", label: "Early bird paid in full", amount: "$1,997", detail: "Founding Cohort Tuition. Early bird enrollment closes January 10, 2027, at 11:59 PM ET." },
  { key: "regular", label: "Regular paid in full", amount: "$2,197", detail: "Founding Cohort Tuition beginning January 11. Master enrollment closes January 27, 2027, at 11:59 PM ET." },
  { key: "plans", label: "Monthly payment options", amount: "4, 6 or 8", detail: "Choose a monthly tuition schedule. Every payment option includes the full program experience." },
] as const;

const faqs = [
  ["Who is this program for?", "Reiki Rising welcomes Reiki Level II practitioners from all Reiki lineages who feel called to the Master Teacher path. Upload your certificate and share your training details before continuing to tuition and payment. Six months of Reiki II practice by January 28, 2027 is required, with a practice-period exception for Kate’s Reiki Rising students matched to their existing student record. Reiki Rising students must still upload their certificates. Bridge Training is an optional opportunity to become familiar with Holy Fire III before Master training, not a prerequisite for enrollment or certification."],
  ["When does the cohort begin?", <>The first prerecorded module opens Thursday, January 28, 2027. Our first live class is Wednesday, February 3, from 7–8 PM Eastern Time. <Link href="/reiki-master-program/participation#master-class-calendar-title" className={styles.textLink}>See the complete class calendar.</Link></>],
  ["How large is the cohort and when does enrollment close?", "The founding cohort has a maximum of 12 students. Early bird enrollment closes January 10, 2027, at 11:59 PM ET and regular tuition begins January 11. Enrollment closes January 27, 2027, at 11:59 PM ET or when all 12 places are filled, whichever comes first."],
  ["How do the 18 weeks work?", "The program combines weekly prerecorded teachings, 17 one-hour live group sessions and one independent Reiki exchange week. You will have time to practice between calls, ask questions in the Telegram community and receive personal guidance. Enrolled students receive the full weekly learning plan inside their private portal."],
  ["Is Holy Fire III Bridge Training required?", "No. The Bridge is optional and is not a prerequisite for Master Program enrollment or certification. If you are a Reiki Level II practitioner trained in another lineage, you may choose it for an introduction to the Holy Fire III approach and its Level I & II Placements before Master training. If you have already received those Placements, additional Bridge Training is not needed. Founding cohort Bridge tuition is $111 for the live group option or recorded education with approved Placement arrangements, or $222 privately. If you choose the Bridge, its preparation and Placements are completed by January 25. Alternative Placement delivery remains pending teaching-guideline confirmation."],
  ["Which sessions must I receive live?", "You must receive the Master Practitioner Placement and all four Holy Fire Ignitions live. Recordings cannot replace these requirements. For missed educational sessions, watch the eligible recording and complete the corresponding assignments. Missed partner practice can be completed independently with another student."],
  ["What if I miss a Placement or Ignition?", "One additional group make-up date is included for each Placement or Ignition. It will reflect Kate's availability and the availability of the majority of students who need that session. Individual scheduling preferences cannot be guaranteed. Private 45-minute make-ups may be requested at $75 per Placement or Ignition, separately from your included Personal Integration Session. All make-up procedures must follow the applicable teaching guidelines."],
  ["When will I receive my certificate?", "Your certificate is a private Reiki lineage certification. Certification follows completion of the required education and training, live receipt of the Master Practitioner Placement and all four Ignitions, and Kate's manual approval of your completed practice logs. You have up to six months after the program concludes to submit your logs, with extensions at Kate's discretion. An outstanding balance under an agreed tuition plan does not prevent certification."],
  ["How long will I have access to the recordings?", "The prerecorded curriculum and bonus library include lifetime access for as long as the program and learning platform remain available. Eligible live recordings remain available throughout the program and for 12 months after the final scheduled live gathering. Private breakout conversations are not recorded and sensitive or experiential portions may be excluded. Telegram guidance runs for the 18-week program; extended payments do not extend or reduce educational access."],
  ["When can I use my private session?", "Each student receives one private 45-minute session for Reiki or coaching, available during weeks 12–20, including time after the program concludes. Booking instructions will be shared in your student portal."],
] as const;

export default function ReikiMasterMentorshipPage() {
  const enrollmentWindow = getReikiMasterEnrollmentWindow();
  const earlyBird = enrollmentWindow === "early_bird";
  const enrollmentClosed = enrollmentWindow === "closed";
  const enrollmentReady = !enrollmentClosed && isReikiMasterSelfServiceConfigured();
  const installmentsAvailable = isReikiMasterPaymentCareApproved();
  const applicationHref = enrollmentReady ? inquiryHref : "/reiki-master-program/questions";
  const applicationLabel = enrollmentReady ? "Begin Enrollment" : enrollmentClosed ? "Contact Kate" : "Ask Kate About Enrollment";
  const enrollmentGuidance = enrollmentClosed
    ? "Enrollment for this cohort has closed. Contact Kate with questions about future opportunities."
    : enrollmentReady
      ? `Upload your Reiki II certificate and answer a few training questions, then review tuition and the enrollment agreement before paying. This program has a maximum of ${reikiMasterProgram.maximumStudents} students, with enrollment closing ${reikiMasterProgram.enrollmentDeadlineLabel} or when all places are filled.`
      : "Enrollment is not open at the moment. You are welcome to ask Kate about the program and your next steps.";
  const displayedFaqs = [...faqs, ["Can I enroll or choose a payment plan now?", `${enrollmentReady ? "Yes. Begin with your Reiki II certificate and a few training details, then review tuition and the complete agreement before secure payment." : enrollmentClosed ? "Enrollment for this cohort has closed. Contact Kate about future programs." : "Enrollment is not open at the moment. Contact Kate with questions about the program."} ${installmentsAvailable ? "You can choose paid-in-full tuition or 4, 6 or 8 monthly payments when enrollment is open. Payment plans are installments toward the full tuition commitment, rather than cancel-anytime memberships. Scheduled payments may continue after the program ends and do not extend Telegram guidance or private coaching." : "Monthly payment plans are not currently available."} If you do not have a certificate or are unsure you qualify, contact Kate before paying.`] as const];
  return (
    <main id="master-content" className={styles.page}>
      <a className={styles.skipLink} href="#program-invitation">Skip to the program</a>
      <div className={styles.reviewBanner}>
        <strong>Founding Cohort · 2027</strong>
        <span>{enrollmentReady ? "Upload your Reiki II certificate, share your training details and continue to tuition and the enrollment agreement." : enrollmentGuidance}</span>
      </div>

      <section id="program-invitation" className={styles.hero} aria-labelledby="master-title">
        <FlowerOfLife className={styles.heroMotif} />
        <div>
          <p className={styles.eyebrow}>Live online · 18 weeks with Kate Gajewski</p>
          <h1 id="master-title" className={styles.title}>Reiki Rising</h1>
          <p className={styles.subtitle}>Usui / Holy Fire® III<br />Reiki Master Teacher Program</p>
          <p className={styles.invitation}>Your next evolution as a practitioner and teacher.</p>
          <p className={styles.body}>An intimate 18-week online certification program with personalized guidance, experiential learning, spiritual development and professional preparation.</p>
          <div className={styles.actions}>
            <Link href={applicationHref} className="button-pill">{applicationLabel}</Link>
            <a href="#journey" className={styles.textLink}>Explore the journey <span aria-hidden="true">↓</span></a>
          </div>
          <p className={styles.small}>First module: January 28, 2027 · Thursday releases<br />Live gatherings: Wednesdays, 7–8 PM ET · February 3–June 2</p>
        </div>
        <figure className={styles.heroImage}>
          <Image src="/homepage-images/reiki-rising-kate-hands-raised-soft.png" alt="Kate Gajewski with her eyes closed and hands raised in Reiki practice" fill priority sizes="(max-width: 800px) 90vw, 470px" className={styles.photo} />
          <figcaption className={styles.imageCaption}>Learn. Practice. Embody. Share.</figcaption>
        </figure>
      </section>

      <section className={styles.invitationSection} aria-labelledby="invitation-title">
        <p className={styles.eyebrow}>An invitation to deepen</p>
        <h2 id="invitation-title" className="display-section-title">Give yourself time to become<br className={styles.desktopBreak} /> the Reiki Master Teacher you are meant to be.</h2>
        <p>There is a difference between learning something and finding your own relationship with it. Reiki Rising creates space for both. You can practice, notice what comes up and return with questions throughout the program.</p>
        <p>You may be drawn to deepening your own practice, sharing Reiki more confidently or beginning to teach. This journey is designed to support that growth with care and intention.</p>
      </section>

      <section className={styles.section} aria-labelledby="included-title">
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>The Reiki Rising experience</p>
          <h2 id="included-title" className="display-section-title">Education with room for embodiment.</h2>
        </div>
        <dl className={styles.inclusions}>
          {inclusions.map(([title, detail]) => (
            <div key={title}>
              <dt className="display-card-title">{title}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="journey" className={styles.journey} aria-labelledby="journey-title">
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>The journey</p>
          <h2 id="journey-title" className="display-section-title">A deeper practice.<br />A more grounded way to teach.</h2>
          <p>Over 18 weeks, you will explore six connected areas of practice, personal growth and teaching. Each is supported by recorded education, live guidance and time to integrate.</p>
        </div>
        <div className={styles.curriculumOverview}>
          {curriculumThemes.map((theme) => (
            <article key={theme.title}>
              <h3 className="display-card-title">{theme.title}</h3>
              <p>{theme.description}</p>
            </article>
          ))}
        </div>
        <p className={styles.curriculumNote}>Your private student portal holds the full weekly curriculum, practice guidance and course resources so you can follow the journey one step at a time.</p>
      </section>

      <section className={styles.section} aria-labelledby="bonus-title">
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>Your bonus library</p>
          <h2 id="bonus-title" className="display-section-title">Support to return to along the way.</h2>
          <p>Your program also includes a library of ten supplemental recorded teachings. Explore practitioner care, ethical practice, working online and finding your voice as a healer alongside the core curriculum.</p>
        </div>
      </section>

      <section className={styles.personalSession} aria-labelledby="personal-title">
        <div>
          <p className={styles.eyebrow}>Your personal integration session</p>
          <h2 id="personal-title" className="display-section-title">A little space<br />that is entirely yours.</h2>
        </div>
        <div>
          <p>Alongside the group journey, you receive one private 45-minute session with Kate. Choose Reiki or coaching around the part of your practice, teaching or personal integration where you would most appreciate support.</p>
          <p>Bring your questions. Receive guidance. Let the session meet you where you are.</p>
          <p className={styles.small}>{reikiMasterProgram.includedPersonalSessionWindow}. Booking instructions will be shared in your student portal.</p>
        </div>
      </section>

      <section className={styles.mentor} aria-labelledby="mentor-title">
        <div className={styles.mentorImage}>
          <Image src="/homepage-images/about-roses-kate-flipped.jpeg" alt="Kate Gajewski surrounded by roses" fill sizes="(max-width: 800px) 90vw, 400px" className={styles.photo} />
        </div>
        <div>
          <p className={styles.eyebrow}>Meet your mentor</p>
          <h2 id="mentor-title" className="display-section-title">Hi, I’m Kate.</h2>
          <p>I bring nearly a decade of professional Reiki practice, a background in psychology, a master&apos;s degree in education and extensive experience teaching and practicing complementary healing modalities.</p>
          <p>My intention is to help you develop a relationship with this work that feels grounded in your own experience, so you can share it with care.</p>
          <Link href="/about" className={styles.textLink}>More about Kate <span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section id="investment" className={styles.section} aria-labelledby="investment-title">
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>Founding Cohort Tuition · 2027</p>
          <h2 id="investment-title" className="display-section-title">An investment in your next chapter.</h2>
          <p>These rates are exclusive to the inaugural cohort of the 18-week Reiki Rising Master Teacher Program. Every tuition option includes the complete program experience.</p>
        </div>
        <p className={styles.priceNotice}>{enrollmentClosed ? "Enrollment is closed." : earlyBird ? "Early bird Founding Cohort Tuition through January 10, 2027, at 11:59 PM ET." : "Regular Founding Cohort Tuition is now in effect."} {!enrollmentClosed && !enrollmentReady && "Enrollment is not open at the moment."}</p>
        <div className={styles.tuition}>
          {tuition.filter((option) => (option.key !== "early_bird" || earlyBird) && (option.key !== "plans" || installmentsAvailable)).map((option) => (
            <article key={option.label}>
              <h3>{option.label}</h3>
              <p className={styles.price}>{option.amount}</p>
              <p>{option.detail}</p>
            </article>
          ))}
        </div>
        {installmentsAvailable && <details className={styles.paymentDetails}>
          <summary>Explore Founding Cohort payment options</summary>
          <div className={styles.paymentTableWrap}>
            <table>
              <caption>Monthly tuition installments available with enrollment.</caption>
              <thead><tr><th scope="col">Payments</th>{earlyBird && <th scope="col">Early bird</th>}<th scope="col">Regular</th></tr></thead>
              <tbody>{reikiMasterTuition.installmentCounts.map((count) => (
                <tr key={count}><th scope="row">{count} monthly</th>{earlyBird && <td>{formatReikiMasterMoney(splitReikiMasterTuition(reikiMasterTuition.earlyBirdInstallmentTotalCents, count)[0])}</td>}<td>{formatReikiMasterMoney(splitReikiMasterTuition(reikiMasterTuition.regularInstallmentTotalCents, count)[0])}</td></tr>
              ))}<tr><th scope="row">Total tuition</th>{earlyBird && <td>{formatReikiMasterMoney(reikiMasterTuition.earlyBirdInstallmentTotalCents)}</td>}<td>{formatReikiMasterMoney(reikiMasterTuition.regularInstallmentTotalCents)}</td></tr></tbody>
            </table>
          </div>
          <p>Final installments are adjusted by a few cents where needed to match the exact total. Scheduled payments may continue after the program concludes. Review your selected schedule and the complete enrollment agreement before paying.</p>
        </details>}
        <p className={styles.small}>{enrollmentReady ? "Start with your certificate and training details. You will review your full tuition and all enrollment terms before continuing to secure payment." : enrollmentClosed ? "Contact Kate with questions about a future cohort. No new enrollment payment is available for this cohort." : "No enrollment payment is available while enrollment is closed. Kate can help with questions about the program."}</p>
        <div className={styles.actions}>
          <Link href={applicationHref} className="button-pill">{applicationLabel}</Link>
        </div>
      </section>

      <section className={styles.foundingBonus} aria-labelledby="founding-bonus-title">
        <p className={styles.eyebrow}>Exclusive Founding Cohort enrollment bonus</p>
        <h2 id="founding-bonus-title" className="display-section-title">A little extra support for the first three.</h2>
        <p>The first {reikiMasterProgram.foundingBonusEnrollmentLimit} eligible students to enroll receive one complimentary bonus, regardless of their tuition payment option.</p>
        <div>
          <article><h3 className="display-card-title">Interested in the optional Bridge?</h3><p>If you have not received qualifying Holy Fire® III Level I &amp; II Placements, your eligible founding bonus offers complimentary group Bridge Training at the $111 Founding Cohort rate. Taking it is your choice. The bonus applies to the group option, rather than private Bridge Training.</p></article>
          <article><h3 className="display-card-title">Already have qualifying Placements?</h3><p>Receive an additional private 30-minute Reiki or coaching session with Kate.</p></article>
        </div>
        <p className={styles.small}>This is one bonus per eligible enrollment across the first three students in total. It is separate from the included 45-minute Personal Integration Session. An application does not reserve a place or secure this bonus.</p>
      </section>

      <section className={styles.foundingBonus} aria-labelledby="optional-bridge-title">
        <p className={styles.eyebrow}>Optional preparation</p>
        <h2 id="optional-bridge-title" className="display-section-title">A bridge into Holy Fire® III, if you would like one.</h2>
        <p>Already a Reiki Level II practitioner in another lineage? The Bridge introduces you to Holy Fire® III and includes its Level I &amp; II Placements, the form of attunement used in this system. You may choose it for time to become familiar with this approach and experience those Placements before Master training begins.</p>
        <p><strong>Bridge Training is completely optional. It is not required for Master Program enrollment or certification.</strong> Qualified Reiki Level II practitioners from all Reiki lineages are welcome to apply.</p>
        <p className={styles.small}>Optional live group: January 19, 2027, 7–9 PM ET · $111. Private by appointment: $222. Recorded education: $111 with approved Placement arrangements. Bridge purchases are separate from Master tuition. If you choose the Bridge, complete its preparation and Placements by January 25.</p>
        <Link href="/reiki-master-program/participation#bridge-details-title" className={styles.textLink}>Read the optional Bridge details</Link>
      </section>

      <section className={styles.faqs} aria-labelledby="faq-title">
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>A few things you may be wondering</p>
          <h2 id="faq-title" className="display-section-title">Questions, with space for yours.</h2>
        </div>
        {displayedFaqs.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}<span aria-hidden="true">+</span></summary>
            <p>{answer}</p>
          </details>
        ))}
        <Link href="/reiki-master-program/participation" className={`${styles.textLink} mt-5`}>Read the full dates, attendance, practice-log and access details</Link>
      </section>

      <section id="enrollment" className={styles.enrollment} aria-labelledby="enrollment-title">
        <p className={styles.eyebrow}>Your next chapter</p>
        <h2 id="enrollment-title" className="display-section-title">Feeling the call to go deeper?</h2>
        <p>{enrollmentGuidance}</p>
        <Link href={applicationHref} className="button-pill">{applicationLabel}</Link>
        <p className={styles.small}><Link href="/reiki-master-program/questions" className={styles.textLink}>Not sure you qualify? Message Kate and choose an email or phone reply.</Link></p>
        <p className={styles.small}>Uploading a certificate does not reserve a place. Enrollment and any founding bonus are confirmed after the required details and successful payment are recorded.</p>
        <Link href="/account" className={styles.textLink}>Already a student? Open your portal</Link>
      </section>
    </main>
  );
}
