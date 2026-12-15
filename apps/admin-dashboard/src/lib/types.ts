// Tipos locales (reemplazan @lexium/shared-contracts que no exporta estos tipos TS)
export type School = {
  id: string;
  nombre: string;
  peyBankAccountId: string | null;
  activa: boolean;
  credencialesConfiguradas: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Student = {
  id: string;
  escuelaId: string;
  grupoId: string;
  nombre: string;
  apellido: string;
  telefonoTutor: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Guardian = {
  id: string;
  nombre: string;
  telefono: string;
  email?: string;
  relationship?: string;
};

export type Balance = {
  id: string;
  escuelaId: string;
  montoCentavos: number;
  moneda: string;
  actualizadoEn: string;
};

export type BalanceStatus = "positivo" | "cero" | "negativo";

export type Currency = "MXN" | "USD";

export type IsoDate = string;

export type IsoDateTime = string;

export type LedgerEntry = {
  id: number;
  operacionId: string;
  ocurridoEn: string;
  tipoEvento: string;
  estadoAnterior?: string | null;
  estadoNuevo?: string | null;
  origen: "api" | "webhook" | "sistema";
  transaccionId?: string | null;
  actor: string;
  payload: Record<string, unknown>;
  entregaId?: string | null;
  hashPrevio: string;
  hash: string;
};

export type LedgerEntryType = "ingreso" | "egreso" | "ajuste";

export type PaymentConcept = string;

export type PaymentMethod = "codi" | "spei" | "interbancaria" | "efectivo";

export type PaymentRequest = {
  id: string;
  alumnoId: string;
  escuelaId: string;
  concepto: string;
  periodo: string;
  montoCentavos: number;
  estado: "pendiente" | "cobro_emitido" | "pagada" | "cancelada";
  fechaLimite?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PaymentRequestStatus = "pendiente" | "emitido" | "pagado" | "cancelado";

export type PaymentTransaction = {
  id: string;
  obligacionId: string;
  escuelaId: string;
  peyQrId: string;
  qrString: string;
  qrImagen?: string | null;
  numRef: string;
  montoCentavos: number;
  concepto: string;
  expiracionSegundos: number;
  estado: "emitido" | "pagado";
  peyTransactionId?: string | null;
  pagadoEn?: string | null;
  createdAt: string;
};

export type PaymentTransactionStatus = "emitido" | "pagado";

export type Period = string;

export type Receipt = {
  id: string;
  cobroId: string;
  escuelaId: string;
  montoCentavos: number;
  fechaPago: string;
  numRef: string;
  transactionId?: string | null;
};

export type StudentSummary = {
  id: string;
  nombre: string;
  apellido: string;
  grupoId: string;
  grupoNombre?: string;
  saldoPendienteCentavos: number;
  pagadoCentavos: number;
};

export type EducationLevel = Student["level"] extends never ? string : Student["level"];
export type StudentStatus = Student["status"] extends never ? string : Student["status"];
export type GuardianRelationship = Guardian["relationship"];

export interface WeeklyCollectionPoint {
  label: string;
  expectedCents: number;
  collectedCents: number;
}

export interface DashboardData {
  school: School;
  guardians: Guardian[];
  students: Student[];
  balances: Balance[];
  paymentRequests: PaymentRequest[];
  transactions: PaymentTransaction[];
  receipts: Receipt[];
  ledger: LedgerEntry[];
  ledgerValid: boolean;
  now: string;
  weeklyCollection: WeeklyCollectionPoint[];
}
