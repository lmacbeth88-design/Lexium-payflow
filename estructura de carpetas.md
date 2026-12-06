
---

### 📄 DOCUMENTO 2 PERFECCIONADO: `1 Estructura de Carpetas.md`
*(Copia y pega esto. Está ajustado para que tu Mac y tu Asus Mint trabajen en perfecta armonía sin dolores de cabeza de Docker).*

```markdown
# Estructura de Carpetas (Zero-Conflict Monorepo)

**Filosofía:** Ninguna computadora toca la carpeta de la otra. Ambas leen de `packages/shared-contracts` (que solo se modifica por acuerdo previo o al inicio de cada fase).

## 1. Estructura del Monorepo (pnpm workspaces)
```text
lexium-payflow/
├── packages/
│   └── shared-contracts/       # [ZONA COMPARTIDA] Tipos TS, Esquemas Zod, OpenAPI spec
├── apps/
│   ├── core-backend/           # [MÁQUINA A] API Next.js (Rieles Financieros, Pey, Ledger, DB)
│   ├── ai-agent-engine/        # [MÁQUINA B] Orquestador Vercel AI SDK, Prompts, Tools
│   └── admin-dashboard/        # [MÁQUINA B] Frontend Next.js (Panel del director + Chat)
├── docker-compose.yml          # SOLO Infraestructura (Postgres, Redis)
├── .nvmrc                      # Versión de Node unificada (ej. 20.11.0)
├── pnpm-workspace.yaml
└── .github/workflows/          # CI básico (Linting y validación de contratos)