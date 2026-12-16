import "server-only";
import type Stripe from "stripe";
import { env, integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe/server";
import { getVerifiedReikiMasterStripeLiveMode } from "@/lib/reiki-master-checkout-server";
import { reikiMasterCheckoutOrigin } from "@/lib/reiki-master-checkout";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { isReikiMasterPaymentCareApproved, getReikiMasterPaymentPortalConfigurationId } from "@/lib/reiki-master-payment-care";

type Account = { id: string; enrollment_id: string; student_email: string; subscription_id: string; customer_id: string; stripe_livemode: boolean };
type Customer = { id: string; livemode?: boolean; deleted?: boolean | void; invoice_settings?: { default_payment_method?: string | { id: string } | null } };
type Subscription = { id: string; livemode: boolean; customer: string | { id: string }; default_payment_method?: string | { id: string } | null; schedule?: string | { id: string } | null; metadata: Record<string, string> };
type Configuration = Pick<Stripe.BillingPortal.Configuration, "id" | "active" | "livemode" | "features" | "login_page">;
type PortalDependencies = {
  approved: () => boolean;
  currentStudent: () => Promise<{ email: string } | null>;
  expectedLiveMode: () => boolean | null;
  configurationId: string;
  siteUrl: string;
  rpc: (name: string, input: Record<string, unknown>) => Promise<unknown>;
  retrieveConfiguration: (id: string) => Promise<Configuration>;
  retrieveCustomer: (id: string) => Promise<Customer>;
  retrieveSubscription: (id: string) => Promise<Subscription>;
  retrievePaymentMethod: (id: string) => Promise<{ id: string; customer: string | { id: string } | null; type: string; livemode: boolean }>;
  createPortalSession: (params: Stripe.BillingPortal.SessionCreateParams, idempotencyKey: string) => Promise<{ id: string; url: string; livemode: boolean; customer: string | null; configuration: string | { id: string } }>;
  applyPaymentMethod: (input: { subscription: Subscription; paymentMethodId: string; idempotencyKey: string }) => Promise<void>;
};
function id(value: string | { id: string } | null | undefined) { return typeof value === "string" ? value : value?.id; }
function record(value: unknown) { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; }
function validUuid(value: string) { return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value); }

export function createReikiMasterPaymentPortalService(dependencies: PortalDependencies) {
  async function ownAccount() {
    if (!dependencies.approved()) return null;
    const student = await dependencies.currentStudent();
    const email = student?.email.trim().toLowerCase();
    if (!email) return null;
    const row = record(await dependencies.rpc("lookup_reiki_master_student_payment_account", { student_email: email }));
    if (!row || row.student_email !== email || typeof row.customer_id !== "string" || !/^cus_[A-Za-z0-9_]+$/.test(row.customer_id) ||
      typeof row.subscription_id !== "string" || !/^sub_[A-Za-z0-9_]+$/.test(row.subscription_id) || typeof row.stripe_livemode !== "boolean") return null;
    return row as unknown as Account;
  }
  function mode(account: Account) {
    const expected = dependencies.expectedLiveMode();
    if (typeof expected !== "boolean" || account.stripe_livemode !== expected) throw new Error("Payment mode verification failed");
    return expected;
  }
  async function ownUpdate(updateId: string) {
    const account = await ownAccount();
    if (!account || !validUuid(updateId)) return null;
    const update = record(await dependencies.rpc("lookup_reiki_master_payment_update", { student_email: account.student_email, update_id: updateId }));
    if (!update || update.account_id !== account.id) return null;
    return { account, update };
  }
  return {
    loadReikiMasterStudentPaymentAccount: ownAccount,
    loadReikiMasterPaymentUpdate: ownUpdate,
    async createReikiMasterPaymentMethodSession() {
      if (!dependencies.approved()) return { status: "closed" as const };
      const account = await ownAccount();
      if (!account) return { status: "unavailable" as const };
      const expected = mode(account);
      if (!/^bpc_[A-Za-z0-9_]+$/.test(dependencies.configurationId)) throw new Error("A reviewed payment-only portal configuration is required");
      const configuration = await dependencies.retrieveConfiguration(dependencies.configurationId);
      if (!configuration.active || configuration.id !== dependencies.configurationId || configuration.livemode !== expected || configuration.login_page?.enabled === true ||
        configuration.features.payment_method_update?.enabled !== true || Object.entries(configuration.features).some(([key, value]) => key !== "payment_method_update" && value.enabled !== false)) throw new Error("The billing portal configuration includes unapproved features");
      const customer = await dependencies.retrieveCustomer(account.customer_id);
      if (customer.deleted || customer.id !== account.customer_id || customer.livemode !== expected) throw new Error("The payment customer could not be verified");
      const update = record(await dependencies.rpc("create_reiki_master_payment_update", { student_email: account.student_email, account_id: account.id, baseline_payment_method_id: id(customer.invoice_settings?.default_payment_method) ?? null }));
      if (!update || typeof update.id !== "string" || !validUuid(update.id)) throw new Error("Payment update could not be prepared");
      const origin = reikiMasterCheckoutOrigin(dependencies.siteUrl);
      const returnUrl = `${origin}/account/reiki-master-payments?updated=${update.id}`;
      const session = await dependencies.createPortalSession({ customer: account.customer_id, configuration: configuration.id,
        return_url: `${origin}/account/reiki-master-payments`, flow_data: { type: "payment_method_update", after_completion: { type: "redirect", redirect: { return_url: returnUrl } } } }, `master-payment-update-${update.id}`);
      const url = new URL(session.url);
      if (session.livemode !== expected || session.customer !== account.customer_id || id(session.configuration) !== configuration.id || !/^bps_[A-Za-z0-9_]+$/.test(session.id) ||
        url.protocol !== "https:" || url.hostname !== "billing.stripe.com" || url.username || url.password) throw new Error("The secure payment update session could not be verified");
      await dependencies.rpc("attach_reiki_master_payment_update", { student_email: account.student_email, update_id: update.id, portal_session_id: session.id });
      return { status: "ready" as const, url: url.toString() };
    },
    async completeReikiMasterPaymentMethodUpdate(updateId: string) {
      if (!dependencies.approved()) return { status: "closed" as const };
      const own = await ownUpdate(updateId);
      if (!own) return { status: "unavailable" as const };
      if (own.update.completed_at) return { status: "already_updated" as const };
      const expected = mode(own.account);
      const customer = await dependencies.retrieveCustomer(own.account.customer_id);
      if (customer.deleted || customer.id !== own.account.customer_id || customer.livemode !== expected) throw new Error("The payment customer could not be verified");
      const paymentMethodId = id(customer.invoice_settings?.default_payment_method);
      if (!paymentMethodId || paymentMethodId === own.update.baseline_payment_method_id) return { status: "unchanged" as const };
      const method = await dependencies.retrievePaymentMethod(paymentMethodId);
      if (method.id !== paymentMethodId || method.type !== "card" || method.livemode !== expected || id(method.customer) !== own.account.customer_id) throw new Error("The updated card does not belong to this payment customer");
      const subscription = await dependencies.retrieveSubscription(own.account.subscription_id);
      if (subscription.id !== own.account.subscription_id || subscription.livemode !== expected || id(subscription.customer) !== own.account.customer_id ||
        subscription.metadata.purchaseType !== "reiki_master_program" || subscription.metadata.cohortId !== REIKI_MASTER_COHORT_ID) throw new Error("The Master payment plan could not be verified");
      await dependencies.applyPaymentMethod({ subscription, paymentMethodId, idempotencyKey: `master-apply-payment-update-${updateId}` });
      const verified = await dependencies.retrieveSubscription(subscription.id);
      if (id(verified.default_payment_method) !== paymentMethodId || verified.livemode !== expected || id(verified.customer) !== own.account.customer_id) throw new Error("The updated Master payment method needs review");
      await dependencies.rpc("finish_reiki_master_payment_update", { student_email: own.account.student_email, update_id: updateId, payment_method_id: paymentMethodId });
      return { status: "updated" as const };
    },
  };
}

