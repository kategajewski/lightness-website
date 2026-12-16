import styles from "@/app/marketing-redesign.module.css";
import { PageShell } from "@/components/page-shell";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata({
  title: "About Kate Gajewski, Holistic Practitioner & Teacher",
  description: "Meet Kate Gajewski, a Patchogue-based Reiki Master Teacher, sound healing practitioner, clinical hypnotherapist, yoga teacher, and holistic mentor.",
  path: "/about",
  image: "/homepage-images/katehero1.jpeg",
});

const credentials = [
  "B.A. in Psychology",
  "M.A. in Childhood Education",
  "Usui Ryoho Reiki Master Teacher",
  "Holy Fire® III Reiki Master Teacher",
  "Gong and Sound Resonance Teacher & Practitioner",
  "Certified & Registered Clinical Hypnotherapist & Regression Therapist",
  "Ordained Minister",
  "Sacred Rose Rosary & Prayer Bead Artisan",
  "Animal & Pet Reiki Master Teacher",
  "Sekhem Energy Master",
  "Certified Past Life Regression Therapist",
  "Trauma-Informed Practitioner",
  "Seraphim Blueprint Level 2 Practitioner",
  "Integrated Energy Therapy (IET) Basic Practitioner",
  "200-Hour Yoga Teacher Training",
  "Certified Yin Yoga Instructor",
  "Certified Restorative Yoga Instructor",
  "Certified Dharma Wheel Yoga Instructor",
] as const;

export default function AboutPage() {
  return (
    <PageShell
      eyebrow="About Kate"
      title="Meet the practitioner behind The Lightness of Being."
      description="Discover the path of Kate Gajewski, a holistic practitioner, teacher, and mentor whose work integrates energy medicine, sound healing, and hypnotherapy, offering deeply personalized support both in-person in Patchogue, New York, and remotely."
    >
      <div className={styles.contents}>
        <div className={styles.photoBand}>
          <img
            src="/homepage-images/katehero1.jpeg"
            alt="Kate Gajewski smiling in a blue chair at The Lightness of Being"
            className={styles.portraitImage}
          />
        </div>

        <div className={styles.readingPanel}>
          <h2 className="display-section-title">
            Healing that feels both spiritual and embodied.
          </h2>
          <p className="mt-5 text-[var(--color-muted)]">
            This work isn&apos;t about fixing, it&apos;s about being met where
            you are.
          </p>
          <p className="mt-4 text-[var(--color-muted)]">
            Each session is guided by what&apos;s present in the moment,
            blending Reiki, sound healing, hypnotherapy, and intuitive support
            in a way that allows the body to soften and the mind to settle.
          </p>
          <p className="mt-4 text-[var(--color-muted)]">
            The Lightness of Being is built on the belief that healing begins
            when you feel safe enough to soften. There is no rigid structure
            and no one-size-fits-all approach, only intentional, responsive
            care that meets you where you are.
          </p>
        </div>
      </div>

      <div className={styles.contents}>
        <div className={styles.contents}>
          <div className={styles.readingPanel}>
            <span className={styles.eyebrow}>
              Kate&apos;s Path
            </span>
            <h2 className="max-w-[22ch] display-section-title">
              Rooted in devotion, shaped by study, and guided by lived experience.
            </h2>
            <p className="mt-5 max-w-[42rem] text-[var(--color-muted)]">
              For years, Reiki was quietly calling Kate long before she fully
              said yes to it. Even with that inner pull, she was initially
              skeptical, but once she experienced Reiki for herself, everything
              shifted. It supported her healing in profound ways, expanded her
              perspective, and deepened her connection to who she truly is.
            </p>
            <p className="mt-4 max-w-[42rem] text-[var(--color-muted)]">
              That experience led her to devote herself fully to the path of
              healing, study, and service. Today, her work supports women in
              reconnecting to themselves beneath the noise, conditioning, and
              patterns they&apos;ve been carrying.
            </p>
            <p className="mt-4 max-w-[42rem] text-[var(--color-muted)]">
              Kate is a Reiki Master in both Usui Ryoho and Holy Fire®, with
              advanced training in sound healing, clinical hypnotherapy,
              regression work, and yoga. Combined with her background in
              psychology, education, and community-centered healing, her
              approach is both intuitive and grounded, spiritual without losing
              structure, and deeply personal without ever becoming
              performative.
            </p>
          </div>

          <div className={styles.photoBand}>
            <img
              src="/homepage-images/katedoor.jpeg"
              alt="Kate Gajewski smiling in the doorway at The Lightness of Being"
              className={styles.portraitImage}
            />
          </div>
        </div>
      </div>

      <div className={styles.readingPanel}>
        <span className={styles.eyebrow}>
          Why Work With Kate
        </span>
        <h2 className="max-w-[22ch] display-section-title">
          Refined, personalized care for those seeking depth and real change.
        </h2>
        <p className="mt-5 max-w-[46rem] text-[var(--color-muted)]">
          Each session is thoughtfully designed around you, your needs, your
          pace, and what is present in the moment. Blending energy work,
          hypnotherapy, and sound healing, Kate offers a high-touch,
          integrative approach within a space that is both grounded and deeply
          supportive.
        </p>
        <p className="mt-4 max-w-[46rem] text-[var(--color-muted)]">
          With over nine years of experience, her work is known for its depth,
          intention, and ability to create lasting shifts, without force,
          pressure, or performance.
        </p>
      </div>

      <div className={styles.readingPanel}>
        <span className={styles.eyebrow}>
          Training & Background
        </span>
        <h2 className="max-w-[22ch] display-section-title">
          Deeply intuitive work, supported by years of study and practice.
        </h2>
        <ul className="mt-6 grid gap-x-8 gap-y-3 md:grid-cols-2">
          {credentials.map((item) => (
            <li
              key={item}
              className={styles.credential}
            >
              <span className={styles.credentialDot} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <div className={styles.recognition}>
          <span className={styles.eyebrow}>
            Recognition
          </span>
          <ul className="grid gap-3 text-[var(--color-text)]">
            <li>Bethpage Best of Long Island: Best Reiki 2024</li>
            <li>Four Leaf Best of Long Island: Best Reiki 2025</li>
          </ul>
        </div>
      </div>
    </PageShell>
  );
}
