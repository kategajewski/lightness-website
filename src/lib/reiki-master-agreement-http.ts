import { isReikiMasterRequestOrigin } from "@/lib/reiki-master-checkout";

export const REIKI_MASTER_AGREEMENT_FORM_MAX_BYTES = 32 * 1024;
export const reikiMasterAgreementPrivateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };

export async function readReikiMasterAgreementForm(request: Request, siteUrl: string) {
  if (!isReikiMasterRequestOrigin(request, siteUrl)) throw new Error("invalid_origin");
  const type = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!type.startsWith("multipart/form-data;") && !type.startsWith("application/x-www-form-urlencoded")) throw new Error("invalid_form");
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > REIKI_MASTER_AGREEMENT_FORM_MAX_BYTES)) throw new Error("invalid_size");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("invalid_form");
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const chunk = await reader.read(); if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > REIKI_MASTER_AGREEMENT_FORM_MAX_BYTES) { await reader.cancel(); throw new Error("invalid_size"); }
    chunks.push(chunk.value);
  }
  const body = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  const form = await new Response(body, { headers: { "Content-Type": request.headers.get("content-type")! } }).formData();
  for (const value of form.values()) if (typeof value !== "string") throw new Error("invalid_form");
  return form;
}
