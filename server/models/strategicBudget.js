import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

const JSON_TYPE = sequelize.getDialect() === 'postgres' ? DataTypes.JSONB : DataTypes.JSON;

export const FiscalYear = sequelize.define('FiscalYear', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    year: { type: DataTypes.INTEGER, allowNull: false },
    startDate: { type: DataTypes.DATEONLY, allowNull: false, field: 'start_date' },
    endDate: { type: DataTypes.DATEONLY, allowNull: false, field: 'end_date' },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'DOP' },
    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'draft',
        validate: { isIn: [['draft', 'approved', 'active', 'closing', 'closed', 'archived']] }
    },
    openingBalanceMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'opening_balance_minor' },
    openingBalanceProvisional: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'opening_balance_provisional' },
    emergencyReserveTargetMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 10000000, field: 'emergency_reserve_target_minor' },
    survivalModeEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'survival_mode_enabled' },
    objectivesJson: { type: JSON_TYPE, allowNull: false, defaultValue: [], field: 'objectives_json' },
    notes: { type: DataTypes.TEXT, allowNull: true },
    closedAt: { type: DataTypes.DATE, allowNull: true, field: 'closed_at' }
}, {
    tableName: 'fiscal_years',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
        { unique: true, fields: ['user_id', 'year'] },
        { fields: ['user_id', 'status'] }
    ]
});

export const Budget = sequelize.define('Budget', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    name: { type: DataTypes.STRING(160), allowNull: false },
    code: { type: DataTypes.STRING(64), allowNull: true },
    budgetType: {
        type: DataTypes.STRING(24),
        allowNull: false,
        defaultValue: 'draft',
        field: 'budget_type',
        validate: { isIn: [['official', 'draft', 'alternative', 'scenario']] }
    },
    status: {
        type: DataTypes.STRING(24),
        allowNull: false,
        defaultValue: 'draft',
        validate: { isIn: [['draft', 'approved', 'active', 'superseded', 'archived']] }
    },
    isOfficial: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_official' },
    activeVersionNumber: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, field: 'active_version_number' },
    approvedAt: { type: DataTypes.DATE, allowNull: true, field: 'approved_at' },
    approvedBy: { type: DataTypes.STRING, allowNull: true, field: 'approved_by' },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'budgets',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['user_id', 'fiscal_year_id'] }]
});

export const BudgetVersion = sequelize.define('BudgetVersion', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    budgetId: { type: DataTypes.UUID, allowNull: false, field: 'budget_id' },
    versionNumber: { type: DataTypes.INTEGER, allowNull: false, field: 'version_number' },
    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'draft',
        validate: { isIn: [['draft', 'approved', 'frozen']] }
    },
    reason: { type: DataTypes.TEXT, allowNull: true },
    snapshotJson: { type: JSON_TYPE, allowNull: false, defaultValue: {}, field: 'snapshot_json' },
    totalsJson: { type: JSON_TYPE, allowNull: false, defaultValue: {}, field: 'totals_json' },
    createdBy: { type: DataTypes.STRING, allowNull: false, field: 'created_by' },
    approvedAt: { type: DataTypes.DATE, allowNull: true, field: 'approved_at' }
}, {
    tableName: 'budget_versions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ unique: true, fields: ['budget_id', 'version_number'] }]
});

