import Link from "next/link";
import styles from "@/components/portal-redesign.module.css";
import { redirect } from "next/navigation";
import { getCurrentUserWithAccess, hasActiveAccess } from "@/lib/member-access";

const memberSections = [
  {
    title: "Grounding Practices",
    description:
      "A place for calming rituals, meditations, and resources members can revisit as part of a steady healing rhythm.",
  },
  {
    title: "Monthly Reflections",
    description:
      "Prompts, teachings, and seasonal themes that keep the membership feeling alive and intentionally guided.",
  },
  {
    title: "Exclusive Releases",
    description:
      "Future recordings, bonuses, or intimate offerings that give members a reason to stay engaged over time.",
  },
] as const;

export default async function MonthlyMembershipLibraryPage() {
  const { user, accessRows } = await getCurrentUserWithAccess();

  if (!user) {
    redirect("/login?error=Please%20sign%20in%20to%20open%20your%20membership.");
  }

  if (!hasActiveAccess(accessRows, "monthly-membership")) {
    redirect("/account");
  }

  return (
    <main className={styles.library}>
      <div className={styles.libraryBackdrop} />

      <section className={styles.libraryHero}>
        <div>
          <span className={styles.eyebrow}>
            Monthly Membership Library
          </span>
          <h1 className="display-page-title">
            Welcome to your recurring support space.
          </h1>
          <p className="mt-5 max-w-[38rem] text-[1.03rem] text-[var(--color-muted)]">
            This is the protected area for your membership. It can grow into a
            full library of resources, reflections, audio practices, and member-only updates.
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
        <div className="grid gap-5 lg:grid-cols-3">
          {memberSections.map((section) => (
            <article
              key={section.title}
              className={styles.resourceCard}
            >
              <h2 className="display-card-title">
                {section.title}
              </h2>
              <p className="mt-4 text-[var(--color-muted)]">{section.description}</p>
            </article>
          ))}
        </div>

        <section className={styles.panel}>
          <span className={styles.eyebrow}>
            Access Check
          </span>
          <strong className="block text-[1.05rem] text-[var(--color-text)]">
            Signed in as {user.email}
          </strong>
          <p className="mt-3 text-[var(--color-muted)]">
            This page is only available because your account has an active
            `monthly-membership` access row in Supabase.
          </p>
        </section>
      </section>
    </main>
  );
}
