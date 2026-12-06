# Sesión de trabajo — Máquina A (Backend & Rieles)

Última actualización: 2026-11-15

## Alcance implementado

Se creó `apps/core-backend` con Next.js, TypeScript, PostgreSQL y Zod, siguiendo la arquitectura documentada.

- CRUD de obligaciones escolares en `/api/obligations` y `/api/obligations/:id`.
- Archivo lógico al eliminar obligaciones para conservar trazabilidad.
- Creación de solicitudes de pago CoDi en `POST /api/payment-requests`.
- Migración PostgreSQL con las tablas `obligations`, `payment_requests` y `audit_ledger`.
- Bitácora append-only con encadenamiento SHA-256, estados anterior/nuevo, actor, origen y referencia de transacción.
- Protección de endpoints API con `Authorization: Bearer ...`.
- Aislamiento por instalación mediante `SCHOOL_ID` y credenciales Pey configuradas para una sola escuela.

## Validación

Ejecutados correctamente desde `apps/core-backend`:

- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm audit` — cero vulnerabilidades reportadas.

## Estado histórico (2026-11-14): documentación copiada y despliegue local

Se localizó la copia indicada en:

`/home/l88macbeth/Documentos/pey flow (Copiar)/comit-20261114T221403Z-1-001/comit`

Su `SESSION.md` y `packages/shared-contracts` documentan los contratos del dashboard y del agente: IDs con prefijos, alumnos/tutores, saldos, solicitudes de pago, transacciones, recibos y tipos de ledger. No se encontró una especificación oficial de los endpoints de Pey ni del formato de firma de sus webhooks. El backend de esta carpeta todavía no se adaptó a esos contratos.

El dashboard copiado es Next.js con datos mock. No quedó desplegado: faltaban los enlaces ejecutables de pnpm al copiar el directorio. Se intentó restaurar dependencias en modo offline y luego online; ambas operaciones fallaron (faltaban paquetes locales y el registro npm dio errores de red). La segunda instalación con `--force` dejó las dependencias del workspace copiado parcialmente restauradas; cuando haya conexión, revisar y completar `corepack pnpm install --frozen-lockfile --force` desde la ruta de `comit`.

En aquel momento, el backend respondió HTTP 200 en `127.0.0.1:3000`, pero dejó de estar activo antes de la pausa; el dashboard no llegó a iniciar en el puerto 3001. **Al cierre de esa sesión no había servicios locales activos.** Tampoco se instaló PostgreSQL: el entorno no tenía PostgreSQL ni Docker y no se usó la contraseña de sudo compartida por chat.

## Puesta en marcha

Consultar [apps/core-backend/README.md](./apps/core-backend/README.md). En resumen: configurar `apps/core-backend/.env.local` a partir de `.env.example`, instalar dependencias, aplicar `npm run db:migrate` y arrancar con `npm run dev`.

## Pendientes y límites conocidos

- Los documentos disponibles no incluían la especificación oficial de la API de Pey. El adaptador actual usa un contrato provisional; confirmar ruta, autenticación, nombres y formato de campos, respuesta e idempotencia antes de usarlo con credenciales reales.
- No se implementó el endpoint de webhook/conciliación; queda pendiente confirmar el formato de firma y los eventos oficiales de Pey.
- La bitácora evita modificaciones ordinarias y permite detectar alteraciones de la cadena, pero no garantiza inmutabilidad frente a administradores con privilegios sobre la base de datos.
- Se compartió una credencial de Pey en el chat. No se guardó en el proyecto; revocarla y rotarla antes de cualquier prueba. Configurar la nueva credencial solo en `.env.local`, que está excluido del control de versiones.
- También se compartió una contraseña de sudo en el chat. No se usó ni se guardó; cambiarla por seguridad.
- Antes de conectar el dashboard/agente, adaptar el backend a los contratos de `shared-contracts` y confirmar los datos oficiales de integración Pey.

## Archivos de referencia

- [Backend](./apps/core-backend/)
- [README del backend](./apps/core-backend/README.md)
- [Migración inicial](./apps/core-backend/db/migrations/001_initial.sql)
- [SESSION.md de la copia Máquina B](</home/l88macbeth/Documentos/pey flow (Copiar)/comit-20261114T221403Z-1-001/comit/SESSION.md>)
- [Contratos compartidos de la copia Máquina B](</home/l88macbeth/Documentos/pey flow (Copiar)/comit-20261114T221403Z-1-001/comit/packages/shared-contracts/>)

## Actualización 2026-11-15 — Workspace consolidado y transcripción NIM

La situación descrita en la sección anterior corresponde a una etapa previa. El workspace integrado está ahora en `/home/l88macbeth/Documentos/pey flow` y contiene el dashboard, el motor del agente, los contratos compartidos y el backend.

### Agente de voz y NVIDIA NIM

- El dashboard graba hasta 30 segundos y envía el archivo de audio al endpoint server-side `POST /api/voice/transcribe`.
- La ruta usa `https://integrate.api.nvidia.com/v1/audio/transcriptions`, modelo `openai/whisper-large-v3` e idioma `es`. El endpoint de transcripciones selecciona la tarea `transcribe`.
- La configuración de ejemplo está en `apps/admin-dashboard/.env.example`. Copiar a `apps/admin-dashboard/.env.local`, asignar `NVIDIA_NIM_API_KEY` localmente y reiniciar Next.js. La clave no debe llevar prefijo `NEXT_PUBLIC_` ni compartirse por chat.
- El audio se procesa en NVIDIA y no se guarda en el dashboard. La transcripción se interpreta localmente para navegación y consultas sobre datos demo; no es un agente conversacional general. No ejecuta cobros ni cancelaciones por voz.
- No se configuró ni utilizó una clave NIM en esta sesión; la llamada real al proveedor y la grabación con micrófono físico quedan pendientes.

### Acciones del dashboard

- “Limpiar vista” restablece filtros/selección y no elimina datos financieros.
- “PDF” abre la impresión del navegador para que la persona elija guardar como PDF.
- Los datos del dashboard siguen siendo de demostración.

### Validación y estado de ejecución

- `corepack pnpm typecheck`: correcto en los paquetes del workspace.
- `corepack pnpm test`: correcto; 18 pruebas del agente, 1 del backend y 3 de la ruta NIM. Contratos no tiene pruebas.
- `corepack pnpm build`: correcto para dashboard y backend.
- La interfaz del agente se comprobó en el navegador; una consulta escrita mostró el resumen demo esperado. La ruta rechazó audio vacío sin contactar a NVIDIA.
- El dashboard de producción está activo en `http://127.0.0.1:3000`. Las rutas principales responden HTTP 200; la instancia duplicada en `:3001` se detuvo. El backend y PostgreSQL no están levantados.

### Pendientes para la siguiente sesión

1. Configurar `NVIDIA_NIM_API_KEY` en `apps/admin-dashboard/.env.local` y reiniciar el dashboard.
2. Probar una transcripción real con autorización del navegador y confirmar límites/cuotas de la API NIM.
3. Si se expondrá el endpoint fuera de localhost, implementar autenticación y limitación de solicitudes antes del despliegue.
4. Antes de procesar pagos reales, configurar PostgreSQL y confirmar la especificación oficial de Pey; el dashboard y el agente siguen en modo demo.

Las credenciales compartidas anteriormente no se guardaron en el proyecto. Rotar cualquier credencial que haya sido expuesta y mantener las nuevas únicamente en archivos locales ignorados por Git.
