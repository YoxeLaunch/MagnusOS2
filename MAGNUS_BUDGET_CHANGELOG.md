# MAGNUS CAPITAL — Strategic Budget Changelog

All notable architectural and functional changes to the **Presupuesto y Flujo — Strategic Budget Management** module are documented in this file.

---

## [Unreleased] — `feat/strategic-budget-2027` (2026-12-06)

### Phase 0 — Architecture & Financial Audit
- Completed full repository audit of `magnus-os2` (Express + Sequelize + PostgreSQL 16 + React 18 + TypeScript + Tailwind + Recharts).
- **Root-caused critical `RD$0.00` Deductions Bug** in `src/apps/finanza/pages/CashFlow.tsx` and `src/apps/finanza/utils/calculations.ts`: `calculateAnnualAmount` subtracted `t.deductions` from `t.amount` while `CashFlow.tsx` passed `{ ...curr, amount: deductionAmount }` (retaining `deductions`), resulting in `deductionAmount - deductionAmount = 0`, and similarly double-subtracted deductions from `netTotalIncome` and table annual impact.
- Identified hardcoded `2026` labels/CSV names, hardcoded `"Transporte"`/`6000` Major Category KPI, missing salary overlap validation, and absence of MCAM/Sinking Fund separation.
- Created isolated development worktree on branch `feat/strategic-budget-2027` without modifying `main` or production databases.
- Authored `MAGNUS_STRATEGIC_BUDGET_ARCHITECTURE.md` with full schema design, financial formulas, Providence resource analysis, rollback procedure, and Security Verification Plan.

### Phase I–IV — Completed on `feat/strategic-budget-2027`
- **Migration & Rollback:** Created additive `server/migrations/018_strategic_budget_schema.sql` (16 normalized tables, `BIGINT` minor units, FKs, unique constraints, indexes) + `server/migrations/rollbacks/018_strategic_budget_schema_down.sql`.
- **Backend Core & Engines:**
  - `server/models/strategicBudget.js` registered in `server/models/index.js` (PostgreSQL + SQLite test parity).
  - `server/services/budget/budgetMathService.js` (MCAM, non-overlapping salary versions, 3-tier income, 9 budgeting methods, vehicular fuel & FX parametric formulas, sinking fund balance & liquid backing audit, Liquidity & Resilience 1/3/6/9/12m + Survival Mode, Budget vs Actual vs Forecast, MPI, deterministic Stress Testing).
  - `server/services/budget/budgetPresets2027.js` (MAGNUS Intelligence 2027 reference incomes & 3 non-approved draft alternatives: Original RD$20,500, Conservador Corregido RD$20,750, Estratégico Ampliado RD$22,900).
  - `server/services/budget/strategicBudgetService.js`, `server/controllers/strategicBudgetController.js`, `server/routes/strategicBudget.routes.js` mounted under `/api/finanza/budget` behind `verifyJWT`.
- **Frontend Evolution (`Presupuesto y Flujo`):**
  - Renamed `Gestión de Flujo` -> `Presupuesto y Flujo` in `Layout.tsx` & `es.json` keeping all 8 main menu modules in place.
  - Fixed `RD$0.00` deductions bug and double-subtraction bug in `src/apps/finanza/utils/calculations.ts`; hardened CSV export against formula injection in `src/shared/utils/csvExport.ts`.
  - Built 10 contextual subsections (`ExecutiveSummaryTab`, `AnnualPlanningTab`, `IncomePlanTab`, `ExpensePlanTab`, `FundsProvisionsTab`, `CapitalAllocationTab`, `ExecutionControlTab` with preserved `Flujo Real (Ledger)`, `ForecastIntelligenceTab`, `FinancialCalendarTab`, `HistoryAuditTab`) + `strategicBudgetApi.ts`.
  - Integrated active critical/warning budget alerts into `CentroComando.tsx`.
- **Verification Results:**
  - Backend automated tests (`npm test`): **101/101 passed** (92 baseline regression tests + 9 Strategic Budget acceptance groups covering all 25 criteria, including exact `RD$28,215.70 - RD$20,500.00 = RD$7,715.70` MCAM proof, fund rollover without double counting, unbacked fund detection, and multi-tenant isolation).
  - Production build (`npm run build`): **Passed** (`CashFlow` chunk 28.89 kB gzip, `strategicBudgetApi` 0.99 kB gzip; zero new npm dependencies, zero new Docker containers).
  - Static XSS/DOM security scan: **Clean**.