export const FinancialFund = sequelize.define('FinancialFund', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    name: { type: DataTypes.STRING(160), allowNull: false },
    fundType: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'sinking_fund',
        field: 'fund_type',
        validate: {
            isIn: [[
                'sinking_fund', 'emergency_reserve', 'medical_reserve',
                'unemployment_reserve', 'contingency_reserve',
                'strategic_savings', 'investment_allocation'
            ]]
        }
    },
    categoryCode: { type: DataTypes.STRING(64), allowNull: true, field: 'category_code' },
    purpose: { type: DataTypes.TEXT, allowNull: true },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'DOP' },
    openingBalanceMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'opening_balance_minor' },
    currentBalanceMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'current_balance_minor' },
    plannedMonthlyContributionMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'planned_monthly_contribution_minor' },
    targetAmountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'target_amount_minor' },
    targetDate: { type: DataTypes.DATEONLY, allowNull: true, field: 'target_date' },
    priority: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
    linkedAccountId: { type: DataTypes.UUID, allowNull: true, field: 'linked_account_id' },
    linkedSavingsGoalId: { type: DataTypes.UUID, allowNull: true, field: 'linked_savings_goal_id' },
    accumulationPolicy: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'monthly_fixed', field: 'accumulation_policy' },
    rolloverPolicy: {
        type: DataTypes.STRING(24),
        allowNull: false,
        defaultValue: 'carry_full',
        field: 'rollover_policy',
        validate: { isIn: [['carry_full', 'carry_capped', 'reset_to_free']] }
    },
    rolloverCapMinor: { type: DataTypes.BIGINT, allowNull: true, field: 'rollover_cap_minor' },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_active' },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'financial_funds',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['user_id', 'fiscal_year_id'] }]
});

export const BudgetIncomeItem = sequelize.define('BudgetIncomeItem', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    budgetId: { type: DataTypes.UUID, allowNull: false, field: 'budget_id' },
    conceptId: { type: DataTypes.STRING(120), allowNull: true, field: 'concept_id' },
    name: { type: DataTypes.STRING(160), allowNull: false },
    category: { type: DataTypes.STRING(80), allowNull: false, defaultValue: 'Salario' },
    incomeClass: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'fixed_salary',
        field: 'income_class',
        validate: {
            isIn: [[
                'fixed_salary', 'incentive', 'bonus', 'christmas_bonus',
                'family_contribution', 'carpooling', 'secondary', 'financial_yield',
                'extraordinary', 'loan_recovery', 'reimbursement',
                'internal_transfer', 'reconciliation_adjustment'
            ]]
        }
    },
    recurrenceType: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'recurring',
        field: 'recurrence_type',
        validate: { isIn: [['recurring', 'variable', 'extraordinary']] }
    },
    certaintyLevel: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'guaranteed',
        field: 'certainty_level',
        validate: { isIn: [['guaranteed', 'high', 'medium', 'low', 'speculative']] }
    },
    includeInConservative: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'include_in_conservative' },
    includeInExpected: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'include_in_expected' },
    includeInFavorable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'include_in_favorable' },
    expectedWeightPct: { type: DataTypes.DECIMAL(6, 2), allowNull: false, defaultValue: 100, field: 'expected_weight_pct' },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'DOP' },
    grossAmountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'gross_amount_minor' },
    afpMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'afp_minor' },
    sfsMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'sfs_minor' },
    isrMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'isr_minor' },
    otherDeductionsMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'other_deductions_minor' },
    otherDeductionsJson: { type: JSON_TYPE, allowNull: false, defaultValue: [], field: 'other_deductions_json' },
    netAmountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'net_amount_minor' },
    frequency: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'Mensual' },
    validFrom: { type: DataTypes.DATEONLY, allowNull: true, field: 'valid_from' },
    validTo: { type: DataTypes.DATEONLY, allowNull: true, field: 'valid_to' },
    applicableMonthsJson: { type: JSON_TYPE, allowNull: false, defaultValue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], field: 'applicable_months_json' },
    monthlyOverridesJson: { type: JSON_TYPE, allowNull: false, defaultValue: {}, field: 'monthly_overrides_json' },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_active' },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'budget_income_items',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['user_id', 'budget_id'] }]
});

