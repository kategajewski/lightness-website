import styles from "@/app/marketing-redesign.module.css";
import Link from "next/link";
import { BookingCard } from "@/components/booking-card";
import { PageShell } from "@/components/page-shell";
import { createPageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = createPageMetadata({
  title: "Reiki, Hypnotherapy & Sound Healing Services in Patchogue",
  description: "Reiki, hypnotherapy, private sound healing and personalized guidance with Kate Gajewski in Patchogue, Long Island, plus remote options.",
  path: "/services",
  image: "/homepage-images/healing-session.jpeg",
});

const serviceSections = [
  {
    id: "reiki-energy-healing",
    eyebrow: "Reiki & Energy Healing",
    title: "Support for rest, reset, and energetic renewal.",
    description: "",
    explanation:
      "Reiki and energy healing work gently with the body, mind, and energy field to support relaxation, emotional balance, and a return to greater steadiness and flow.",
    services: [
      {
        id: "rest-and-receive",
        title: "Rest & Receive",
        description:
          "A 60-minute Reiki and energy healing session to help you pause, soften, and receive support for nervous system regulation, energetic balance, and restoration.",
        pricing:
          "$140, or $130 for Monthly Rest & Reset members. Learn more about the monthly membership below.",
        membershipHref: site.links.membership,
        href: "https://calendly.com/thelightnessofbeing/restandreceiveenergy",
        cta: "Book Rest & Receive",
      },
      {
        id: "sacred-reset",
        title: "Return to Self: Sacred Reset",
        description:
          "A two-hour guided healing experience that blends spiritual guidance, life coaching, Holy Fire healing, and Reiki to help you release, realign, and return to yourself.",
        pricing:
          "$250, with a discounted rate available when purchased as a package. See the full service description through the booking link below.",
        href: "https://calendly.com/thelightnessofbeing/sacredreset",
        cta: "Book Sacred Reset",
      },
      {
        id: "childrens-reiki",
        title: "Gentle Energy Support (for Children)",
        description:
          "A calm and nurturing 30-minute energy healing session designed to support children with emotional balance, relaxation, grounding, and gentle overall well-being.",
        pricing:
          "$50. See the full service description through the booking link below.",
        href: "https://calendly.com/thelightnessofbeing/childrensreiki",
        cta: "Book Gentle Energy Support",
      },
      {
        id: "animal-pet-reiki",
        title: "Animal & Pet Reiki",
        description:
          "Gentle, animal-led Reiki support with a special focus on horses. Sessions honor your animal’s comfort, pace, and unique needs.",
        pricing:
          "Equine and pet Reiki sessions are arranged by inquiry so Kate can learn about your animal and setting.",
        href: site.links.animalPetReiki,
        cta: "Explore Animal & Pet Reiki",
      },
    ],
  },
  {
    id: "hypnotherapy-regression",
    eyebrow: "Hypnotherapy & Regression",
    title: "Subconscious work for clarity, release, and deeper understanding.",
    description:
      "Hypnotherapy and regression therapy create a guided, relaxed state where the subconscious becomes more accessible, helping you understand patterns, shift beliefs, and uncover deeper insight.",
    explanation:
      "This offering is ideal for those ready to explore root patterns, beliefs, and the deeper layers shaping their present experience.",
    services: [
      {
        id: "inner-journey",
        title: "The Inner Journey",
        description:
          "A guided hypnotherapy and regression session designed to help you explore the subconscious, uncover root patterns, and support deep inner healing and recalibration.",
        pricing:
          "Starts at $150. See the full service description through the booking link below.",
        href: "https://calendly.com/thelightnessofbeing/innerjourney",
        cta: "Book The Inner Journey",
      },
    ],
  },
  {
    id: "sound-healing",
    eyebrow: "Sound Healing",
    title: "Immersive sound support for restoration and nervous system softening.",
    description:
      "Private sound offerings are designed to help you settle deeply, receive, and be held inside a restorative sonic experience.",
    explanation:
      "Sound healing uses soothing frequencies and instruments like crystal bowls, gong, and chimes to calm the nervous system, invite rest, and support emotional and energetic release.",
    services: [
      {
        id: "private-sound-immersion",
        title: "Private Sound Immersion",
        description:
          "A private sound healing experience using crystal bowls, gong, chimes, and other instruments to calm the nervous system, support energetic release, and invite deep restoration.",
        pricing:
          "Starts at $150. See the full service description through the booking link below.",
        href: "https://calendly.com/thelightnessofbeing/private-sound-healing",
        cta: "Book a Private Sound Bath",
        guideHref: site.links.soundHealingLongIsland,
      },
    ],
  },
  {
    id: "guidance-mentorship",
    eyebrow: "Guidance & Mentorship",
    title: "One-on-one support for clarity, growth, and deeper direction.",
    description:
      "This session is for those seeking guidance, coaching, Reiki mentorship, or sound support in a more conversational one-on-one format.",
    explanation:
      "Guidance sessions are more conversational and insight-based, offering space for reflection, practical clarity, spiritual support, and mentorship that meets you where you are.",
    services: [
      {
        id: "personalized-guidance",
        title: "Personalized Guidance",
        description:
          "A one-on-one session for clarity, direction, and grounded support through coaching, Reiki mentorship, or sound guidance.",
        pricing:
          "$150, with a discounted rate for former students. Read more through the booking link below.",
        href: "https://calendly.com/thelightnessofbeing/mentorship",
        cta: "Book Personalized Guidance",
      },
    ],
  },
] as const;

const servicesIntro =
  "Private Reiki, hypnotherapy, sound healing and personalized guidance with Kate Gajewski at The Lightness of Being in Patchogue, New York, serving clients across Long Island. Remote options are also available.";

const sessionQuestions = [
  {
    question: "Where are private sessions held?",
    answer:
      "Kate Gajewski offers in-person sessions at The Lightness of Being, 98 Medford Ave, Patchogue, NY 11772, serving clients across Long Island.",
  },
  {
    question:
      "How do I choose between Rest & Receive, Sacred Reset and Personalized Guidance?",
    answer:
      "Rest & Receive is a 60-minute Reiki and energy healing session. Sacred Reset is a two-hour experience combining spiritual guidance, coaching, Holy Fire healing and Reiki. Personalized Guidance is a conversational one-on-one session for clarity, direction and support.",
  },
  {
    question: "How do I book a session?",
    answer:
      "Choose an offering on this page and follow its booking link to Kate's Calendly schedule for available appointments, the full session description and deposit details. Animal & Pet Reiki sessions are arranged by inquiry.",
  },
] as const;

const servicesGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "CollectionPage",
      "@id": `${site.url}/services#webpage`,
      url: `${site.url}/services`,
      name: "Private healing sessions in Patchogue",
      description: servicesIntro,
      isPartOf: { "@id": `${site.url}/#website` },
      about: { "@id": `${site.url}/#business` },
      mainEntity: { "@id": `${site.url}/services#service-catalog` },
    },
    {
      "@type": "OfferCatalog",
      "@id": `${site.url}/services#service-catalog`,
      name: "Private healing sessions with Kate Gajewski",
      itemListElement: serviceSections.flatMap((section) =>
        section.services.map((service) => ({
          "@type": "Offer",
          url: new URL(service.href, site.url).href,
          itemOffered: {
            "@type": "Service",
            "@id": `${site.url}/services#${service.id}`,
            url: `${site.url}/services#${service.id}`,
            name: service.title,
            description: service.description,
            serviceType: section.eyebrow,
            provider: { "@id": `${site.url}/#business` },
            areaServed: [
              { "@type": "City", name: "Patchogue" },
              { "@type": "AdministrativeArea", name: "Long Island" },
            ],
          },
        })),
      ),
    },
    {
      "@type": "FAQPage",
      "@id": `${site.url}/services#session-questions`,
      isPartOf: { "@id": `${site.url}/services#webpage` },
      mainEntity: sessionQuestions.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ],
};

