// This module is safe to import from shared display code. Private environment
// values are inspected only to decide readiness and are never returned.
export const REIKI_MASTER_LOCAL_TEST_PORT = 3047;
export const REIKI_MASTER_LIVE_SUPABASE_REF = "gsdnogcziofykbwqteli";

type TestEnvironment = Readonly<Record<string, string | undefined>>;
export type ReikiMasterLocalTestContext = {
  origin: string;
  supabaseRef: string;
  recipients: string[];
  paymentPortalConfigurationId?: string;
};

function canonicalEmail(value: string) {
  const email = value.trim().toLowerCase();
  const local = email.split("@")[0];
  return email.length <= 254 && local.length <= 64 && !local.startsWith(".") && !local.endsWith(".") && !local.includes("..") &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email) ? email : null;
}

export function getReikiMasterLocalTestContext(environment: TestEnvironment = process.env): ReikiMasterLocalTestContext | null {
  if (environment.REIKI_MASTER_LOCAL_TEST_MODE !== "true" || environment.VERCEL !== undefined || environment.VERCEL_ENV !== undefined) return null;
  try {
    const site = new URL(environment.NEXT_PUBLIC_SITE_URL || "");
    // NextRequest normalizes loopback IP hosts to localhost. Use that same
    // origin throughout the connected journey so strict POST checks still apply.
    if (site.protocol !== "http:" || site.hostname !== "localhost" ||
      site.port !== String(REIKI_MASTER_LOCAL_TEST_PORT) || site.pathname !== "/" || site.search || site.hash || site.username || site.password) return null;
    if (!/^(?:sk|rk)_test_[A-Za-z0-9_]+$/.test(environment.STRIPE_SECRET_KEY?.trim() || "") ||
      !/^pk_test_[A-Za-z0-9_]+$/.test(environment.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || "")) return null;
    const supabaseRef = environment.REIKI_MASTER_LOCAL_TEST_SUPABASE_REF?.trim() || "";
    if (!/^[a-z0-9]{20}$/.test(supabaseRef) || supabaseRef === REIKI_MASTER_LIVE_SUPABASE_REF) return null;
    const database = new URL(environment.NEXT_PUBLIC_SUPABASE_URL || "");
    if (database.protocol !== "https:" || database.hostname !== `${supabaseRef}.supabase.co` || database.port ||
      database.pathname !== "/" || database.search || database.hash || database.username || database.password) return null;
    const submittedRecipients = (environment.REIKI_MASTER_LOCAL_TEST_RECIPIENTS || "").split(",");
    const recipients = submittedRecipients.map(canonicalEmail);
    if (!recipients.length || recipients.some((recipient) => !recipient)) return null;
    const configuration = environment.REIKI_MASTER_LOCAL_TEST_PAYMENT_PORTAL_CONFIGURATION_ID?.trim();
    return {
      origin: site.origin,
      supabaseRef,
      recipients: [...new Set(recipients as string[])],
      ...(/^bpc_[A-Za-z0-9_]+$/.test(configuration || "") ? { paymentPortalConfigurationId: configuration } : {}),
    };
  } catch { return null; }
}

export function isReikiMasterLocalTestApproved(environment: TestEnvironment = process.env) {
  return getReikiMasterLocalTestContext(environment) !== null;
}

export function assertReikiMasterLocalTestContext(environment: TestEnvironment = process.env): void {
  if (environment.REIKI_MASTER_LOCAL_TEST_MODE === "true" && !getReikiMasterLocalTestContext(environment)) {
    throw new Error("Local test actions require a verified isolated environment.");
  }
}

// Explicitly requesting test mode must never fall through to ordinary delivery
// when another safeguard is missing. Validate the complete recipient set before
// the first provider request, including owner and password-recovery messages.
export function assertReikiMasterLocalTestRecipient(recipient: string | string[], environment: TestEnvironment = process.env): void {
  if (environment.REIKI_MASTER_LOCAL_TEST_MODE !== "true") return;
  const context = getReikiMasterLocalTestContext(environment);
  const supplied = Array.isArray(recipient) ? recipient : recipient.split(",");
  const emails = supplied.map(canonicalEmail);
  if (!context || !emails.length || emails.some((email) => !email || !context.recipients.includes(email))) {
    throw new Error("Local test delivery requires a verified environment and controlled recipients.");
  }
}