export const BudgetExpenseItem = sequelize.define('BudgetExpenseItem', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    budgetId: { type: DataTypes.UUID, allowNull: false, field: 'budget_id' },
    name: { type: DataTypes.STRING(160), allowNull: false },
    category: { type: DataTypes.STRING(80), allowNull: false, defaultValue: 'General' },
    subcategory: { type: DataTypes.STRING(80), allowNull: true },
    mcamBucket: {
        type: DataTypes.STRING(24),
        allowNull: false,
        defaultValue: 'operating',
        field: 'mcam_bucket',
        validate: { isIn: [['operating', 'fund_contribution', 'operating_margin', 'reserve', 'savings', 'investment']] }
    },
    expenseNature: {
        type: DataTypes.STRING(28),
        allowNull: false,
        defaultValue: 'operating',
        field: 'expense_nature',
        validate: {
            isIn: [[
                'essential', 'operating', 'recurring', 'discretionary',
                'seasonal', 'extraordinary', 'financial_obligation', 'fx_commitment'
            ]]
        }
    },
    isSurvivalEssential: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_survival_essential' },
    priority: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'DOP' },
    amountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'amount_minor' },
    frequency: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'Mensual' },
    budgetingMethod: {
        type: DataTypes.STRING(28),
        allowNull: false,
        defaultValue: 'fixed',
        field: 'budgeting_method',
        validate: {
            isIn: [[
                'fixed', 'historical_avg', 'historical_median', 'inflation_adjusted',
                'price_x_qty', 'pct_of_income', 'fx_projected', 'manual', 'monthly_variable'
            ]]
        }
    },
    inflationRatePct: { type: DataTypes.DECIMAL(6, 2), allowNull: false, defaultValue: 0, field: 'inflation_rate_pct' },
    dueDay: { type: DataTypes.INTEGER, allowNull: true, field: 'due_day' },
    parametricConfigJson: { type: JSON_TYPE, allowNull: false, defaultValue: {}, field: 'parametric_config_json' },
    monthlyAmountsMinorJson: { type: JSON_TYPE, allowNull: false, defaultValue: [], field: 'monthly_amounts_minor_json' },
    fundId: { type: DataTypes.UUID, allowNull: true, field: 'fund_id' },
    categoryId: { type: DataTypes.UUID, allowNull: true, field: 'category_id' },
    assetReference: { type: DataTypes.STRING(160), allowNull: true, field: 'asset_reference' },
    subscriptionReference: { type: DataTypes.STRING(160), allowNull: true, field: 'subscription_reference' },
    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'active',
        validate: { isIn: [['active', 'paused', 'archived']] }
    },
    notes: { type: DataTypes.TEXT, allowNull: true },
    evidenceSource: { type: DataTypes.STRING(255), allowNull: true, field: 'evidence_source' }
}, {
    tableName: 'budget_expense_items',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['user_id', 'budget_id'] }]
});

export const FundMovement = sequelize.define('FundMovement', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fundId: { type: DataTypes.UUID, allowNull: false, field: 'fund_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    movementType: {
        type: DataTypes.STRING(24),
        allowNull: false,
        field: 'movement_type',
        validate: {
            isIn: [[
                'opening', 'contribution', 'withdrawal', 'transfer_in',
                'transfer_out', 'yield', 'fee', 'rollover_in', 'rollover_out'
            ]]
        }
    },
    amountMinor: { type: DataTypes.BIGINT, allowNull: false, field: 'amount_minor' },
    date: { type: DataTypes.DATEONLY, allowNull: false },
    ledgerTransactionId: { type: DataTypes.UUID, allowNull: true, field: 'ledger_transaction_id' },
    counterpartyFundId: { type: DataTypes.UUID, allowNull: true, field: 'counterparty_fund_id' },
    isBacked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_backed' },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'fund_movements',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['user_id', 'fund_id', 'date'] }]
});

