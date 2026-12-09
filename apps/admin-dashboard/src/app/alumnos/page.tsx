import type { Metadata } from "next";

import { AlertTriangle } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { StudentsView } from "@/components/students-view";
import { getStudentAccounts } from "@/lib/metrics";
import { obtenerDashboardData } from "@/lib/api";

export const metadata: Metadata = {
  title: "Alumnos",
};

export default async function AlumnosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; schoolId?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const schoolId = typeof params.schoolId === "string" ? params.schoolId : undefined;

  const data = await obtenerDashboardData(schoolId);

  if (data.backendError) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Cuentas y tutores"
          title="Alumnos"
          description="Consulta el estado de cuenta de cada alumno, su tutor principal y los saldos que alimentan la cobranza."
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

  const accounts = getStudentAccounts(data);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cuentas y tutores"
        title="Alumnos"
        description={`Consulta el estado de cuenta de cada alumno, su tutor principal y los saldos que alimentan la cobranza.${schoolId ? ` · Escuela seleccionada` : ""}`}
        actions={<StatusBadge label="Datos en vivo" tone="success" dot={false} />}
      />
      <StudentsView accounts={accounts} initialQuery={query} />
    </div>
  );
}
