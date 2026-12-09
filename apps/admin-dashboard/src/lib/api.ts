const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

const INTERNAL_API_TOKEN = process.env.NEXT_PUBLIC_INTERNAL_API_TOKEN ?? "dev-token-12345";
const X_ACTOR = process.env.NEXT_PUBLIC_X_ACTOR ?? "admin-dashboard";

async function fetchJson(
  path: string,
  options: RequestInit = {},
): Promise<any> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Authorization": `Bearer ${INTERNAL_API_TOKEN}`,
        "X-Actor": X_ACTOR,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`API ${res.status} ${res.statusText}: ${text}`);
    }
    return res.json();
  } catch (err: any) {
    if (err.name === "AbortError") {
      throw new Error("API timeout: el backend no respondió en 5 segundos");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/* ========================================================================
   Adaptadores: Backend (Python) → Frontend (TypeScript shared contracts)
   ======================================================================== */

export interface BackendEscuela {
  id: string;
  nombre: string;
  pey_bank_account_id: string | null;
  activa: boolean;
  credenciales_configuradas: boolean;
  created_at: string;
  updated_at: string;
}

export function adaptarEscuela(e: BackendEscuela): any {
  return {
    id: e.id,
    name: e.nombre,
    campus: "Campus Principal",
    cycle: "2026-2027",
    timezone: "America/Mexico_City",
  };
}

export interface BackendAlumno {
  id: string;
  escuela_id: string;
  grupo_id: string;
  nombre: string;
  apellido: string;
  telefono_tutor: string | null;
  created_at: string;
  updated_at: string;
}

export function adaptarAlumno(a: BackendAlumno): any {
  return {
    id: a.id,
    schoolId: a.escuela_id,
    firstName: a.nombre,
    lastNamePaternal: a.apellido,
    lastNameMaternal: "",
    fullName: `${a.nombre} ${a.apellido}`,
    level: "primaria",
    grade: "",
    group: a.grupo_id,
    status: "active",
    guardianIds: [],
    createdAt: a.created_at,
  };
}

export interface BackendGrupo {
  id: string;
  escuela_id: string;
  nombre: string;
  ciclo: string;
  created_at: string;
  updated_at: string;
}

export function adaptarGrupo(g: BackendGrupo): any {
  return {
    id: g.id,
    escuelaId: g.escuela_id,
    name: g.nombre,
    ciclo: g.ciclo,
    createdAt: g.created_at,
    updatedAt: g.updated_at,
  };
}

export interface BackendObligacion {
  id: string;
  alumno_id: string;
  escuela_id: string;
  concepto: string;
  periodo: string;
  monto_centavos: number;
  estado: string;
  fecha_limite: string | null;
  created_at: string;
  updated_at: string;
}

export function adaptarObligacion(o: BackendObligacion): any {
  return {
    id: o.id,
    schoolId: o.escuela_id,
    studentId: o.alumno_id,
    payerId: "",
    concept: o.concepto as any,
    period: o.periodo,
    description: `${o.concepto} · ${o.periodo}`,
    amountCents: o.monto_centavos,
    currency: "MXN",
    status: o.estado as any,
    method: "codi",
    reference: o.id,
    dueDate: o.fecha_limite ?? "2026-12-31",
    expiresAt: `${o.fecha_limite ?? "2026-12-31"}T23:59:59.000Z`,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };
}

export interface BackendCobro {
  id: string;
  obligacion_id: string;
  escuela_id: string;
  alumno_id: string | null;
  pey_qr_id: string | null;
  qr_string: string | null;
  qr_imagen: string | null;
  num_ref: string | null;
  monto_centavos: number;
  concepto: string;
  expiracion_segundos: number;
  estado: string;
  pey_transaction_id: string | null;
  pagado_en: string | null;
  created_at: string | null;
}

export function adaptarCobro(c: BackendCobro): any {
  return {
    id: c.id,
    schoolId: c.escuela_id,
    studentId: c.alumno_id || "",
    payerId: "",
    concept: "colegiatura" as any,
    period: "2026-11",
    description: c.concepto,
    amountCents: c.monto_centavos,
    currency: "MXN",
    status: c.estado === "pagado" ? "paid" : c.estado === "emitido" ? "sent" : "pending",
    method: "codi",
    reference: c.num_ref ?? c.id,
    codiQrPayload: c.qr_string,
    paymentUrl: null,
    dueDate: "2026-11-30",
    expiresAt: c.created_at ?? "2026-11-30T23:59:59.000Z",
    createdAt: c.created_at ?? "",
    updatedAt: c.created_at ?? "",
    paidAt: c.pagado_en,
    obligacionId: c.obligacion_id || "",
  };
}

export interface BackendEventoBitacora {
  id: string;
  operacion_id: string;
  ocurrido_en: string;
  tipo_evento: string;
  estado_anterior: string | null;
  estado_nuevo: string | null;
  origen: string;
  transaccion_id: string | null;
  actor: string;
  payload: any;
  entrega_id: string | null;
  hash_previo: string;
  hash: string;
}

export function adaptarLedgerEntry(e: BackendEventoBitacora): any {
  return {
    sequence: parseInt(String(e.id ?? "").replace(/[^0-9]/g, "")) || 0,
    prevHash: e.hash_previo,
    hash: e.hash,
    type: e.tipo_evento as any,
    paymentRequestId: e.operacion_id,
    payload: e.payload ?? {},
    createdAt: e.ocurrido_en,
  };
}

/* ========================================================================
   Endpoints del backend
   ======================================================================== */

export async function salud() {
  return fetchJson("/api/salud");
}

export async function listarEscuelas() {
  const data = await fetchJson("/api/v1/escuelas");
  const escuelas = Array.isArray(data) ? data : (data.datos ?? []);
  return escuelas.map(adaptarEscuela);
}

export interface EscuelaCreateInput {
  nombre: string;
  pey_api_key: string;
  pey_webhook_secret: string;
  pey_bank_account_id?: string | null;
}

export interface EscuelaUpdateInput {
  nombre?: string;
  pey_api_key?: string;
  pey_webhook_secret?: string;
  pey_bank_account_id?: string | null;
  activa?: boolean;
}

export async function crearEscuela(entrada: EscuelaCreateInput) {
  const data = await fetchJson("/api/v1/escuelas", {
    method: "POST",
    body: JSON.stringify(entrada),
  });
  return adaptarEscuela(data);
}

export async function actualizarEscuela(
  escuelaId: string,
  entrada: EscuelaUpdateInput,
) {
  const data = await fetchJson(`/api/v1/escuelas/${escuelaId}`, {
    method: "PATCH",
    body: JSON.stringify(entrada),
  });
  return adaptarEscuela(data);
}

export async function eliminarEscuela(escuelaId: string) {
  await fetchJson(`/api/v1/escuelas/${escuelaId}`, {
    method: "DELETE",
  });
  return escuelaId;
}

export async function listarAlumnos() {
  const data = await fetchJson("/api/v1/alumnos");
  const alumnos = Array.isArray(data) ? data : (data.datos ?? []);
  return alumnos.map(adaptarAlumno);
}

export interface AlumnoCreateInput {
  escuela_id: string;
  grupo_id: string;
  nombre: string;
  apellido: string;
  telefono_tutor?: string | null;
}

export async function crearAlumno(entrada: AlumnoCreateInput) {
  const data = await fetchJson("/api/v1/alumnos", {
    method: "POST",
    body: JSON.stringify(entrada),
  });
  return adaptarAlumno(data);
}

export async function importarAlumnos(
  escuelaId: string,
  grupoId: string,
  archivo: File,
  mapeo?: Record<string, string>,
) {
  const formData = new FormData();
  formData.append("escuela_id", escuelaId);
  formData.append("grupo_id", grupoId);
  formData.append("archivo", archivo);
  formData.append("mapeo", JSON.stringify(mapeo ?? {}));

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${API_BASE}/api/v1/alumnos/importar`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${INTERNAL_API_TOKEN}`,
        "X-Actor": X_ACTOR,
      },
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`API ${res.status} ${res.statusText}: ${text}`);
    }
    return res.json();
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === "AbortError") {
      throw new Error("API timeout: el backend no respondió en 30 segundos");
    }
    throw err;
  }
}