export const AllocationRule = sequelize.define('AllocationRule', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    name: { type: DataTypes.STRING(160), allowNull: false },
    priority: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    triggerIncomeType: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'all', field: 'trigger_income_type' },
    ruleType: {
        type: DataTypes.STRING(28),
        allowNull: false,
        defaultValue: 'percentage',
        field: 'rule_type',
        validate: {
            isIn: [[
                'percentage', 'fixed_amount', 'fill_target', 'min_balance',
                'coverage_months', 'deficit_suspend', 'replenish_after_withdrawal'
            ]]
        }
    },
    targetFundId: { type: DataTypes.UUID, allowNull: true, field: 'target_fund_id' },
    targetBucket: {
        type: DataTypes.STRING(24),
        allowNull: false,
        defaultValue: 'reserve',
        field: 'target_bucket',
        validate: { isIn: [['reserve', 'savings', 'investment', 'sinking_fund', 'unallocated']] }
    },
    percentageBps: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'percentage_bps' },
    fixedAmountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'fixed_amount_minor' },
    conditionJson: { type: JSON_TYPE, allowNull: false, defaultValue: {}, field: 'condition_json' },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_active' },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'allocation_rules',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['user_id', 'fiscal_year_id', 'priority'] }]
});

export const BudgetTransactionLink = sequelize.define('BudgetTransactionLink', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    period: { type: DataTypes.STRING(7), allowNull: false },
    ledgerTransactionId: { type: DataTypes.UUID, allowNull: false, field: 'ledger_transaction_id' },
    budgetExpenseItemId: { type: DataTypes.UUID, allowNull: true, field: 'budget_expense_item_id' },
    budgetIncomeItemId: { type: DataTypes.UUID, allowNull: true, field: 'budget_income_item_id' },
    fundId: { type: DataTypes.UUID, allowNull: true, field: 'fund_id' },
    classificationType: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'budgeted',
        field: 'classification_type',
        validate: {
            isIn: [[
                'budgeted', 'unclassified', 'internal_transfer', 'reimbursement',
                'loan', 'loan_recovery', 'voided', 'reconciliation_adjustment', 'fund_funded_expense'
            ]]
        }
    },
    reviewStatus: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'confirmed',
        field: 'review_status',
        validate: { isIn: [['auto_matched', 'confirmed', 'needs_review']] }
    },
    confidence: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 100 },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'budget_transaction_links',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ unique: true, fields: ['user_id', 'fiscal_year_id', 'ledger_transaction_id'] }]
});

export const BudgetClassificationRule = sequelize.define('BudgetClassificationRule', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: true, field: 'fiscal_year_id' },
    name: { type: DataTypes.STRING(120), allowNull: false },
    matchField: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'payee_or_memo', field: 'match_field' },
    pattern: { type: DataTypes.STRING(200), allowNull: false },
    targetExpenseItemId: { type: DataTypes.UUID, allowNull: true, field: 'target_expense_item_id' },
    targetIncomeItemId: { type: DataTypes.UUID, allowNull: true, field: 'target_income_item_id' },
    targetFundId: { type: DataTypes.UUID, allowNull: true, field: 'target_fund_id' },
    classificationType: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'budgeted', field: 'classification_type' },
    priority: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10 },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_active' }
}, {
    tableName: 'budget_classification_rules',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

export const FinancialCalendarEvent = sequelize.define('FinancialCalendarEvent', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    title: { type: DataTypes.STRING(180), allowNull: false },
    eventType: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'obligation', field: 'event_type' },
    eventDate: { type: DataTypes.DATEONLY, allowNull: false, field: 'event_date' },
    amountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, field: 'amount_minor' },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'DOP' },
    recurrence: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'once' },
    budgetIncomeItemId: { type: DataTypes.UUID, allowNull: true, field: 'budget_income_item_id' },
    budgetExpenseItemId: { type: DataTypes.UUID, allowNull: true, field: 'budget_expense_item_id' },
    fundId: { type: DataTypes.UUID, allowNull: true, field: 'fund_id' },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'planned' },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'financial_calendar_events',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['user_id', 'fiscal_year_id', 'event_date'] }]
});

