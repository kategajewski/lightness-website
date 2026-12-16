import { NextResponse } from "next/server";
import { addHolidayCheckoutMetadata, isHolidayCampaignOpenForPurchase } from "@/lib/holiday-gift-campaign";
import { parseHolidayGiftOrder } from "@/lib/holiday-gift-order";
import { env, integrations } from "@/lib/env";
import { getOfferBySlug, isPurchaseOptionAvailable } from "@/lib/offers";
import { REIKI_RISING_AGREEMENT_VERSION } from "@/lib/reiki-rising-agreement";

export async function POST(request: Request) {
  const origin = env.siteUrl.replace(/\/$/, "");
  const formData = await request.formData();
  const slug = String(formData.get("slug") ?? "");
  // Master mentorship enrollment is staged. Direct posts cannot reach Stripe.
  if (["reiki-master-mentorship", "reiki-master-program"].includes(slug)) {
    return NextResponse.redirect(`${origin}/reiki-master-program/inquire`, { status: 303 });
  }
  // Public enrollment is closed. Existing invoices, subscriptions and access remain active.
  if (slug === "reiki-rising") {
    return NextResponse.redirect(`${origin}/reiki-rising`, { status: 303 });
  }
  const optionKey = String(formData.get("optionKey") ?? "");
  const agreementFullName = String(
    formData.get("agreementFullName") ?? "",
  )
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 160);
  const agreementAccepted = formData.get("agreementAccepted") === "yes";
  const mediaReleaseAccepted =
    formData.get("mediaReleaseAccepted") === "yes";
  const offer = getOfferBySlug(slug);

  if (!offer) {
    return NextResponse.redirect(`${origin}/courses`, { status: 303 });
  }

  const selectedOption = offer.purchaseOptions?.find(
    (option) =>
      option.key === optionKey && isPurchaseOptionAvailable(option),
  );

  const holidayActive = isHolidayCampaignOpenForPurchase();
  const giftOrder = offer.slug === "gift-certificate"
    ? parseHolidayGiftOrder({
        optionKey,
        customAmount: String(formData.get("customAmount") ?? ""),
        quantity: String(formData.get("quantity") ?? "1"),
      }, {
        campaignActive: holidayActive,
        options: (offer.purchaseOptions ?? []).filter((option) => isPurchaseOptionAvailable(option)),
      })
    : null;

  if (offer.slug === "gift-certificate" && !giftOrder) {
    return NextResponse.redirect(`${origin}/gift-certificate?order=invalid`, { status: 303 });
  }

  if (offer.purchaseOptions?.length && !selectedOption && !giftOrder?.isCustom) {
    const redirectPath =
      offer.slug === "reiki-rising"
        ? `${origin}/checkout/${offer.slug}?agreement=required`
        : `${origin}/checkout/${offer.slug}`;

    return NextResponse.redirect(redirectPath, {
      status: 303,
    });
  }

  const requiresEnrollmentAgreement = offer.slug === "reiki-rising";

  if (
    requiresEnrollmentAgreement &&
    (!agreementAccepted || agreementFullName.length < 2)
  ) {
    return NextResponse.redirect(
      `${origin}/checkout/${offer.slug}?agreement=required`,
      { status: 303 },
    );
  }

  const selectedAmountCents = giftOrder
    ? giftOrder.unitAmountCents
    : selectedOption?.amountCents;
  const canCreateInlinePrice = Boolean(selectedAmountCents);
  // Gift certificates always charge their validated face value. Saved Stripe
  // Price IDs may belong to a different account mode or an older denomination.
  const selectedPriceId = giftOrder
    ? undefined
    : selectedOption?.stripePriceId || (canCreateInlinePrice ? undefined : offer.stripePriceId);
  const checkoutMode =
    selectedOption?.mode ||
    (offer.format === "subscription" ? "subscription" : "payment");

  if (
    !(giftOrder ? Boolean(env.stripeSecretKey) : integrations.stripe) ||
    (!selectedPriceId && !canCreateInlinePrice) ||
    !env.stripeSecretKey
  ) {
    return NextResponse.redirect(`${origin}/checkout/${offer.slug}`, {
      status: 303,
    });
  }

  const body = new URLSearchParams({
    mode: checkoutMode,
    "line_items[0][quantity]": String(giftOrder?.quantity ?? 1),
    "metadata[purchaseType]": "offer",
    "metadata[offerSlug]": offer.slug,
    "metadata[optionKey]": giftOrder?.optionKey ?? selectedOption?.key ?? "",
    success_url: `${origin}/checkout/success?type=offer&slug=${encodeURIComponent(
      offer.slug,
    )}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/checkout/cancel?type=offer&slug=${encodeURIComponent(
      offer.slug,
    )}`,
  });

  if (offer.slug === "reiki-rising") {
    body.set("allow_promotion_codes", "true");
  }

  if (requiresEnrollmentAgreement) {
    const acceptedAt = new Date().toISOString();

    body.set("metadata[agreementAccepted]", "true");
    body.set(
      "metadata[agreementVersion]",
      REIKI_RISING_AGREEMENT_VERSION,
    );
    body.set("metadata[agreementAcceptedAt]", acceptedAt);
    body.set("metadata[agreementFullName]", agreementFullName);
    body.set(
      "metadata[mediaReleaseAccepted]",
      mediaReleaseAccepted ? "true" : "false",
    );

    if (checkoutMode === "subscription") {
      body.set("subscription_data[metadata][agreementAccepted]", "true");
      body.set(
        "subscription_data[metadata][agreementVersion]",
        REIKI_RISING_AGREEMENT_VERSION,
      );
      body.set(
        "subscription_data[metadata][agreementAcceptedAt]",
        acceptedAt,
      );
      body.set(
        "subscription_data[metadata][agreementFullName]",
        agreementFullName,
      );
      body.set(
        "subscription_data[metadata][mediaReleaseAccepted]",
        mediaReleaseAccepted ? "true" : "false",
      );
    } else {
      body.set("payment_intent_data[metadata][agreementAccepted]", "true");
      body.set(
        "payment_intent_data[metadata][agreementVersion]",
        REIKI_RISING_AGREEMENT_VERSION,
      );
      body.set(
        "payment_intent_data[metadata][agreementAcceptedAt]",
        acceptedAt,
      );
      body.set(
        "payment_intent_data[metadata][agreementFullName]",
        agreementFullName,
      );
      body.set(
        "payment_intent_data[metadata][mediaReleaseAccepted]",
        mediaReleaseAccepted ? "true" : "false",
      );
    }
  }

  if (selectedOption?.installmentCount) {
    body.set(
      "metadata[installmentCount]",
      String(selectedOption.installmentCount),
    );
    body.set("metadata[fixedInstallmentPlan]", "true");
    body.set("subscription_data[metadata][purchaseType]", "offer");
    body.set("subscription_data[metadata][offerSlug]", offer.slug);
    body.set(
      "subscription_data[metadata][optionKey]",
      selectedOption.key,
    );
    body.set(
      "subscription_data[metadata][installmentCount]",
      String(selectedOption.installmentCount),
    );
    body.set(
      "subscription_data[metadata][fixedInstallmentPlan]",
      "true",
    );
  }

  if (selectedPriceId) {
    body.set("line_items[0][price]", selectedPriceId);
  } else if (selectedAmountCents) {
    body.set("line_items[0][price_data][currency]", "usd");
    body.set(
      "line_items[0][price_data][unit_amount]",
      String(selectedAmountCents),
    );
    body.set(
      "line_items[0][price_data][product_data][name]",
      giftOrder
        ? `${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(giftOrder.unitAmountCents / 100)} Gift Certificate`
        : selectedOption?.label || offer.name,
    );

    if (checkoutMode === "subscription") {
      body.set(
        "line_items[0][price_data][recurring][interval]",
        "month",
      );
      body.set(
        "line_items[0][price_data][product_data][description]",
        selectedOption?.initialPaymentCents ? selectedOption.description : `${selectedOption?.installmentCount} monthly payments. Billing ends automatically after the final payment.`,
      );
    }
  }

  // A one-time top-up applies only to the first invoice: $222.22 + $110.78 = $333.
  // The existing fixed schedule keeps six monthly cycles, including today's payment.
  if (checkoutMode === "subscription" && selectedOption?.initialPaymentCents && selectedAmountCents) {
    const initialTopUp = selectedOption.initialPaymentCents - selectedAmountCents;
    if (initialTopUp > 0) {
      body.set("line_items[1][quantity]", "1");
      body.set("line_items[1][price_data][currency]", "usd");
      body.set("line_items[1][price_data][unit_amount]", String(initialTopUp));
      body.set("line_items[1][price_data][product_data][name]", "First-payment balance (brings today's total to $333)");
    }
    body.set("custom_text[submit][message]", selectedOption.description);
    body.set("metadata[initialPaymentCents]", String(selectedOption.initialPaymentCents));
  }

  if (giftOrder) {
    body.set("metadata[giftUnitAmountCents]", String(giftOrder.unitAmountCents));
    body.set("metadata[giftQuantity]", String(giftOrder.quantity));
    body.set("metadata[giftTotalAmountCents]", String(giftOrder.totalAmountCents));
    if (holidayActive) {
      addHolidayCheckoutMetadata(body, {
        key: giftOrder.optionKey,
        amountCents: giftOrder.unitAmountCents,
        purchaseCents: giftOrder.totalAmountCents,
        quantity: giftOrder.quantity,
      });
    }
  }

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.stripeSecretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  if (!response.ok) {
    return NextResponse.redirect(`${origin}/checkout/${offer.slug}`, {
      status: 303,
    });
  }

  const session = (await response.json()) as { url?: string };

  return NextResponse.redirect(
    session.url ?? `${origin}/checkout/${offer.slug}`,
    { status: 303 },
  );
}
