# SESSION — Lexium PayFlow

Fecha de cierre: 2026-11-14

## Resumen

Sesión enfocada en la Máquina B del monorepo: contratos compartidos, motor de agente con mocks y dashboard administrativo en Next.js. Se instaló OpenDesign como biblioteca de skills de diseño y se construyó el dashboard completo con datos deterministas.

El dashboard ya compila, pasa typecheck y tiene un apartado funcional de generación y envío simulado de códigos QR.

## Estado actual

- Monorepo: `/home/macbeth/Documentos/Lexium PeyFlow/lexium-payflow`
- Workspace: pnpm `9.12.0`
- Apps presentes en esta máquina: `apps/admin-dashboard`, `apps/ai-agent-engine`
- Paquete compartido: `packages/shared-contracts`
- Core backend real: pendiente, vive en la Máquina A
- Servidor de desarrollo activo al cierre: `http://localhost:3000`

## Qué se construyó

### Contratos compartidos

`packages/shared-contracts` contiene esquemas Zod y tipos para:

- Escuela, alumnos, tutores, saldos.
- Solicitudes de pago CoDi/SPEI.
- Transacciones y conciliación.
- Recibos.
- Ledger append-only con hashes SHA-256.
- Inputs/outputs de las 10 tools del agente.

Reglas del dominio:

- Montos en centavos.
- Fechas `YYYY-MM-DD`.
- Periodos `YYYY-MM`.
- Moneda `MXN`.
- IDs con prefijos (`sch_`, `stu_`, `grd_`, `bal_`, `pay_`, `txn_`, `rcp_`).
- Estado financiero determinista.
- Filosofía no-custodial: CoDi/SPEI se ejecutan vía Pey.

### Motor de agente

`apps/ai-agent-engine` incluye:

- Handlers de las 10 tools del agente.
- Mock del core backend.
- Tests con Vitest: 14/14 pasando.
- Comando demo.
- El demo con OpenAI falla limpio si no existe `OPENAI_API_KEY`.

Tools implementadas:

1. `search_students`
2. `get_student_account`
3. `list_pending_payments`
4. `create_payment_request`
5. `create_bulk_payment_requests`
6. `get_payment_status`
7. `send_payment_reminders`
8. `cancel_payment_request`
9. `get_reconciliation_summary`
10. `get_ledger_audit`

### Dashboard administrativo

`apps/admin-dashboard` usa:

- Next.js `15.5.29`
- React `19.1.10`
- Tailwind CSS `4.1.18`
- shadcn/ui-style components sobre Radix
- Manrope + JetBrains Mono
- `qrcode@1.5.4` para generación real de QR
- Datos mock deterministas, sin API real todavía

Rutas:

- `/` — Resumen
- `/cobranza` — Solicitudes, filtros, creación simulada y acceso a QR
- `/qr` — Generación, descarga y envío simulado de códigos QR
- `/alumnos` — Cuentas de alumnos y tutores
- `/conciliacion` — Pagos sin conciliar y vínculo simulado
- `/auditoria` — Ledger, hashes y detalle de asientos

Dirección visual:

- “Calm enterprise / editorial finance”.
- Fondo papel cálido, sidebar ink, primary teal profundo, accent ámbar.
- Cifras en JetBrains Mono.
- Radios moderados, no tarjetas sobre-redondeadas.

## Apartado de códigos QR

Implementado en `src/app/qr/page.tsx` y `src/components/qr-view.tsx`.

Funcionalidad:

- Lista solicitudes activas (`pending` o `sent`).
- Genera un QR real desde `codiQrPayload` de la solicitud.
- Vista previa con alumno, monto, referencia, tutor, vencimiento y periodo.
- Descarga del QR en PNG.
- Copia de liga de pago y payload CoDi.
- Envío simulado por WhatsApp, correo o SMS.
- Historial local de envíos.
- Acceso directo desde el botón QR de la tabla de Cobranza.
- Nuevo ítem “Códigos QR” en la navegación lateral.

Verificado en navegador real:

- El QR se genera correctamente.
- El QR cambia al seleccionar otra solicitud.
- El diálogo precarga tutor y mensaje.
- El envío simulado agrega una fila al historial.
- La ruta responde 200.

Limitación actual: el envío no sale del navegador. Falta conectar el endpoint real del core para WhatsApp/SMS/email.

## Verificación

Comandos ejecutados con Node temporal:

```bash
export PATH=/tmp/opencode/node20/bin:$PATH
corepack pnpm typecheck
corepack pnpm test
corepack pnpm --filter @lexium/admin-dashboard build
```

Resultados:

- Typecheck global: OK.
- Tests del agente: 14/14.
- Build de producción: OK.
- Rutas verificadas: `/`, `/cobranza`, `/qr`, `/alumnos`, `/conciliacion`, `/auditoria`.
- QR verificado con Firefox headless + Marionette.

## Cómo correr el dashboard

```bash
export PATH=/tmp/opencode/node20/bin:$PATH
corepack pnpm --filter @lexium/admin-dashboard dev
```

Abrir: `http://localhost:3000`

Logs del servidor de desarrollo:

```text
/tmp/opencode/admin-dashboard-dev.log
```

## Notas de entorno

- No hay Node global. Se usa Node temporal en `/tmp/opencode/node20/bin`.
- Corepack funciona dentro del monorepo y resuelve pnpm `9.12.0`.
- Tailwind se fijó en `4.1.18`. La versión `4.3.5` rompe el build de Next 15 por `magic-string` ESM-only.
- OpenDesign está instalado en `/home/macbeth/.local/share/open-design` como copia sparse del tag `open-design-v0.27.1`.
- Skills globales de opencode en `/home/macbeth/.config/opencode/skills/`.
- Referencia global `open-design` en `/home/macbeth/.config/opencode/opencode.jsonc`.
- opencode no recarga skills en caliente: reiniciar después de cambios.

## Pendientes

1. Conectar `apps/admin-dashboard` al core backend real.
2. Implementar envío real de QR por WhatsApp/SMS/email.
3. Reemplazar datos mock por consultas a la API.
4. Persistir creación de solicitudes, conciliación y recordatorios.
5. Agregar autenticación y permisos por escuela.
6. Definir manejo de errores de red y estados de carga reales.
7. Evaluar generación de QR del lado del servidor o vía Pey en producción.
8. Agregar pruebas del dashboard cuando exista API estable.

## Archivos clave

- `apps/admin-dashboard/src/app/qr/page.tsx`
- `apps/admin-dashboard/src/components/qr-view.tsx`
- `apps/admin-dashboard/src/lib/qr.ts`
- `apps/admin-dashboard/src/lib/mock-data.ts`
- `apps/admin-dashboard/src/lib/metrics.ts`
- `apps/admin-dashboard/src/app/globals.css`
- `apps/admin-dashboard/src/components/app-shell.tsx`
- `packages/shared-contracts/src/core/payment.ts`
- `apps/ai-agent-engine/src/agent/handlers.ts`