export const BudgetScenario = sequelize.define('BudgetScenario', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    baseBudgetId: { type: DataTypes.UUID, allowNull: true, field: 'base_budget_id' },
    name: { type: DataTypes.STRING(160), allowNull: false },
    scenarioType: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'custom', field: 'scenario_type' },
    assumptionsJson: { type: JSON_TYPE, allowNull: false, defaultValue: {}, field: 'assumptions_json' },
    resultsJson: { type: JSON_TYPE, allowNull: false, defaultValue: {}, field: 'results_json' },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'budget_scenarios',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

export const BudgetAlert = sequelize.define('BudgetAlert', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    alertKey: { type: DataTypes.STRING(160), allowNull: false, field: 'alert_key' },
    severity: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'warning' },
    category: { type: DataTypes.STRING(48), allowNull: false },
    title: { type: DataTypes.STRING(180), allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    metricJson: { type: JSON_TYPE, allowNull: false, defaultValue: {}, field: 'metric_json' },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'active' },
    occurrenceCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, field: 'occurrence_count' },
    lastTriggeredAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'last_triggered_at' }
}, {
    tableName: 'budget_alerts',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ unique: true, fields: ['user_id', 'fiscal_year_id', 'alert_key'] }]
});

export const BudgetAlertThreshold = sequelize.define('BudgetAlertThreshold', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    budgetWarningPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 80, field: 'budget_warning_pct' },
    budgetCriticalPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 100, field: 'budget_critical_pct' },
    incomeShortfallPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 10, field: 'income_shortfall_pct' },
    incentiveDropPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 25, field: 'incentive_drop_pct' },
    fxExposureAlertPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 15, field: 'fx_exposure_alert_pct' },
    vehicleCostAlertPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 15, field: 'vehicle_cost_alert_pct' },
    staleMacroDays: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 35, field: 'stale_macro_days' },
    upcomingRenewalDays: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 14, field: 'upcoming_renewal_days' }
}, {
    tableName: 'budget_alert_thresholds',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ unique: true, fields: ['user_id', 'fiscal_year_id'] }]
});

export const BudgetMpiBasket = sequelize.define('BudgetMpiBasket', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: false, field: 'fiscal_year_id' },
    itemName: { type: DataTypes.STRING(160), allowNull: false, field: 'item_name' },
    category: { type: DataTypes.STRING(80), allowNull: false },
    weightPct: { type: DataTypes.DECIMAL(6, 2), allowNull: false, field: 'weight_pct' },
    basePriceMinor: { type: DataTypes.BIGINT, allowNull: false, field: 'base_price_minor' },
    currentPriceMinor: { type: DataTypes.BIGINT, allowNull: true, field: 'current_price_minor' },
    unit: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'unidad' },
    baseDate: { type: DataTypes.DATEONLY, allowNull: false, field: 'base_date' },
    currentDate: { type: DataTypes.DATEONLY, allowNull: true, field: 'current_price_date' },
    priceSource: { type: DataTypes.STRING(120), allowNull: false, defaultValue: 'manual', field: 'price_source' },
    volumeChangeExcluded: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'volume_change_excluded' },
    notes: { type: DataTypes.TEXT, allowNull: true }
}, {
    tableName: 'budget_mpi_baskets',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

export const BudgetAuditLog = sequelize.define('BudgetAuditLog', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.STRING, allowNull: false, field: 'user_id' },
    fiscalYearId: { type: DataTypes.UUID, allowNull: true, field: 'fiscal_year_id' },
    entityType: { type: DataTypes.STRING(64), allowNull: false, field: 'entity_type' },
    entityId: { type: DataTypes.STRING(120), allowNull: false, field: 'entity_id' },
    action: { type: DataTypes.STRING(64), allowNull: false },
    versionNumber: { type: DataTypes.INTEGER, allowNull: true, field: 'version_number' },
    previousValueJson: { type: JSON_TYPE, allowNull: true, field: 'previous_value_json' },
    newValueJson: { type: JSON_TYPE, allowNull: true, field: 'new_value_json' },
    reason: { type: DataTypes.TEXT, allowNull: true },
    correlationId: { type: DataTypes.STRING(64), allowNull: true, field: 'correlation_id' }
}, {
    tableName: 'budget_audit_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false
});

