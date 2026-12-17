-- Supabase may grant new functions to service_role through owner defaults.
-- Trigger guards need no direct service invocation. Preserve the applied010
-- definitions and all table/RPC behavior; remove only these three direct grants.
begin;
revoke execute on function public.guard_reiki_master_agreement_draft(),
 public.guard_reiki_master_selected_hold(),public.guard_reiki_master_billing_evidence()
 from service_role;
commit;
