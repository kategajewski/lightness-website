import styles from "@/components/offer-redesign.module.css";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { site } from "@/lib/site";

type Detail = { title: string; description: string };
type Faq = { question: string; answer: string };

export type LocalDiscoveryPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  serviceName: string;
  path: `/${string}`;
  image: string;
  imageAlt: string;
  introductionTitle: string;
  introduction: string[];
  details: readonly Detail[];
  goodToKnow: readonly string[];
  faqs: readonly Faq[];
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
};

export function LocalDiscoveryPage(props: LocalDiscoveryPageProps) {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        "@id": `${site.url}${props.path}#service`,
        name: props.serviceName,
        description: props.description,
        url: `${site.url}${props.path}`,
        image: `${site.url}${props.image}`,
        provider: { "@id": `${site.url}/#business` },
        areaServed: [
          { "@type": "City", name: "Patchogue" },
          { "@type": "AdministrativeArea", name: "Long Island" },
          { "@type": "State", name: "New York" },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${site.url}${props.path}#faq`,
        mainEntity: props.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <PageShell
      eyebrow={props.eyebrow}
      title={props.title}
      description={props.description}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />

      <section className={styles.featureGrid}>
        <div className={styles.featureCopy}>
          <span className={styles.label}>
            Serving Patchogue & Long Island
          </span>
          <h2 className="display-section-title">{props.introductionTitle}</h2>
          {props.introduction.map((paragraph) => (
            <p
              key={paragraph}
              className="mt-4 max-w-[42rem] text-[1.03rem] text-[var(--color-muted)]"
            >
              {paragraph}
            </p>
          ))}
          <div className={styles.actions}>
            <Link href={props.primaryCta.href} className="button-pill">
              {props.primaryCta.label}
            </Link>
            <Link href={props.secondaryCta.href} className="button-pill">
              {props.secondaryCta.label}
            </Link>
          </div>
        </div>

        <div className={styles.photoFrame}>
          <img
            src={props.image}
            alt={props.imageAlt}
            className="block aspect-[4/5] w-full object-cover object-center"
          />
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        {props.details.map((detail) => (
          <article
            key={detail.title}
            className={styles.detailCard}
          >
            <h2 className="display-card-title">{detail.title}</h2>
            <p className="mt-4 text-[var(--color-muted)]">{detail.description}</p>
          </article>
        ))}
      </section>

      <section className={`grid gap-8 lg:grid-cols-[0.9fr_1.1fr] ${styles.blushPanel}`}>
        <div>
          <span className={styles.label}>
            A Grounded, Personal Approach
          </span>
          <h2 className="display-section-title">What to know before you begin.</h2>
        </div>
        <ul className="grid gap-3 text-[var(--color-muted)]">
          {props.goodToKnow.map((item) => (
            <li key={item} className="flex gap-3">
              <span className={styles.bullet} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.readingSection}>
        <span className={styles.label}>
          Frequently Asked Questions
        </span>
        <h2 className="display-section-title">A little more clarity.</h2>
        <div className="mt-8 grid gap-4">
          {props.faqs.map((faq) => (
            <details
              key={faq.question}
              className={styles.faq}
            >
              <summary className={styles.faqSummary}>
                {faq.question}
              </summary>
              <p className="mt-3 max-w-[52rem] text-[var(--color-muted)]">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={`${styles.blushPanel} ${styles.centeredPanel}`}>
        <h2 className="display-section-title">Ready to explore what feels right for you?</h2>
        <p className="mx-auto mt-4 max-w-[40rem] text-[var(--color-muted)]">
          Connect with Kate to ask a question, choose the right offering, or take the next step.
        </p>
        <div className={`${styles.actions} ${styles.centeredActions}`}>
          <Link href={props.primaryCta.href} className="button-pill">
            {props.primaryCta.label}
          </Link>
          <Link href={site.links.contact} className="button-pill">
            Contact Kate
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
