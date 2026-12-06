/**
 * ============================================================================
 * MAGNUS CAPITAL // STRATEGIC BUDGET CONTROLLER
 * ============================================================================
 * Strict JWT tenant isolation via getEffectiveUserId(req).
 * Generic safe error responses (never leaking SQL or stack traces).
 * ============================================================================
 */

import { getEffectiveUserId } from '../middleware/auth.js';
import { StrategicBudgetService } from '../services/budget/strategicBudgetService.js';
import {
    previewCapitalAllocation,
    computeMpiIndex,
    computeVehicularFuelMonthlyMinor,
    computeFxSubscriptionsMonthlyMinor,
    toBigIntSafe
} from '../services/budget/budgetMathService.js';
import {
    FiscalYear,
    Budget,
    BudgetVersion,
    BudgetIncomeItem,
    BudgetExpenseItem,
    FinancialFund,
    AllocationRule,
    FinancialCalendarEvent,
    BudgetScenario,
    BudgetAlert,
    BudgetAlertThreshold,
    BudgetMpiBasket,
    BudgetAuditLog,
    BudgetClassificationRule,
    toMinorUnitsBigInt,
    fromMinorUnits
} from '../models/index.js';

const handleError = (res, err, context) => {
    const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
    if (status >= 500) {
        console.error(`[StrategicBudget:${context}]`, err?.message || 'Unexpected error');
        return res.status(500).json({ error: 'Error interno al procesar la operación presupuestaria.' });
    }
    return res.status(status).json({ error: err.message });
};

// =========================================================================
// FISCAL YEARS
// =========================================================================

export const listFiscalYears = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req, req.query.userId);
        const data = await StrategicBudgetService.listFiscalYears(userId);
        res.json(data);
    } catch (err) { handleError(res, err, 'listFiscalYears'); }
};

export const createFiscalYear = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const fy = await StrategicBudgetService.createFiscalYear(userId, req.body || {}, req.auditCorrelationId);
        res.status(201).json(fy);
    } catch (err) { handleError(res, err, 'createFiscalYear'); }
};

export const updateFiscalYear = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const fy = await StrategicBudgetService.updateFiscalYear(userId, req.params.fyId, req.body || {}, req.auditCorrelationId);
        res.json(fy);
    } catch (err) { handleError(res, err, 'updateFiscalYear'); }
};

export const closeAndRolloverFiscalYear = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const result = await StrategicBudgetService.closeAndRolloverFiscalYear(
            userId,
            req.params.fyId,
            req.body || {},
            req.auditCorrelationId
        );
        res.json(result);
    } catch (err) { handleError(res, err, 'closeAndRolloverFiscalYear'); }
};

import {
    TARGET_LABOR_INCOME_2027,
    ECONOMIC_HYPOTHESES_2027,
    SCENARIO_FUND_PLANS_2027,
    PENDING_RECONCILIATION_ITEMS_2027
} from '../services/budget/budgetPresets2027.js';

export const preview2027Initialization = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const preview = await StrategicBudgetService.preview2027Initialization(userId);
        res.json(preview);
    } catch (err) { handleError(res, err, 'preview2027Initialization'); }
};

export const getHistoricalBaseline = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const year = Number(req.query.year || 2026);
        const baseline = await StrategicBudgetService.getHistoricalBaseline(userId, year);
        res.json(baseline);
    } catch (err) { handleError(res, err, 'getHistoricalBaseline'); }
};

export const initialize2027Blueprint = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const result = await StrategicBudgetService.initialize2027Blueprint(userId, req.auditCorrelationId);
        res.status(201).json(result);
    } catch (err) { handleError(res, err, 'initialize2027Blueprint'); }
};

export const updateEconomicScenario = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const updated = await StrategicBudgetService.updateEconomicScenario(
            userId,
            req.params.fyId,
            req.params.scenarioId,
            req.body || {},
            req.auditCorrelationId
        );
        res.json(updated);
    } catch (err) { handleError(res, err, 'updateEconomicScenario'); }
};

