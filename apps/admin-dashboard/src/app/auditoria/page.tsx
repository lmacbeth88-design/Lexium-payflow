import type { Metadata } from "next";

import { AlertTriangle } from "lucide-react";

import { AuditView } from "@/components/audit-view";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { obtenerDashboardData } from "@/lib/api";

export const metadata: Metadata = {
  title: "Auditoría",
};

export default async function AuditoriaPage() {
  const data = await obtenerDashboardData();

  if (data.backendError) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Ledger append-only"
          title="Auditoría"
          description="Cada evento financiero queda encadenado por SHA-256. Revisa secuencia, hashes y payloads sin alterar el histórico."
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Ledger append-only"
        title="Auditoría"
        description="Cada evento financiero queda encadenado por SHA-256. Revisa secuencia, hashes y payloads sin alterar el histórico."
        actions={<StatusBadge label="SHA-256" tone="info" dot={false} />}
      />
      <AuditView
        entries={data.ledger}
        valid={data.ledgerValid}
      />
    </div>
  );
}
