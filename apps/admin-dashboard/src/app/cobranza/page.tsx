import type { Metadata } from "next";

import { AlertTriangle } from "lucide-react";

import { CollectionsView } from "@/components/collections-view";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { getPaymentRows, type PaymentRow } from "@/lib/metrics";
import { obtenerDashboardData } from "@/lib/api";

export const metadata: Metadata = {
  title: "Cobranza",
};

export default async function CobranzaPage({
  searchParams,
}: {
  searchParams: Promise<{ schoolId?: string | string[] }>;
}) {
  const params = await searchParams;
  const schoolId = typeof params.schoolId === "string" ? params.schoolId : undefined;

  const data = await obtenerDashboardData(schoolId);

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

  const paymentRows = getPaymentRows(data);

  // Obligaciones que aún no tienen cobro: crear filas sintéticas para emitir
  const cobroObligationIds = new Set(
    paymentRows.map((row) => (row.request as any).obligationId).filter(Boolean),
  );
  const studentsById = new Map(data.students.map((s) => [s.id, s]));

  const obligationRows: PaymentRow[] = data.balances
    .filter((b: any) => b.status === "pending" && !cobroObligationIds.has(b.id))
    .map((b: any) => {
      const student = studentsById.get(b.studentId);
      return {
        request: {
          id: `obl_${b.id}`,
          alumnoId: b.studentId,
          escuelaId: b.schoolId ?? schoolId ?? "",
          concepto: "colegiatura",
          concept: "colegiatura",
          periodo: b.period ?? "2026-11",
          montoCentavos: b.amountDueCents ?? 0,
          amountCents: b.amountDueCents ?? 0,
          estado: "pendiente" as const,
          fechaLimite: b.dueDate ?? null,
          createdAt: b.createdAt ?? new Date().toISOString(),
          updatedAt: b.createdAt ?? new Date().toISOString(),
        },
        student: {
          id: b.studentId,
          escuelaId: b.schoolId ?? schoolId ?? "",
          grupoId: "",
          nombre: "Alumno",
          apellido: "",
          telefonoTutor: null,
          createdAt: b.createdAt ?? new Date().toISOString(),
          updatedAt: b.createdAt ?? new Date().toISOString(),
        },
        studentName: student?.fullName ?? "Alumno",
        guardianName: null,
        guardianPhone: null,
        guardianEmail: null,
      };
    });

  const allRows = [...obligationRows, ...paymentRows];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Solicitudes CoDi y SPEI"
        title="Cobranza"
        description={`Emite referencias, da seguimiento a vencimientos y revisa el estado de cada solicitud antes de mandar recordatorios.${schoolId ? ` · Escuela seleccionada` : ""}`}
        actions={<StatusBadge label="Datos en vivo" tone="success" dot={false} />}
      />
      <CollectionsView
        rows={allRows}
        students={data.students}
        guardians={data.guardians}
        schoolId={schoolId}
      />
    </div>
  );
}
