import type { Metadata } from "next";

import { AlertTriangle } from "lucide-react";

import { CollectionsView } from "@/components/collections-view";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { getPaymentRows } from "@/lib/metrics";
import { obtenerDashboardData } from "@/lib/api";

export const metadata: Metadata = {
  title: "Cobranza",
};

export default async function CobranzaPage() {
  const data = await obtenerDashboardData();

  if (data.backendError) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Solicitudes CoDi y SPEI"
          title="Cobranza"
          description="Emite referencias, da seguimiento a vencimientos y revisa el estado de cada solicitud antes de mandar recordatorios."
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

  const rows = getPaymentRows(data);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Solicitudes CoDi y SPEI"
        title="Cobranza"
        description="Emite referencias, da seguimiento a vencimientos y revisa el estado de cada solicitud antes de mandar recordatorios."
        actions={<StatusBadge label="Datos en vivo" tone="success" dot={false} />}
      />
      <CollectionsView
        rows={rows}
        students={data.students}
        guardians={data.guardians}
      />
    </div>
  );
}