export async function previewImportarAlumnos(
  escuelaId: string,
  grupoId: string,
  archivo: File,
) {
  const formData = new FormData();
  formData.append("escuela_id", escuelaId);
  formData.append("grupo_id", grupoId);
  formData.append("archivo", archivo);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${API_BASE}/api/v1/alumnos/importar/preview`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${INTERNAL_API_TOKEN}`,
        "X-Actor": X_ACTOR,
      },
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`API ${res.status} ${res.statusText}: ${text}`);
    }
    return res.json();
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === "AbortError") {
      throw new Error("API timeout: el backend no respondió en 30 segundos");
    }
    throw err;
  }
}

export interface GrupoCreateInput {
  escuela_id: string;
  nombre: string;
  ciclo: string;
}

export async function crearGrupo(entrada: GrupoCreateInput) {
  const data = await fetchJson("/api/v1/grupos", {
    method: "POST",
    body: JSON.stringify(entrada),
  });
  return adaptarGrupo(data);
}

export interface GenerarObligacionesLoteInput {
  grupo_id: string;
  concepto?: string;
  periodo?: string;
  monto_centavos?: number;
  fecha_limite?: string | null;
}

export async function generarObligacionesLote(entrada: GenerarObligacionesLoteInput) {
  const query = new URLSearchParams();
  query.append("grupo_id", entrada.grupo_id);
  if (entrada.concepto) query.append("concepto", entrada.concepto);
  if (entrada.periodo) query.append("periodo", entrada.periodo);
  if (entrada.monto_centavos !== undefined) query.append("monto_centavos", String(entrada.monto_centavos));
  if (entrada.fecha_limite) query.append("fecha_limite", entrada.fecha_limite);

  const data = await fetchJson(`/api/v1/obligaciones/generar-lote?${query.toString()}`, {
    method: "POST",
  });
  return data;
}

