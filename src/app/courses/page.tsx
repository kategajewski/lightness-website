import styles from "@/app/marketing-redesign.module.css";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { createPageMetadata } from "@/lib/seo";
import { getReikiMasterEnrollmentWindow, reikiMasterProgram } from "@/lib/reiki-master-program";
import { site } from "@/lib/site";

export const metadata = createPageMetadata({
  title: "Reiki & Sound Healing Training with Kate Gajewski",
  description: "Explore the Reiki Rising Master Teacher Program, private Reiki education, practitioner coaching and sound training. Reiki I & II returns Fall 2027.",
  path: "/courses",
  image: "/homepage-images/ghl-reiki-rising.webp",
});

export const dynamic = "force-dynamic";

const reikiTrainingPaths = [
  {
    eyebrow: "Available Now · Private Reiki Training",
    title: "The Embodied Healer",
    description:
      "An ongoing Reiki Master mentorship for those who feel called to deeper personal healing, hands-on guidance and a more intimate path toward mastery and teaching.",
    details:
      "This personalized training is always onboarding and supports your growth as both a practitioner and a healer in your own life.",
    cta: "Explore Mentorship",
    href: site.links.mentorship,
  },
  {
    eyebrow: "Available Now · Reiki Coaching",
    title: "The Healer's Emergence",
    description:
      "A six-week or twelve-week private mentorship for trained Reiki practitioners who want to deepen what they know, trust their work and become more confident and visible.",
    details:
      "Receive personal Reiki guidance alongside practical support with offers, pricing, visibility and finding clients.",
    cta: "Explore Reiki Mentorship",
    href: site.links.reikiMentorship,
  },
] as const;

export default function CoursesPage() {
  const masterApplicationsClosed = getReikiMasterEnrollmentWindow() === "closed";
  return (
    <PageShell
      eyebrow="Courses, Training & Mentorship"
      title="Training and mentorship for meaningful, embodied practice."
      description="Explore Reiki education, practitioner mentorship and seasonal sound training. Each path offers grounded guidance for the place you are in now."
    >
      <section className={styles.photoBand}>
        <img
          src="/homepage-images/ghl-reiki-rising.webp"
          alt="Kate offering Reiki during a healing session"
          className={styles.landscapeImage}
        />
      </section>

      <section className={styles.centerReading}>
        <span className={styles.eyebrow}>
          Reiki Training and Mentorship
        </span>
        <h2 className="mx-auto max-w-[30ch] display-section-title">
          Learn Reiki or receive support as your practice continues to grow.
        </h2>
        <p className="mx-auto mt-5 max-w-[44rem] text-[1.03rem] leading-[1.75] text-[var(--color-muted)]">
          Explore the 2027 Reiki Rising Master Teacher Program alongside private Reiki education and coaching.
          Find the group journey or personal guidance that meets your next step.
        </p>
      </section>

      <section className={styles.pathGrid}>
        {reikiTrainingPaths.map((path) => (
          <article
            key={path.title}
            className={styles.pathCard}
          >
            <span className={styles.eyebrow}>
              {path.eyebrow}
            </span>
            <h2 className="display-section-title">
              {path.title}
            </h2>
            <p className="mt-4 text-[var(--color-muted)]">{path.description}</p>
            <p className="mt-4 text-[var(--color-muted)]">{path.details}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={path.href} className={`button-pill ${styles.compactButton}`}>
                {path.cta}
              </Link>
            </div>
          </article>
        ))}
      </section>

      <section aria-labelledby="master-program-heading" className={styles.interestPanel}>
        <p className={styles.eyebrow}>{masterApplicationsClosed ? "2027 Founding Cohort · Enrollment Closed" : "2027 Founding Cohort · Enrollment Details"}</p>
        <h2 id="master-program-heading" className="mt-4 display-section-title">Reiki Rising Master Teacher Program</h2>
        <p className="mt-4 max-w-[48rem] text-[var(--color-muted)]">An intimate 18-week Usui / Holy Fire® III Reiki Master Teacher Program for existing Reiki practitioners. Deepen your practice and prepare to teach through recorded education, 17 live gatherings, personal guidance and an independent Reiki exchange week.</p>
        <p className="mt-4 max-w-[48rem] text-[var(--color-muted)]">The first module opens January 28, 2027, with the first live gathering on February 3. The cohort is limited to {reikiMasterProgram.maximumStudents} students.</p>
        <p className="mt-4 max-w-[48rem] text-sm text-[var(--color-muted)]">{masterApplicationsClosed ? "Enrollment for this cohort has closed. Explore the program and contact Kate about future opportunities." : "Upload your Reiki II certificate and share your training details before continuing to tuition and payment. If you are unsure you qualify, contact Kate first. Uploading a certificate does not reserve a place."}</p>
        <Link href={site.links.reikiMasterProgram} className={`mt-6 button-pill ${styles.compactButton}`}>Explore Master Teacher Program</Link>
      </section>

      <section className={styles.interestPanel}>
        <p className={styles.eyebrow}>Returning Fall 2027</p>
        <h2 className="mt-4 display-card-title">Reiki Rising</h2>
        <p className="mt-4 max-w-[44rem] text-[var(--color-muted)]">Enrollment is closed for the current cohort. Our guided group Reiki journey returns next fall. Join the interest list to hear when enrollment opens.</p>
        <Link href={site.links.reikiTraining} className={`mt-6 button-pill ${styles.compactButton}`}>Explore Reiki Rising &amp; Join the Interest List</Link>
      </section>

      <section className={styles.contents}>
        <div className={styles.photoBand}>
          <img
            src="/homepage-images/rise-into-light-sound-bowl-cropped.jpeg"
            alt="Kate playing a crystal sound bowl outdoors"
            className={styles.landscapeImage}
          />
        </div>
        <div className={styles.centerReading}>
          <span className={styles.eyebrow}>
            In-Person Training • Enrollment Open
          </span>
          <h2 className="display-section-title">Sound Practitioner Training</h2>
          <p className="mt-5 text-[1.03rem] leading-[1.75] text-[var(--color-muted)]">
            An immersive training for those who want to facilitate restorative
            sound experiences with intention, presence and confidence. Learn
            through guided teaching, hands-on practice and embodied integration.
          </p>
          <div className={styles.trainingDetails}>
            <strong className="block text-[var(--color-text)]">
              Next training: January 29 through 31, 2027
            </strong>
            <p className="mt-2 text-[var(--color-muted)]">
              With Kate Gajewski and Raquel Vamos at Free Spirits Yoga in Rocky Point. $1,344 in full or $333 today followed by five monthly payments of $222.22.
            </p>
          </div>
          <div className="mt-7 flex justify-center">
            <Link href={site.links.soundTraining} className={`button-pill ${styles.compactButton}`}>
              Explore Training & Enroll
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.guidance}>
        <div>
          <span className={styles.eyebrow}>
            Looking for One Focused Conversation?
          </span>
          <h2 className="display-card-title">Personalized Guidance</h2>
          <p className="mt-4 max-w-[44rem] leading-[1.75] text-[var(--color-muted)]">
            If you want support around one specific Reiki or sound practice
            question without entering a longer container, book a one-on-one
            session for perspective, practical clarity or guidance.
          </p>
        </div>
        <Link
          href="https://calendly.com/thelightnessofbeing/mentorship"
          className={`button-pill ${styles.compactButton}`}
        >
          Book Personalized Guidance
        </Link>
      </section>
    </PageShell>
  );
}
