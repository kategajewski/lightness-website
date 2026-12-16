import type { ReactNode } from "react";
import { FlowerOfLife } from "@/components/brand-motif";

type PageShellProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  children: ReactNode;
};

export function PageShell({ eyebrow, title, description, children }: PageShellProps) {
  return (
    <main className="page-shell">
      <FlowerOfLife className="page-intro-motif" />
      <section className="page-intro">
        {eyebrow ? <span className="page-eyebrow">{eyebrow}</span> : null}
        <div className="page-intro-copy">
          <h1 className="display-page-title">{title}</h1>
          {description ? <p className="page-description">{description}</p> : null}
        </div>
      </section>
      <section className="page-content">{children}</section>
    </main>
  );
}
