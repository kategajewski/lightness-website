import styles from "@/app/marketing-redesign.module.css";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { createPageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = createPageMetadata({
  title: "Reiki & Sound Healing Training with Kate Gajewski",
  description: "Explore The Embodied Healer, private Reiki coaching and sound practitioner training. Reiki Rising returns Fall 2027.",
  path: "/courses",
  image: "/homepage-images/ghl-reiki-rising.webp",
});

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
          The Embodied Healer and private Reiki coaching are available now.
          Explore a private certification path or mentorship for trained Reiki practitioners.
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
