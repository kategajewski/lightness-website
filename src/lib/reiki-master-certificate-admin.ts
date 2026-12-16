import "server-only";
import { createHash } from "node:crypto";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";

export type ReikiMasterCertificateFile = {
  id: string;
  cohortId: string;
  objectKey: string;
  mediaType: string;
  sizeBytes: number;
  sha256: string;
};

type Dependencies = {
  configured: () => boolean;
  administrator: () => Promise<boolean>;
  lookup: (applicationId: string) => Promise<ReikiMasterCertificateFile | null>;
  download: (objectKey: string) => Promise<Uint8Array | null>;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maximumBytes = 3 * 1024 * 1024;
const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
};
function unavailable(status: number) {
  return new Response("Certificate file is unavailable.", { status, headers: { ...privateHeaders, "Content-Type": "text/plain; charset=utf-8" } });
}
function extension(mediaType: string, bytes: Uint8Array) {
  if (mediaType === "application/pdf" && Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-") return "pdf";
  if (mediaType === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpg";
  if (mediaType === "image/png" && Buffer.from(bytes.subarray(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  return undefined;
}

// Private document transport only. This operation never verifies a student's
// training, creates an enrollment or changes payment, email or access records.
export function createReikiMasterCertificateDownload(dependencies: Dependencies) {
  return async (applicationId: string) => {
    if (!dependencies.configured()) return unavailable(404);
    try {
      if (!(await dependencies.administrator())) return unavailable(403);
      if (!uuid.test(applicationId)) return unavailable(404);
      const file = await dependencies.lookup(applicationId);
      if (!file || file.id !== applicationId || file.cohortId !== REIKI_MASTER_COHORT_ID ||
        !Number.isSafeInteger(file.sizeBytes) || file.sizeBytes <= 0 || file.sizeBytes > maximumBytes ||
        !/^[0-9a-f]{64}$/.test(file.sha256) || !file.objectKey.startsWith(`${REIKI_MASTER_COHORT_ID}/`) ||
        !file.objectKey.includes(applicationId) || !/^[A-Za-z0-9/_\-.]+$/.test(file.objectKey) || file.objectKey.includes("..")) return unavailable(404);
      const bytes = await dependencies.download(file.objectKey);
      if (!bytes || bytes.byteLength !== file.sizeBytes || bytes.byteLength > maximumBytes ||
        createHash("sha256").update(bytes).digest("hex") !== file.sha256) return unavailable(404);
      const suffix = extension(file.mediaType, bytes);
      if (!suffix) return unavailable(404);
      return new Response(new Uint8Array(bytes), { headers: { ...privateHeaders, "Content-Type": file.mediaType, "Content-Length": String(bytes.byteLength), "Content-Disposition": `attachment; filename="reiki-certificate-${applicationId}.${suffix}"` } });
    } catch {
      return unavailable(503);
    }
  };
}
