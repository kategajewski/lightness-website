// TEST ONLY: generates reviewable SQL. Does not connect, migrate or send.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function loadSource(relative, dependencies = {}) {
  const source = readFileSync(new URL(relative, import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const context = { exports: {}, URL, process: { env: process.env }, require(name) {
    if (!Object.hasOwn(dependencies, name)) throw new Error("Unexpected test-seed dependency");
    return dependencies[name];
  } };
  vm.runInNewContext(compiled, context);
  return context.exports;
}

try {
  const unknownOptions = process.argv.slice(2).filter((option) => !["--payment-care", "--bridge-group"].includes(option));
  if (unknownOptions.length) throw new Error("Unknown option. Only --payment-care and --bridge-group are supported.");
  const helper = loadSource("../../src/lib/reiki-master-local-test.ts");
  const context = helper.getReikiMasterLocalTestContext();
  if (!context || context.origin !== "http://localhost:3047") throw new Error("A verified isolated local test environment at http://localhost:3047 is required.");
  const paymentCare = process.argv.includes("--payment-care");
  const bridgeGroup = process.argv.includes("--bridge-group");
  if (paymentCare && !context.paymentPortalConfigurationId) throw new Error("Payment-care testing requires an explicit test payment-only portal configuration.");
  const { reikiMasterEnrollmentTerms: terms } = loadSource("../../src/lib/reiki-master-enrollment-terms.ts");
  const { reikiMasterBridgeAgreement: bridgeAgreement } = loadSource("../../src/lib/reiki-master-bridge-agreement.ts", {
    "@/lib/reiki-master-program": loadSource("../../src/lib/reiki-master-program.ts"),
  });
  const document = JSON.stringify(terms);
  const hash = createHash("sha256").update(document, "utf8").digest("hex");
  const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

  // No credentials or recipient addresses are included in the generated SQL.
  process.stdout.write(`-- TEST ONLY. Review before running in the verified isolated project.
-- Generated from the current retained Master agreement; no production approval.
-- The private marker was created only by the fresh-project test bootstrap.
begin;
do $test_seed_preconditions$
begin
  if to_regclass('reiki_master_test_support.environment') is null then
    raise exception 'Fresh isolated test bootstrap marker is required';
  end if;
  if not exists (select 1 from reiki_master_test_support.environment
    where singleton and synthetic_only and project_ref = ${quote(context.supabaseRef)}
      and project_ref <> 'gsdnogcziofykbwqteli' and origin = ${quote(context.origin)}) then
    raise exception 'The isolated test project does not match the reviewed environment';
  end if;
  if to_regclass('public.reiki_master_certificate_applications') is null
    or to_regclass('public.reiki_master_payment_method_updates') is null
    or to_regclass('public.reiki_master_bridge_operations_audit') is null then
    raise exception 'Apply the complete Master migration chain before test seeding';
  end if;
  if exists (select 1 from public.reiki_master_enrollments where stripe_livemode)
    or exists (select 1 from public.reiki_master_checkout_holds where stripe_livemode)
    or exists (select 1 from public.reiki_master_bridge_orders where stripe_livemode) then
    raise exception 'An isolated test project must not contain live payment records';
  end if;
  if not exists (select 1 from public.reiki_master_cohorts where id = 'reiki-rising-master-2027-founding') then
    raise exception 'Expected synthetic test cohort is missing';
  end if;
end
$test_seed_preconditions$;

update public.reiki_master_cohorts
set agreement_version = ${quote(terms.version)}, agreement_hash = ${quote(hash)},
  checkout_approved = true, certificate_enrollment_approved = true,
  payment_care_approved = ${paymentCare}, payment_portal_approved = ${paymentCare}
where id = 'reiki-rising-master-2027-founding';

-- Optional group-only Bridge testing. Private/recorded Placement arrangements
-- and all live operations stay closed. No dates or tuition are changed.
update public.reiki_master_bridge_launch
set agreement_version = ${quote(bridgeAgreement.version)},
  checkout_approved = ${bridgeGroup}, group_workflow_approved = ${bridgeGroup},
  messaging_approved = ${bridgeGroup}, webhook_and_delivery_ready = ${bridgeGroup},
  private_workflow_approved = false, formal_placement_arrangements_approved = false,
  operations_approved = false, live_operations_approved = false
where cohort_id = 'reiki-rising-master-2027-founding';

notify pgrst, 'reload schema';
commit;
`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : "The test seed could not be generated."}\n`);
  process.exitCode = 1;
}
