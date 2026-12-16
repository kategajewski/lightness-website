import { reikiMasterProgram } from "@/lib/reiki-master-program";

export type ReikiMasterScheduleWeek = {
  number: number;
  startsOn: string;
  endsOn: string;
  lessonDate: string | null;
  liveDate: string | null;
  liveStartsAt: string | null;
  liveEndsAt: string | null;
  independentExchange: boolean;
};

// Date-only arithmetic stays in UTC so weeks do not move across daylight saving.
function addDays(date: string, days: number) {
  const value = new Date(`${date}T12:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

// Keep 7 PM in New York rather than repeating a fixed UTC hour all semester.
function newYorkEvening(date: string, hour: number) {
  const candidate = new Date(`${date}T${String(hour).padStart(2, "0")}:00:00.000Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: reikiMasterProgram.timeZone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(candidate);
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);
  const localAsUtc = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return new Date(candidate.getTime() + candidate.getTime() - localAsUtc).toISOString();
}

export const reikiMasterSchedule: readonly ReikiMasterScheduleWeek[] = Array.from(
  { length: reikiMasterProgram.durationWeeks }, (_, index) => {
    const number = index + 1;
    const startsOn = addDays(reikiMasterProgram.firstModuleDate, index * 7);
    const endsOn = addDays(startsOn, 6);
    const independentExchange = number === reikiMasterProgram.independentExchangeWeek;
    return {
      number, startsOn, endsOn, independentExchange,
      lessonDate: independentExchange ? null : startsOn,
      liveDate: independentExchange ? null : endsOn,
      liveStartsAt: independentExchange ? null : newYorkEvening(endsOn, 19),
      liveEndsAt: independentExchange ? null : newYorkEvening(endsOn, 20),
    };
  },
);

export const reikiMasterOptionalBridgeSchedule = {
  date: "2027-01-19",
  startsAt: reikiMasterProgram.bridgeStarts,
  endsAt: reikiMasterProgram.bridgeEnds,
  optional: true,
} as const;

export function formatReikiMasterScheduleDate(date: string, long = false) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", month: long ? "long" : "short", day: "numeric",
  }).format(new Date(`${date}T12:00:00.000Z`));
}

export function formatReikiMasterWeekRange(week: ReikiMasterScheduleWeek) {
  const start = formatReikiMasterScheduleDate(week.startsOn);
  const end = week.startsOn.slice(0, 7) === week.endsOn.slice(0, 7)
    ? String(Number(week.endsOn.slice(8))) : formatReikiMasterScheduleDate(week.endsOn);
  return `${start}–${end}`;
}
