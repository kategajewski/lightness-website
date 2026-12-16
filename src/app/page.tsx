import Image from "next/image";
import { FlowerOfLife, BrandIcon } from "@/components/brand-motif";
import { HolidayGiftBanner } from "@/components/holiday-gift-promotion";
import { isHolidayCampaignOpenForPurchase } from "@/lib/holiday-gift-campaign";
import Link from "next/link";
import { createPageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = createPageMetadata({
  title: "Reiki & Energy Healing on Long Island",
  description:
    "Book Reiki, hypnotherapy or a private sound bath with Kate Gajewski in Patchogue on Long Island. Explore group events, Reiki training and mentorship.",
  path: "/",
  image: "/homepage-images/kategoddessroom.jpeg",
});

const testimonials = [
  {
    quote:
      "Kate is magic! My reiki session today was deeply grounding and brought clarity I did not even know I needed.",
    name: "Lindsey Cacy",
    featured: true,
  },
  {
    quote:
      "Kate truly makes you feel safe and comfortable.",
    name: "Amanda Pereira",
    featured: false,
  },
  {
    quote:
      "I am relaxed and peaceful beyond words. Best session I ever had.",
    name: "Michael Connors",
    featured: false,
  },
] as const;

export const dynamic = "force-dynamic";

export default function Home() {
  const featuredTestimonial = testimonials.find((item) => item.featured);

  return (
    <main className="home-page">
      {isHolidayCampaignOpenForPurchase() ? <HolidayGiftBanner /> : null}
      <section className="home-hero">
        <div className="home-hero-inner">
          <div className="home-hero-copy">
            <span className="home-eyebrow mb-5">
              Energy Healing with Kate Gajewski
            </span>
            <h1 className="display-page-title home-hero-title">
              Come home<br /> to <em>yourself.</em>
            </h1>
            <p className="home-hero-text">
              Step into a sacred space where intuition leads and healing
              unfolds. Through Reiki, hypnotherapy, sound therapy and holistic
              practices, Kate gently guides you back to your essence: light,
              whole and aligned.
            </p>
            <p className="home-hero-text">
              In Patchogue, New York, Kate offers{" "}
              <Link href={site.links.reikiHealingLongIsland} className="font-semibold underline underline-offset-4">
                Reiki and energy healing
              </Link>{" "}
              and{" "}
              <Link href={site.links.soundHealingLongIsland} className="font-semibold underline underline-offset-4">
                private sound baths
              </Link>
              . Remote sessions are also available.
            </p>
            <div className="home-actions">
              <Link href={site.links.services} className="button-pill">
                Book a Session
              </Link>
              <Link href={site.links.courses} className="button-pill button-pill-secondary">
                Explore Programs
              </Link>
              <Link href={site.links.giftCertificate} className="button-pill">
                Buy a Gift Card
              </Link>
            </div>
          </div>
          <div className="home-portrait-stage">
            <FlowerOfLife className="home-hero-motif" />
            <div className="home-portrait">
            <Image
              src="/homepage-images/kategoddessroom.jpeg"
              alt="Kate Gajewski smiling with a singing bowl in her healing room at The Lightness of Being"
              fill
              priority
              sizes="(min-width: 1360px) 600px, (min-width: 768px) 45vw, 90vw"
              className="object-cover object-[42%_center]"
            />
            </div>
          </div>
        </div>
      </section>

      <section className="home-introduction">
        <div className="mx-auto max-w-[1180px]">
          <span className="home-eyebrow mb-4">A Place To Begin</span>
          <h2 className="display-section-title home-intro-title">
            Choose the kind of support you&apos;re looking for.
          </h2>
        </div>
      </section>

      <section aria-label="Ways to work with Kate" className="home-pathways">
        <div className="home-pathway-grid">
          <Link href={site.links.services} className="home-pathway">
            <div className="pathway-image">
              <Image
                src="/homepage-images/healing-session.jpeg"
                alt="A softly lit healing space at The Lightness of Being"
                fill
                sizes="(min-width: 1180px) 380px, (min-width: 768px) 31vw, 90vw"
                className="object-cover object-center"
              />
            </div>
            <div className="pathway-body">
              <BrandIcon kind="sun" className="brand-icon" />
              <span className="pathway-label">
                Private Sessions
              </span>
              <p className="pathway-description">
                Explore 1:1 healing sessions designed to help you soften, release and come back into alignment.
              </p>
            </div>
          </Link>
          <Link href={site.links.events} className="home-pathway">
            <div className="pathway-image">
              <Image
                src="/homepage-images/moodysound.jpeg"
                alt="Crystal singing bowls prepared for a sound healing gathering"
                fill
                sizes="(min-width: 1180px) 380px, (min-width: 768px) 31vw, 90vw"
                className="object-cover object-center"
              />
            </div>
            <div className="pathway-body">
              <BrandIcon kind="moon" className="brand-icon" />
              <span className="pathway-label">
                Sound Baths & Events
              </span>
              <p className="pathway-description">
                Join gatherings and sound experiences that bring restoration, ritual and community into the work.
              </p>
            </div>
          </Link>
          <Link href={site.links.courses} className="home-pathway">
            <div className="pathway-image">
              <Image
                src="/homepage-images/space-detail-2.jpeg"
                alt="Kate offering a healing session in her practice space"
                fill
                sizes="(min-width: 1180px) 380px, (min-width: 768px) 31vw, 90vw"
                className="object-cover object-center"
              />
            </div>
            <div className="pathway-body">
              <BrandIcon kind="flower" className="brand-icon" />
              <span className="pathway-label">
                Training, Coaching & Mentorship
              </span>
              <p className="pathway-description">
                The Embodied Healer and private Reiki coaching are available now. Find personal guidance for your healing journey or practitioner growth.
              </p>
            </div>
          </Link>
        </div>
      </section>

      <section className="home-testimonial">
        <div className="mx-auto w-full max-w-[1180px]">
          {featuredTestimonial ? (
            <figure className="rounded-[22px] bg-[var(--color-rose-hero)] px-7 py-10 sm:px-8 sm:py-12">
              <div className="mx-auto flex max-w-[35rem] flex-col items-center text-center">
                <blockquote className="font-display text-[clamp(1.7rem,3.2vw,2.35rem)] leading-[1.2]">
                  “{featuredTestimonial.quote}”
                </blockquote>
                <div aria-hidden="true" className="my-5 h-[2px] w-14 bg-[var(--color-brown)]" />
                <figcaption className="text-[0.95rem] tracking-[0.08em] text-[var(--color-brown)]">
                  {featuredTestimonial.name}
                </figcaption>
              </div>
            </figure>
          ) : null}
        </div>
      </section>
    </main>
  );
}
