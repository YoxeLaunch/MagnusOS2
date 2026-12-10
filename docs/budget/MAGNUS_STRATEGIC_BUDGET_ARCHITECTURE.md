# MAGNUS CAPITAL — Strategic Budget & Capital Management Architecture

**Document Version:** 1.0.0  
**Date:** 2026-12-06  
**Repository:** `magnus-os2` (Providence Ecosystem)  
**Development Branch:** `feat/strategic-budget-2027`  
**Status:** Phase 0 Audit Complete — Incremental Implementation Active

---

## 1. Phase 0 — Technical & Financial Audit Report

### 1.1 Existing Architecture Inventory

| Layer | Technology / Implementation | Status |
|---|---|---|
| **Runtime & Backend** | Node.js (ESM), Express 4.19, Sequelize 6.37, Socket.IO 4.8 | Mature, modular |
| **Primary Database** | PostgreSQL 16 Alpine (`magnus_postgres`, `mem_limit: 1024m`) + SQLite `:memory:` for unit tests | Governed via `MigrationRunner` (`000`–`017`) |
| **Double-Entry Ledger** | `accounts`, `categories`, `payees`, `ledger_transactions`, `transaction_lines` | Exact `BIGINT` minor units (`*_minor`), zero-sum invariant |
| **Read Model** | `LedgerReadService` (`getBalances`, `getCashFlow`, `getIncome`, `getExpenses`, `getNetWorth`, `getCategoryTotals`, `getPeriodSummaries`) | Pure, BigInt-exact, multi-tenant isolated |
| **Legacy Compatibility** | `Transactions` (budget/recurring) & `DailyTransactions` (dual-write projection mapped via `legacy_daily_transaction_mappings`) | Preserved for backward compatibility |
| **Economic Intelligence** | `FxService` (BCRD, InfoDolar, TasaReal, Yahoo), `MacroService` (BCRD IPC, TPM, Active/Passive rates), `EnergyService` (MICM fuel bulletins), `MeceMacroAdapter` (BCRD CPI deflation) | Live SWR caches + DB persistence |
| **Frontend** | React 18, TypeScript 5.2, Vite 7.3, Tailwind CSS 3.4 (`darkMode: "class"`), Recharts 2.12, Framer Motion 12, Lucide React, i18next | Institutional MAGNUS dark/light theme (`#D4AF37` gold, sky/cyan, emerald, red, amber) |
| **Security** | `verifyJWT` + `AuthSession` revocation, `getEffectiveUserId(req)` strict tenant isolation, `helmet` CSP/headers, `express-rate-limit` | Hardened |

### 1.2 Critical Bugs & Financial Inconsistencies Identified

#### BUG-01 (CRITICAL — Confirmed Root Cause of `RD$0.00` Deductions Card & Double-Subtraction)
- **Location:** [`src/apps/finanza/pages/CashFlow.tsx`](src/apps/finanza/pages/CashFlow.tsx) (lines 436–454, 661) and [`src/apps/finanza/utils/calculations.ts`](src/apps/finanza/utils/calculations.ts) (lines 10–20).
- **Root Cause:**
  1. `calculateAnnualAmount(t, currencies)` internally subtracts `t.deductions` (AFP + SFS + ISR + others) from `t.amount` before annualizing.
  2. In `CashFlow.tsx`, `totalDeductions` computes `deductionAmount` and calls `calculateAnnualAmountV2({ ...curr, amount: deductionAmount }, currencies)` **without removing `curr.deductions`**. Inside `calculateAnnualAmount`, it computes `deductionAmount - deductionAmount = 0`, permanently displaying **`RD$0.00`** in the Deductions card even when AFP and SFS are populated!
  3. Worse, `netTotalIncome` (line 452) and the table row `Impacto Anual` (line 661) compute `netAmount = income.amount - deductionAmount` and then pass `{ ...income, amount: netAmount }` **still containing `income.deductions`**, subtracting AFP/SFS/ISR **twice** from net annual income!
  4. Meanwhile, `estimateAnnualImpact` (line 47) omits `deductions` from the draft object, causing the modal preview to disagree with the table and KPI cards.
