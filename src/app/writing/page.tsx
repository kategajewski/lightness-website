import styles from "@/components/offer-redesign.module.css";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { createPageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = createPageMetadata({
  title: "Writing on Reiki, Healing & Embodiment by Kate Gajewski",
  description:
    "Read Kate Gajewski's essays on Reiki, healing, embodiment, practitioner life, spiritual growth and the honest realities of transformation.",
  path: "/writing",
  image: "/homepage-images/about-pinkbowlsmile.jpeg",
});

export const revalidate = 3600;

type Article = {
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  image?: string;
};

const publicationUrl = "https://thelightnessofbeing.substack.com";
const feedUrl = `${publicationUrl}/feed`;

const fallbackArticles: Article[] = [
  {
    title: "Traditional Reiki vs Holy Fire® Reiki: Why I Believe This Evolution Changes Everything",
    description:
      "A personal story about energy, Source and why Holy Fire® Reiki is transforming the healing world.",
    url: `${publicationUrl}/p/traditional-reiki-vs-holy-fire-reiki`,
    publishedAt: "2026-03-09T21:17:06.000Z",
  },
  {
    title: "From Warrior to Queen",
    description:
      "The shift from fighting for my place to knowing it is already mine and growing into safety after years of survival mode.",
    url: `${publicationUrl}/p/from-warrior-to-queen`,
    publishedAt: "2026-02-26T18:32:59.000Z",
  },
  {
    title: "Reiki Was My Gateway",
    description: "Everything I have now began with a session I almost did not book.",
    url: `${publicationUrl}/p/reiki-was-my-gateway`,
    publishedAt: "2026-02-18T20:03:33.000Z",
  },
  {
    title: "The Honest Realities of This Path",
    description: "Field notes from a healer who is also very much human.",
    url: `${publicationUrl}/p/the-honest-realities-of-this-path`,
    publishedAt: "2026-02-11T20:25:06.000Z",
  },
];

function decodeXml(value: string) {
  return value
    .replace(/^<!\[CDATA\[|\]\]>$/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    );
}

function readTag(item: string, tag: string) {
  const match = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeXml(match[1].trim()) : "";
}

function parseFeed(xml: string): Article[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)]
    .map((match) => {
      const item = match[1];
      const enclosure = item.match(/<enclosure[^>]+url="([^"]+)"/i);

      return {
        title: readTag(item, "title"),
        description: readTag(item, "description").replace(/<[^>]*>/g, ""),
        url: readTag(item, "link"),
        publishedAt: new Date(readTag(item, "pubDate")).toISOString(),
        image: enclosure ? decodeXml(enclosure[1]) : undefined,
      };
    })
    .filter((article) => article.title && article.url && article.publishedAt);
}

async function getArticles() {
  try {
    const response = await fetch(feedUrl, {
      next: { revalidate: 3600 },
      headers: { "User-Agent": `${site.name} website feed reader` },
    });

    if (!response.ok) return fallbackArticles;

    const articles = parseFeed(await response.text());
    return articles.length ? articles : fallbackArticles;
  } catch {
    return fallbackArticles;
  }
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  }).format(new Date(date));
}

export default async function WritingPage() {
  const articles = await getArticles();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${site.url}/writing#collection`,
    name: "Writing by Kate Gajewski",
    description:
      "Essays on Reiki, healing, embodiment, spiritual growth and practitioner life.",
    url: `${site.url}/writing`,
    author: { "@id": `${site.url}/#kate-gajewski` },
    hasPart: articles.map((article) => ({
      "@type": "Article",
      headline: article.title,
      description: article.description,
      datePublished: article.publishedAt,
      url: article.url,
      author: { "@id": `${site.url}/#kate-gajewski` },
    })),
  };

  return (
    <PageShell
      eyebrow="My Writing"
      title="Reiki, healing and being human through all of it."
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
            My Substack
          </span>
          <h2 className="display-section-title">The Lightness of Being</h2>
          <p className="mt-5 max-w-[42rem] text-[1.03rem] text-[var(--color-muted)]">
            Writing has not always come easily to me, but I wanted a place where I could share what this work really looks like. Some posts are teachings. Some are personal. Some are simply things I am learning as I go.
          </p>
        </div>
        <div className={styles.writingSidebar}>
          <strong className="block text-[1.05rem] text-[var(--color-text)]">
            Want to read along?
          </strong>
          <p className="mt-3 text-[var(--color-muted)]">
            You can subscribe for free and each new article will arrive in your inbox.
          </p>
          <Link href={`${publicationUrl}/subscribe`} className="button-pill mt-5 inline-flex">
            Subscribe to My Writing
          </Link>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        {articles.map((article) => (
          <article
            key={article.url}
            className={styles.articleCard}
          >
            <div className={styles.articleBody}>
              <time
                dateTime={article.publishedAt}
                className={styles.label}
              >
                {formatDate(article.publishedAt)}
              </time>
              <h2 className="mt-3 display-card-title">{article.title}</h2>
              <p className="mt-4 flex-1 text-[var(--color-muted)]">{article.description}</p>
              <Link href={article.url} className="button-pill mt-6">
                Read on Substack
              </Link>
            </div>
          </article>
        ))}
      </section>

      <section className={`${styles.blushPanel} ${styles.centeredPanel}`}>
        <h2 className="display-section-title">Read what speaks to you.</h2>
        <p className="mx-auto mt-4 max-w-[40rem] text-[var(--color-muted)]">
          Browse the latest articles, visit my full Substack or learn more about working with me.
        </p>
        <div className={`${styles.actions} ${styles.centeredActions}`}>
          <Link href={publicationUrl} className="button-pill">Visit the Full Publication</Link>
          <Link href={site.links.services} className="button-pill">Explore Healing Sessions</Link>
        </div>
      </section>
    </PageShell>
  );
}
