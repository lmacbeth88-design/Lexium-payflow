/**
 * Zona compartida entre las dos computadoras.
 *
 * La Máquina A (core-backend) valida con estos esquemas.
 * La Máquina B (agente y panel) debe importar este paquete y no redefinir los campos.
 * Los montos viajan en centavos enteros. Pey recibe pesos; la conversión ocurre solo en la Máquina A.
 */
import { z } from "zod"

export const uuidSchema = z.string().uuid()

const nombreCorto = z.string().trim().min(1).max(80)
const secreto = z.string().trim().min(8).max(500)
const periodo = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "El periodo usa el formato YYYY-MM.")
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha usa el formato YYYY-MM-DD.")
const telefono = z.string().regex(/^\d{10}$/, "El teléfono del tutor tiene 10 dígitos.")
const montoCentavos = z.number().int().positive().max(100_000_000)

export const crearEscuelaSchema = z.object({
  nombre: z.string().trim().min(2).max(160),
  peyApiKey: secreto,
  peyWebhookSecret: secreto,
  peyBankAccountId: z.string().trim().min(10).max(40).optional(),
})

export const actualizarEscuelaSchema = z
  .object({
    nombre: z.string().trim().min(2).max(160).optional(),
    peyApiKey: secreto.optional(),
    peyWebhookSecret: secreto.optional(),
    peyBankAccountId: z.string().trim().min(10).max(40).nullable().optional(),
    activa: z.boolean().optional(),
  })
  .refine((valor) => Object.values(valor).some((campo) => campo !== undefined), {
    message: "Hay que enviar al menos un campo.",
  })

export const crearGrupoSchema = z.object({
  escuelaId: uuidSchema,
  nombre: z.string().trim().min(1).max(40),
  ciclo: z.string().regex(/^\d{4}-\d{4}$/, "El ciclo usa el formato 2026-2027."),
})

export const actualizarGrupoSchema = z
  .object({
    nombre: z.string().trim().min(1).max(40).optional(),
    ciclo: z.string().regex(/^\d{4}-\d{4}$/).optional(),
  })
  .refine((valor) => Object.values(valor).some((campo) => campo !== undefined), {
    message: "Hay que enviar al menos un campo.",
  })

export const crearAlumnoSchema = z.object({
  grupoId: uuidSchema,
  nombre: nombreCorto,
  apellido: nombreCorto,
  telefonoTutor: telefono.optional(),
})

export const actualizarAlumnoSchema = z
  .object({
    grupoId: uuidSchema.optional(),
    nombre: nombreCorto.optional(),
    apellido: nombreCorto.optional(),
    telefonoTutor: telefono.nullable().optional(),
  })
  .refine((valor) => Object.values(valor).some((campo) => campo !== undefined), {
    message: "Hay que enviar al menos un campo.",
  })

export const crearObligacionSchema = z.object({
  alumnoId: uuidSchema,
  concepto: z.string().trim().min(2).max(140),
  periodo,
  montoCentavos,
  fechaLimite: fecha.optional(),
})

export const actualizarObligacionSchema = z
  .object({
    concepto: z.string().trim().min(2).max(140).optional(),
    montoCentavos: montoCentavos.optional(),
    fechaLimite: fecha.nullable().optional(),
    estado: z.literal("cancelada").optional(),
  })
  .refine((valor) => Object.values(valor).some((campo) => campo !== undefined), {
    message: "Hay que enviar al menos un campo.",
  })
  .refine(
    (valor) =>
      valor.estado !== "cancelada" ||
      (valor.concepto === undefined && valor.montoCentavos === undefined && valor.fechaLimite === undefined),
    { message: "Cancelar no se mezcla con otros cambios." },
  )

export const emitirCobroSchema = z.object({
  obligacionId: uuidSchema,
  // 0 = no caduca. Cualquier otro valor, Pey exige al menos 360 segundos.
  expiracionSegundos: z
    .number()
    .int()
    .refine((segundos) => segundos === 0 || segundos >= 360, "La expiración es 0 o al menos 360 segundos.")
    .default(86_400),
  generarImagen: z.boolean().default(false),
})

export const webhookQrPeySchema = z.object({
  type: z.literal("codi.qr.payment_received"),
  amount: z.number().finite().nonnegative(),
  apiKeyId: z.string(),
  bankAccountId: z.string().optional(),
  codiQrId: z.string().min(1),
  concept: z.string().optional(),
  datePaid: z.number().finite(),
  metadata: z.record(z.unknown()).optional(),
  numRef: z.string(),
  transactionId: z.string().min(1),
})

export const estadosObligacion = ["pendiente", "cobro_emitido", "pagada", "cancelada"] as const
export const estadosCobro = ["emitido", "pagado"] as const

export type CrearEscuela = z.infer<typeof crearEscuelaSchema>
export type ActualizarEscuela = z.infer<typeof actualizarEscuelaSchema>
export type CrearGrupo = z.infer<typeof crearGrupoSchema>
export type ActualizarGrupo = z.infer<typeof actualizarGrupoSchema>
export type CrearAlumno = z.infer<typeof crearAlumnoSchema>
export type ActualizarAlumno = z.infer<typeof actualizarAlumnoSchema>
export type CrearObligacion = z.infer<typeof crearObligacionSchema>
export type ActualizarObligacion = z.infer<typeof actualizarObligacionSchema>
export type EmitirCobro = z.infer<typeof emitirCobroSchema>
export type WebhookQrPey = z.infer<typeof webhookQrPeySchema>
export type EstadoObligacion = (typeof estadosObligacion)[number]
export type EstadoCobro = (typeof estadosCobro)[number]

export type Pagina<T> = {
  datos: T[]
  pagina: number
  limite: number
  hayMas: boolean
}

export type EscuelaPublica = {
  id: string
  nombre: string
  peyBankAccountId: string | null
  activa: boolean
  credencialesConfiguradas: boolean
  createdAt: string
  updatedAt: string
}

export type GrupoPublico = {
  id: string
  escuelaId: string
  nombre: string
  ciclo: string
  createdAt: string
  updatedAt: string
}

export type AlumnoPublico = {
  id: string
  escuelaId: string
  grupoId: string
  nombre: string
  apellido: string
  telefonoTutor: string | null
  createdAt: string
  updatedAt: string
}

export type ObligacionPublica = {
  id: string
  alumnoId: string
  escuelaId: string
  concepto: string
  periodo: string
  montoCentavos: number
  estado: EstadoObligacion
  fechaLimite: string | null
  createdAt: string
  updatedAt: string
}

export type CobroPublico = {
  id: string
  obligacionId: string
  escuelaId: string
  peyQrId: string
  qrString: string
  qrImagen: string | null
  numRef: string
  montoCentavos: number
  concepto: string
  expiracionSegundos: number
  estado: EstadoCobro
  peyTransactionId: string | null
  pagadoEn: string | null
  createdAt: string
}

export type EventoBitacora = {
  id: number
  operacionId: string
  ocurridoEn: string
  tipoEvento: string
  estadoAnterior: string | null
  estadoNuevo: string | null
  origen: "api" | "webhook" | "sistema"
  transaccionId: string | null
  actor: string
  payload: Record<string, unknown>
  entregaId: string | null
  hashPrevio: string
  hash: string
}

export type VerificacionBitacora = {
  integra: boolean
  eventos: number
  rotoEn: number | null
}
