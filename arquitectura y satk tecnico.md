# Arquitectura y Stack Técnico: Lexium PayFlow

**Concepto:** Agente de IA conversacional y autónomo para la gestión, cobranza y conciliación financiera en tiempo real para instituciones educativas en México, operando de forma no-custodial sobre los rieles de CoDi y la API de Pey.

## 1. Principios de Diseño Arquitectónico
- **Arquitectura No-Custodial (Zero-Custody):** Lexium PayFlow nunca toca, retiene ni concentra fondos. La plataforma actúa estrictamente como orquestador de mensajería financiera, generador de solicitudes de pago CoDi/SPEI vía la API de Pey y motor de conciliación contable. El dinero fluye directo de la cuenta del padre de familia a la cuenta de la escuela.
- **Trazabilidad Verificable e Inmutable:** Cada evento del ciclo de vida del pago (solicitud emitida, webhook recibido, validación exitosa y generación de recibo) se registra en una bitácora criptográfica append-only mediante encadenamiento de hashes (`SHA-256`).
- **Orquestación Agéntica Determinista:** El LLM interpreta la intención en lenguaje natural y extrae entidades estructuradas, pero la ejecución financiera y el manejo de estados recaen en una máquina de estados estricta con validación de esquemas (Zod) para eliminar alucinaciones en transacciones monetarias.
- **Desarrollo Acelerado (AI-First):** Stack homogéneo en TypeScript de extremo a extremo para aprovechar al máximo el autocompletado y generación de código asistida en Cursor.

## 2. Diagrama de Flujo de Alto Nivel
```text
[Director / Admin] ──(Lenguaje Natural: Texto/Voz)──> [Frontend Dashboard / Chat (Next.js)]
                                                               │
                                                               ▼
[Padre de Familia] <──(Notificación / QR CoDi)─── [Orquestador Agéntico (Next.js API Routes)]
       │                                                       │
       └──(Pago 0% Comisión vía App Bancaria)──> [Infraestructura CoDi / Pey API]
                                                               │
                                                  (Webhook Asíncrono Firmado HMAC)
                                                               │
                                                               ▼
                                              [Motor de Conciliación & Ledger (Next.js)]
                                                ├── Validación de Monto/Referencia
                                                ├── Encadenamiento Hash SHA-256
                                                └── Emisión de Comprobante PDF