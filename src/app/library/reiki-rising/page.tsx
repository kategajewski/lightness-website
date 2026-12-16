import Image from "next/image";
import Link from "next/link";
import styles from "@/components/portal-redesign.module.css";
import { redirect } from "next/navigation";
import { hasActiveAccess, getCurrentUserWithAccess } from "@/lib/member-access";

const courseWeeks = [
  {
    title: "Week 1 · April 1, 2026",
    focus: "What Is Reiki? The Science Behind Reiki and Its History",
    summary:
      "Begin with the foundations of Reiki, including what Reiki is, how it is understood, and the history that supports this practice.",
    href: "https://drive.google.com/file/d/1BUnwcKm6O8Q7KeGrLlaYTF6vGNys5znf/view?usp=sharing",
  },
  {
    title: "Week 2 · April 8, 2026",
    focus: "Energy Anatomy: The Chakras, Meridians, and Aura",
    summary:
      "Explore the energetic body more deeply through the chakras, meridians, and aura, and begin building a stronger relationship with subtle energy.",
    href: "https://drive.google.com/file/d/1_UxHS3sKQjcUnIIlnP7XN1pYSuB4d66L/view?usp=sharing",
  },
  {
    title: "Week 3 · April 15, 2026",
    focus: "Grounding, Shielding, and the Ocean of Holy Love Experience",
    summary:
      "Strengthen your energetic foundation through grounding and shielding practices, and receive the Ocean of Holy Love Experience as part of your healing journey.",
    href: "https://drive.google.com/file/d/1rSRx5NbmW_Tdvo7x6cKURcIBSZATHUaR/view?usp=sharing",
  },
  {
    title: "Week 4 · April 22, 2026",
    focus: "The Three Pillars of Reiki, Self-Reiki, and Level 1 Placement",
    summary:
      "Learn the Three Pillars of Reiki, deepen into self-Reiki practice, and receive your Level 1 placement as you begin embodying the work more fully.",
    href: "https://drive.google.com/file/d/1sVSugV8LEGj3yWely8NP1KW-FEgOHT7m/view?usp=sharing",
  },
  {
    title: "Week 5 · April 29, 2026",
    focus: "How to Share Reiki with Others & Self-Reiki Practice",
    summary:
      "Continue building confidence with self-Reiki while learning how to share Reiki with others in a grounded and respectful way.",
    href: "https://drive.google.com/file/d/16xmSRPgAoQuxEnNCKB7qgJxn5cyCv_dE/view?usp=sharing",
  },
  {
    title: "Week 6 · May 6, 2026",
    focus: "Stepping Into Level 2: Chokurei & The Holy Love I Experience",
    summary:
      "Begin Level 2 with the Chokurei power symbol, practical ways to use it for Reiki, protection, clearing, and blessing, and receive the Holy Love I experience.",
    href: "https://drive.google.com/file/d/1FhP0zepY5MbVAlGz5G4o9VyOah4vtCQ-/view?usp=sharing",
  },
  {
    title: "Week 7 · May 13, 2026",
    focus: "Reiki Level 2 Placement and the Sei He Ki",
    summary:
      "Receive the Reiki Level 2 placement and deepen into the Sei He Ki symbol, including its role in emotional healing, harmony, and energetic support.",
    href: "https://drive.google.com/file/d/1W_gWo2Fn6tg2llaEh62OtBTHAgGZHBiU/view?usp=sharing",
  },
  {
    title: "Week 8 · May 20, 2026",
    focus: "The Hon Sha Ze Sho Nen, Healing the Past, Present & Future",
    summary:
      "Deepen into the distance healing symbol and explore Reiki support across the past, present, and future.",
    href: "https://drive.google.com/file/d/1CVqEUjbVY5uapzm3eAqFDKm0igESFTRS/view?usp=drive_web",
  },
  {
    title: "Week 9 · May 27, 2026",
    focus: "Grounding Meditation and Break Out Rooms for Practice",
    summary:
      "Settle into grounding and shielding meditation, then review the group practice experience from the breakout rooms.",
    href: "https://drive.google.com/file/d/1XNDhPzVKJDpEdJjCYCwgI4ncSi0R6GkL/view?usp=drive_web",
  },
  {
    title: "Week 10 · June 3, 2026",
    focus: "Koki-Ho Gyoshi-Ho & Where To Go From Here? Final Class",
    summary:
      "Close the Reiki Rising journey with Koki-Ho, Gyoshi-Ho, final class guidance, and support for where to go from here.",
    href: "https://drive.google.com/file/d/1SdyWu61zo7I61Y8lBS2rItQ5B2Z8hDRM/view?usp=drive_web",
  },
] as const;

