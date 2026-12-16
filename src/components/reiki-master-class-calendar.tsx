import { formatReikiMasterScheduleDate, formatReikiMasterWeekRange, reikiMasterOptionalBridgeSchedule, reikiMasterSchedule } from "@/lib/reiki-master-schedule";

export function ReikiMasterClassCalendar() {
  return <section aria-labelledby="master-class-calendar-title" className="min-w-0 rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-5 sm:p-8">
    <p className="text-sm font-bold font-brand uppercase tracking-widest text-[var(--color-muted)]">Founding cohort · 2027</p>
    <h2 id="master-class-calendar-title" className="display-section-title mt-3 scroll-mt-48">Your complete class calendar.</h2>
    <p className="mt-4 max-w-[48rem] leading-relaxed text-[var(--color-muted)]">18 weeks, 17 live classes and one independent Reiki exchange week. The January 28 prep video and February 3 opening class belong to Week 1. All live classes are 7–8 PM Eastern Time, following daylight saving time.</p>
    <div className="mt-6 overflow-hidden rounded-[22px] border border-[var(--color-line)]">
      <table className="w-full table-fixed break-words border-collapse text-left text-sm leading-relaxed">
        <caption className="bg-[var(--color-bg)] px-3 py-4 text-left text-sm text-[var(--color-muted)] sm:px-5">Thursday teachings and Wednesday gatherings. All dates are in 2027.</caption>
        <thead className="border-y border-[var(--color-line)] bg-[var(--color-bg)]">
          <tr><th scope="col" className="w-[31%] px-3 py-4 font-bold sm:px-5">Program week</th><th scope="col" className="w-[30%] px-3 py-4 font-bold sm:px-5">Thursday teaching</th><th scope="col" className="px-3 py-4 font-bold sm:px-5">Wednesday gathering</th></tr>
        </thead>
        <tbody>{reikiMasterSchedule.map((week) => <tr key={week.number} className={`border-b border-[var(--color-line)] last:border-b-0 ${week.independentExchange ? "bg-[var(--color-rose-soft)]" : ""}`}>
          <th scope="row" className="px-3 py-4 align-top font-normal sm:px-5"><span className="block font-bold">Week {week.number}</span><span className="mt-1 block text-[var(--color-muted)]">{formatReikiMasterWeekRange(week)}</span>{week.independentExchange && <span className="mt-2 block font-bold">Independent exchange</span>}</th>
          <td className="px-3 py-4 align-top sm:px-5"><time dateTime={week.startsOn}>{formatReikiMasterScheduleDate(week.startsOn)}</time><span className="mt-1 block text-[var(--color-muted)]">{week.independentExchange ? "No new lesson" : week.number === 1 ? "Prep video" : "Video lesson"}</span></td>
          <td className="px-3 py-4 align-top sm:px-5"><time dateTime={week.liveStartsAt ?? week.endsOn}>{formatReikiMasterScheduleDate(week.endsOn)}</time><span className="mt-1 block font-bold">{week.independentExchange ? "No live class" : "7–8 PM ET"}</span>{week.number === 18 && <span className="mt-1 block text-[var(--color-muted)]">Final class and graduation</span>}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="mt-4 max-w-[48rem] text-sm leading-relaxed text-[var(--color-muted)]">During April 29–May 5, complete your independent Reiki exchange. There is no May 5 live class or new required prerecorded lesson. Telegram support remains available.</p>
    <div className="mt-5"><a href="/api/calendar/reiki-master-program" download className="button-pill button-pill-secondary min-h-11">Download live-class calendar (.ics)</a><p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">Includes the 17 live classes and an all-day reminder for exchange week. Your calendar app will display the live classes in your local time.</p></div>
    <aside aria-labelledby="master-calendar-bridge-title" className="mt-7 rounded-[22px] bg-[var(--color-bg)] p-5 sm:p-6">
      <h3 id="master-calendar-bridge-title" className="display-card-title">Optional Bridge, before the program.</h3>
      <p className="mt-3 leading-relaxed">Tuesday, <time dateTime={reikiMasterOptionalBridgeSchedule.startsAt}>{formatReikiMasterScheduleDate(reikiMasterOptionalBridgeSchedule.date, true)}, 2027</time> · 7–9 PM ET.</p>
      <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">This is a separate choice. Bridge Training is not required for Master Program enrollment or certification.</p>
      <a href="/api/calendar/reiki-master-program?training=bridge" download className="mt-4 inline-flex min-h-11 items-center font-bold underline underline-offset-4">Download the optional Bridge date (.ics)</a>
    </aside>
  </section>;
}
