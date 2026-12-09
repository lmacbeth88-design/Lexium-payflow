import type { Metadata } from "next";

import { AlertTriangle } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { QrView } from "@/components/qr-view";
import { getPaymentRows } from "@/lib/metrics";
import { obtenerDashboardData } from "@/lib/api";

export const metadata: Metadata = {
  title: "Códigos QR",
};

export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<{ schoolId?: string | string[]; request?: string | string[] }>;
}) {
  const params = await searchParams;
  const schoolId =
    typeof params.schoolId === "string" ? params.schoolId : undefined;
  const requestedId =
    typeof params.request === "string" ? params.request : undefined;

  const data = await obtenerDashboardData(schoolId);

  if (data.backendError) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Cobro digital · CoDi"
          title="Códigos QR"
          description="Genera, descarga y comparte el QR de cada solicitud activa. El código se construye desde el payload CoDi y queda listo para enviarse al tutor."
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

  const rows = getPaymentRows(data).filter(
    (row) =>
      row.request.status === "pending" || row.request.status === "sent",
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cobro digital · CoDi"
        title="Códigos QR"
        description="Genera, descarga y comparte el QR de cada solicitud activa. El código se construye desde el payload CoDi y queda listo para enviarse al tutor."
        actions={
          <StatusBadge label="Generación en vivo" tone="success" dot={false} />
        }
      />
      <QrView rows={rows} initialRequestId={requestedId} />
    </div>
  );
}
