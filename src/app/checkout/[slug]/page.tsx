import Link from "next/link";
import styles from "@/components/portal-redesign.module.css";
import { HolidayGiftDisclosures } from "@/components/holiday-gift-promotion";
import { HolidayGiftOrderForm } from "@/components/holiday-gift-order-form";
import { APPROVED_HOLIDAY_RULES, formatHolidayMoney, holidayBonusForOption, isHolidayCampaignOpenForPurchase } from "@/lib/holiday-gift-campaign";
import { notFound, redirect } from "next/navigation";
import {
  getAvailablePurchaseOptions,
  getCheckoutReadiness,
  getOfferBySlug,
} from "@/lib/offers";
import { REIKI_RISING_AGREEMENT_PATH } from "@/lib/reiki-rising-agreement";
import { site } from "@/lib/site";

type CheckoutPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ agreement?: string }>;
};

export const dynamic = "force-dynamic";

export default async function CheckoutPage({
  params,
  searchParams,
}: CheckoutPageProps) {
  const { slug } = await params;
  if (["reiki-master-mentorship", "reiki-master-program"].includes(slug)) redirect("/reiki-master-program/inquire");
  if (slug === "reiki-rising") redirect("/reiki-rising");
  const query = await searchParams;
  const offer = getOfferBySlug(slug);

  if (!offer) {
    notFound();
  }

  const readiness = getCheckoutReadiness(offer);
  const isMembership = offer.slug === "monthly-membership";
  const isSoundTraining = offer.slug === "sound-training";
  const isGiftCertificate = offer.slug === "gift-certificate";
  const isReikiRising = offer.slug === "reiki-rising";
  const holidayActive = isGiftCertificate && isHolidayCampaignOpenForPurchase();
  const availableOptions = getAvailablePurchaseOptions(offer).filter((option) => !(holidayActive && option.key === "gift-140" && APPROVED_HOLIDAY_RULES?.gift140 === "hidden"));
  const hasOptions = availableOptions.length > 0;
  const checkoutFeatures = offer.features;
  const currentPriceLabel = isReikiRising
    ? availableOptions.map((option) => option.priceLabel).join(" or ")
    : offer.priceLabel;

  return (
    <main className={styles.checkout}>
      <div className={styles.libraryBackdrop} />
      <section className={styles.checkoutGrid}>
        <div>
          <span className={styles.eyebrow}>
            Checkout
          </span>
          <h1 className="display-page-title">
            {offer.name}
          </h1>
          <p className="mt-5 max-w-[36rem] text-[1.03rem] text-[var(--color-muted)]">
            {offer.description}
          </p>
          <div
            className={styles.checkoutPhoto}
            style={{
              backgroundImage: `linear-gradient(180deg, rgba(76,58,48,0.08), rgba(76,58,48,0.22)), url('${offer.image}')`,
            }}
          />
        </div>

        <div className={styles.checkoutPanel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <strong className="text-[1.05rem]">
              {currentPriceLabel || offer.priceLabel}
            </strong>
            <span className={styles.statusBadge}>
              {isReikiRising || isSoundTraining
                ? "Enrollment"
                : offer.format === "subscription"
                  ? "Recurring"
                : offer.format === "inquiry"
                  ? "Waitlist"
                  : "One-time"}
            </span>
          </div>

          <p className="mt-4 text-[var(--color-muted)]">{offer.audience}</p>

          <ul className="mt-6 grid gap-3 text-[var(--color-muted)]">
            {checkoutFeatures.map((feature) => (
              <li key={feature} className="flex gap-3">
                <span className={styles.listDot} />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <div className={styles.checkoutNote}>
            <strong className="block text-[1.02rem]">
              {readiness.checkoutReady
                ? isMembership
                  ? "Ready to complete your membership"
                  : isSoundTraining
                    ? "Ready to reserve your training spot"
                    : isGiftCertificate
                      ? "Choose the gift amount that feels right"
                    : isReikiRising
                      ? "Ready to reserve your Reiki Rising place"
                      : "Ready to complete your purchase"
                : isMembership
                  ? "Checkout will open here soon"
                  : isSoundTraining
                    ? "Registration support"
                    : isGiftCertificate
                      ? "Gift checkout will open here soon"
                  : "Checkout will open here soon"}
            </strong>
            <p className="mt-3 text-[var(--color-muted)]">
              {readiness.checkoutReady
                ? isSoundTraining
                  ? "Choose your tuition option below. Both include the full January 29–31 training, your manual and hands-on guidance."
                  : isGiftCertificate
                    ? "Choose one of the gift amounts below to purchase a certificate for someone you love."
                  : isReikiRising
                    ? "Choose the enrollment option that feels best for you."
                    : "Your secure payment flow is connected and ready."
                : isMembership
                  ? "This page is being prepared for live recurring checkout. In the meantime, you can review the membership details and return to the membership page for the full offer overview."
                  : isSoundTraining
                    ? "Online payment is temporarily unavailable. Please contact Kate for help reserving your place."
                    : isGiftCertificate
                      ? "This gift certificate checkout is being finalized. In the meantime, you can return to the gift certificate page for more details."
                  : "This checkout page is being prepared for live payment. In the meantime, you can return to the main offer page for full details."}
            </p>
          </div>

          {holidayActive ? <HolidayGiftDisclosures /> : null}

          {hasOptions ? (
            <div className="mt-6 grid gap-4">
              {isReikiRising ? (
                <form action="/api/checkout" method="post" className="grid gap-5">
                  <input type="hidden" name="slug" value={offer.slug} />

                  <fieldset className="grid gap-4">
                    <legend className="sr-only">Choose your tuition option</legend>
                    {availableOptions.map((option) => (
                      <label
                        key={option.key}
                        className={styles.checkoutChoice}
                      >
                        <input
                          type="radio"
                          name="optionKey"
                          value={option.key}
                          required
                          className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-text)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center justify-between gap-3">
                            <strong className="text-[1.02rem]">
                              {option.label}
                            </strong>
                            <span className={styles.statusBadge}>
                              {option.priceLabel}
                            </span>
                          </span>
                          <span className="mt-3 block text-[var(--color-muted)]">
                            {option.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </fieldset>

                  <div className={styles.resourceCard}>
                    <strong className="block text-[1.02rem]">
                      Enrollment agreement
                    </strong>
                    <p className="mt-2 text-[0.94rem] leading-relaxed text-[var(--color-muted)]">
                      Please review the agreement and enter your full name before
                      continuing to secure payment.
                    </p>

                    <label className="mt-5 block text-[0.9rem] font-semibold text-[var(--color-text)]">
                      Full name for your enrollment agreement
                      <input
                        type="text"
                        name="agreementFullName"
                        autoComplete="name"
                        minLength={2}
                        maxLength={160}
                        required
                        className={styles.agreementInput}
                      />
                    </label>

                    <label className="mt-5 flex cursor-pointer items-start gap-3 text-[0.9rem] leading-relaxed text-[var(--color-muted)]">
                      <input
                        type="checkbox"
                        name="agreementAccepted"
                        value="yes"
                        required
                        className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-text)]"
                      />
                      <span>
                        I have read and agree to the{" "}
                        <Link
                          href={REIKI_RISING_AGREEMENT_PATH}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[var(--color-text)] underline underline-offset-2"
                        >
                          Reiki Rising Enrollment Agreement
                        </Link>
                        ,{" "}
                        <Link
                          href={site.links.refundPolicy}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[var(--color-text)] underline underline-offset-2"
                        >
                          Refund Policy
                        </Link>{" "}
                        and{" "}
                        <Link
                          href={site.links.terms}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[var(--color-text)] underline underline-offset-2"
                        >
                          Terms
                        </Link>
                        . I understand the total tuition and authorize the
                        payment option I selected. If I select a payment plan, I
                        understand that it is a fixed installment commitment to
                        the full tuition. It ends after the final payment and
                        does not renew.
                      </span>
                    </label>

                    <label className="mt-4 flex cursor-pointer items-start gap-3 text-[0.88rem] leading-relaxed text-[var(--color-muted)]">
                      <input
                        type="checkbox"
                        name="mediaReleaseAccepted"
                        value="yes"
                        className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-text)]"
                      />
                      <span>
                        Optional: I give The Lightness of Being permission to
                        use photographs, video clips or testimonials featuring
                        me for educational or promotional purposes. Declining
                        this permission does not affect my participation.
                      </span>
                    </label>

                    {query.agreement === "required" ? (
                      <p
                        role="alert"
                        className={styles.error}
                      >
                        Please choose a tuition option, enter your full name and
                        accept the enrollment terms before continuing.
                      </p>
                    ) : null}
                  </div>

                  {readiness.checkoutReady ? (
                    <button type="submit" className="button-pill justify-center">
                      Continue to Secure Payment
                    </button>
                  ) : (
                    <Link
                      href={readiness.currentFallbackHref}
                      className="button-pill justify-center"
                    >
                      Review Offer Details
                    </Link>
                  )}
                </form>
              ) : (
                availableOptions.map((option) => (
                  <div
                    key={option.key}
                    className={styles.resourceCard}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <strong className="text-[1.02rem]">{option.label}</strong>
                      <span className={styles.statusBadge}>
                        {option.priceLabel}
                      </span>
                    </div>
                    <p className="mt-3 text-[var(--color-muted)]">
                      {option.description}
                    </p>
                    {holidayActive && holidayBonusForOption(option.key) > 0 ? <p className="mt-3 font-semibold text-[var(--color-brown)]">Includes a separate {formatHolidayMoney(holidayBonusForOption(option.key))} complimentary promotional voucher at no additional charge.</p> : null}
                    <div className="mt-4">
                      {readiness.checkoutReady &&
                      (option.stripePriceId || option.amountCents) ? (
                        <form action="/api/checkout" method="post">
                          <input type="hidden" name="slug" value={offer.slug} />
                          <input
                            type="hidden"
                            name="optionKey"
                            value={option.key}
                          />
                          <button type="submit" className="button-pill">
                            {isGiftCertificate
                              ? `Choose ${option.priceLabel}`
                              : `Continue with ${option.label}`}
                          </button>
                        </form>
                      ) : (
                        <Link
                          href={readiness.currentFallbackHref}
                          className="button-pill"
                        >
                          Review Offer Details
                        </Link>
                      )}
                    </div>
                  </div>
                ))
              )}

              {holidayActive ? <HolidayGiftOrderForm /> : null}
              <div className="flex flex-wrap gap-3">
                <Link
                  href={
                    isMembership
                      ? site.links.membership
                      : isSoundTraining
                        ? site.links.soundTraining
                        : offer.slug === "gift-certificate"
                          ? site.links.giftCertificate
                          : site.links.courses
                  }
                  className="button-pill"
                >
                  {isMembership
                    ? "Back to Membership"
                    : isSoundTraining
                      ? "Back to Sound Training"
                      : offer.slug === "gift-certificate"
                        ? "Back to Gift Certificates"
                        : "Back to Catalog"}
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap gap-3">
              {readiness.checkoutReady ? (
                <form action="/api/checkout" method="post">
                  <input type="hidden" name="slug" value={offer.slug} />
                  <button
                    type="submit"
                    className="button-pill"
                  >
                    {isGiftCertificate
                      ? "Continue to Gift Checkout"
                      : "Continue to Payment"}
                  </button>
                </form>
              ) : (
                <Link
                  href={readiness.currentFallbackHref}
                  className="button-pill"
                >
                  {isMembership
                    ? "View Membership Details"
                    : isSoundTraining
                      ? "View Training Details"
                      : isGiftCertificate
                        ? "Return to Gift Certificate Details"
                      : "Return to Offer Details"}
                </Link>
              )}

              <Link
                href={
                  isMembership
                    ? site.links.membership
                    : isSoundTraining
                      ? site.links.soundTraining
                      : isGiftCertificate
                        ? site.links.giftCertificate
                        : site.links.courses
                }
                className="button-pill"
              >
                {isMembership
                  ? "Back to Membership"
                  : isSoundTraining
                    ? "Back to Sound Training"
                    : isGiftCertificate
                      ? "Back to Gift Certificates"
                      : "Back to Catalog"}
              </Link>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