- **Remediation:** Centralize gross, deduction, and net calculations into explicit pure functions (`calculateGrossAnnualAmount`, `calculateDeductionsAnnualAmount`, `calculateNetAnnualAmount`) and backend `budgetMathService.js` using exact `BIGINT` minor units, eliminating double subtraction permanently.

#### BUG-02 (HIGH — Hardcoded Year `2026` & Missing Multi-Year Scoping)
- **Location:** `CashFlow.tsx` (line 143 `"Control centralizado 2026"`, CSV filenames `'ingresos-2026'`, `'gastos-2026'`), `calculations.ts` (`calculateAnnualAmountV2` hardcodes `new Date().getFullYear()`).
- **Remediation:** Introduce parameterized `targetYear` across all calculation utilities and back the module with the `fiscal_years` multi-year engine (`2026`, `2027`, `2028+`).

#### BUG-03 (HIGH — Hardcoded Expense Category KPI & Expired Versions Included)
- **Location:** `CashFlow.tsx` lines 904–916 (`totalMonthly` sums all `data.expenses` regardless of `validFrom`/`validTo` expiry), lines 1072–1073 (hardcodes `"Transporte"` and `6000 / totalMonthly` as Major Category!).
- **Remediation:** Compute Major Category dynamically from active, non-expired budget items for the selected fiscal year.

#### BUG-04 (MEDIUM — Salary Version Overlap Risk)
- **Location:** `CashFlow.tsx` lines 487–510 (`handleAdd` with `raiseSource`) and `server/controllers/finanzaController.js` (`createTransaction`/`updateTransaction`).
- **Root Cause:** No server-side or client-side validation prevents creating overlapping `[validFrom, validTo]` intervals under the same `conceptId`, which could double-count overlapping salary periods in annual projections.
- **Remediation:** Enforce strict non-overlapping date-range validation per `conceptId` both in `budgetMathService.js` and `calculations.ts`, plus atomic date-prorated monthly distribution.

#### BUG-05 (MEDIUM — No Distinction Between Operating Expenses, Sinking Funds, and Economic Savings)
- **Location:** `CashFlow.tsx`, `centroComandoController.js`, `savingsController.js`.
- **Root Cause:** Sinking fund allocations and savings transfers had no budget-level entity distinct from consumption expenses; `CentroComando` computed `ahorroNeto = entradas - gastos - invertido` without separating internal transfers, loan recoveries, reimbursements, or sinking fund allocations.
- **Remediation:** Implement MCAM (`operating`, `fund_contribution`, `operating_margin`, `reserve`, `savings`, `investment`) and `financial_funds` + `fund_movements` with explicit double-counting prevention and liquid-cash backing verification.

### 1.3 Reusable Components & Infrastructure
- **Backend:** `LedgerReadService`, `Account` minor-unit helpers (`toMinorUnitsBigInt`, `fromMinorUnits`, `minorToDecimalString`), `MigrationRunner`, `verifyJWT` & `getEffectiveUserId`, `SavingsGoal`/`SavingsContribution`, `FxService`, `MacroService`, `EnergyService`, `MeceMacroAdapter`, `MagnusEvent`/`MagnusNotification`.
- **Frontend:** `Layout.tsx`, `MasterLayout.tsx`, `DatePicker.tsx`, `CategoryPicker.tsx`, `PrintOptionsModal.tsx`, `csvExport.ts`, `apiFetch.ts`, `DataContext.tsx`, `ToastContext.tsx`, `ThemeContext.tsx`, `Recharts` visual primitives.

### 1.4 Feasibility & External Module Assessment
- **Fully Viable Now (Phases I–IV):** Multi-year Fiscal Years, Versioned Budgets, 3-tier Income Planner, Parametric Expense Planner, MCAM, Sinking Funds & Backing Audit, Capital Allocation Rules Engine, Liquidity & Resilience Engine (with Survival Mode), Ledger Budget-vs-Actual Integration, Forecast Engine, Financial Planning Calendar, Economic Intelligence Integration (BCRD/MICM/FX), MPI Personal Inflation Index, Deterministic Stress Testing, Deduplicated Alerts, and Audit Log.
- **Soft-Coupled / Optional Integration (Phase V):**
  - **VAUL** (`/home/osvaldo/providence/core/vaul`) & **Providence Garage** (`/home/osvaldo/providence/core/providence-garage`) run as separate Providence services. To avoid fragile cross-container coupling or extra RAM usage on the 8 GB Ubuntu host, integration is implemented via optional read-only HTTP connectors (`VAUL_API_URL`, `GARAGE_API_URL`) with graceful fallback to manual/budgeted vehicular and asset parameters when offline.
  - **Closing 2026 Opening Balances:** December 2026 reconciliation can remain open; FY 2027 supports provisional opening balances explicitly flagged (`openingBalanceProvisional: true`) until final reconciliation.

