import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(
  fs.readFileSync(new URL("../src/lib/stripe-purchase-alert.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText;

function fixture(overrides = {}) {
  const charge = {
    object: "charge", id: "ch_Synthetic123", livemode: true, paid: true,
    captured: true, status: "succeeded", amount: 27463, amount_captured: 27463,
    currency: "usd", created: 1797900000, payment_intent: "pi_Synthetic123",
    billing_details: { name: "Sample Buyer", email: "buyer@example.invalid" },
    customer: { id: "cus_Synthetic123", name: "Sample Buyer", email: "buyer@example.invalid" },
    metadata: {}, ...overrides,
  };
  const state = { sent: new Set(), attempts: [], mailError: false, sessions: [], invoice: null };
  const db = {
    from(name) {
      assert.equal(name, "stripe_purchase_alerts");
      return {
        select: () => ({
          eq: (key, id) => {
            assert.equal(key, "charge_id");
            return { maybeSingle: async () => ({
              data: state.sent.has(id) ? { charge_id: id } : null, error: null,
            }) };
          },
        }),
        async upsert(row) {
          state.sent.add(row.charge_id);
          return { error: null };
        },
      };
    },
  };
  const stripe = {
    charges: { async retrieve(id) {
      assert.equal(id, charge.id);
      return structuredClone(charge);
    } },
    checkout: { sessions: { async list({ payment_intent }) {
      assert.equal(payment_intent, charge.payment_intent);
      return { data: structuredClone(state.sessions) };
    } } },
    invoices: { async retrieve(id) {
      assert.equal(id, state.invoice.id);
      return structuredClone(state.invoice);
    } },
    invoicePayments: { async list({ payment, expand }) {
      assert.equal(payment.type, "payment_intent");
      assert.equal(payment.payment_intent, charge.payment_intent);
      assert.ok(expand.includes("data.invoice"));
      return { data: state.invoice ? [{ invoice: structuredClone(state.invoice) }] : [] };
    } },
  };
  const dependencies = {
    "server-only": {},
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => db },
    "@/lib/email": { async sendPurchaseOwnerNotificationEmail(purchase, id) {
      state.attempts.push({ purchase, id });
      if (state.mailError) throw new Error("Synthetic provider failure");
      return { skipped: false };
    } },
  };
  const exports = {};
  vm.compileFunction(source, ["exports", "require"])(exports, (name) => {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`);
    return dependencies[name];
  });
  function run(type = "charge.succeeded", overrides = {}) {
    const event = {
      id: "evt_Synthetic123", type, livemode: true, created: charge.created,
      data: { object: { ...charge, customer: charge.customer?.id } }, ...overrides,
    };
    return exports.handleStripePurchaseAlert(event, stripe);
  }
  return { charge, state, run, stripe };
}

test("an installment without a Checkout session alerts once even with distinct Stripe event IDs", async () => {
  const { run, charge, state } = fixture({ description: "Subscription update" });
  await run();
  await run("charge.succeeded", { id: "evt_Retry123" });
  await run("charge.captured", { id: "evt_Captured123" });
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].id, charge.id);
  assert.equal(state.attempts[0].purchase.amount_total, 27463);
  assert.equal(state.attempts[0].purchase.customer_details.email, "buyer@example.invalid");
  assert.ok(state.sent.has(charge.id));
});

for (const legacy of [true, false]) {
  test(`Master installment resolves through ${legacy ? "the 2017 charge invoice field" : "an expanded invoice payment"}`, async () => {
    const { run, charge, state, stripe } = fixture({ billing_details: null });
    state.invoice = {
      id: "in_Synthetic123", customer_email: "student@example.invalid", customer_name: "Sample Student",
      parent: { subscription_details: { metadata: {
        purchaseType: "reiki_master_program", paymentOption: "plan-8", tuitionTotalCents: "219700",
      } } },
      lines: { data: [{ description: "Reiki Rising tuition installment" }] },
    };
    if (legacy) {
      // Old events have the invoice ID but omit fields now returned on the current Charge.
      stripe.invoicePayments = undefined;
      const { id, livemode, paid, captured, status } = charge;
      await run("charge.succeeded", { data: { object: {
        object: "charge", id, livemode, paid, captured, status, invoice: state.invoice.id,
      } } });
    } else {
      await run();
    }
    assert.equal(state.attempts.length, 1);
    const { purchase } = state.attempts[0];
    assert.equal(purchase.id, state.invoice.id);
    assert.equal(purchase.customer_details.email, state.invoice.customer_email);
    assert.equal(purchase.metadata.purchaseType, "reiki_master_program");
    assert.equal(purchase.amount_total, 27463);
  });
}

test("an older event lacking status fields still requires verification of the live charge", async () => {
  const { run, state, charge } = fixture();
  await run("charge.succeeded", { data: { object: { id: charge.id, object: "charge" } } });
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].purchase.amount_total, 27463);
});

test("a legacy captured charge uses the actual capture amount, even without a PaymentIntent", async () => {
  const { run, state } = fixture({ id: "py_Legacy123", payment_intent: null, amount: 45000, amount_captured: 32000 });
  await run("charge.captured");
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].purchase.amount_total, 32000);
});

test("a website purchase keeps its Checkout order details for the owner alert", async () => {
  const { run, state, charge } = fixture();
  state.sessions.push({
    id: "cs_live_Synthetic123", livemode: true, mode: "payment", status: "complete",
    payment_status: "paid", amount_total: charge.amount_captured, currency: charge.currency,
    customer_details: charge.billing_details, payment_intent: charge.payment_intent,
    metadata: { purchaseType: "offer", offerSlug: "gift-certificate" },
  });
  await run();
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].purchase.metadata.offerSlug, "gift-certificate");
  assert.equal(state.attempts[0].purchase.id, state.sessions[0].id);
});

test("a successful direct payment still alerts if the optional Checkout lookup fails", async () => {
  const { run, charge, state, stripe } = fixture({ billing_details: null });
  stripe.checkout.sessions.list = async () => { throw new Error("Optional lookup unavailable"); };
  await run();
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].purchase.customer_details.email, charge.customer.email);
  assert.equal(state.attempts[0].purchase.amount_total, charge.amount_captured);
});

test("the retrieved charge must independently confirm a live payment with captured funds", async () => {
  for (const patch of [{ livemode: false }, { amount_captured: 0 }, { captured: false }, { paid: false }]) {
    const { run, state, stripe, charge } = fixture();
    stripe.charges.retrieve = async () => ({ ...charge, ...patch });
    await run();
    assert.equal(state.attempts.length, 0);
    assert.equal(state.sent.size, 0);
  }
});

test("unpaid, failed, uncaptured and test payments never notify or record a delivery", async () => {
  for (const patch of [
    { paid: false }, { status: "failed", paid: false }, { captured: false, amount_captured: 0 },
    { livemode: false },
  ]) {
    const { run, state } = fixture(patch);
    await run("charge.succeeded", { livemode: patch.livemode ?? true });
    assert.equal(state.attempts.length, 0);
    assert.equal(state.sent.size, 0);
  }
});

test("checkout and invoice callbacks, failed charges and test events cannot double-send", async () => {
  const { run, state } = fixture();
  for (const type of ["checkout.session.completed", "invoice.paid", "charge.failed"]) await run(type);
  await run("charge.succeeded", { livemode: false });
  assert.equal(state.attempts.length, 0);
  assert.equal(state.sent.size, 0);
});

test("a provider failure stays retryable and reuses the same charge identifier", async () => {
  const { run, charge, state } = fixture();
  state.mailError = true;
  await assert.rejects(run(), /Synthetic provider failure/);
  assert.equal(state.sent.size, 0);
  state.mailError = false;
  await run();
  await run();
  assert.deepEqual(state.attempts.map(({ id }) => id), [charge.id, charge.id]);
  assert.ok(state.sent.has(charge.id));
});
