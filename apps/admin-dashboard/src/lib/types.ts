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
  level?: string;
  status?: string;
  fullName?: string;
  grade?: string;
  group?: string;
  schoolId?: string;
  firstName?: string;
  lastNamePaternal?: string;
  lastNameMaternal?: string;
  guardianIds?: string[];
};

export type Guardian = {
  id: string;
  nombre?: string;
  telefono?: string;
  email?: string;
  relationship?: string;
  fullName?: string;
  phone?: string;
  studentIds: string[];
};

export type Balance = {
  id: string;
  escuelaId: string;
  montoCentavos: number;
  moneda: string;
  actualizadoEn: string;
  studentId?: string;
  amountDueCents: number;
  amountPaidCents: number;
  status?: string;
  dueDate?: string;
  description?: string;
  period?: string;
  concept?: string;
};

export type BalanceStatus = "positivo" | "cero" | "negativo" | "pending" | "partial" | "paid" | "overdue";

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
  sequence: number;
  type: LedgerEntryType;
  prevHash?: string | null;
  paymentRequestId?: string | null;
  createdAt: string;
};

export type LedgerEntryType = "ingreso" | "egreso" | "ajuste" | "payment_request.created" | "payment_request.cancelled" | "webhook.received" | "payment.confirmed" | "payment.rejected" | "receipt.issued" | "reminder.sent";

export type PaymentConcept = string;

export type PaymentMethod = "codi" | "spei" | "interbancaria" | "efectivo";

export type PaymentRequest = {
  id: string;
  alumnoId: string;
  escuelaId: string;
  concepto: string;
  concept: string;
  reference?: string;
  description?: string;
  periodo: string;
  period?: string;
  montoCentavos: number;
  amountCents: number;
  currency?: string;
  estado: "pendiente" | "cobro_emitido" | "pagada" | "cancelada";
  status?: string;
  fechaLimite?: string | null;
  payerId?: string | null;
  method?: string;
  codiQrPayload?: string | null;
  paymentUrl?: string | null;
  dueDate?: string | null;
  expiresAt?: string | null;
  isSynthetic?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PaymentRequestStatus = "pending" | "sent" | "paid" | "expired" | "cancelled";

export type PaymentTransaction = {
  id: string;
  obligacionId: string;
  escuelaId: string;
  peyQrId: string;
  qrString: string;
  qrImagen?: string | null;
  numRef: string;
  montoCentavos: number;
  amountCents: number;
  concepto: string;
  expiracionSegundos: number;
  estado: "emitido" | "pagado";
  status?: string;
  peyTransactionId?: string | null;
  pagadoEn?: string | null;
  createdAt: string;
  receivedAt: string;
  reconciled?: boolean;
  payerName?: string;
  bankReference?: string;
  method?: string;
  paymentRequestId?: string | null;
  webhookEventId?: string | null;
};

export type PaymentTransactionStatus = "confirmed" | "pending" | "failed" | "reconciled";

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
  level?: string;
  fullName?: string;
  guardianName?: string;
  guardianPhone?: string;
  grade?: string;
  group?: string;
  saldoPendienteCentavos: number;
  pagadoCentavos: number;
  balanceDueCents: number;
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
