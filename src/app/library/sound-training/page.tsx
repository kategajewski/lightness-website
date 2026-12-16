import Link from "next/link";
import styles from "@/components/portal-redesign.module.css";
import { redirect } from "next/navigation";
import { getCurrentUserWithAccess, hasActiveAccess } from "@/lib/member-access";

const modules = [
  {
    title: "Module 1: Foundations of Sound Healing",
    summary:
      "Introduce the energetic principles, practitioner mindset, and grounded philosophy behind sound-based healing work.",
  },
  {
    title: "Module 2: Instruments, Presence, and Practice",
    summary:
      "Explore the use of sound tools, pacing, listening, and the practitioner presence that shapes the session experience.",
  },
  {
    title: "Module 3: Holding Space for Sessions",
    summary:
      "Learn how to structure private or group experiences with safety, intention, boundaries, and trust.",
  },
  {
    title: "Module 4: Integration and Professional Development",
    summary:
      "Support students in integrating the work, refining facilitation, and bringing sound healing into their practice.",
  },
] as const;

export default async function SoundTrainingLibraryPage() {
  const { user, accessRows } = await getCurrentUserWithAccess();

  if (!user) {
    redirect("/login?error=Please%20sign%20in%20to%20open%20your%20course.");
  }

  if (!hasActiveAccess(accessRows, "sound-training")) {
    redirect("/account");
  }

  return (
    <main className={styles.library}>
      <div className={styles.libraryBackdrop} />

      <section className={styles.libraryHero}>
        <div>
          <span className={styles.eyebrow}>
            Sound Training Attendee Resources
          </span>
          <h1 className="display-page-title">
            Welcome to your Sound Training resource space.
          </h1>
          <p className="mt-5 max-w-[38rem] text-[1.03rem] text-[var(--color-muted)]">
            Because this offer is really a live training, this protected area is
            better treated as an attendee resource hub for follow-up materials,
            notes, recordings, and integration support after the event.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/account"
              className="button-pill"
            >
              Back to Member Area
            </Link>
            <Link
              href="/contact"
              className="button-pill"
            >
              Ask a Question
            </Link>
          </div>
        </div>

        <div
          className={styles.archBackground}
          style={{
            backgroundImage:
              "linear-gradient(180deg, rgba(76,58,48,0.08), rgba(76,58,48,0.22)), url('/homepage-images/ghl-sound-room.webp')",
          }}
        />
      </section>

      <section className="mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-4 pb-16 sm:px-6">
        <div className={styles.panel}>
          <span className={styles.eyebrow}>
            Resource Roadmap
          </span>
          <div className="grid gap-5 lg:grid-cols-2">
            {modules.map((module, index) => (
              <article
                key={module.title}
                className={styles.moduleCard}
              >
                <div className={styles.moduleNumber}>
                  {index + 1}
                </div>
                <h2 className="display-card-title">
                  {module.title}
                </h2>
                <p className="mt-3 text-[var(--color-muted)]">
                  {module.summary}
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr]">
          <section className={styles.panel}>
            <span className={styles.eyebrow}>
              What Comes Next
            </span>
            <h2 className="display-section-title">
              This can support the live training without pretending it is a self-paced course.
            </h2>
            <ul className="mt-5 grid gap-3 text-[var(--color-muted)]">
              <li>Downloadable practice resources and worksheets</li>
              <li>Welcome notes and attendee preparation details</li>
              <li>Optional recordings or integration prompts</li>
              <li>Follow-up materials after the live training</li>
            </ul>
          </section>

          <aside className={styles.panel}>
            <span className={styles.eyebrow}>
              Access Check
            </span>
            <strong className="block text-[1.08rem]">
              Signed in as {user.email}
            </strong>
            <p className="mt-3 text-[var(--color-muted)]">
              This page is only available because your account has an active
              `sound-training` access row in Supabase.
            </p>
          </aside>
        </div>
      </section>
    </main>
  );
}