export const compareFiscalYears = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const { yearAId, yearBId } = req.query;
        if (!yearAId || !yearBId) {
            return res.status(400).json({ error: 'Se requieren yearAId y yearBId para comparar ejercicios.' });
        }
        const comparison = await StrategicBudgetService.compareFiscalYears(userId, yearAId, yearBId);
        res.json(comparison);
    } catch (err) { handleError(res, err, 'compareFiscalYears'); }
};

// =========================================================================
// EXECUTIVE OVERVIEW, EXECUTION & FORECAST
// =========================================================================

export const getExecutiveOverview = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req, req.query.userId);
        const { fyId } = req.params;
        const { budgetId, period, incomeTier = 'conservative' } = req.query;

        const [summary, budgets, versions, fundsData, rules, alerts, calendarEvents, mpiRows, scenarios, ecosystem, historicalBaseline] = await Promise.all([
            StrategicBudgetService.getExecutionAndForecast(userId, fyId, { budgetId, period, incomeTier }),
            Budget.findAll({ where: { userId, fiscalYearId: fyId }, order: [['is_official', 'DESC'], ['created_at', 'ASC']] }),
            budgetId
                ? BudgetVersion.findAll({ where: { userId, budgetId }, order: [['version_number', 'DESC']] })
                : Promise.resolve([]),
            StrategicBudgetService.listFundsWithAudit(userId, fyId),
            AllocationRule.findAll({ where: { userId, fiscalYearId: fyId }, order: [['priority', 'ASC']] }),
            StrategicBudgetService.evaluateAndSyncAlerts(userId, fyId, { budgetId }),
            FinancialCalendarEvent.findAll({ where: { userId, fiscalYearId: fyId }, order: [['event_date', 'ASC']] }),
            BudgetMpiBasket.findAll({ where: { userId, fiscalYearId: fyId }, order: [['category', 'ASC']] }),
            BudgetScenario.findAll({ where: { userId, fiscalYearId: fyId }, order: [['created_at', 'DESC']] }),
            StrategicBudgetService.getEcosystemIntegrationStatus(),
            StrategicBudgetService.getHistoricalBaseline(userId, 2026)
        ]);

        const activeBudgetId = summary.budget?.id;
        const activeVersions = activeBudgetId && !budgetId
            ? await BudgetVersion.findAll({ where: { userId, budgetId: activeBudgetId }, order: [['version_number', 'DESC']] })
            : versions;

        const [incomeItems, expenseItems] = activeBudgetId
            ? await Promise.all([
                BudgetIncomeItem.findAll({ where: { userId, budgetId: activeBudgetId }, order: [['created_at', 'ASC']] }),
                BudgetExpenseItem.findAll({ where: { userId, budgetId: activeBudgetId }, order: [['priority', 'ASC'], ['name', 'ASC']] })
            ])
            : [[], []];

        const fundsById = new Map(fundsData.funds.map(f => [f.id, f]));
        const allocationPreview = previewCapitalAllocation({
            availableFreeCapitalMinor: toBigIntSafe(summary.mcam.monthlyAvg.projectedFreeCapitalMinor),
            incomeType: 'all',
            rules: rules.map(r => r.toJSON()),
            fundsById
        });

        const mpi = computeMpiIndex(mpiRows.map(m => m.toJSON()));
        const fyObjectives = Array.isArray(summary.fiscalYear?.objectivesJson) ? summary.fiscalYear.objectivesJson : [];
        const savedHypotheses = fyObjectives.find(o => o?.id === 'meta-economic-hypotheses-2027')?.hypotheses || ECONOMIC_HYPOTHESES_2027;
        const savedTargetIncome = fyObjectives.find(o => o?.id === 'obj-target-labor-income') || TARGET_LABOR_INCOME_2027;

        res.json({
            ...summary,
            budgets: budgets.map(b => b.toJSON()),
            versions: activeVersions.map(v => v.toJSON()),
            incomeItems: incomeItems.map(i => ({
                ...i.toJSON(),
                grossAmount: fromMinorUnits(i.grossAmountMinor),
                afp: fromMinorUnits(i.afpMinor),
                sfs: fromMinorUnits(i.sfsMinor),
                isr: fromMinorUnits(i.isrMinor),
                otherDeductions: fromMinorUnits(i.otherDeductionsMinor),
                netAmount: fromMinorUnits(i.netAmountMinor)
            })),
            expenseItems: expenseItems.map(e => ({
                ...e.toJSON(),
                amount: fromMinorUnits(e.amountMinor)
            })),
            funds: fundsData.funds,
            allocationRules: rules.map(r => ({
                ...r.toJSON(),
                percentage: Number(r.percentageBps) / 100,
                fixedAmount: fromMinorUnits(r.fixedAmountMinor)
            })),
            allocationPreview,
            alerts: alerts.map(a => a.toJSON()),
            calendarEvents: calendarEvents.map(c => ({ ...c.toJSON(), amount: fromMinorUnits(c.amountMinor) })),
            mpi,
            scenarios: scenarios.map(s => s.toJSON()),
            ecosystem,
            historicalBaseline,
            economicHypotheses: savedHypotheses,
            targetLaborIncome: savedTargetIncome,
            scenarioFundPlans: SCENARIO_FUND_PLANS_2027,
            pendingReconciliation: PENDING_RECONCILIATION_ITEMS_2027
        });
    } catch (err) { handleError(res, err, 'getExecutiveOverview'); }
};

