import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { ReikiMasterQuestionForm } from "@/components/reiki-master-question-form";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { createPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = { ...createPageMetadata({ title: "Reiki Rising | Ask Kate About Eligibility", description: "Not sure whether you qualify for the Reiki Rising Master Teacher Program? Share your training and questions with Kate and choose an email or phone reply.", path: "/reiki-master-program/questions" }), robots: { index: false, follow: false } };

export default function ReikiMasterQuestionsPage() {
  return <PageShell eyebrow="Reiki Rising Master Teacher Program" title="Not sure you qualify? Let’s talk." description="You are welcome to ask Kate about your Reiki training, certificate or readiness before choosing to enroll.">
    <div className="grid min-w-0 gap-6 lg:grid-cols-[0.75fr_1.25fr] lg:items-start"><aside className="space-y-5 rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-8"><h2 className="display-card-title">Space for your questions.</h2><p className="leading-relaxed text-[var(--color-muted)]">If you cannot find your Reiki certificate or are unsure whether your training meets the program requirements, send Kate a message. Choose email or phone for her reply.</p><p className="leading-relaxed text-[var(--color-muted)]">There is no payment step on this path. Sending a question does not confirm eligibility, reserve a place or enroll you in the program.</p><p className="leading-relaxed text-[var(--color-muted)]">Holy Fire III Bridge Training is optional. Practitioners from other Reiki lineages can ask about the Master Program without choosing the Bridge.</p><div className="flex flex-col items-start gap-3"><Link href="/reiki-master-program/inquire" className="button-pill">Return to Enrollment</Link><Link href="/reiki-master-program" className="font-bold underline underline-offset-4">Read the Program Details</Link></div></aside><ReikiMasterQuestionForm securityWidget={<TurnstileWidget action="reiki_master_question" />} /></div>
  </PageShell>;
}