const downloads = [
  {
    title: "Holy Fire III Reiki Level 1 Manual",
    href: "/reiki-rising/reiki-rising-level-one-outline-fall-2026.pdf",
  },
  {
    title: "Holy Fire III Reiki Level 2 Manual",
    href: "/reiki-rising/ReikiLevel2TrainingLuxuryPrintable.pdf",
  },
] as const;

export default async function ReikiRisingLibraryPage() {
  const { user, accessRows } = await getCurrentUserWithAccess();

  if (!user) {
    redirect("/login?error=Please%20sign%20in%20to%20open%20your%20course.");
  }

  if (!hasActiveAccess(accessRows, "reiki-rising")) {
    redirect("/account");
  }

  return (
    <main className={styles.library}>
      <div className={styles.libraryBackdrop} />

      <section className={styles.libraryHero}>
        <div>
          <span className={styles.eyebrow}>
            Reiki Rising Spring 2026
          </span>
          <h1 className="display-page-title">
            Welcome to your Reiki Rising course space.
          </h1>
          <p className="mt-5 max-w-[38rem] text-[1.03rem] text-[var(--color-muted)]">
            This portal is a space to hold your class replays, PDFs, course materials, and future lesson content in one calm, organized place.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/account"
              className="button-pill"
            >
              Back to Student Portal
            </Link>
            <Link
              href="/contact"
              className="button-pill"
            >
              Ask a Question
            </Link>
          </div>
        </div>

        <div className={styles.archPhotoFrame}>
          <div className={styles.archPhotoInner}>
            <Image
              src="/homepage-images/reiki-rising-portal-sunsethandsup.jpeg"
              alt="Kate in a reflective sunset moment with her hands lifted."
              width={1200}
              height={1500}
              className={styles.archPhoto}
            />
          </div>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-4 pb-16 sm:px-6">
        <div className={styles.panel}>
          <span className={styles.eyebrow}>
            Course Journey
          </span>
          <h2 className="display-section-title">
            Move through each week in order, and return to the replay whenever you need it.
          </h2>
          <div className="grid gap-5 lg:grid-cols-2">
            {courseWeeks.map((week, index) => (
              <article
                key={week.title}
                className={styles.moduleCard}
              >
                <div className={styles.moduleNumber}>
                  {index + 1}
                </div>
                <span className={styles.moduleDate}>
                  {week.title}
                </span>
                <h2 className="mt-3 display-card-title">
                  {week.focus}
                </h2>
                <p className="mt-3 text-[var(--color-muted)]">
                  {week.summary}
                </p>
                <div className="mt-5">
                  {"href" in week ? (
                    <Link
                      href={week.href}
                      target="_blank"
                      rel="noreferrer"
                      className="button-pill"
                    >
                      Watch Class Replay
                    </Link>
                  ) : (
                    <span className={styles.statusBadge}>
                      Replay link coming soon
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr]">
          <aside className={styles.panel}>
            <span className={styles.eyebrow}>
              Student Portal
            </span>
            <strong className="block text-[1.08rem]">
              Signed in as {user.email}
            </strong>
            <p className="mt-3 text-[var(--color-muted)]">
              This space is protected for students with active Reiki Rising access.
            </p>
          </aside>
        </div>

        <section className={styles.panel}>
          <span className={styles.eyebrow}>
            Downloads
          </span>
          <h2 className="display-section-title">
            Keep your manuals and class materials close by.
          </h2>
          <p className="mt-4 max-w-[38rem] text-[var(--color-muted)]">
            These downloads are here for easy reference as you move through the course and return to the teachings.
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {downloads.map((download) => (
              <article
                key={download.title}
                className={styles.resourceCard}
              >
                <strong className="block text-[1.02rem] text-[var(--color-text)]">
                  {download.title}
                </strong>
                <div className="mt-4">
                  <Link
                    href={download.href}
                    target="_blank"
                    rel="noreferrer"
                    className="button-pill"
                  >
                    Open PDF
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