export async function listarGrupos() {
  const data = await fetchJson("/api/v1/grupos");
  const grupos = Array.isArray(data) ? data : (data.datos ?? []);
  return grupos.map(adaptarGrupo);
}

export async function listarObligaciones() {
  const data = await fetchJson("/api/v1/obligaciones");
  const obligaciones = Array.isArray(data) ? data : (data.datos ?? []);
  return obligaciones.map(adaptarObligacion);
}

export interface CobroCreateInput {
  obligacion_id: string;
  expiracion_segundos?: number;
  generar_imagen?: boolean;
}

export async function emitirCobro(entrada: CobroCreateInput) {
  return fetchJson(`/api/v1/cobros`, {
    method: "POST",
    body: JSON.stringify({
      obligacion_id: entrada.obligacion_id,
      expiracion_segundos: entrada.expiracion_segundos ?? 86400,
      generar_imagen: entrada.generar_imagen ?? false,
    }),
  });
}

export async function listarCobros() {
  const data = await fetchJson("/api/v1/cobros");
  const cobros = Array.isArray(data) ? data : (data.datos ?? []);
  return cobros.map(adaptarCobro);
}

export async function listarBitacora() {
  const data = await fetchJson("/api/v1/bitacora");
  const eventos = Array.isArray(data) ? data : (data.datos ?? []);
  return eventos.map(adaptarLedgerEntry);
}

export async function verificarBitacora() {
  return fetchJson("/api/v1/bitacora/verificar");
}

/* ========================================================================
   Datos combinados para el dashboard
   ======================================================================== */