---

## 2. Target Architecture & Database Schema (`018_strategic_budget_schema.sql`)

### 2.1 Design Principles
1. **Single Source of Truth:** `ledger_transactions` and `transaction_lines` remain the exclusive source of truth for executed financial events. The budget module NEVER modifies real ledger transactions.
2. **Exact Monetary Arithmetic:** Every monetary column is stored as `BIGINT` minor units (centavos). All backend math runs in integer/BigInt arithmetic before rounding to 2 decimals only for presentation or ratio percentages.
3. **Strict Multi-Tenant Isolation:** Every table carries `user_id NOT NULL` indexed and enforced server-side via `getEffectiveUserId(req)`.
4. **Zero-Destruction Governance:** Additive migration only (`018_strategic_budget_schema.sql`) with an explicit down-migration script (`server/migrations/rollbacks/018_strategic_budget_schema_down.sql`). Existing tables (`Transactions`, `DailyTransactions`, `accounts`, `ledger_transactions`, `savings_goals`) remain 100% backward compatible.

### 2.2 Schema Entities

| Table | Purpose | Key Constraints / Relationships |
|---|---|---|
| `fiscal_years` | Independent multi-year financial periods (`2026`, `2027`, `2028`...) | `UNIQUE(user_id, year)`, status lifecycle, provisional opening balance flag |
| `budgets` | Official budget + alternative drafts per fiscal year | FK `fiscal_year_id`, `is_official`, `active_version_number` |
| `budget_versions` | Immutable frozen snapshots & numbered revisions | `UNIQUE(budget_id, version_number)`, stores full JSON snapshot + MCAM totals |
| `budget_income_items` | Versioned income sources, deductions, 3-tier certainty, monthly overrides | FK `budget_id`, `concept_id` non-overlap enforced, distinguishes non-economic inflows |
| `budget_expense_items` | Operating expenses, fund contributions, margin, parametric rules, 12-month array | FK `budget_id`, optional `fund_id` & `category_id`, `is_survival_essential` |
| `financial_funds` | Sinking Funds, Reserves, Strategic Savings, Investment Allocations | FK `fiscal_year_id`, optional `linked_account_id` -> `accounts`, `linked_savings_goal_id` -> `savings_goals` |
| `fund_movements` | Fund inflows, withdrawals, internal fund transfers, yields, rollovers | FK `fund_id`, optional `ledger_transaction_id` -> `ledger_transactions` |
| `allocation_rules` | Configurable MCAM Capital Allocation Engine rules | FK `fiscal_year_id`, priority-ordered, previewable before execution |
| `budget_transaction_links` | Non-destructive mapping of Ledger transactions to budget items/funds | `UNIQUE(user_id, fiscal_year_id, ledger_transaction_id)`, preserves Ledger immutability |
| `budget_classification_rules` | Auto-classification rules for incoming Ledger transactions | Regex/substring matching on payee/memo/category |
| `financial_calendar_events` | Planning events (payrolls, renewals, insurance, marbete, closures) | Strictly planning; never auto-posts to Ledger |
| `budget_scenarios` | Deterministic stress-test & sensitivity scenarios | Isolated from official budget and Ledger |
| `budget_alerts` | Grouped, deduplicated financial alerts | `UNIQUE(user_id, fiscal_year_id, alert_key)` |
| `budget_alert_thresholds` | Per-user / per-year configurable alert thresholds | `UNIQUE(user_id, fiscal_year_id)` |
| `budget_mpi_baskets` | MAGNUS Personal Inflation Index (MPI) basket items | Separates price inflation from consumption volume changes |
| `budget_audit_logs` | Immutable change audit trail | User, timestamp, action, entity, before/after JSON, version, reason, correlation ID |