// =========================================================================
// BUDGETS, VERSIONS & ITEMS
// =========================================================================

export const createBudget = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const budget = await StrategicBudgetService.createBudget(userId, req.params.fyId, req.body || {}, req.auditCorrelationId);
        res.status(201).json(budget);
    } catch (err) { handleError(res, err, 'createBudget'); }
};

export const approveBudget = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const result = await StrategicBudgetService.approveBudget(userId, req.params.budgetId, req.body || {}, req.auditCorrelationId);
        res.json(result);
    } catch (err) { handleError(res, err, 'approveBudget'); }
};

export const createBudgetRevision = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const result = await StrategicBudgetService.createBudgetRevision(userId, req.params.budgetId, req.body || {}, req.auditCorrelationId);
        res.status(201).json(result);
    } catch (err) { handleError(res, err, 'createBudgetRevision'); }
};

export const createIncomeItem = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const item = await StrategicBudgetService.upsertIncomeItem(userId, req.params.budgetId, req.body || {}, null, req.auditCorrelationId);
        res.status(201).json(item);
    } catch (err) { handleError(res, err, 'createIncomeItem'); }
};

export const updateIncomeItem = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const item = await StrategicBudgetService.upsertIncomeItem(userId, req.params.budgetId, req.body || {}, req.params.itemId, req.auditCorrelationId);
        res.json(item);
    } catch (err) { handleError(res, err, 'updateIncomeItem'); }
};

export const deleteIncomeItem = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        await StrategicBudgetService.deleteIncomeItem(userId, req.params.budgetId, req.params.itemId, req.auditCorrelationId);
        res.status(204).send();
    } catch (err) { handleError(res, err, 'deleteIncomeItem'); }
};

export const createExpenseItem = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const item = await StrategicBudgetService.upsertExpenseItem(userId, req.params.budgetId, req.body || {}, null, req.auditCorrelationId);
        res.status(201).json(item);
    } catch (err) { handleError(res, err, 'createExpenseItem'); }
};

export const updateExpenseItem = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const item = await StrategicBudgetService.upsertExpenseItem(userId, req.params.budgetId, req.body || {}, req.params.itemId, req.auditCorrelationId);
        res.json(item);
    } catch (err) { handleError(res, err, 'updateExpenseItem'); }
};

export const deleteExpenseItem = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        await StrategicBudgetService.deleteExpenseItem(userId, req.params.budgetId, req.params.itemId, req.auditCorrelationId);
        res.status(204).send();
    } catch (err) { handleError(res, err, 'deleteExpenseItem'); }
};

