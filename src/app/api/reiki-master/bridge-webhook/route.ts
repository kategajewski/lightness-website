import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe/server";
import { isReikiMasterBridgeApproved } from "@/lib/reiki-master-bridge";
import { processReikiMasterBridgeSession } from "@/lib/reiki-master-bridge-server";

export async function POST(request: Request) {
  if (!isReikiMasterBridgeApproved()) return NextResponse.json({ error: "Bridge payment processing is awaiting approval." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const secret = process.env.STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Bridge webhook verification is not configured." }, { status: 500 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing Stripe signature." }, { status: 400 });
  const stripe = await getStripe();
  if (!stripe) return NextResponse.json({ error: "Bridge payment verification is unavailable." }, { status: 500 });
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(await request.text(), signature, secret); }
  catch { return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 }); }
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.purchaseType === "reiki_master_bridge") {
      try {
        const result = await processReikiMasterBridgeSession(session.id, { eventId: event.id, eventCreated: event.created, eventType: "checkout.session.completed" });
        if (result.status === "manual_review" || result.status === "closed") return NextResponse.json({ error: "Bridge confirmation requires review." }, { status: 500 });
      } catch { return NextResponse.json({ error: "Bridge confirmation could not be completed. Please retry." }, { status: 500 }); }
    }
  }
  return NextResponse.json({ received: true });
}