---

## 3. Core Financial Formulas (Centralized in `budgetMathService.js`)

### 3.1 MAGNUS Capital Allocation Model (MCAM)
- `CapitalLibreProyectado = IngresosPresupuestados - GastosOperativosPresupuestados - AportesAFondosPresupuestados - MargenOperativoPresupuestado`
- `CapitalNoAsignado = CapitalLibreProyectado - AsignacionReservas - AsignacionAhorros - AsignacionInversiones`
- `AhorroEconomicoReal = IngresosExternosReales - GastosDeConsumoReales` (excluding internal transfers, loan recoveries, reimbursements, reconciliation adjustments, and fund allocations)
- Negative values (deficits) are preserved verbatim and NEVER clamped to zero.

### 3.2 Sinking Funds & Backing Invariant
- `SaldoFinalFondo = SaldoInicial + AportesReales + TransferenciasRecibidas + RendimientosAsignados + TrasladosEntrantes - Retiros - TransferenciasEmitidas - ComisionesAplicables - TrasladosSalientes`
- **Backing Check:** `TotalFondosRespaldados = SUM(MAX(0, SaldoFinalFondo))` for funds backed by liquid cash accounts. If `TotalFondosRespaldados > LiquidezElegibleDisponible`, the system emits `unbackedGapMinor = TotalFondosRespaldados - LiquidezElegibleDisponible` and raises a `CRITICAL` alert (`UNBACKED_FUNDS`).

### 3.3 Liquidity & Resilience Engine
- `MesesCobertura = ReservaLiquidaDisponible / GastoEsencialMensual` (standard and survival-mode variants)
- `RunwayDias = LiquidezOperativaDisponible / (GastoEsencialMensual / 30)`
- `BrechaReserva = MAX(0, ReservaObjetivo - ReservaDisponible)`
- `ProgresoReserva = (ReservaDisponible / ReservaObjetivo) * 100` (guarded against zero denominator)
- Coverage tiers evaluated automatically: `1, 3, 6, 9, 12` months.

### 3.4 Budget vs. Actual vs. Forecast
- **Expenses:**
  - `DesviacionAbsoluta = GastoReal - GastoPresupuestado` (positive = unfavorable overspend)
  - `DesviacionPorcentual = ((GastoReal - GastoPresupuestado) / GastoPresupuestado) * 100` (`null` if budgeted = 0)
  - `EjecucionPresupuestaria = (GastoReal / GastoPresupuestado) * 100`
  - `PresupuestoDisponible = GastoPresupuestado - GastoReal`
- **Income (Revenue-Coherent Sign):**
  - `DesviacionAbsoluta = IngresoReal - IngresoPresupuestado` (positive = favorable surplus!)
- **Forecast:**
  - `ForecastAnual = EjecucionRealAcumulada + ProyeccionPeriodosRestantes`

### 3.5 Parametric Cost & Economic Intelligence Formulas
- **Vehicular Fuel:** `CostoCombustibleMensual = ((KilometrosMensuales / 1.609344) / MPG) * PrecioGalon`
- **FX Exposure:** `CostoSuscripcionesDOP = SUM(ImportesUSD * TipoCambioAplicable) + ComisionesAplicables`
- **MAGNUS Personal Inflation Index (MPI):** `MPI = 100 * SUM(PesoCategoria * (PrecioActual / PrecioBase))` (normalized by valid weights; flagged `INCOMPLETE` or `ESTIMATED` when comparable prices are missing or weights do not sum to 100%).

---

## 4. Security Verification Plan (Mandatory SecureCoder Compliance)

1. **Authentication & Authorization:**
   - All `/api/finanza/budget/*` endpoints sit behind `verifyJWT` middleware (inherited from `finanza.routes.js`).
   - Every query, mutation, and foreign-key link resolves `userId = getEffectiveUserId(req)` and filters by `userId` at the database layer (preventing IDOR / cross-tenant data access).
   - Closed or archived fiscal years reject mutations (`409 Conflict`) unless explicitly reopened via an audited action.
2. **SQL Injection Prevention:**
   - 100% Sequelize ORM parameterized queries or `sequelize.query` with explicit `bind` parameters. Zero string concatenation in SQL.
