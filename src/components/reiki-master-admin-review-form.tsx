"use client";

import { useActionState, useState } from "react";
import { prepareExistingMasterLink, prepareMasterInvitation, type MasterAdminState, type MasterExistingLinkState } from "@/app/admin/reiki-master/actions";

export type MasterReviewApplication = { id: string; name: string; email: string; message: string };
const initial: MasterAdminState = { status: "idle", message: "" };

export function ReikiMasterAdminReviewForm({ applications, reviewedStudents, enabled = false }: { applications: MasterReviewApplication[]; reviewedStudents: { id: string; name: string; email: string }[]; enabled?: boolean }) {
  const [state, action, pending] = useActionState(prepareMasterInvitation, initial);
  const [selected, setSelected] = useState("");
  const applicant = applications.find((row) => row.id === selected);
  return <div className="space-y-10"><form action={action} className="space-y-6">
    <label className="block font-bold">Choose an application<select name="applicationId" value={selected} onChange={(event) => setSelected(event.target.value)} required className="mt-2 block w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3 font-normal"><option value="">Select an applicant</option>{applications.map((row) => <option key={row.id} value={row.id}>{row.name} · {row.email}</option>)}</select></label>
    {applicant && <section className="rounded-[22px] bg-[var(--color-rose-soft)] p-5"><h2 className="font-bold">{applicant.name}&apos;s application</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{applicant.message}</p></section>}
    <label className="block font-bold">Reviewed Holy Fire III Level I &amp; II Placement history<select name="bridgeRequirement" required defaultValue="" className="mt-2 block w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3 font-normal"><option value="">Select after reviewing the student&apos;s training</option><option value="needs_bridge">Holy Fire III Level I &amp; II Placements not yet received</option><option value="already_qualified">Holy Fire III Level I &amp; II Placements verified</option></select><span className="mt-2 block text-sm font-normal">This records training history and the applicable founding bonus. Bridge Training is optional and is not a condition of Master Program enrollment or certification.</span></label>
    <label className="block font-bold">Check against an existing reviewed student <span className="font-normal">(optional)</span><select name="linkedReviewId" defaultValue="" className="mt-2 block w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3 font-normal"><option value="">New student or same email as their existing record</option>{reviewedStudents.map((row) => <option key={row.id} value={row.id}>{row.name || row.email} · {row.email}</option>)}</select><span className="mt-2 block text-sm font-normal">If their email differs, reconcile the existing student record before preparing an invitation.</span></label>
    <label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" name="reviewConfirmed" value="yes" required className="mt-1" /><span>I have personally reviewed the student&apos;s Reiki eligibility and Placement history. This decision is not based solely on their application self-report.</span></label>
    <button className="button-pill disabled:cursor-not-allowed disabled:opacity-60" disabled={!enabled || pending || !applications.length} type="submit">{pending ? "Preparing invitation…" : "Approve and prepare invitation"}</button>
    {!enabled && <p className="text-sm leading-relaxed">Invitations are inactive until the enrollment setup and wording have been approved.</p>}
    {state.message && (!state.applicationId || state.applicationId === selected) && <div role={state.status === "error" ? "alert" : "status"} className="rounded-[20px] border border-[var(--color-line)] p-5"><p>{state.message}</p>{state.invitationPath && <><input type="hidden" name="preparedToken" value={state.invitationPath.split("/").pop()} /><a className="mt-4 inline-block underline" href={state.invitationPath} referrerPolicy="no-referrer">Open the personal invitation</a></>}{state.invitationText && <><label className="mt-4 block text-sm font-bold">Invitation wording to review<textarea readOnly value={state.invitationText} className="mt-2 min-h-80 w-full rounded-xl border border-[var(--color-line)] p-3 font-normal" /></label><button className="button-pill mt-5 disabled:opacity-60" type="submit" name="intent" value="send_invitation" disabled={!enabled || pending}>Send This Reviewed Invitation</button></>}</div>}
  </form><ExistingMasterLinkForm students={reviewedStudents} enabled={enabled} /></div>;
}

function ExistingMasterLinkForm({ students, enabled }: { students: { id: string; name: string; email: string }[]; enabled: boolean }) {
  const [selected, setSelected] = useState("");
  const [state, action, pending] = useActionState(prepareExistingMasterLink, { status: "idle", message: "" } as MasterExistingLinkState);
  return <form action={action} className="space-y-5 border-t border-[var(--color-line)] pt-8">
    <h2 className="display-card-title">Refresh a personal link.</h2>
    <p className="text-sm leading-relaxed">Use the existing approved record when a personal link has expired. For enrolled students who have not received the Holy Fire III Level I &amp; II Placements, you can prepare a link to optional Bridge Training. This does not repeat eligibility review, create another enrollment or send an email.</p>
    <label className="block font-bold">Existing reviewed student<select name="existingReviewId" value={selected} onChange={(event) => setSelected(event.target.value)} required className="mt-2 block w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3 font-normal"><option value="">Choose a student</option>{students.map((student) => <option key={student.id} value={student.id}>{student.name || student.email} · {student.email}</option>)}</select></label>
    <button type="submit" className="button-pill disabled:opacity-60" disabled={!enabled || pending || !students.length}>{pending ? "Preparing personal link…" : "Prepare a Fresh Personal Link"}</button>
    {state.message && (!state.reviewId || state.reviewId === selected) && <div role={state.status === "error" ? "alert" : "status"} className="rounded-[20px] border border-[var(--color-line)] p-5"><p>{state.message}</p>{state.path && <a className="mt-4 inline-block underline" href={state.path} referrerPolicy="no-referrer">Open the {state.kind === "bridge" ? "optional Bridge" : "enrollment"} page</a>}{state.text && <label className="mt-4 block text-sm font-bold">Wording and personal link to review<textarea readOnly value={state.text} className="mt-2 min-h-80 w-full rounded-xl border border-[var(--color-line)] p-3 font-normal" /></label>}</div>}
  </form>;
}
