import Link from "next/link";
import { redirect } from "next/navigation";
import { processCheckoutSessionConfirmation } from "@/lib/checkout-confirmation";
import { getEventBySlug } from "@/lib/events";
import { getOfferBySlug } from "@/lib/offers";
import { site } from "@/lib/site";

type CheckoutSuccessPageProps = {
  searchParams: Promise<{
    type?: string;
    slug?: string;
    eventSlug?: string;
    session_id?: string;
  }>;
};

export default async function CheckoutSuccessPage({
  searchParams,
}: CheckoutSuccessPageProps) {
  const { type, slug, eventSlug, session_id: sessionId } = await searchParams;
  // Enrollment is staged. A crafted success URL must not imply a purchase or trigger fulfillment.
  if (["reiki-master-mentorship", "reiki-master-program"].includes(slug ?? "")) {
    redirect("/reiki-master-program?enrollment=closed#enrollment");
  }
  const confirmationResult = sessionId
    ? await processCheckoutSessionConfirmation(sessionId, "success_page")
    : undefined;
  const offer = slug ? getOfferBySlug(slug) : undefined;
  const event = type === "event" ? getEventBySlug(eventSlug) : undefined;
  const isGiftCertificate = type !== "event" && offer?.slug === "gift-certificate";
  const giftPaymentStatus = confirmationResult?.paymentStatus ?? "unknown";
  const unconfirmedGift = isGiftCertificate && giftPaymentStatus !== "paid";

  const eyebrow = unconfirmedGift
    ? giftPaymentStatus === "pending" ? "Payment Pending" : "Payment Status Unavailable"
    : type === "event" ? "Ticket Confirmed" : "Payment Complete";
  const title = unconfirmedGift
    ? "Your payment is not confirmed yet."
    : event?.confirmationTitle ?? "You're in.";
  const description =
    (unconfirmedGift
      ? giftPaymentStatus === "pending"
        ? "Bank payments can take time to process. Your paid gift certificate will be emailed only after payment succeeds."
        : "We could not confirm your payment status right now. Please check your Stripe confirmation or contact Kate before trying another payment. Gift certificates are issued only after successful payment."
      : undefined) ?? event?.confirmationDescription ??
    (offer
      ? offer.slug === "gift-certificate"
        ? confirmationResult?.customerEmail === "sent" ||
          confirmationResult?.customerEmail === "already_sent"
          ? "Your gift certificate purchase has been received. A printable certificate PDF with its unique code should be on its way to your email now."
          : "Your gift certificate purchase has been received. If the printable certificate PDF does not arrive shortly, please contact Kate and she will send it personally."
        : offer.slug === "reiki-rising"
          ? "Your Reiki Rising enrollment has been received. A Stripe receipt should arrive separately, and your welcome email will include next steps, including how to prepare, what to purchase, and how to access the student portal."
        : `Your payment for ${offer.name} has been received. A Stripe confirmation should be on its way to your email now.`
      : "Your payment has been received. A Stripe confirmation should be on its way to your email now.");
  const primaryHref =
    event?.detailHref ??
    (offer?.slug === "reiki-rising"
      ? "/account"
      : offer?.slug === "sound-training"
        ? site.links.soundTraining
      : offer
        ? `/checkout/${offer.slug}`
        : "/account");
  const primaryLabel =
    event
      ? "Back to Event Details"
      : offer?.slug === "reiki-rising"
        ? "Go to Student Portal"
      : offer
        ? "Back to Offer Details"
        : "Go to Member Area";
  const secondaryHref =
    event ? site.links.events : offer ? site.links.courses : site.links.courses;
  const secondaryLabel = event ? "Browse Events" : "Back to Catalog";

  return (
    <main className="mx-auto flex min-h-[calc(100vh-82px)] w-full max-w-[900px] flex-col justify-center px-4 py-16 text-center sm:px-6">
      <span className="mb-4 inline-block text-[0.72rem] font-bold uppercase tracking-[0.18em] text-[var(--color-muted)]">
        {eyebrow}
      </span>
      <h1 className="display-page-title">
        {title}
      </h1>
      <p className="mx-auto mt-5 max-w-[38rem] text-[1.04rem] text-[var(--color-muted)]">
        {description}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href={primaryHref}
          className="button-pill"
        >
          {primaryLabel}
        </Link>
        <Link
          href={secondaryHref}
          className="button-pill"
        >
          {secondaryLabel}
        </Link>
      </div>
    </main>
  );
}
