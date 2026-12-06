-- ============================================================================
-- MAGNUS CAPITAL // ROLLBACK 018: STRATEGIC BUDGET & CAPITAL MANAGEMENT
-- Safely removes ONLY tables introduced by migration 018.
-- Does NOT alter or delete any pre-existing MAGNUS tables (accounts, ledger,
-- Transactions, DailyTransactions, savings_goals, macro, fx, energy).
-- ============================================================================

BEGIN;

DROP TABLE IF EXISTS public.budget_audit_logs;
DROP TABLE IF EXISTS public.budget_mpi_baskets;
DROP TABLE IF EXISTS public.budget_alert_thresholds;
DROP TABLE IF EXISTS public.budget_alerts;
DROP TABLE IF EXISTS public.budget_scenarios;
DROP TABLE IF EXISTS public.financial_calendar_events;
DROP TABLE IF EXISTS public.budget_classification_rules;
DROP TABLE IF EXISTS public.budget_transaction_links;
DROP TABLE IF EXISTS public.allocation_rules;
DROP TABLE IF EXISTS public.fund_movements;
DROP TABLE IF EXISTS public.budget_expense_items;
DROP TABLE IF EXISTS public.budget_income_items;
DROP TABLE IF EXISTS public.financial_funds;
DROP TABLE IF EXISTS public.budget_versions;
DROP TABLE IF EXISTS public.budgets;
DROP TABLE IF EXISTS public.fiscal_years;

DELETE FROM public.schema_migrations WHERE name = '018_strategic_budget_schema.sql';

COMMIT;