// Associations
FiscalYear.hasMany(Budget, { foreignKey: 'fiscal_year_id', as: 'budgets', onDelete: 'CASCADE' });
Budget.belongsTo(FiscalYear, { foreignKey: 'fiscal_year_id', as: 'fiscalYear' });

Budget.hasMany(BudgetVersion, { foreignKey: 'budget_id', as: 'versions', onDelete: 'CASCADE' });
BudgetVersion.belongsTo(Budget, { foreignKey: 'budget_id', as: 'budget' });

Budget.hasMany(BudgetIncomeItem, { foreignKey: 'budget_id', as: 'incomeItems', onDelete: 'CASCADE' });
BudgetIncomeItem.belongsTo(Budget, { foreignKey: 'budget_id', as: 'budget' });

Budget.hasMany(BudgetExpenseItem, { foreignKey: 'budget_id', as: 'expenseItems', onDelete: 'CASCADE' });
BudgetExpenseItem.belongsTo(Budget, { foreignKey: 'budget_id', as: 'budget' });

FiscalYear.hasMany(FinancialFund, { foreignKey: 'fiscal_year_id', as: 'funds', onDelete: 'CASCADE' });
FinancialFund.belongsTo(FiscalYear, { foreignKey: 'fiscal_year_id', as: 'fiscalYear' });

FinancialFund.hasMany(FundMovement, { foreignKey: 'fund_id', as: 'movements', onDelete: 'CASCADE' });
FundMovement.belongsTo(FinancialFund, { foreignKey: 'fund_id', as: 'fund' });

FinancialFund.hasMany(BudgetExpenseItem, { foreignKey: 'fund_id', as: 'expenseItems' });
BudgetExpenseItem.belongsTo(FinancialFund, { foreignKey: 'fund_id', as: 'fund' });

FiscalYear.hasMany(AllocationRule, { foreignKey: 'fiscal_year_id', as: 'allocationRules', onDelete: 'CASCADE' });
AllocationRule.belongsTo(FiscalYear, { foreignKey: 'fiscal_year_id', as: 'fiscalYear' });
AllocationRule.belongsTo(FinancialFund, { foreignKey: 'target_fund_id', as: 'targetFund' });

FiscalYear.hasMany(FinancialCalendarEvent, { foreignKey: 'fiscal_year_id', as: 'calendarEvents', onDelete: 'CASCADE' });
FinancialCalendarEvent.belongsTo(FiscalYear, { foreignKey: 'fiscal_year_id', as: 'fiscalYear' });

FiscalYear.hasMany(BudgetScenario, { foreignKey: 'fiscal_year_id', as: 'scenarios', onDelete: 'CASCADE' });
BudgetScenario.belongsTo(FiscalYear, { foreignKey: 'fiscal_year_id', as: 'fiscalYear' });

FiscalYear.hasMany(BudgetAlert, { foreignKey: 'fiscal_year_id', as: 'alerts', onDelete: 'CASCADE' });
BudgetAlert.belongsTo(FiscalYear, { foreignKey: 'fiscal_year_id', as: 'fiscalYear' });

FiscalYear.hasMany(BudgetMpiBasket, { foreignKey: 'fiscal_year_id', as: 'mpiItems', onDelete: 'CASCADE' });
BudgetMpiBasket.belongsTo(FiscalYear, { foreignKey: 'fiscal_year_id', as: 'fiscalYear' });

export default {
    FiscalYear,
    Budget,
    BudgetVersion,
    FinancialFund,
    BudgetIncomeItem,
    BudgetExpenseItem,
    FundMovement,
    AllocationRule,
    BudgetTransactionLink,
    BudgetClassificationRule,
    FinancialCalendarEvent,
    BudgetScenario,
    BudgetAlert,
    BudgetAlertThreshold,
    BudgetMpiBasket,
    BudgetAuditLog
};
