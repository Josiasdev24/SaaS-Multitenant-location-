import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  BUTTON_OUTLINE_CLASS,
  EmptyRow,
  ErrorBlock,
  INPUT_CLASS,
  Kpi,
  KpiGrid,
  LoadingBlock,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/kit";
import { PrintHeader } from "@/components/print-header";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/rapports/")({
  head: () => ({ meta: [{ title: "Rapports" }] }),
  component: ReportsPage,
});

type Report = {
  from: string;
  to: string;
  invoiced: number;
  collected: number;
  expenses: number;
  maintenance: number;
  overdue_total: number;
  by_property: {
    id: string;
    name: string;
    collected: number;
    expenses: number;
    maintenance: number;
  }[];
  overdue: { tenant_name: string; unit_number: string; due_date: string; balance: number }[];
};

function csvCell(v: string | number): string {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(r: Report) {
  const lines: (string | number)[][] = [
    ["Rapport financier", `${r.from} au ${r.to}`],
    [],
    ["Loyers facturés", r.invoiced],
    ["Loyers encaissés", r.collected],
    ["Dépenses", r.expenses],
    ["Maintenance", r.maintenance],
    ["Résultat net", r.collected - r.expenses - r.maintenance],
    [],
    ["Propriété", "Encaissé", "Dépenses", "Maintenance", "Net"],
    ...r.by_property.map((p) => [
      p.name,
      p.collected,
      p.expenses,
      p.maintenance,
      p.collected - p.expenses - p.maintenance,
    ]),
    [],
    ["Impayés en retard (à ce jour)"],
    ["Locataire", "Logement", "Échéance", "Reste dû"],
    ...r.overdue.map((o) => [o.tenant_name, o.unit_number, o.due_date, o.balance]),
  ];
  // Séparateur « ; » et BOM : s'ouvre correctement dans Excel en français.
  const csv = "﻿" + lines.map((l) => l.map(csvCell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `rapport-${r.from}-${r.to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function ReportsPage() {
  const today = todayISO();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const valid = from !== "" && to !== "" && to >= from;

  const report = useQuery({
    queryKey: ["report", from, to],
    enabled: valid,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("report_financial", { p_from: from, p_to: to });
      throwIfError(error);
      return data as unknown as Report;
    },
  });

  const r = report.data;
  const net = r ? r.collected - r.expenses - r.maintenance : 0;

  return (
    <>
      <div className="space-y-6 print:hidden">
        <PageHeader
          title="Rapports"
          subtitle="Résultat financier d'une période (un an maximum)."
          right={
            <div className="flex gap-2">
              <button
                className={BUTTON_OUTLINE_CLASS}
                disabled={!r}
                onClick={() => r && downloadCsv(r)}
              >
                Exporter (CSV)
              </button>
              <button className={BUTTON_CLASS} disabled={!r} onClick={() => window.print()}>
                Imprimer
              </button>
            </div>
          }
        />
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="r-from" className="label-caps">
              Du
            </label>
            <input
              id="r-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="r-to" className="label-caps">
              Au
            </label>
            <input
              id="r-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>
        {!valid ? (
          <p className="text-[13px] text-late">La date de fin doit être après la date de début.</p>
        ) : null}
        {report.isPending && valid ? <LoadingBlock /> : null}
        {report.error ? <ErrorBlock message={report.error.message} /> : null}
        {r ? <ReportBody r={r} net={net} /> : null}
      </div>

      {r ? (
        <div id="print-area" className="hidden text-print-ink print:block">
          <PrintHeader />
          <h2 className="mb-3 font-serif text-[20px] uppercase">
            Rapport financier — du {dateFr(r.from)} au {dateFr(r.to)}
          </h2>
          <ReportBody r={r} net={net} />
        </div>
      ) : null}
    </>
  );
}

function ReportBody({ r, net }: { r: Report; net: number }) {
  return (
    <div className="space-y-6">
      <KpiGrid>
        <Kpi label="Loyers facturés" value={money(r.invoiced)} />
        <Kpi label="Loyers encaissés" value={money(r.collected)} />
        <Kpi label="Dépenses" value={money(r.expenses)} />
        <Kpi label="Maintenance" value={money(r.maintenance)} />
        <Kpi label="Résultat net" value={money(net)} hint="encaissé − dépenses − maintenance" />
        <Kpi label="Impayés en retard (à ce jour)" value={money(r.overdue_total)} />
      </KpiGrid>

      <TableWrap minWidth={600}>
        <thead>
          <tr>
            <Th>Propriété</Th>
            <Th>Encaissé</Th>
            <Th>Dépenses</Th>
            <Th>Maintenance</Th>
            <Th>Net</Th>
          </tr>
        </thead>
        <tbody>
          {r.by_property.length === 0 ? <EmptyRow colSpan={5} label="Aucune propriété." /> : null}
          {r.by_property.map((p) => (
            <tr key={p.id} className="border-t border-border">
              <Td className="font-medium">{p.name}</Td>
              <Td>{money(p.collected)}</Td>
              <Td>{money(p.expenses)}</Td>
              <Td>{money(p.maintenance)}</Td>
              <Td>{money(p.collected - p.expenses - p.maintenance)}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-[11px] text-muted-foreground">
        Le total ci-dessus peut dépasser la somme des propriétés : les dépenses non rattachées à une
        propriété n'apparaissent que dans le total.
      </p>

      <h3 className="text-[14px] font-semibold">Impayés en retard</h3>
      <TableWrap minWidth={600}>
        <thead>
          <tr>
            <Th>Locataire</Th>
            <Th>Logement</Th>
            <Th>Échéance</Th>
            <Th>Reste dû</Th>
          </tr>
        </thead>
        <tbody>
          {r.overdue.length === 0 ? <EmptyRow colSpan={4} label="Aucun impayé en retard." /> : null}
          {r.overdue.map((o, i) => (
            <tr key={i} className="border-t border-border">
              <Td className="font-medium">{o.tenant_name}</Td>
              <Td>{o.unit_number}</Td>
              <Td>{dateFr(o.due_date)}</Td>
              <Td>{money(o.balance)}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
    </div>
  );
}