3. **Input Validation & Allow-Lists:**
   - Strict server-side allow-lists for ENUMs (`status`, `incomeClass`, `mcamBucket`, `fundType`, `movementType`, `ruleType`, `severity`), finite monetary bounds, ISO `YYYY-MM-DD` date regexes, and `year` range `[2020, 2100]`.
4. **XSS & Frontend Safety:**
   - React JSX native auto-escaping exclusively; zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero `alert()`/`confirm()`/`prompt()` (use React modals & `ToastContext`).
   - CSV exports escape formula-injection prefixes (`=`, `+`, `-`, `@`).
5. **Error Handling & Privacy:**
   - Generic sanitized error responses to clients (never exposing raw SQL/stack traces); no sensitive financial records or tokens logged to console.
6. **Transactional Integrity & Testing:**
   - Multi-step financial writes (budget approval, version cloning, fund movements, year rollover) execute inside `sequelize.transaction()`.
   - Automated tests run strictly in isolated SQLite `:memory:` or `127.0.0.1:5433` `magnus_test` (never `0.0.0.0` or production DB).
   - TODO(security): Database mTLS and per-module least-privilege DB roles are managed at the Providence infrastructure layer (`docker-compose.yml` uses `magnus_app`) and remain outside application code scope.

---

## 5. Providence Resource Budget & Deployment / Rollback

### 5.1 Resource Profile (8 GB RAM Ubuntu Server)
- **Zero new Docker containers** and **zero new npm dependencies**.
- Reuses existing Express process, PostgreSQL 16 connection pool (`max: 10`), and in-memory SWR caches of `FxService`, `MacroService`, `EnergyService`.
- All calculations are deterministic, O(n) in-memory BigInt operations (<5 ms per request for typical annual datasets); no background polling loops added.

### 5.2 Deployment Procedure (Only When Authorized by Operator)
1. Take pre-migration PostgreSQL backup (`pg_dump`).
2. Merge `feat/strategic-budget-2027` after review.
3. Run `npm run db:migrate:status` and `npm run db:migrate` (applies `018_strategic_budget_schema.sql` inside an advisory-locked transaction).
4. Rebuild frontend (`npm run build`) and restart `magnus` container.

### 5.3 Rollback Procedure
1. Revert application image / git checkout to previous commit.
2. If schema removal is required, run the data-preserving rollback tool `node scripts/rollback-budget-018.js --confirm-rollback`, which exports all **16** strategic budget tables to a verified JSON archive with SHA-256 checksum BEFORE executing `server/migrations/rollbacks/018_strategic_budget_schema_down.sql` and removing the `018_strategic_budget_schema.sql` row from `schema_migrations`, leaving all pre-existing MAGNUS tables untouched.

---

## Phase VI Certification Amendments (2026-12-06)
- **PostgreSQL 16 Reserved Keyword Fix:** Renamed `budget_mpi_baskets.current_date` → `current_price_date` (`field: 'current_price_date'` on `BudgetMpiBasket`) to prevent PostgreSQL reserved keyword syntax errors.
- **PostgreSQL Constraint & Market Intelligence Parity:** Normalized `allocation_rules` default blueprint priorities to `1..4` (`CHECK (priority >= 1)`), aligned `FxRateObservation` (`sellExact ?? sell ?? mid`), `MacroObservation` (`observed_at DESC`), and `FuelPriceObservation` canonical MICM keys (`gasoline_regular` / `gasoline_premium`).
- **Concurrency & Overdraft Guard:** Enforced `SELECT ... FOR UPDATE` row-level locking on `financial_funds` with `409 Conflict` overdraft protection and `400 Bad Request` self-transfer rejection.
- **Frontend Test Runner:** Stabilized Jest 26 + TypeScript 5 + ESM via `jest.config.cjs` and `jest.esbuild-transformer.cjs`.
- **Certification Evidence:** See `MAGNUS_PREPRODUCTION_VALIDATION_REPORT.md`, `MAGNUS_FINANCIAL_INTEGRITY_REPORT.md`, and `MAGNUS_DEPLOYMENT_PLAN.md` (Verdict: **CONDITIONAL GO**).
