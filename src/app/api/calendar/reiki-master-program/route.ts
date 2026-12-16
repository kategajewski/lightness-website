import { createReikiMasterCalendarFile } from "@/lib/reiki-master-calendar";

// Public dates only. This download has no meeting links or student information.
export function GET(request: Request) {
  const training = new URL(request.url).searchParams.get("training") === "bridge" ? "bridge" : "master";
  const calendar = createReikiMasterCalendarFile(training);
  return new Response(calendar.content, {
    headers: {
      "Content-Disposition": `attachment; filename="${calendar.filename}"`,
      "Content-Type": calendar.contentType,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