async function stripe() { const value = await getStripe(); if (!value) throw new Error("Secure payment updates are unavailable"); return value; }
const production = createReikiMasterPaymentPortalService({
  approved: isReikiMasterPaymentCareApproved,
  expectedLiveMode: getVerifiedReikiMasterStripeLiveMode,
  configurationId: getReikiMasterPaymentPortalConfigurationId(),
  siteUrl: env.siteUrl,
  async currentStudent() {
    if (!integrations.supabase) return null;
    const { user } = await getCurrentUserWithAccess();
    return user?.email ? { email: user.email } : null;
  },
  async rpc(name, input) {
    if (!integrations.supabase) throw new Error("Payment account storage is unavailable");
    const { data, error } = await createSupabaseAdminClient().rpc(name, { p_input: input }); if (error) throw error; return data;
  },
  async retrieveConfiguration(configurationId) { return await (await stripe()).billingPortal.configurations.retrieve(configurationId); },
  async retrieveCustomer(customerId) { return await (await stripe()).customers.retrieve(customerId); },
  async retrieveSubscription(subscriptionId) { return await (await stripe()).subscriptions.retrieve(subscriptionId); },
  async retrievePaymentMethod(paymentMethodId) { return await (await stripe()).paymentMethods.retrieve(paymentMethodId); },
  async createPortalSession(params, idempotencyKey) { return await (await stripe()).billingPortal.sessions.create(params, { idempotencyKey }); },
  async applyPaymentMethod({ subscription, paymentMethodId, idempotencyKey }) {
    const provider = await stripe();
    const scheduleId = id(subscription.schedule);
    if (scheduleId) {
      const schedule = await provider.subscriptionSchedules.retrieve(scheduleId);
      if (!validUuid(subscription.metadata.checkoutHoldId ?? "") || schedule.livemode !== subscription.livemode || id(schedule.subscription) !== subscription.id || schedule.metadata?.masterFixedPlanConfigured !== "true" ||
        schedule.metadata?.checkoutHoldId !== subscription.metadata.checkoutHoldId) throw new Error("The fixed Master payment schedule could not be verified");
      await provider.subscriptionSchedules.update(scheduleId, { default_settings: { default_payment_method: paymentMethodId } }, { idempotencyKey: `${idempotencyKey}-schedule` });
    }
    // The customer-only Portal flow does not necessarily replace a subscription
    // override. Change only this verified Master plan's payment method; never its
    // prices, quantity, cancellation, phases or installment count.
    await provider.subscriptions.update(subscription.id, { default_payment_method: paymentMethodId }, { idempotencyKey });
  },
});
export const loadReikiMasterStudentPaymentAccount = production.loadReikiMasterStudentPaymentAccount;
export const loadReikiMasterPaymentUpdate = production.loadReikiMasterPaymentUpdate;
export const createReikiMasterPaymentMethodSession = production.createReikiMasterPaymentMethodSession;
export const completeReikiMasterPaymentMethodUpdate = production.completeReikiMasterPaymentMethodUpdate;
