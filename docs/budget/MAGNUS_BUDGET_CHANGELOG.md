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

### Phase VI — Pre-Production Validation & Financial Integrity Certification (`7cd8e85`, `ee344bb`, `dc1f56d`)
- **Implementation Audit Remediations (`7cd8e85`):**
  - Fixed `allocation_rules` blueprint `priority: 0` → `1..4` to satisfy PostgreSQL `CHECK (priority >= 1 AND priority <= 100)`.
  - Fixed `getCurrentMarketContext()` to read real `FxRateObservation` (`sellExact ?? sell ?? mid`) and `MacroObservation` (`observed_at DESC`).
  - Added strict overdraft protection (`409 Conflict` under `FOR UPDATE` row lock), self-transfer rejection (`400`), and strict `parseMinorInput` validation (`NaN`/`Infinity`/BIGINT bounds).
  - Added inline Edit UI in `IncomePlanTab.tsx` and `ExpensePlanTab.tsx` (with 12-month variable distribution editor), fund-to-fund `transfer_out` selector in `FundsProvisionsTab.tsx`, and reserve target + provisional opening balance confirmation + audited reopen controls in `AnnualPlanningTab.tsx`.
- **Frontend Jest ESM/TS5 Fix (`ee344bb`):**
  - Added `jest.config.cjs` + `jest.esbuild-transformer.cjs` (`esbuild` + `babel-plugin-jest-hoist`) and declared `@testing-library/dom` in `package.json` `devDependencies`.
  - Verified `npm run test:ui -- --runInBand` (**2/2 suites, 6/6 tests PASS in 4.24s**), including full 10-subsection `CashFlow.test.tsx` DOM navigation and `calculations.ts` deductions proof.
- **PostgreSQL 16 Real-Database Certification & Data-Preserving Rollback (`dc1f56d`):**
  - Caught and fixed PostgreSQL 16 reserved keyword `current_date` → `current_price_date` in `018_strategic_budget_schema.sql` and `BudgetMpiBasket`.
  - Aligned MICM fuel price lookup with canonical `gasoline_regular`/`gasoline_premium` IDs.
  - Added `scripts/rollback-budget-018.js` (verified JSON + SHA-256 export of all 16 tables prior to executing down-migration) and `tests/integration/postgresStrategicBudgetCertification.test.js` (**5/5 PASS on isolated PostgreSQL 16**).
  - Verified `SchemaDriftService.audit().isSynced === true` and Providence host benchmarks (`GET /overview` p50 `285.53 ms`, 16 tables `880 KB`, Node RSS `92.4 MiB`).
- **Certification Deliverables:**
  - Added `MAGNUS_PREPRODUCTION_VALIDATION_REPORT.md` (Verdict: **CONDITIONAL GO**), `MAGNUS_FINANCIAL_INTEGRITY_REPORT.md`, and `MAGNUS_DEPLOYMENT_PLAN.md`.

### Phase VII & FY 2027 Preliminary Financial Baseline (`9c6285e`, `0b09e68`, `572b562`, `25274e0`, `e59e0a9`)
- **Controlled Production Integration (`9c6285e`):**
  - Preserved local `docker-compose.yml` & MICM energy parser fixes (`3d69cdd`) and merged `feat/strategic-budget-2027` (`--no-ff`).
  - Executed `018_strategic_budget_schema.sql` cleanly in production PostgreSQL 16 (`SchemaDriftService.audit().isSynced === true`), preserving exact Ledger parity (`489` transactions / `978` balanced lines).
- **FY 2027 Preliminary Financial Baseline & Economic Intelligence (`0b09e68`, `1ded557`, `25274e0`):**
  - Added read-only **2026 Historical Baseline** (`GET /api/finanza/budget/historical-baseline?year=2026`), strictly scoped by `user_id`, keeping 2026 open and excluding incomplete December from complete-month averages/medians while keeping December visible.
  - Added **Preview & Diff Modal** (`GET /api/finanza/budget/fiscal-years/preview-2027`, `Initialize2027PreviewModal.tsx`) so users inspect drafts, incomes, 10 funds, 4 scenarios, and pending items before confirming; idempotent re-runs never overwrite user edits.
  - Expanded 2027 preliminary baseline to **10 standardized expense items** across all 3 drafts (`Original RD$20,500`, `Conservador RD$20,750`, `Estratégico RD$22,900`), **5 income items** (including `Bonificaciones extraordinarias` pending) + editable target labor income (`RD$32,000/mes`), **10 funds** (`RD$0.00` initial/actual, provisional opening badge), **4 editable economic scenarios** (*Favorable/Base/Adverso/Severo*), and technical parameters (`Toyota Corolla 2019` `31.1 MPG` / `1,000 km`, `US$92.12` subscriptions + `RD$1,000` telephony, `4.34%` provisional 2026 MPI).
  - Fixed PostgreSQL 16 `enum_ledger_transactions_status` (`pending`/`cleared`/`reconciled`), added 1-click **Histórico 2026** quick toggle in `Flujo Real (Ledger)`, and styled `.custom-scrollbar` + grouped tab bar (`CashFlow.tsx` / `src/index.css`).
- **Repository Documentation Organization:**
  - Consolidated all Strategic Budget architecture, validation, integrity, deployment, and changelog docs under [`docs/budget/`](./) and updated root [`README.md`](../../README.md).
