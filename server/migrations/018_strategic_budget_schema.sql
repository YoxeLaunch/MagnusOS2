-- ============================================================================
-- MAGNUS CAPITAL // MIGRATION 018: STRATEGIC BUDGET & CAPITAL MANAGEMENT
-- Multi-Year Financial Governance (2026-2030+), MCAM, Sinking Funds,
-- Capital Allocation Engine, Ledger Control Links, Forecast, Calendar,
-- MPI Personal Inflation, Stress Scenarios, Alerts & Audit Trail.
-- Additive, non-destructive, BIGINT minor-unit exact arithmetic.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fiscal_years (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    year INTEGER NOT NULL CHECK (year >= 2020 AND year <= 2100),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'DOP',
    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'approved', 'active', 'closing', 'closed', 'archived')),
    opening_balance_minor BIGINT NOT NULL DEFAULT 0,
    opening_balance_provisional BOOLEAN NOT NULL DEFAULT TRUE,
    emergency_reserve_target_minor BIGINT NOT NULL DEFAULT 10000000,
    survival_mode_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    objectives_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT,
    closed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT fiscal_years_user_year_unique UNIQUE (user_id, year),
    CONSTRAINT fiscal_years_date_order CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS fiscal_years_user_status_idx ON public.fiscal_years (user_id, status);

CREATE TABLE IF NOT EXISTS public.budgets (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    code VARCHAR(64),
    budget_type VARCHAR(24) NOT NULL DEFAULT 'draft'
        CHECK (budget_type IN ('official', 'draft', 'alternative', 'scenario')),
    status VARCHAR(24) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'approved', 'active', 'superseded', 'archived')),
    is_official BOOLEAN NOT NULL DEFAULT FALSE,
    active_version_number INTEGER NOT NULL DEFAULT 1 CHECK (active_version_number >= 1),
    approved_at TIMESTAMP WITH TIME ZONE,
    approved_by VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS budgets_user_fy_idx ON public.budgets (user_id, fiscal_year_id);
CREATE INDEX IF NOT EXISTS budgets_user_official_idx ON public.budgets (user_id, fiscal_year_id, is_official);

CREATE TABLE IF NOT EXISTS public.budget_versions (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    budget_id UUID NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'approved', 'frozen')),
    reason TEXT,
    snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    totals_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by VARCHAR(255) NOT NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT budget_versions_unique UNIQUE (budget_id, version_number)
);
CREATE INDEX IF NOT EXISTS budget_versions_user_budget_idx ON public.budget_versions (user_id, budget_id);