export default function ServicesPage() {
  return (
    <PageShell
      eyebrow="Services"
      title="Healing support for where you are right now."
      description={servicesIntro}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(servicesGraph).replace(/</g, "\\u003c"),
        }}
      />
      <section
        aria-labelledby="gift-a-session-title"
        className={styles.giftCallout}
      >
        <div>
          <h2 id="gift-a-session-title" className="display-card-title">
            Give the gift of rest and care.
          </h2>
          <p className="mt-3 max-w-[38rem] text-[var(--color-muted)]">
            Give someone you love time to pause, receive and reconnect with a
            gift certificate toward a healing session.
          </p>
        </div>
        <Link
          href={site.links.giftCertificate}
          className={`button-pill ${styles.compactButton}`}
        >
          Give a Gift Certificate
        </Link>
      </section>

      <div className="grid gap-8">
        {serviceSections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className={styles.offeringGroup}
          >
            <span className={styles.eyebrow}>
              {section.eyebrow}
            </span>
            <h2 className="display-section-title">
              {section.title}
            </h2>
            {section.description ? (
              <p className="mt-4 max-w-[42rem] text-[var(--color-muted)]">
                {section.description}
              </p>
            ) : null}
            {section.explanation ? (
              <p className="mt-3 max-w-[48rem] text-[var(--color-muted)]">
                {section.explanation}
              </p>
            ) : null}

            <div className={styles.serviceGrid}>
              {section.services.map((service) => (
                <article
                  key={service.title}
                  id={service.id}
                  className={`${styles.serviceCard} scroll-mt-28`}
                >
                  <div className={styles.serviceMark} />
                  <h3 className="display-card-title">
                    {service.title}
                  </h3>
                  <p className="mb-5 mt-3 text-[var(--color-muted)]">
                    {service.description}
                  </p>
                  <p className={styles.pricePanel}>
                    {service.pricing}
                    {"membershipHref" in service ? (
                      <>
                        {" "}
                        <Link
                          href={service.membershipHref}
                          className={styles.textLink}
                        >
                          View membership details
                        </Link>
                      </>
                    ) : null}
                  </p>
                  <Link href={service.href} className={`button-pill ${styles.compactButton}`}>
                    {service.cta}
                  </Link>
                  {"guideHref" in service ? (
                    <Link
                      href={service.guideHref}
                      className={`button-pill button-pill-secondary mt-3 ${styles.compactButton}`}
                    >
                      Explore Private Sound Baths
                    </Link>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>

      <section className={styles.galleryBand}>
        <div className={styles.galleryGrid}>
          <div className="min-w-0">
            <img
              src="/homepage-images/services-reikikid.jpeg"
              alt="Gentle Reiki support for a child"
              className={styles.galleryImage}
            />
          </div>
          <div className="min-w-0">
            <img
              src="/homepage-images/services-thevibe.jpeg"
              alt="Calm healing atmosphere"
              className={styles.galleryImage}
            />
          </div>
          <div className="min-w-0">
            <img
              src="/homepage-images/services-gasho.jpeg"
              alt="Hands in prayer at the start of a healing session"
              className={styles.galleryImage}
            />
          </div>
        </div>
      </section>

      <section className={styles.linkDirectory}>
        <span className={styles.eyebrow}>
          Explore by Offering
        </span>
        <h2 className="display-section-title">Learn more about local healing and training.</h2>
        <p className="mt-4 max-w-[42rem] text-[var(--color-muted)]">
          These guides answer common questions for people looking for Reiki, sound healing, training, and workplace wellness in Patchogue and across Long Island.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={site.links.reikiHealingLongIsland} className="button-pill button-pill-secondary">Reiki Healing</Link>
          <Link href={site.links.soundHealingLongIsland} className="button-pill button-pill-secondary">Private Sound Baths</Link>
          <Link href="/reiki-training-long-island" className="button-pill button-pill-secondary">Reiki Training</Link>
          <Link href="/corporate-wellness-long-island" className="button-pill button-pill-secondary">Corporate Wellness</Link>
        </div>
      </section>

      <section
        id="session-questions"
        aria-labelledby="session-questions-title"
        className={styles.offeringGroup}
      >
        <h2 id="session-questions-title" className="display-section-title">
          Planning your session
        </h2>
        <dl className="mt-6 grid gap-6">
          {sessionQuestions.map(({ question, answer }) => (
            <div key={question}>
              <dt className="display-card-title">{question}</dt>
              <dd className="mt-3 max-w-[48rem] text-[var(--color-muted)]">
                {answer}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div id="monthly-membership" className="scroll-mt-28">
        <BookingCard />
      </div>
    </PageShell>
  );
}
