/**
 * Format and identity checks for an explicitly requested production release.
 * No credentials, parsed values or network results leave this module.
 * @param {Readonly<Record<string, string | undefined>>} environment
 */
function checkReikiMasterReleaseEnvironment(environment) {
  /** @param {string} key */
  const value = (key) => typeof environment[key] === "string" ? environment[key].trim() : "";
  const anon = value("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const service = value("SUPABASE_SERVICE_ROLE_KEY");
  const masterWebhook = value("REIKI_MASTER_STRIPE_WEBHOOK_SECRET");
  const bridgeWebhook = value("STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET");
  const sharedWebhook = value("STRIPE_WEBHOOK_SECRET");
  /** @param {string} secret */
  const validWebhook = (secret) => secret.length >= 32 && secret.startsWith("whsec_");
  /** @param {string} key */
  const productionTurnstile = (key) => Boolean(key) && !/^[123]x0{3}/i.test(key);
  const sender = value("EMAIL_FROM");

  return {
    VERCEL_ENV: value("VERCEL_ENV") === "production",
    NEXT_PUBLIC_SITE_URL: /^https:\/\/bethelightness\.com\/?$/.test(value("NEXT_PUBLIC_SITE_URL")),
    NEXT_PUBLIC_SUPABASE_URL: /^https:\/\/gsdnogcziofykbwqteli\.supabase\.co\/?$/.test(value("NEXT_PUBLIC_SUPABASE_URL")),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: Boolean(anon),
    SUPABASE_SERVICE_ROLE_KEY: Boolean(service),
    SUPABASE_CREDENTIALS_DISTINCT: Boolean(anon && service && anon !== service),
    STRIPE_SECRET_KEY: /^(?:sk|rk)_live_./.test(value("STRIPE_SECRET_KEY")),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: /^pk_live_./.test(value("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY")),
    REIKI_MASTER_STRIPE_WEBHOOK_SECRET: validWebhook(masterWebhook),
    STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET: validWebhook(bridgeWebhook),
    REIKI_MASTER_DEDICATED_WEBHOOK_SECRETS_DISTINCT: Boolean(masterWebhook && bridgeWebhook && masterWebhook !== bridgeWebhook && masterWebhook !== sharedWebhook && bridgeWebhook !== sharedWebhook),
    REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET: value("REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET").length >= 32,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: productionTurnstile(value("NEXT_PUBLIC_TURNSTILE_SITE_KEY")),
    TURNSTILE_SECRET_KEY: productionTurnstile(value("TURNSTILE_SECRET_KEY")),
    EMAIL_FROM: Boolean(sender),
    EMAIL_DELIVERY_CREDENTIALS: Boolean(value("RESEND_API_KEY") || (value("GMAIL_APP_PASSWORD") && (value("GMAIL_AUTH_USER") || sender))),
    REIKI_MASTER_LOCAL_TEST_MODE: environment.REIKI_MASTER_LOCAL_TEST_MODE !== "true",
    REIKI_MASTER_REVIEW_PREVIEW: environment.REIKI_MASTER_REVIEW_PREVIEW !== "true",
    REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: value("REIKI_MASTER_LOCAL_TEST_SUPABASE_REF") === "",
  };
}

/**
 * Ordinary builds do not inspect credentials or require Master configuration.
 * Failures identify checks only, never the supplied environment values.
 * @param {Readonly<Record<string, string | undefined>>} environment
 */
function assertReikiMasterReleasePreflight(environment) {
  if (environment.REIKI_MASTER_RELEASE_PREFLIGHT !== "true") return;
  const checks = checkReikiMasterReleaseEnvironment(environment);
  const failures = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  if (failures.length) throw new Error(`Reiki Master release preflight failed: ${failures.join(", ")}`);
  return checks;
}

module.exports = { checkReikiMasterReleaseEnvironment, assertReikiMasterReleasePreflight };
