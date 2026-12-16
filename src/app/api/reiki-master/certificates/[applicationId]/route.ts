import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { createReikiMasterCertificateDownload } from "@/lib/reiki-master-certificate-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  const readCertificate = createReikiMasterCertificateDownload({
    configured: () => integrations.supabase,
    async administrator() {
      const { user } = await getCurrentUserWithAccess();
      return Boolean(user?.email && isAdminEmail(user.email));
    },
    async lookup(id) {
      const { data, error } = await createSupabaseAdminClient().from("reiki_master_certificate_applications")
        .select("id,cohort_id,certificate_bucket,certificate_storage_key,certificate_mime_type,certificate_size_bytes,certificate_sha256")
        .eq("id", id).eq("cohort_id", REIKI_MASTER_COHORT_ID).maybeSingle();
      if (error) throw new Error("Certificate record lookup failed");
      if (!data || data.certificate_bucket !== "reiki-master-certificates") return null;
      return { id: data.id, cohortId: data.cohort_id, objectKey: data.certificate_storage_key, mediaType: data.certificate_mime_type, sizeBytes: data.certificate_size_bytes, sha256: data.certificate_sha256 };
    },
    async download(key) {
      const { data, error } = await createSupabaseAdminClient().storage.from("reiki-master-certificates").download(key);
      if (error || !data || data.size > 3 * 1024 * 1024) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
  });
  return readCertificate(applicationId);
}
