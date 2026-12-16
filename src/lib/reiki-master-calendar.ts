import { reikiMasterOptionalBridgeSchedule, reikiMasterSchedule } from "@/lib/reiki-master-schedule";

function escapeText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function instant(value: string) {
  return value.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function foldLine(value: string) {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let line = "";
  let bytes = 0;
  for (const character of value) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      lines.push(line);
      line = " ";
      bytes = 1;
    }
    line += character;
    bytes += size;
  }
  lines.push(line);
  return lines.join("\r\n");
}

export function createReikiMasterCalendarFile(training: "master" | "bridge" = "master", generatedAt = new Date()) {
  const stamp = instant(generatedAt.toISOString());
  const events: string[][] = training === "bridge" ? [[
    "BEGIN:VEVENT",
    "UID:reiki-master-2027-optional-bridge@bethelightness.com",
    `DTSTAMP:${stamp}`,
    `DTSTART:${instant(reikiMasterOptionalBridgeSchedule.startsAt)}`,
    `DTEND:${instant(reikiMasterOptionalBridgeSchedule.endsAt)}`,
    `SUMMARY:${escapeText("Reiki Rising: optional Holy Fire® III Bridge Training")}`,
    "DESCRIPTION:Optional group Bridge Training. Separate from the Master Program. Joining details will be shared with registered students.",
    "TRANSP:OPAQUE",
    "END:VEVENT",
  ]] : reikiMasterSchedule.map((week) => {
    const common = ["BEGIN:VEVENT", `UID:reiki-master-2027-week-${week.number}@bethelightness.com`, `DTSTAMP:${stamp}`];
    if (week.independentExchange) {
      const exclusiveEnd = new Date(`${week.endsOn}T12:00:00.000Z`);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      return [...common,
        `DTSTART;VALUE=DATE:${week.startsOn.replace(/-/g, "")}`,
        `DTEND;VALUE=DATE:${exclusiveEnd.toISOString().slice(0, 10).replace(/-/g, "")}`,
        "SUMMARY:Reiki Rising Master Teacher: independent exchange week",
        "DESCRIPTION:No live class or new required prerecorded lesson this week. Telegram support remains available.",
        "TRANSP:TRANSPARENT", "END:VEVENT",
      ];
    }
    return [...common,
      `DTSTART:${instant(week.liveStartsAt!)}`,
      `DTEND:${instant(week.liveEndsAt!)}`,
      `SUMMARY:Reiki Rising Master Teacher: ${week.number === 18 ? "final class and graduation" : "live class"} (Week ${week.number})`,
      "DESCRIPTION:7-8 PM America/New_York. Joining details will be shared by email and in the student portal.",
      "TRANSP:OPAQUE", "END:VEVENT",
    ];
  });
  const content = [
    "BEGIN:VCALENDAR", "VERSION:2.0",
    "PRODID:-//The Lightness of Being//Reiki Rising Master Teacher 2027//EN",
    "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    ...events.flat(), "END:VCALENDAR", "",
  ].map(foldLine).join("\r\n");
  return {
    filename: training === "bridge" ? "reiki-rising-optional-bridge-2027.ics" : "reiki-rising-master-live-classes-2027.ics",
    content, contentType: "text/calendar; charset=utf-8; method=PUBLISH",
  };
}
