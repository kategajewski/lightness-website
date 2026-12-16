import Image from "next/image";
import { HolidayGiftDisclosures } from "@/components/holiday-gift-promotion";
import { HolidayGiftOrderForm } from "@/components/holiday-gift-order-form";
import { APPROVED_HOLIDAY_RULES, formatHolidayMoney, holidayBonusForOption, isHolidayCampaignOpenForPurchase } from "@/lib/holiday-gift-campaign";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { getAvailablePurchaseOptions, getOfferBySlug } from "@/lib/offers";
import { createPageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = createPageMetadata({
  title: "Healing & Wellness Gift Certificates",
  description:
    "Give someone you love a Reiki session, a sound healing experience or a gift toward training and mentorship with Kate Gajewski.",
  path: "/gift-certificate",
  image: "/homepage-images/gift-certificate-lantern.jpeg",
});

const sessionPrices = [
  { name: "Rest & Receive (60-minute Reiki)", price: "$140" },
  { name: "Return to Self: Sacred Reset", price: "$250" },
  { name: "Gentle Energy Support for Children", price: "$50" },
  { name: "The Inner Journey (hypnotherapy)", price: "From $150" },
  { name: "Private Sound Immersion", price: "From $150" },
  { name: "Personalized Guidance", price: "$150" },
];

const programPrices = [
  {
    name: "Sound Practitioner Training",
    price: "$1,344 in full",
    href: site.links.soundTraining,
  },
  {
    name: "The Healer’s Emergence",
    price: "From $1,200",
    href: site.links.reikiMentorship,
  },
  {
    name: "The Embodied Healer",
    price: "From $1,700",
    href: site.links.mentorship,
  },
];

const priceRowClass = "flex items-baseline justify-between gap-4 py-2.5";
const priceClass = "shrink-0 text-right font-bold tabular-nums";

export const dynamic = "force-dynamic";

export default function GiftCertificatePage() {
  const holidayActive = isHolidayCampaignOpenForPurchase();
  const offer = getOfferBySlug("gift-certificate");
  if (!offer) notFound();

  const giftAmounts = getAvailablePurchaseOptions(offer).filter((amount) => !(holidayActive && amount.key === "gift-140" && APPROVED_HOLIDAY_RULES?.gift140 === "hidden"));

  return (
    <PageShell
      eyebrow="Gift Certificate"
      title={holidayActive ? "A Little Light Goes a Long Way" : "Give the gift of healing."}
      description={holidayActive ? "Give a little. Get a little. Receive up to $100 in complimentary healing credit when you purchase a gift certificate through December 15." : "Give someone you love a session, cover the cost of the program they’ve been saving for or help them take the next step toward it."}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section
          id="gift-amounts"
          className="rounded-[30px] border border-[var(--color-button-line)] bg-[var(--color-ivory)] p-6 sm:p-8"
        >
          <h2 className="display-section-title">Choose a gift amount.</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {giftAmounts.map((amount) => (
              <form key={amount.key} action="/api/checkout" method="post">
                <input type="hidden" name="slug" value={offer.slug} />
                <input type="hidden" name="optionKey" value={amount.key} />
                <button
                  type="submit"
                  className="button-pill w-full"
                  aria-describedby={holidayActive ? "holiday-gift-terms" : undefined}
                  aria-label={`Buy a ${amount.priceLabel} gift certificate${holidayActive && holidayBonusForOption(amount.key) ? ` and receive a ${formatHolidayMoney(holidayBonusForOption(amount.key))} complimentary promotional voucher` : ""}`}
                >
                  {amount.priceLabel}
                </button>
                {holidayActive && holidayBonusForOption(amount.key) > 0 ? <p className="mt-2 text-center text-sm font-semibold text-[var(--color-brown)]">+ {formatHolidayMoney(holidayBonusForOption(amount.key))} complimentary voucher</p> : null}
              </form>
            ))}
          </div>
          {holidayActive ? <HolidayGiftOrderForm /> : null}
          {holidayActive ? <HolidayGiftDisclosures /> : null}
        </section>

        <Image
          src="/homepage-images/gift-certificate-lantern.jpeg"
          alt="A candle glowing inside a lantern."
          width={1200}
          height={1500}
          sizes="(min-width: 1024px) 420px, 90vw"
          className="mx-auto hidden h-auto max-h-[20rem] w-full max-w-[25rem] rounded-[30px] object-cover sm:block lg:max-h-[26rem]"
        />
      </div>

      <section className="space-y-5" aria-labelledby="gift-price-guide">
        <h2 id="gift-price-guide" className="display-section-title">
          What your gift can cover
        </h2>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-[26px] border border-[var(--color-button-line)] bg-[var(--color-ivory)] p-6 sm:p-8">
            <h3 className="display-card-title">Private Sessions</h3>
            <dl className="mt-4 divide-y divide-[var(--color-button-line)] text-[var(--color-brown)]">
              {sessionPrices.map(({ name, price }) => (
                <div key={name} className={priceRowClass}>
                  <dt>{name}</dt>
                  <dd className={priceClass}>{price}</dd>
                </div>
              ))}
            </dl>
            <Link href={site.links.services} className="mt-4 inline-block font-semibold underline underline-offset-4">
              Explore healing sessions
            </Link>
          </div>
          <div className="rounded-[26px] border border-[var(--color-button-line)] bg-[var(--color-ivory)] p-6 sm:p-8">
            <h3 className="display-card-title">Training &amp; Mentorship</h3>
            <dl className="mt-4 divide-y divide-[var(--color-button-line)] text-[var(--color-brown)]">
              {programPrices.map(({ name, price, href }) => (
                <div key={name} className={priceRowClass}>
                  <dt>
                    <Link href={href} className="underline underline-offset-4">
                      {name}
                    </Link>
                  </dt>
                  <dd className={priceClass}>{price}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[var(--color-brown)]">
              <Link href={site.links.contact} className="font-semibold underline underline-offset-4">
                Contact Kate
              </Link>{" "}
              to gift a full program or apply a certificate toward tuition.
            </p>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