export interface WeeklyCollectionPoint {
  label: string;
  expectedCents: number;
  collectedCents: number;
}

export interface DashboardPayload {
  school: any;
  guardians: any[];
  students: any[];
  balances: any[];
  paymentRequests: any[];
  transactions: any[];
  receipts: any[];
  ledger: any[];
  ledgerValid: boolean;
  now: string;
  weeklyCollection: WeeklyCollectionPoint[];
  backendError: string | null;
}

export interface DatosVacios extends DashboardPayload {}

export async function obtenerDashboardData(
  schoolId?: string,
): Promise<DashboardPayload> {
  const payloadVacio: DashboardPayload = {
    school: {
      id: "sch_default",
      name: "Colegio",
      campus: "Campus",
      cycle: "2026-2027",
      timezone: "America/Mexico_City",
    },
    guardians: [],
    students: [],
    balances: [],
    paymentRequests: [],
    transactions: [],
    receipts: [],
    ledger: [],
    ledgerValid: false,
    now: new Date().toISOString(),
    weeklyCollection: [
      { label: "Sem 1", expectedCents: 0, collectedCents: 0 },
      { label: "Sem 2", expectedCents: 0, collectedCents: 0 },
      { label: "Sem 3", expectedCents: 0, collectedCents: 0 },
      { label: "Sem 4", expectedCents: 0, collectedCents: 0 },
      { label: "Sem 5", expectedCents: 0, collectedCents: 0 },
    ],
    backendError: null,
  };

  try {
    const [escuelas, alumnos, obligaciones, cobros, bitacora, verificada] =
      await Promise.all([
        listarEscuelas(),
        listarAlumnos(),
        listarObligaciones(),
        listarCobros(),
        listarBitacora(),
        verificarBitacora(),
      ]);

    const escuelasFiltradas = schoolId
      ? escuelas.filter((e: any) => e.id === schoolId)
      : escuelas;
    const school = escuelasFiltradas[0] ?? payloadVacio.school;

    const alumnosFiltrados = schoolId
      ? alumnos.filter((a: any) => a.schoolId === schoolId)
      : alumnos;
    const obligacionesFiltradas = schoolId
      ? obligaciones.filter((o: any) => o.schoolId === schoolId)
      : obligaciones;
    const cobrosFiltrados = schoolId
      ? cobros.filter((c: any) => c.schoolId === schoolId)
      : cobros;

    const balances = obligacionesFiltradas.map((o: any) => ({
      id: o.id,
      studentId: o.studentId,
      concept: o.concept,
      period: o.period,
      description: o.description,
      amountDueCents: o.amountCents,
      amountPaidCents: o.status === "paid" ? o.amountCents : 0,
      dueDate: o.dueDate,
      status: o.status === "pagada" ? "paid" : o.status === "pendiente" ? "pending" : "partial",
    }));

    const paymentRequests = cobrosFiltrados.map((c: any) => c);

    const transactions = cobrosFiltrados
      .filter((c: any) => c.status === "pagado")
      .map((c: any) => ({
        id: c.id,
        paymentRequestId: c.obligacion_id || c.id,
        schoolId: c.schoolId,
        amountCents: c.amountCents,
        currency: "MXN",
        method: "codi",
        status: "confirmed",
        reconciled: true,
        bankReference: c.reference,
        payerName: "",
        paidAt: c.paidAt,
        receivedAt: c.createdAt,
        webhookEventId: c.id,
      }));

    const receipts: any[] = [];
    const ledger = bitacora.map((e: any) => e);

    return {
      ...payloadVacio,
      school,
      guardians: [],
      students: alumnos,
      balances,
      paymentRequests,
      transactions,
      receipts,
      ledger,
      ledgerValid: verificada.integra ?? false,
      backendError: null,
    };
  } catch (err: any) {
    return {
      ...payloadVacio,
      backendError: err.message ?? "No se pudo conectar al backend",
    };
  }
}