// =========================================================================
// SINKING FUNDS & CAPITAL ALLOCATION ENGINE
// =========================================================================

export const listFunds = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const result = await StrategicBudgetService.listFundsWithAudit(userId, req.params.fyId);
        res.json(result);
    } catch (err) { handleError(res, err, 'listFunds'); }
};

export const createFund = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const fund = await StrategicBudgetService.createFund(userId, req.params.fyId, req.body || {}, req.auditCorrelationId);
        res.status(201).json(fund);
    } catch (err) { handleError(res, err, 'createFund'); }
};

export const recordFundMovement = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const result = await StrategicBudgetService.recordFundMovement(userId, req.params.fundId, req.body || {}, req.auditCorrelationId);
        res.status(201).json(result);
    } catch (err) { handleError(res, err, 'recordFundMovement'); }
};

export const createAllocationRule = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const rule = await StrategicBudgetService.upsertAllocationRule(userId, req.params.fyId, req.body || {}, null, req.auditCorrelationId);
        res.status(201).json(rule);
    } catch (err) { handleError(res, err, 'createAllocationRule'); }
};

export const updateAllocationRule = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const rule = await StrategicBudgetService.upsertAllocationRule(userId, req.params.fyId, req.body || {}, req.params.ruleId, req.auditCorrelationId);
        res.json(rule);
    } catch (err) { handleError(res, err, 'updateAllocationRule'); }
};

export const deleteAllocationRule = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        await StrategicBudgetService.deleteAllocationRule(userId, req.params.fyId, req.params.ruleId);
        res.status(204).send();
    } catch (err) { handleError(res, err, 'deleteAllocationRule'); }
};

export const previewAllocation = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const { fyId } = req.params;
        const { amount, amountMinor, incomeType = 'all' } = req.body || {};
        const availableMinor = amountMinor !== undefined ? toBigIntSafe(amountMinor) : toMinorUnitsBigInt(amount ?? 0);
        const [rules, fundsData] = await Promise.all([
            AllocationRule.findAll({ where: { userId, fiscalYearId: fyId, isActive: true }, order: [['priority', 'ASC']] }),
            StrategicBudgetService.listFundsWithAudit(userId, fyId)
        ]);
        const fundsById = new Map(fundsData.funds.map(f => [f.id, f]));
        const preview = previewCapitalAllocation({
            availableFreeCapitalMinor: availableMinor,
            incomeType,
            rules: rules.map(r => r.toJSON()),
            fundsById
        });
        res.json(preview);
    } catch (err) { handleError(res, err, 'previewAllocation'); }
};

// =========================================================================
// LEDGER CONTROL LINKS & CLASSIFICATION RULES
// =========================================================================

export const linkTransaction = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const link = await StrategicBudgetService.linkLedgerTransaction(userId, req.params.fyId, req.body || {}, req.auditCorrelationId);
        res.status(201).json(link);
    } catch (err) { handleError(res, err, 'linkTransaction'); }
};

export const createClassificationRule = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const fy = await StrategicBudgetService.assertFiscalYearWritable(req.params.fyId, userId);
        const { name, pattern, matchField = 'payee_or_memo', targetExpenseItemId, targetIncomeItemId, targetFundId, classificationType = 'budgeted', priority = 10 } = req.body || {};
        if (!name || !pattern) return res.status(400).json({ error: 'name y pattern son obligatorios.' });
        const rule = await BudgetClassificationRule.create({
            userId,
            fiscalYearId: fy.id,
            name: String(name).slice(0, 120),
            pattern: String(pattern).slice(0, 200),
            matchField,
            targetExpenseItemId: targetExpenseItemId || null,
            targetIncomeItemId: targetIncomeItemId || null,
            targetFundId: targetFundId || null,
            classificationType,
            priority: Number(priority) || 10
        });
        res.status(201).json(rule);
    } catch (err) { handleError(res, err, 'createClassificationRule'); }
};

// =========================================================================
// FINANCIAL CALENDAR (PLANNING ONLY — NEVER AUTO-POSTS TO LEDGER)
// =========================================================================

