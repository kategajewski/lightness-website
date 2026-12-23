import type { Metadata } from "next";
import marketingStyles from "@/app/marketing-redesign.module.css";
import { PageShell } from "@/components/page-shell";
import { site } from "@/lib/site";
import { guestReviewUrl, seasonalNote } from "./seasonal-note";
import styles from "./seasonal-note.module.css";

export const metadata: Metadata = {
  title: seasonalNote.title,
  description: seasonalNote.welcome[0],
  alternates: { canonical: "/a-little-light" },
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
  openGraph: {
    title: seasonalNote.title,
    description: seasonalNote.welcome[0],
    url: "/a-little-light",
    type: "website",
    siteName: site.name,
  },
  twitter: {
    card: "summary",
    title: seasonalNote.title,
    description: seasonalNote.welcome[0],
  },
};

export default function SeasonalBlessingsPage() {
  return (
    <PageShell title={seasonalNote.title}>
      <article className={styles.letter} aria-label="A note from Kate">
        <p className={styles.welcome}>
          {seasonalNote.welcome[0]}
          <br />
          {seasonalNote.welcome[1]}
        </p>

        <div className={styles.body}>
          <p>{seasonalNote.introduction}</p>
          <p>{seasonalNote.gifts}</p>

          <aside className={styles.oracleNote} aria-label={seasonalNote.oracleNote.label}>
            <p>
              <strong>{seasonalNote.oracleNote.label}</strong>{" "}
              {seasonalNote.oracleNote.message}
            </p>
          </aside>

          <p>{seasonalNote.blessing}</p>
          <p className={styles.encouragement}>{seasonalNote.encouragement}</p>
          <p>{seasonalNote.closing}</p>
        </div>

        <p className={styles.signature}>
          <span className={styles.signoff}>{seasonalNote.signoff}</span>
          <br />
          {seasonalNote.signature}
        </p>
      </article>

      <section className={styles.invitation} aria-labelledby="until-we-meet-again">
        <h2 id="until-we-meet-again" className="display-section-title">
          {seasonalNote.invitation.title}
        </h2>
        <p>{seasonalNote.invitation.message}</p>
        <div className={styles.actions}>
          <div className={styles.actionGroup}>
            <h3 className={styles.actionTitle}>{seasonalNote.invitation.review.title}</h3>
            <a href={guestReviewUrl} className={`button-pill ${marketingStyles.compactButton}`}>
              {seasonalNote.invitation.review.label}
            </a>
          </div>
          <div className={styles.actionGroup}>
            <h3 className={styles.actionTitle}>{seasonalNote.invitation.booking.title}</h3>
            <a href={site.links.calendly} className={`button-pill ${marketingStyles.compactButton}`}>
              {seasonalNote.invitation.booking.label}
            </a>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
