import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

/** Mise en page commune des pages publiques (conditions, confidentialité). */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <Link
          to="/auth"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Retour à la connexion
        </Link>
        <article className="mt-5 rounded-xl border border-border bg-card p-6 shadow-card md:p-8">
          <h1 className="text-[28px]">{title}</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Dernière mise à jour : {updated}</p>
          <div className="mt-6 space-y-6 text-[14px] leading-relaxed [&_h2]:mb-2 [&_h2]:text-[16px] [&_h2]:font-bold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
            {children}
          </div>
        </article>
      </div>
    </div>
  );
}

export function Section2({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