export const createCalendarEvent = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const fy = await StrategicBudgetService.assertFiscalYearWritable(req.params.fyId, userId);
        const { title, eventType = 'obligation', eventDate, amount = 0, amountMinor, currency, recurrence = 'once', budgetIncomeItemId, budgetExpenseItemId, fundId, notes } = req.body || {};
        if (!title || !eventDate) return res.status(400).json({ error: 'title y eventDate son obligatorios.' });

        const minor = amountMinor !== undefined ? toBigIntSafe(amountMinor) : toMinorUnitsBigInt(amount);
        const ev = await FinancialCalendarEvent.create({
            userId,
            fiscalYearId: fy.id,
            title: String(title).slice(0, 180),
            eventType,
            eventDate,
            amountMinor: minor.toString(),
            currency: (currency || fy.currency || 'DOP').toUpperCase(),
            recurrence,
            budgetIncomeItemId: budgetIncomeItemId || null,
            budgetExpenseItemId: budgetExpenseItemId || null,
            fundId: fundId || null,
            status: 'planned',
            notes: notes || null
        });
        res.status(201).json({ ...ev.toJSON(), amount: fromMinorUnits(ev.amountMinor) });
    } catch (err) { handleError(res, err, 'createCalendarEvent'); }
};

export const deleteCalendarEvent = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        await StrategicBudgetService.assertFiscalYearWritable(req.params.fyId, userId);
        const deleted = await FinancialCalendarEvent.destroy({
            where: { id: req.params.eventId, fiscalYearId: req.params.fyId, userId }
        });
        if (!deleted) return res.status(404).json({ error: 'Evento no encontrado.' });
        res.status(204).send();
    } catch (err) { handleError(res, err, 'deleteCalendarEvent'); }
};

// =========================================================================
// ECONOMIC INTELLIGENCE, MPI & STRESS TESTING
// =========================================================================

export const upsertMpiItem = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const fy = await StrategicBudgetService.assertFiscalYearWritable(req.params.fyId, userId);
        const { itemName, category, weightPct, basePrice, currentPrice, unit = 'unidad', baseDate, currentDate, priceSource = 'manual', volumeChangeExcluded = true, notes } = req.body || {};
        if (!itemName || !category || !weightPct || !basePrice) {
            return res.status(400).json({ error: 'itemName, category, weightPct y basePrice son obligatorios.' });
        }
        const baseMinor = toMinorUnitsBigInt(basePrice);
        const currentMinor = currentPrice !== undefined && currentPrice !== null && currentPrice !== ''
            ? toMinorUnitsBigInt(currentPrice)
            : null;
        if (baseMinor <= 0n || (currentMinor !== null && currentMinor <= 0n)) {
            return res.status(400).json({ error: 'Los precios de la canasta MPI deben ser mayores que cero.' });
        }

        const item = await BudgetMpiBasket.create({
            userId,
            fiscalYearId: fy.id,
            itemName: String(itemName).slice(0, 160),
            category: String(category).slice(0, 80),
            weightPct: Number(weightPct),
            basePriceMinor: baseMinor.toString(),
            currentPriceMinor: currentMinor ? currentMinor.toString() : null,
            unit: String(unit).slice(0, 40),
            baseDate: baseDate || fy.startDate,
            currentDate: currentDate || new Date().toISOString().slice(0, 10),
            priceSource: String(priceSource).slice(0, 120),
            volumeChangeExcluded: Boolean(volumeChangeExcluded),
            notes: notes || null
        });
        res.status(201).json(item);
    } catch (err) { handleError(res, err, 'upsertMpiItem'); }
};

export const deleteMpiItem = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        await StrategicBudgetService.assertFiscalYearWritable(req.params.fyId, userId);
        const deleted = await BudgetMpiBasket.destroy({
            where: { id: req.params.itemId, fiscalYearId: req.params.fyId, userId }
        });
        if (!deleted) return res.status(404).json({ error: 'Partida MPI no encontrada.' });
        res.status(204).send();
    } catch (err) { handleError(res, err, 'deleteMpiItem'); }
};