CREATE TABLE IF NOT EXISTS public.financial_funds (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    fund_type VARCHAR(32) NOT NULL DEFAULT 'sinking_fund'
        CHECK (fund_type IN (
            'sinking_fund', 'emergency_reserve', 'medical_reserve',
            'unemployment_reserve', 'contingency_reserve',
            'strategic_savings', 'investment_allocation'
        )),
    category_code VARCHAR(64),
    purpose TEXT,
    currency VARCHAR(3) NOT NULL DEFAULT 'DOP',
    opening_balance_minor BIGINT NOT NULL DEFAULT 0,
    current_balance_minor BIGINT NOT NULL DEFAULT 0,
    planned_monthly_contribution_minor BIGINT NOT NULL DEFAULT 0 CHECK (planned_monthly_contribution_minor >= 0),
    target_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (target_amount_minor >= 0),
    target_date DATE,
    priority INTEGER NOT NULL DEFAULT 5 CHECK (priority >= 1 AND priority <= 10),
    linked_account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
    linked_savings_goal_id UUID REFERENCES public.savings_goals(id) ON DELETE SET NULL,
    accumulation_policy VARCHAR(40) NOT NULL DEFAULT 'monthly_fixed',
    rollover_policy VARCHAR(24) NOT NULL DEFAULT 'carry_full'
        CHECK (rollover_policy IN ('carry_full', 'carry_capped', 'reset_to_free')),
    rollover_cap_minor BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS financial_funds_user_fy_idx ON public.financial_funds (user_id, fiscal_year_id);
CREATE INDEX IF NOT EXISTS financial_funds_account_idx ON public.financial_funds (linked_account_id);

CREATE TABLE IF NOT EXISTS public.budget_income_items (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    budget_id UUID NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
    concept_id VARCHAR(120),
    name VARCHAR(160) NOT NULL,
    category VARCHAR(80) NOT NULL DEFAULT 'Salario',
    income_class VARCHAR(32) NOT NULL DEFAULT 'fixed_salary'
        CHECK (income_class IN (
            'fixed_salary', 'incentive', 'bonus', 'christmas_bonus',
            'family_contribution', 'carpooling', 'secondary', 'financial_yield',
            'extraordinary', 'loan_recovery', 'reimbursement',
            'internal_transfer', 'reconciliation_adjustment'
        )),
    recurrence_type VARCHAR(20) NOT NULL DEFAULT 'recurring'
        CHECK (recurrence_type IN ('recurring', 'variable', 'extraordinary')),
    certainty_level VARCHAR(20) NOT NULL DEFAULT 'guaranteed'
        CHECK (certainty_level IN ('guaranteed', 'high', 'medium', 'low', 'speculative')),
    include_in_conservative BOOLEAN NOT NULL DEFAULT TRUE,
    include_in_expected BOOLEAN NOT NULL DEFAULT TRUE,
    include_in_favorable BOOLEAN NOT NULL DEFAULT TRUE,
    expected_weight_pct NUMERIC(6, 2) NOT NULL DEFAULT 100.00 CHECK (expected_weight_pct >= 0 AND expected_weight_pct <= 200),
    currency VARCHAR(3) NOT NULL DEFAULT 'DOP',
    gross_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (gross_amount_minor >= 0),
    afp_minor BIGINT NOT NULL DEFAULT 0 CHECK (afp_minor >= 0),
    sfs_minor BIGINT NOT NULL DEFAULT 0 CHECK (sfs_minor >= 0),
    isr_minor BIGINT NOT NULL DEFAULT 0 CHECK (isr_minor >= 0),
    other_deductions_minor BIGINT NOT NULL DEFAULT 0 CHECK (other_deductions_minor >= 0),
    other_deductions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    net_amount_minor BIGINT NOT NULL DEFAULT 0,
    frequency VARCHAR(24) NOT NULL DEFAULT 'Mensual',
    valid_from DATE,
    valid_to DATE,
    applicable_months_json JSONB NOT NULL DEFAULT '[1,2,3,4,5,6,7,8,9,10,11,12]'::jsonb,
    monthly_overrides_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT budget_income_valid_dates CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
);
CREATE INDEX IF NOT EXISTS budget_income_user_budget_idx ON public.budget_income_items (user_id, budget_id);
CREATE INDEX IF NOT EXISTS budget_income_concept_idx ON public.budget_income_items (budget_id, concept_id);

CREATE TABLE IF NOT EXISTS public.budget_expense_items (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    budget_id UUID NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    category VARCHAR(80) NOT NULL DEFAULT 'General',
    subcategory VARCHAR(80),
    mcam_bucket VARCHAR(24) NOT NULL DEFAULT 'operating'
        CHECK (mcam_bucket IN ('operating', 'fund_contribution', 'operating_margin', 'reserve', 'savings', 'investment')),
    expense_nature VARCHAR(28) NOT NULL DEFAULT 'operating'
        CHECK (expense_nature IN (
            'essential', 'operating', 'recurring', 'discretionary',
            'seasonal', 'extraordinary', 'financial_obligation', 'fx_commitment'
        )),
    is_survival_essential BOOLEAN NOT NULL DEFAULT FALSE,
    priority INTEGER NOT NULL DEFAULT 5 CHECK (priority >= 1 AND priority <= 10),
    currency VARCHAR(3) NOT NULL DEFAULT 'DOP',
    amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (amount_minor >= 0),
    frequency VARCHAR(24) NOT NULL DEFAULT 'Mensual',
    budgeting_method VARCHAR(28) NOT NULL DEFAULT 'fixed'
        CHECK (budgeting_method IN (
            'fixed', 'historical_avg', 'historical_median', 'inflation_adjusted',
            'price_x_qty', 'pct_of_income', 'fx_projected', 'manual', 'monthly_variable'
        )),
    inflation_rate_pct NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    due_day INTEGER CHECK (due_day IS NULL OR (due_day >= 1 AND due_day <= 31)),
    parametric_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    monthly_amounts_minor_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    fund_id UUID REFERENCES public.financial_funds(id) ON DELETE SET NULL,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    asset_reference VARCHAR(160),
    subscription_reference VARCHAR(160),
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
    notes TEXT,
    evidence_source VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS budget_expense_user_budget_idx ON public.budget_expense_items (user_id, budget_id);
CREATE INDEX IF NOT EXISTS budget_expense_bucket_idx ON public.budget_expense_items (budget_id, mcam_bucket);

CREATE TABLE IF NOT EXISTS public.fund_movements (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fund_id UUID NOT NULL REFERENCES public.financial_funds(id) ON DELETE CASCADE,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    movement_type VARCHAR(24) NOT NULL
        CHECK (movement_type IN (
            'opening', 'contribution', 'withdrawal', 'transfer_in',
            'transfer_out', 'yield', 'fee', 'rollover_in', 'rollover_out'
        )),
    amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
    date DATE NOT NULL,
    ledger_transaction_id UUID REFERENCES public.ledger_transactions(id) ON DELETE SET NULL,
    counterparty_fund_id UUID REFERENCES public.financial_funds(id) ON DELETE SET NULL,
    is_backed BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS fund_movements_fund_date_idx ON public.fund_movements (user_id, fund_id, date);
CREATE INDEX IF NOT EXISTS fund_movements_ledger_idx ON public.fund_movements (ledger_transaction_id);

CREATE TABLE IF NOT EXISTS public.allocation_rules (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    priority INTEGER NOT NULL DEFAULT 1 CHECK (priority >= 1 AND priority <= 100),
    trigger_income_type VARCHAR(32) NOT NULL DEFAULT 'all',
    rule_type VARCHAR(28) NOT NULL DEFAULT 'percentage'
        CHECK (rule_type IN (
            'percentage', 'fixed_amount', 'fill_target', 'min_balance',
            'coverage_months', 'deficit_suspend', 'replenish_after_withdrawal'
        )),
    target_fund_id UUID REFERENCES public.financial_funds(id) ON DELETE SET NULL,
    target_bucket VARCHAR(24) NOT NULL DEFAULT 'reserve'
        CHECK (target_bucket IN ('reserve', 'savings', 'investment', 'sinking_fund', 'unallocated')),
    percentage_bps INTEGER NOT NULL DEFAULT 0 CHECK (percentage_bps >= 0 AND percentage_bps <= 10000),
    fixed_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (fixed_amount_minor >= 0),
    condition_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS allocation_rules_user_fy_idx ON public.allocation_rules (user_id, fiscal_year_id, priority);

CREATE TABLE IF NOT EXISTS public.budget_transaction_links (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    period VARCHAR(7) NOT NULL,
    ledger_transaction_id UUID NOT NULL REFERENCES public.ledger_transactions(id) ON DELETE CASCADE,
    budget_expense_item_id UUID REFERENCES public.budget_expense_items(id) ON DELETE SET NULL,
    budget_income_item_id UUID REFERENCES public.budget_income_items(id) ON DELETE SET NULL,
    fund_id UUID REFERENCES public.financial_funds(id) ON DELETE SET NULL,
    classification_type VARCHAR(32) NOT NULL DEFAULT 'budgeted'
        CHECK (classification_type IN (
            'budgeted', 'unclassified', 'internal_transfer', 'reimbursement',
            'loan', 'loan_recovery', 'voided', 'reconciliation_adjustment', 'fund_funded_expense'
        )),
    review_status VARCHAR(20) NOT NULL DEFAULT 'confirmed'
        CHECK (review_status IN ('auto_matched', 'confirmed', 'needs_review')),
    confidence NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT budget_tx_links_unique UNIQUE (user_id, fiscal_year_id, ledger_transaction_id)
);
CREATE INDEX IF NOT EXISTS budget_tx_links_period_idx ON public.budget_transaction_links (user_id, fiscal_year_id, period);

CREATE TABLE IF NOT EXISTS public.budget_classification_rules (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    match_field VARCHAR(24) NOT NULL DEFAULT 'payee_or_memo'
        CHECK (match_field IN ('payee', 'memo', 'category', 'payee_or_memo')),
    pattern VARCHAR(200) NOT NULL,
    target_expense_item_id UUID REFERENCES public.budget_expense_items(id) ON DELETE SET NULL,
    target_income_item_id UUID REFERENCES public.budget_income_items(id) ON DELETE SET NULL,
    target_fund_id UUID REFERENCES public.financial_funds(id) ON DELETE SET NULL,
    classification_type VARCHAR(32) NOT NULL DEFAULT 'budgeted',
    priority INTEGER NOT NULL DEFAULT 10,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS budget_class_rules_user_idx ON public.budget_classification_rules (user_id, is_active, priority);

CREATE TABLE IF NOT EXISTS public.financial_calendar_events (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    title VARCHAR(180) NOT NULL,
    event_type VARCHAR(32) NOT NULL DEFAULT 'obligation'
        CHECK (event_type IN (
            'payroll', 'incentive', 'bonus', 'christmas_bonus', 'subscription_renewal',
            'insurance', 'vehicle_maintenance', 'marbete_tax', 'financial_maturity',
            'seasonal_obligation', 'savings_goal', 'budget_review',
            'monthly_close', 'annual_close', 'obligation'
        )),
    event_date DATE NOT NULL,
    amount_minor BIGINT NOT NULL DEFAULT 0,
    currency VARCHAR(3) NOT NULL DEFAULT 'DOP',
    recurrence VARCHAR(24) NOT NULL DEFAULT 'once'
        CHECK (recurrence IN ('once', 'monthly', 'quarterly', 'semiannual', 'annual')),
    budget_income_item_id UUID REFERENCES public.budget_income_items(id) ON DELETE SET NULL,
    budget_expense_item_id UUID REFERENCES public.budget_expense_items(id) ON DELETE SET NULL,
    fund_id UUID REFERENCES public.financial_funds(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned', 'reminded', 'matched', 'skipped')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS financial_calendar_user_date_idx ON public.financial_calendar_events (user_id, fiscal_year_id, event_date);

CREATE TABLE IF NOT EXISTS public.budget_scenarios (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    base_budget_id UUID REFERENCES public.budgets(id) ON DELETE SET NULL,
    name VARCHAR(160) NOT NULL,
    scenario_type VARCHAR(24) NOT NULL DEFAULT 'custom'
        CHECK (scenario_type IN ('favorable', 'base', 'conservative', 'adverse', 'severe_stress', 'custom')),
    assumptions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    results_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS budget_scenarios_user_fy_idx ON public.budget_scenarios (user_id, fiscal_year_id);

CREATE TABLE IF NOT EXISTS public.budget_alerts (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    alert_key VARCHAR(160) NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'warning'
        CHECK (severity IN ('info', 'preventive', 'warning', 'critical')),
    category VARCHAR(48) NOT NULL,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    metric_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'acknowledged', 'resolved')),
    occurrence_count INTEGER NOT NULL DEFAULT 1,
    last_triggered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT budget_alerts_dedup_unique UNIQUE (user_id, fiscal_year_id, alert_key)
);
CREATE INDEX IF NOT EXISTS budget_alerts_user_status_idx ON public.budget_alerts (user_id, fiscal_year_id, status, severity);

CREATE TABLE IF NOT EXISTS public.budget_alert_thresholds (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    budget_warning_pct NUMERIC(5, 2) NOT NULL DEFAULT 80.00,
    budget_critical_pct NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
    income_shortfall_pct NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
    incentive_drop_pct NUMERIC(5, 2) NOT NULL DEFAULT 25.00,
    fx_exposure_alert_pct NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
    vehicle_cost_alert_pct NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
    stale_macro_days INTEGER NOT NULL DEFAULT 35,
    upcoming_renewal_days INTEGER NOT NULL DEFAULT 14,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT budget_alert_thresholds_unique UNIQUE (user_id, fiscal_year_id)
);

CREATE TABLE IF NOT EXISTS public.budget_mpi_baskets (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
    item_name VARCHAR(160) NOT NULL,
    category VARCHAR(80) NOT NULL,
    weight_pct NUMERIC(6, 2) NOT NULL CHECK (weight_pct > 0 AND weight_pct <= 100),
    base_price_minor BIGINT NOT NULL CHECK (base_price_minor > 0),
    current_price_minor BIGINT CHECK (current_price_minor IS NULL OR current_price_minor > 0),
    unit VARCHAR(40) NOT NULL DEFAULT 'unidad',
    base_date DATE NOT NULL,
    current_price_date DATE,
    price_source VARCHAR(120) NOT NULL DEFAULT 'manual',
    volume_change_excluded BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS budget_mpi_user_fy_idx ON public.budget_mpi_baskets (user_id, fiscal_year_id);

CREATE TABLE IF NOT EXISTS public.budget_audit_logs (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    fiscal_year_id UUID REFERENCES public.fiscal_years(id) ON DELETE SET NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(120) NOT NULL,
    action VARCHAR(64) NOT NULL,
    version_number INTEGER,
    previous_value_json JSONB,
    new_value_json JSONB,
    reason TEXT,
    correlation_id VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS budget_audit_user_created_idx ON public.budget_audit_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS budget_audit_fy_idx ON public.budget_audit_logs (user_id, fiscal_year_id, created_at DESC);
