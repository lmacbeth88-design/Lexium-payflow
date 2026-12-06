import type { Metadata } from "next";

import { AlertTriangle } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { ReconciliationView } from "@/components/reconciliation-view";
import {
  getPaymentRows,
  getReconciliationSummary,
  getTransactionRows,
} from "@/lib/metrics";
import { obtenerDashboardData } from "@/lib/api";
import { formatPeriod } from "@/lib/format";

export const metadata: Metadata = {
  title: "Conciliación",
};

const CURRENT_PERIOD = "2026-11";

export default async function ConciliacionPage() {
  const data = await obtenerDashboardData();

  if (data.backendError) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={`Corte ${formatPeriod(CURRENT_PERIOD)}`}
          title="Conciliación"
          description="Cruza las transferencias confirmadas contra las solicitudes emitidas y resuelve los pagos que no encontraron coincidencia."
        />
        <div
          className="rounded-lg border border-destructive/50 bg-destructive/10 p-4"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="size-5 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-destructive">
                Backend no disponible
              </h3>
              <p className="mt-1 text-xs text-destructive/80">
                {data.backendError}
              </p>
              <p className="mt-2 text-xs text-destructive/80">
                Asegúrate de que uvicorn esté corriendo en{" "}
                <code className="font-mono text-xs">
                  http://localhost:4000
                </code>
                y vuelve a cargar la página.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const summary = getReconciliationSummary(data, CURRENT_PERIOD);
  const unmatchedRows = getTransactionRows(data).filter(
    (row) =>
      row.transaction.status === "confirmed" && !row.transaction.reconciled,
  );
  const candidates = getPaymentRows(data).filter(
    (row) =>
      row.request.period === CURRENT_PERIOD &&
      (row.request.status === "pending" || row.request.status === "sent"),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Corte ${formatPeriod(CURRENT_PERIOD)}`}
        title="Conciliación"
        description="Cruza las transferencias confirmadas contra las solicitudes emitidas y resuelve los pagos que no encontraron coincidencia."
        actions={<StatusBadge label="2 por revisar" tone="danger" />}
      />
      <ReconciliationView
        summary={summary}
        unmatchedRows={unmatchedRows}
        candidates={candidates}
      />
    </div>
  );
}