export const runStressTest = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const result = await StrategicBudgetService.runAndSaveScenario(userId, req.params.fyId, req.body || {}, req.auditCorrelationId);
        res.status(result.saved ? 201 : 200).json(result);
    } catch (err) { handleError(res, err, 'runStressTest'); }
};

export const calculateParametricPreview = async (req, res) => {
    try {
        getEffectiveUserId(req);
        const { kind } = req.body || {};
        if (kind === 'fuel') {
            const calc = computeVehicularFuelMonthlyMinor(req.body);
            return res.json({
                ...calc,
                monthlyMinor: calc.monthlyMinor.toString(),
                monthly: fromMinorUnits(calc.monthlyMinor),
                annual: fromMinorUnits(calc.monthlyMinor * 12n)
            });
        }
        if (kind === 'fx_subscriptions') {
            const calc = computeFxSubscriptionsMonthlyMinor(req.body);
            return res.json({
                totalUsd: fromMinorUnits(calc.totalUsdMinor),
                baseDop: fromMinorUnits(calc.baseDopMinor),
                feesDop: fromMinorUnits(calc.feesDopMinor),
                totalDop: fromMinorUnits(calc.totalDopMinor),
                totalDopMinor: calc.totalDopMinor.toString()
            });
        }
        res.status(400).json({ error: 'Tipo paramétrico no soportado (use fuel o fx_subscriptions).' });
    } catch (err) { handleError(res, err, 'calculateParametricPreview'); }
};

// =========================================================================
// ALERTS & AUDIT TRAIL
// =========================================================================

export const listAlerts = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const { fyId } = req.params;
        const alerts = await StrategicBudgetService.evaluateAndSyncAlerts(userId, fyId);
        res.json(alerts);
    } catch (err) { handleError(res, err, 'listAlerts'); }
};

export const getActiveGlobalAlerts = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const alerts = await BudgetAlert.findAll({
            where: { userId, status: 'active' },
            order: [['last_triggered_at', 'DESC']],
            limit: 15
        });
        res.json(alerts);
    } catch (err) { handleError(res, err, 'getActiveGlobalAlerts'); }
};

export const acknowledgeAlert = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const alert = await BudgetAlert.findOne({ where: { id: req.params.alertId, userId } });
        if (!alert) return res.status(404).json({ error: 'Alerta no encontrada.' });
        await alert.update({ status: 'acknowledged' });
        res.json(alert);
    } catch (err) { handleError(res, err, 'acknowledgeAlert'); }
};

export const updateAlertThresholds = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const fy = await StrategicBudgetService.assertFiscalYearWritable(req.params.fyId, userId);
        const [threshold] = await BudgetAlertThreshold.findOrCreate({
            where: { userId, fiscalYearId: fy.id },
            defaults: { userId, fiscalYearId: fy.id }
        });
        const allowed = ['budgetWarningPct', 'budgetCriticalPct', 'incomeShortfallPct', 'incentiveDropPct', 'fxExposureAlertPct', 'vehicleCostAlertPct', 'staleMacroDays', 'upcomingRenewalDays'];
        const updates = {};
        for (const k of allowed) {
            if (req.body?.[k] !== undefined) updates[k] = Number(req.body[k]);
        }
        await threshold.update(updates);
        res.json(threshold);
    } catch (err) { handleError(res, err, 'updateAlertThresholds'); }
};

export const listAuditLogs = async (req, res) => {
    try {
        const userId = getEffectiveUserId(req);
        const { fyId } = req.params;
        const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
        const offset = Math.max(0, Number(req.query.offset || 0));
        const where = { userId };
        if (fyId && fyId !== 'all') where.fiscalYearId = fyId;

        const { count, rows } = await BudgetAuditLog.findAndCountAll({
            where,
            order: [['created_at', 'DESC']],
            limit,
            offset
        });
        res.json({ total: count, limit, offset, data: rows });
    } catch (err) { handleError(res, err, 'listAuditLogs'); }
};
