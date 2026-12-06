/**
 * ============================================================================
 * MAGNUS CAPITAL // STRATEGIC BUDGET & CAPITAL MANAGEMENT SERVICE
 * ============================================================================
 * Orchestrates multi-year fiscal governance, versioned budgets, MCAM,
 * sinking funds, capital allocation rules, Ledger Budget-vs-Actual-vs-Forecast,
 * planning calendar, economic intelligence + MPI, stress testing, deduplicated
 * alerts, and immutable audit logging.
 *
 * Security & Integrity Guarantees:
 * - Every read and write requires `userId` (derived strictly from JWT).
 * - Multi-step writes execute inside `sequelize.transaction()`.
 * - Closed / archived fiscal years reject mutations unless explicitly reopened.
 * - Real Ledger transactions are NEVER mutated by budget operations.
 * ============================================================================
 */

import { Op } from 'sequelize';
import {
    sequelize,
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
    BudgetAuditLog,
    Account,
    Category,
    LedgerTransaction,
    TransactionLine,
    CurrencyHistory,
    FxRateObservation,
    MacroObservation,
    FuelPriceObservation,
    FuelCatalog,
    SavingsGoal,
    toMinorUnitsBigInt,
    fromMinorUnits
} from '../../models/index.js';
import { LedgerReadService } from '../ledgerReadService.js';
import { MeceMacroAdapter } from '../../adapters/mece/meceMacroAdapter.js';
import {
    toBigIntSafe,
    computeIncomeItemDeductions,
    validateConceptVersionOverlap,
    computeMcamSummary,
    computeFundBalanceMinor,
    auditFundsBacking,
    computeLiquidityResilience,
    previewCapitalAllocation,
    computeVarianceMetrics,
    computeAnnualForecast,
    computeMpiIndex,
    runDeterministicStressTest,
    NON_ECONOMIC_INCOME_CLASSES
} from './budgetMathService.js';
import {
    REFERENCE_INCOMES_2027,
    DEFAULT_FUNDS_2027,
    BUDGET_DRAFTS_2027,
    DEFAULT_CALENDAR_TEMPLATES
} from './budgetPresets2027.js';

const LOCKED_FY_STATUSES = new Set(['closed', 'archived']);
const LIQUID_ACCOUNT_TYPES = new Set(['cash', 'checking', 'savings']);

const createHttpError = (status, message) => {
    const err = new Error(message);
    err.status = status;
    return err;
};

const parseMinorInput = (minorValue, decimalValue) => {
    try {
        if (minorValue !== undefined && minorValue !== null && minorValue !== '') {
            if (typeof minorValue === 'number' && !Number.isFinite(minorValue)) {
                throw createHttpError(400, 'Importe numérico inválido (NaN/Infinity).');
            }
            const str = String(minorValue).trim();
            if (!/^[+-]?\d+$/.test(str)) {
                throw createHttpError(400, 'Importe en centavos inválido.');
            }
            const val = BigInt(str);
            if (val < -9000000000000000n || val > 9000000000000000n) {
                throw createHttpError(400, 'Importe excede el rango seguro permitido.');
            }
            return val;
        }
        if (decimalValue !== undefined && decimalValue !== null && decimalValue !== '') {
            if (typeof decimalValue === 'number' && !Number.isFinite(decimalValue)) {
                throw createHttpError(400, 'Importe numérico inválido (NaN/Infinity).');
            }
            const val = toMinorUnitsBigInt(decimalValue);
            if (val < -9000000000000000n || val > 9000000000000000n) {
                throw createHttpError(400, 'Importe excede el rango seguro permitido.');
            }
            return val;
        }
        return 0n;
    } catch (err) {
        if (err?.status) throw err;
        throw createHttpError(400, `Importe monetario inválido: ${err.message}`);
    }
};

export class StrategicBudgetService {

    static async recordAudit({
        userId,
        fiscalYearId = null,
        entityType,
        entityId,
        action,
        versionNumber = null,
        previousValue = null,
        newValue = null,
        reason = null,
        correlationId = null,
        transaction = null
    }) {
        return BudgetAuditLog.create({
            userId,
            fiscalYearId,
            entityType,
            entityId: String(entityId),
            action,
            versionNumber,
            previousValueJson: previousValue,
            newValueJson: newValue,
            reason,
            correlationId
        }, { transaction });
    }

    static async assertFiscalYearWritable(fiscalYearId, userId, transaction = null) {
        const fy = await FiscalYear.findOne({ where: { id: fiscalYearId, userId }, transaction });
        if (!fy) throw createHttpError(404, 'Ejercicio financiero no encontrado.');
        if (LOCKED_FY_STATUSES.has(fy.status)) {
            throw createHttpError(409, `El ejercicio FY ${fy.year} está ${fy.status} y protegido contra modificaciones. Debe reabrirse mediante procedimiento auditado.`);
        }
        return fy;
    }

    static async getCurrentMarketContext() {
        const rates = { USD: 60.0, EUR: 65.0 };
        const sources = {
            fx: { status: 'UNAVAILABLE', observedAt: null, source: null },
            inflation: { status: 'UNAVAILABLE', value: null, observedAt: null, source: 'BCRD' },
            tpm: { status: 'UNAVAILABLE', value: null, observedAt: null, source: 'BCRD' },
            fuels: {}
        };

        try {
            const latestUsdFx = await FxRateObservation.findOne({
                where: { baseCurrency: 'USD', quoteCurrency: 'DOP' },
                order: [['observed_at', 'DESC']]
            }).catch(() => null);

            const fxSell = latestUsdFx?.sellExact ?? latestUsdFx?.sell ?? latestUsdFx?.mid;
            if (fxSell && Number(fxSell) > 0) {
                rates.USD = Number(fxSell);
                sources.fx = {
                    status: 'ONLINE',
                    usdDop: rates.USD,
                    observedAt: latestUsdFx.observedAt,
                    source: latestUsdFx.provider || 'FX_DB'
                };
            } else {
                const usdHist = await CurrencyHistory.findOne({
                    where: { code: 'USD' },
                    order: [['date', 'DESC'], ['id', 'DESC']]
                }).catch(() => null);
                if (usdHist?.rate) {
                    rates.USD = Number(usdHist.rate);
                    sources.fx = {
                        status: 'STALE_FALLBACK',
                        usdDop: rates.USD,
                        observedAt: usdHist.date,
                        source: 'CurrencyHistory'
                    };
                }
            }

            const eurHist = await CurrencyHistory.findOne({
                where: { code: 'EUR' },
                order: [['date', 'DESC'], ['id', 'DESC']]
            }).catch(() => null);
            if (eurHist?.rate) rates.EUR = Number(eurHist.rate);
        } catch {
            // Keep safe defaults for currency conversion while explicitly marking unavailable
        }

        try {
            const inflObs = await MacroObservation.findOne({
                where: { indicatorId: 'INFLATION_YOY' },
                order: [['observed_at', 'DESC'], ['id', 'DESC']]
            }).catch(() => null);
            if (inflObs) {
                sources.inflation = {
                    status: 'ONLINE',
                    value: Number(inflObs.value),
                    unit: inflObs.unit || '%',
                    observedAt: inflObs.referencePeriod || inflObs.observedAt || inflObs.publishedAt,
                    source: inflObs.source || 'BCRD'
                };
            }

            const tpmObs = await MacroObservation.findOne({
                where: { indicatorId: 'TPM' },
                order: [['observed_at', 'DESC'], ['id', 'DESC']]
            }).catch(() => null);
            if (tpmObs) {
                sources.tpm = {
                    status: 'ONLINE',
                    value: Number(tpmObs.value),
                    unit: tpmObs.unit || '%',
                    observedAt: tpmObs.referencePeriod || tpmObs.observedAt || tpmObs.publishedAt,
                    source: tpmObs.source || 'BCRD'
                };
            }
        } catch {
            // Graceful offline fallback — never invent macro numbers
        }

        // BCRD CPI local staging via MeceMacroAdapter if MacroObservation is empty
        if (sources.inflation.value === null) {
            try {
                const adapter = new MeceMacroAdapter();
                adapter.loadDataset();
                const periods = Array.from(adapter.observations.keys()).sort();
                const latest = periods.length > 0 ? adapter.observations.get(periods[periods.length - 1]) : null;
                if (latest && latest.value) {
                    sources.cpiBcrd = {
                        status: latest.quality_status || 'STALE_FALLBACK',
                        indexValue: Number(latest.value),
                        period: periods[periods.length - 1],
                        source: 'BCRD_MECE_STAGING'
                    };
                }
            } catch {
                // Ignore if dataset absent in minimal environment
            }
        }

        try {
            const fuelRows = await FuelPriceObservation.findAll({
                order: [['valid_from', 'DESC']],
                limit: 20
            }).catch(() => []);
            for (const row of fuelRows) {
                const code = row.fuelId || row.fuel_id;
                if (code && !sources.fuels[code]) {
                    sources.fuels[code] = {
                        price: Number(row.priceDop ?? row.price_dop ?? row.price ?? 0),
                        unit: 'DOP/galón',
                        validFrom: row.validFrom || row.valid_from,
                        validTo: row.validTo || row.valid_to,
                        source: 'MICM'
                    };
                }
            }
        } catch {
            // Graceful fallback
        }

        const fuelPrices = {
            gasolina_regular:
                sources.fuels.gasoline_regular?.price ??
                sources.fuels.GASOLINE_REGULAR?.price ??
                sources.fuels.GASOLINA_REGULAR?.price ??
                sources.fuels.gasolina_regular?.price ??
                null,
            gasolina_premium:
                sources.fuels.gasoline_premium?.price ??
                sources.fuels.GASOLINE_PREMIUM?.price ??
                sources.fuels.GASOLINA_PREMIUM?.price ??
                sources.fuels.gasolina_premium?.price ??
                null
        };

        return { fxRates: rates, fuelPrices, sources };
    }

    // =========================================================================
    // 1. FISCAL YEAR MANAGEMENT ENGINE
    // =========================================================================

    static async listFiscalYears(userId) {
        const years = await FiscalYear.findAll({
            where: { userId },
            include: [{ model: Budget, as: 'budgets', order: [['is_official', 'DESC'], ['created_at', 'ASC']] }],
            order: [['year', 'ASC']]
        });

        return years.map(fy => {
            const json = fy.toJSON();
            return {
                ...json,
                openingBalance: fromMinorUnits(json.openingBalanceMinor),
                emergencyReserveTarget: fromMinorUnits(json.emergencyReserveTargetMinor),
                budgetsCount: json.budgets?.length || 0,
                officialBudgetId: json.budgets?.find(b => b.isOfficial)?.id || json.budgets?.[0]?.id || null
            };
        });
    }

    static async createFiscalYear(userId, payload, correlationId = null) {
        const year = Number(payload.year);
        if (!Number.isInteger(year) || year < 2020 || year > 2100) {
            throw createHttpError(400, 'Año presupuestario inválido (debe estar entre 2020 y 2100).');
        }

        const existing = await FiscalYear.findOne({ where: { userId, year } });
        if (existing) {
            throw createHttpError(409, `El ejercicio financiero FY ${year} ya existe para este usuario.`);
        }

        const t = await sequelize.transaction();
        try {
            const openingBalanceMinor = parseMinorInput(payload.openingBalanceMinor, payload.openingBalance);
            const reserveTargetMinor = payload.emergencyReserveTargetMinor !== undefined || payload.emergencyReserveTarget !== undefined
                ? parseMinorInput(payload.emergencyReserveTargetMinor, payload.emergencyReserveTarget)
                : 11000000n; // RD$110,000 configurable default

            const fy = await FiscalYear.create({
                userId,
                year,
                startDate: payload.startDate || `${year}-01-01`,
                endDate: payload.endDate || `${year}-12-31`,
                currency: (payload.currency || 'DOP').toUpperCase(),
                status: 'draft',
                openingBalanceMinor: openingBalanceMinor.toString(),
                openingBalanceProvisional: payload.openingBalanceProvisional !== false,
                emergencyReserveTargetMinor: reserveTargetMinor.toString(),
                survivalModeEnabled: Boolean(payload.survivalModeEnabled),
                objectivesJson: Array.isArray(payload.objectives) ? payload.objectives : [],
                notes: payload.notes || null
            }, { transaction: t });

            await BudgetAlertThreshold.create({
                userId,
                fiscalYearId: fy.id
            }, { transaction: t });

            // Optional: Clone template from previous fiscal year (without duplicating balances or Ledger)
            if (payload.cloneFromFiscalYearId) {
                const sourceFy = await FiscalYear.findOne({
                    where: { id: payload.cloneFromFiscalYearId, userId },
                    transaction: t
                });
                if (!sourceFy) {
                    throw createHttpError(404, 'Ejercicio financiero plantilla no encontrado.');
                }

                // Clone funds structure (with 0 opening balance unless rollover is explicitly executed!)
                const sourceFunds = await FinancialFund.findAll({
                    where: { userId, fiscalYearId: sourceFy.id, isActive: true },
                    transaction: t
                });
                const fundIdMap = new Map();
                for (const sf of sourceFunds) {
                    const clonedFund = await FinancialFund.create({
                        userId,
                        fiscalYearId: fy.id,
                        name: sf.name,
                        fundType: sf.fundType,
                        categoryCode: sf.categoryCode,
                        purpose: sf.purpose,
                        currency: sf.currency,
                        openingBalanceMinor: '0',
                        currentBalanceMinor: '0',
                        plannedMonthlyContributionMinor: sf.plannedMonthlyContributionMinor,
                        targetAmountMinor: sf.targetAmountMinor,
                        priority: sf.priority,
                        linkedAccountId: sf.linkedAccountId,
                        linkedSavingsGoalId: sf.linkedSavingsGoalId,
                        accumulationPolicy: sf.accumulationPolicy,
                        rolloverPolicy: sf.rolloverPolicy,
                        rolloverCapMinor: sf.rolloverCapMinor,
                        notes: sf.notes
                    }, { transaction: t });
                    fundIdMap.set(sf.id, clonedFund.id);
                }

                // Clone official (or first) budget's active recurring incomes & expenses
                const sourceBudget = await Budget.findOne({
                    where: { userId, fiscalYearId: sourceFy.id },
                    order: [['is_official', 'DESC'], ['created_at', 'ASC']],
                    transaction: t
                });

                const newBudget = await Budget.create({
                    userId,
                    fiscalYearId: fy.id,
                    name: payload.budgetName || `Presupuesto ${year} (Plantilla FY ${sourceFy.year})`,
                    code: `from_fy_${sourceFy.year}`,
                    budgetType: 'draft',
                    status: 'draft',
                    isOfficial: false,
                    activeVersionNumber: 1,
                    notes: `Creado usando FY ${sourceFy.year} como plantilla.`
                }, { transaction: t });

                if (sourceBudget && payload.importIncomes !== false) {
                    const srcIncomes = await BudgetIncomeItem.findAll({
                        where: { userId, budgetId: sourceBudget.id, isActive: true },
                        transaction: t
                    });
                    for (const inc of srcIncomes) {
                        // Only carry over versions still open (no expired validTo before target year)
                        if (inc.validTo && inc.validTo < `${year}-01-01`) continue;
                        await BudgetIncomeItem.create({
                            userId,
                            budgetId: newBudget.id,
                            conceptId: inc.conceptId,
                            name: inc.name,
                            category: inc.category,
                            incomeClass: inc.incomeClass,
                            recurrenceType: inc.recurrenceType,
                            certaintyLevel: inc.certaintyLevel,
                            includeInConservative: inc.includeInConservative,
                            includeInExpected: inc.includeInExpected,
                            includeInFavorable: inc.includeInFavorable,
                            expectedWeightPct: inc.expectedWeightPct,
                            currency: inc.currency,
                            grossAmountMinor: inc.grossAmountMinor,
                            afpMinor: inc.afpMinor,
                            sfsMinor: inc.sfsMinor,
                            isrMinor: inc.isrMinor,
                            otherDeductionsMinor: inc.otherDeductionsMinor,
                            otherDeductionsJson: inc.otherDeductionsJson,
                            netAmountMinor: inc.netAmountMinor,
                            frequency: inc.frequency,
                            validFrom: `${year}-01-01`,
                            validTo: null,
                            applicableMonthsJson: inc.applicableMonthsJson,
                            monthlyOverridesJson: {},
                            notes: inc.notes
                        }, { transaction: t });
                    }
                }

                if (sourceBudget && payload.importExpenses !== false) {
                    const srcExpenses = await BudgetExpenseItem.findAll({
                        where: { userId, budgetId: sourceBudget.id, status: 'active' },
                        transaction: t
                    });
                    for (const exp of srcExpenses) {
                        await BudgetExpenseItem.create({
                            userId,
                            budgetId: newBudget.id,
                            name: exp.name,
                            category: exp.category,
                            subcategory: exp.subcategory,
                            mcamBucket: exp.mcamBucket,
                            expenseNature: exp.expenseNature,
                            isSurvivalEssential: exp.isSurvivalEssential,
                            priority: exp.priority,
                            currency: exp.currency,
                            amountMinor: exp.amountMinor,
                            frequency: exp.frequency,
                            budgetingMethod: exp.budgetingMethod,
                            inflationRatePct: exp.inflationRatePct,
                            dueDay: exp.dueDay,
                            parametricConfigJson: exp.parametricConfigJson,
                            monthlyAmountsMinorJson: exp.monthlyAmountsMinorJson,
                            fundId: exp.fundId ? (fundIdMap.get(exp.fundId) || null) : null,
                            categoryId: exp.categoryId,
                            assetReference: exp.assetReference,
                            subscriptionReference: exp.subscriptionReference,
                            notes: exp.notes,
                            evidenceSource: exp.evidenceSource
                        }, { transaction: t });
                    }
                }

                if (payload.importRules !== false) {
                    const srcRules = await AllocationRule.findAll({
                        where: { userId, fiscalYearId: sourceFy.id, isActive: true },
                        transaction: t
                    });
                    for (const rule of srcRules) {
                        await AllocationRule.create({
                            userId,
                            fiscalYearId: fy.id,
                            name: rule.name,
                            priority: rule.priority,
                            triggerIncomeType: rule.triggerIncomeType,
                            ruleType: rule.ruleType,
                            targetFundId: rule.targetFundId ? (fundIdMap.get(rule.targetFundId) || null) : null,
                            targetBucket: rule.targetBucket,
                            percentageBps: rule.percentageBps,
                            fixedAmountMinor: rule.fixedAmountMinor,
                            conditionJson: rule.conditionJson,
                            notes: rule.notes
                        }, { transaction: t });
                    }
                }
            } else {
                // Create default blank draft budget for standalone fiscal year
                await Budget.create({
                    userId,
                    fiscalYearId: fy.id,
                    name: payload.budgetName || `Borrador Principal FY ${year}`,
                    code: `base_${year}`,
                    budgetType: 'draft',
                    status: 'draft',
                    isOfficial: false,
                    activeVersionNumber: 1
                }, { transaction: t });
            }

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'fiscal_year',
                entityId: fy.id,
                action: 'CREATE_FISCAL_YEAR',
                newValue: { year, clonedFrom: payload.cloneFromFiscalYearId || null, provisionalOpening: fy.openingBalanceProvisional },
                correlationId,
                transaction: t
            });

            await t.commit();
            return fy;
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    static async updateFiscalYear(userId, fiscalYearId, payload, correlationId = null) {
        const fy = await FiscalYear.findOne({ where: { id: fiscalYearId, userId } });
        if (!fy) throw createHttpError(404, 'Ejercicio financiero no encontrado.');

        const prev = fy.toJSON();
        const isReopening = LOCKED_FY_STATUSES.has(fy.status) && payload.action === 'reopen';
        if (LOCKED_FY_STATUSES.has(fy.status) && !isReopening) {
            throw createHttpError(409, `El ejercicio FY ${fy.year} está ${fy.status}. Use la acción auditada "reopen" con motivo explícito.`);
        }
        if (isReopening && (!payload.reason || String(payload.reason).trim().length < 5)) {
            throw createHttpError(400, 'Reabrir un ejercicio cerrado requiere especificar un motivo auditable.');
        }

        const updates = {};
        if (isReopening) {
            updates.status = 'active';
            updates.closedAt = null;
        } else if (payload.status && ['draft', 'approved', 'active', 'closing'].includes(payload.status)) {
            updates.status = payload.status;
        }
        if (payload.openingBalanceMinor !== undefined || payload.openingBalance !== undefined) {
            updates.openingBalanceMinor = parseMinorInput(payload.openingBalanceMinor, payload.openingBalance).toString();
        }
        if (payload.openingBalanceProvisional !== undefined) {
            updates.openingBalanceProvisional = Boolean(payload.openingBalanceProvisional);
        }
        if (payload.emergencyReserveTargetMinor !== undefined || payload.emergencyReserveTarget !== undefined) {
            updates.emergencyReserveTargetMinor = parseMinorInput(payload.emergencyReserveTargetMinor, payload.emergencyReserveTarget).toString();
        }
        if (payload.survivalModeEnabled !== undefined) {
            updates.survivalModeEnabled = Boolean(payload.survivalModeEnabled);
        }
        if (Array.isArray(payload.objectives)) {
            updates.objectivesJson = payload.objectives;
        }
        if (payload.notes !== undefined) {
            updates.notes = payload.notes;
        }

        const t = await sequelize.transaction();
        try {
            await fy.update(updates, { transaction: t });
            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'fiscal_year',
                entityId: fy.id,
                action: isReopening ? 'REOPEN_FISCAL_YEAR' : 'UPDATE_FISCAL_YEAR',
                previousValue: prev,
                newValue: fy.toJSON(),
                reason: payload.reason || null,
                correlationId,
                transaction: t
            });
            await t.commit();
            return fy;
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    /**
     * Close fiscal year N and roll over fund balances cleanly to fiscal year N+1
     * WITHOUT duplicating balances, accounts, or funds (idempotent per rollover).
     */
    static async closeAndRolloverFiscalYear(userId, fiscalYearId, { targetYear = null, reason = null } = {}, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            const fy = await FiscalYear.findOne({
                where: { id: fiscalYearId, userId },
                transaction: t,
                lock: t.LOCK.UPDATE
            });
            if (!fy) throw createHttpError(404, 'Ejercicio financiero no encontrado.');
            if (fy.status === 'closed' || fy.status === 'archived') {
                throw createHttpError(409, `El ejercicio FY ${fy.year} ya fue cerrado anteriormente (protegido contra duplicación de saldos).`);
            }

            const nextYearNumber = Number(targetYear) || (fy.year + 1);
            let nextFy = await FiscalYear.findOne({
                where: { userId, year: nextYearNumber },
                transaction: t,
                lock: t.LOCK.UPDATE
            });
            if (!nextFy) {
                nextFy = await FiscalYear.create({
                    userId,
                    year: nextYearNumber,
                    startDate: `${nextYearNumber}-01-01`,
                    endDate: `${nextYearNumber}-12-31`,
                    currency: fy.currency,
                    status: 'draft',
                    openingBalanceMinor: '0',
                    openingBalanceProvisional: true,
                    emergencyReserveTargetMinor: fy.emergencyReserveTargetMinor
                }, { transaction: t });
            }

            const funds = await FinancialFund.findAll({
                where: { userId, fiscalYearId: fy.id, isActive: true },
                transaction: t,
                lock: t.LOCK.UPDATE
            });

            const rolledFunds = [];
            let totalRolledMinor = 0n;

            for (const fund of funds) {
                const currentBal = toBigIntSafe(fund.currentBalanceMinor);
                let carryMinor = 0n;
                if (currentBal > 0n) {
                    if (fund.rolloverPolicy === 'carry_full') {
                        carryMinor = currentBal;
                    } else if (fund.rolloverPolicy === 'carry_capped') {
                        const cap = toBigIntSafe(fund.rolloverCapMinor ?? currentBal);
                        carryMinor = currentBal <= cap ? currentBal : cap;
                    } else {
                        carryMinor = 0n; // reset_to_free
                    }
                }

                // Reuse matching fund in next year if already created (prevents duplicating funds!)
                let targetFund = await FinancialFund.findOne({
                    where: {
                        userId,
                        fiscalYearId: nextFy.id,
                        ...(fund.categoryCode ? { categoryCode: fund.categoryCode } : { name: fund.name })
                    },
                    transaction: t,
                    lock: t.LOCK.UPDATE
                });

                if (!targetFund) {
                    // openingBalanceMinor stays '0' because the rollover_in movement records the exact carried amount
                    // (prevents double-counting openingBalanceMinor + rollover_in in computeFundBalanceMinor!)
                    targetFund = await FinancialFund.create({
                        userId,
                        fiscalYearId: nextFy.id,
                        name: fund.name,
                        fundType: fund.fundType,
                        categoryCode: fund.categoryCode,
                        purpose: fund.purpose,
                        currency: fund.currency,
                        openingBalanceMinor: '0',
                        currentBalanceMinor: carryMinor.toString(),
                        plannedMonthlyContributionMinor: fund.plannedMonthlyContributionMinor,
                        targetAmountMinor: fund.targetAmountMinor,
                        priority: fund.priority,
                        linkedAccountId: fund.linkedAccountId,
                        linkedSavingsGoalId: fund.linkedSavingsGoalId,
                        accumulationPolicy: fund.accumulationPolicy,
                        rolloverPolicy: fund.rolloverPolicy,
                        rolloverCapMinor: fund.rolloverCapMinor
                    }, { transaction: t });
                } else {
                    // Check if rollover_in already exists from this source fund to stay 100% idempotent
                    const existingRollover = await FundMovement.findOne({
                        where: {
                            userId,
                            fundId: targetFund.id,
                            fiscalYearId: nextFy.id,
                            movementType: 'rollover_in',
                            counterpartyFundId: fund.id
                        },
                        transaction: t
                    });
                    if (!existingRollover && carryMinor > 0n) {
                        const updatedCurrent = toBigIntSafe(targetFund.currentBalanceMinor) + carryMinor;
                        await targetFund.update({
                            currentBalanceMinor: updatedCurrent.toString()
                        }, { transaction: t });
                    } else {
                        carryMinor = 0n;
                    }
                }

                if (carryMinor > 0n) {
                    await FundMovement.create({
                        userId,
                        fundId: fund.id,
                        fiscalYearId: fy.id,
                        movementType: 'rollover_out',
                        amountMinor: carryMinor.toString(),
                        date: fy.endDate,
                        counterpartyFundId: targetFund.id,
                        notes: `Traslado de cierre FY ${fy.year} → FY ${nextFy.year}`
                    }, { transaction: t });

                    await FundMovement.create({
                        userId,
                        fundId: targetFund.id,
                        fiscalYearId: nextFy.id,
                        movementType: 'rollover_in',
                        amountMinor: carryMinor.toString(),
                        date: nextFy.startDate,
                        counterpartyFundId: fund.id,
                        notes: `Saldo trasladado desde FY ${fy.year}`
                    }, { transaction: t });

                    // Zero out rolled portion on closed year fund so balances are NOT double-counted across years
                    await fund.update({
                        currentBalanceMinor: (currentBal - carryMinor).toString()
                    }, { transaction: t });

                    totalRolledMinor += carryMinor;
                }

                rolledFunds.push({
                    sourceFundId: fund.id,
                    targetFundId: targetFund.id,
                    name: fund.name,
                    policy: fund.rolloverPolicy,
                    rolledMinor: carryMinor.toString(),
                    rolled: fromMinorUnits(carryMinor)
                });
            }

            await fy.update({
                status: 'closed',
                closedAt: new Date()
            }, { transaction: t });

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'fiscal_year',
                entityId: fy.id,
                action: 'CLOSE_AND_ROLLOVER',
                newValue: {
                    closedYear: fy.year,
                    targetYear: nextFy.year,
                    totalRolledMinor: totalRolledMinor.toString(),
                    rolledFundsCount: rolledFunds.length
                },
                reason: reason || `Cierre de ejercicio FY ${fy.year} con traslado a FY ${nextFy.year}`,
                correlationId,
                transaction: t
            });

            await t.commit();
            return {
                closedFiscalYearId: fy.id,
                closedYear: fy.year,
                targetFiscalYearId: nextFy.id,
                targetYear: nextFy.year,
                totalRolledMinor: totalRolledMinor.toString(),
                totalRolled: fromMinorUnits(totalRolledMinor),
                rolledFunds
            };
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    // =========================================================================
    // 2. INITIALIZE 2027 MAGNUS INTELLIGENCE BLUEPRINT (3 DRAFT ALTERNATIVES)
    // =========================================================================

    static async initialize2027Blueprint(userId, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            let fy = await FiscalYear.findOne({ where: { userId, year: 2027 }, transaction: t });
            if (!fy) {
                fy = await FiscalYear.create({
                    userId,
                    year: 2027,
                    startDate: '2027-01-01',
                    endDate: '2027-12-31',
                    currency: 'DOP',
                    status: 'draft',
                    openingBalanceMinor: '0',
                    openingBalanceProvisional: true,
                    emergencyReserveTargetMinor: '11000000', // RD$110,000 configurable (100k-120k)
                    objectivesJson: [
                        { id: 'obj-reserve', title: 'Meta Reserva de Emergencia 2027', targetAmount: 110000, currency: 'DOP', status: 'in_progress' },
                        { id: 'obj-capital', title: 'Capitalización Libre Anual Conservadora', targetAmount: 92588.40, currency: 'DOP', status: 'planned' }
                    ],
                    notes: 'Inicializado desde MAGNUS INTELLIGENCE 2027 como borradores configurables. Saldos de apertura provisionales hasta conciliación definitiva de diciembre 2026.'
                }, { transaction: t });

                await BudgetAlertThreshold.findOrCreate({
                    where: { userId, fiscalYearId: fy.id },
                    defaults: { userId, fiscalYearId: fy.id },
                    transaction: t
                });
            }

            // Create Sinking Funds & Emergency Reserve if absent (opening balance = 0; never fabricate cash)
            const fundByCode = new Map();
            const existingFunds = await FinancialFund.findAll({
                where: { userId, fiscalYearId: fy.id },
                transaction: t
            });
            for (const f of existingFunds) {
                if (f.categoryCode) fundByCode.set(f.categoryCode, f);
            }
            for (const def of DEFAULT_FUNDS_2027) {
                if (!fundByCode.has(def.categoryCode)) {
                    const created = await FinancialFund.create({
                        userId,
                        fiscalYearId: fy.id,
                        ...def,
                        currency: 'DOP',
                        openingBalanceMinor: '0',
                        currentBalanceMinor: '0'
                    }, { transaction: t });
                    fundByCode.set(def.categoryCode, created);
                }
            }

            // Create the 3 alternative drafts (idempotent by code; NONE auto-approved)
            const createdBudgets = [];
            for (const draftDef of BUDGET_DRAFTS_2027) {
                let budget = await Budget.findOne({
                    where: { userId, fiscalYearId: fy.id, code: draftDef.code },
                    transaction: t
                });
                if (!budget) {
                    budget = await Budget.create({
                        userId,
                        fiscalYearId: fy.id,
                        name: draftDef.name,
                        code: draftDef.code,
                        budgetType: draftDef.budgetType,
                        status: 'draft',
                        isOfficial: false,
                        activeVersionNumber: 1,
                        notes: draftDef.notes
                    }, { transaction: t });

                    for (const inc of REFERENCE_INCOMES_2027) {
                        await BudgetIncomeItem.create({
                            userId,
                            budgetId: budget.id,
                            ...inc,
                            validFrom: '2027-01-01',
                            validTo: '2027-12-31'
                        }, { transaction: t });
                    }

                    for (const exp of draftDef.expenses) {
                        const { fundCode, ...rest } = exp;
                        const linkedFund = fundCode ? fundByCode.get(fundCode) : null;
                        await BudgetExpenseItem.create({
                            userId,
                            budgetId: budget.id,
                            ...rest,
                            currency: 'DOP',
                            frequency: 'Mensual',
                            fundId: linkedFund ? linkedFund.id : null
                        }, { transaction: t });
                    }
                }
                createdBudgets.push(budget);
            }

            // Default suggested Capital Allocation Rules (editable by user, never auto-executed)
            const existingRulesCount = await AllocationRule.count({
                where: { userId, fiscalYearId: fy.id },
                transaction: t
            });
            if (existingRulesCount === 0) {
                const reserveFund = fundByCode.get('emergency_reserve');
                await AllocationRule.bulkCreate([
                    {
                        userId,
                        fiscalYearId: fy.id,
                        name: 'Regla de Protección: Suspender asignaciones discrecionales en déficit',
                        priority: 1,
                        triggerIncomeType: 'all',
                        ruleType: 'deficit_suspend',
                        targetBucket: 'unallocated',
                        percentageBps: 0
                    },
                    {
                        userId,
                        fiscalYearId: fy.id,
                        name: 'Prioridad 2: Completar Reserva de Emergencia (60% capital libre hasta meta)',
                        priority: 2,
                        triggerIncomeType: 'all',
                        ruleType: 'fill_target',
                        targetFundId: reserveFund ? reserveFund.id : null,
                        targetBucket: 'reserve',
                        percentageBps: 6000,
                        fixedAmountMinor: '460000',
                        notes: 'Regla sugerida configurable: priorizar reserva hasta alcanzar meta.'
                    },
                    {
                        userId,
                        fiscalYearId: fy.id,
                        name: 'Prioridad 3: Ahorro Estratégico (25% capital libre)',
                        priority: 3,
                        triggerIncomeType: 'all',
                        ruleType: 'percentage',
                        targetBucket: 'savings',
                        percentageBps: 2500,
                        notes: 'Regla sugerida configurable.'
                    },
                    {
                        userId,
                        fiscalYearId: fy.id,
                        name: 'Prioridad 4: Capitalización / Inversiones (15% capital libre)',
                        priority: 4,
                        triggerIncomeType: 'all',
                        ruleType: 'percentage',
                        targetBucket: 'investment',
                        percentageBps: 1500,
                        notes: 'Regla sugerida configurable.'
                    }
                ], { transaction: t });
            }

            // Default 2027 planning calendar events (if empty)
            const existingCalCount = await FinancialCalendarEvent.count({
                where: { userId, fiscalYearId: fy.id },
                transaction: t
            });
            if (existingCalCount === 0) {
                const templates = DEFAULT_CALENDAR_TEMPLATES(2027).map(ev => ({
                    userId,
                    fiscalYearId: fy.id,
                    ...ev,
                    currency: 'DOP',
                    status: 'planned'
                }));
                await FinancialCalendarEvent.bulkCreate(templates, { transaction: t });
            }

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'fiscal_year',
                entityId: fy.id,
                action: 'INITIALIZE_2027_BLUEPRINT',
                newValue: { draftsCreated: createdBudgets.map(b => b.code) },
                correlationId,
                transaction: t
            });

            await t.commit();
            return { fiscalYear: fy, budgets: createdBudgets };
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    // =========================================================================
    // 3. BUDGET VERSIONING, APPROVAL & ITEM CRUD
    // =========================================================================

    static async createBudget(userId, fiscalYearId, payload, correlationId = null) {
        const fy = await this.assertFiscalYearWritable(fiscalYearId, userId);
        const t = await sequelize.transaction();
        try {
            const budget = await Budget.create({
                userId,
                fiscalYearId: fy.id,
                name: String(payload.name || `Borrador FY ${fy.year}`).trim().slice(0, 160),
                code: payload.code ? String(payload.code).slice(0, 64) : null,
                budgetType: ['official', 'draft', 'alternative', 'scenario'].includes(payload.budgetType) ? payload.budgetType : 'draft',
                status: 'draft',
                isOfficial: false,
                activeVersionNumber: 1,
                notes: payload.notes || null
            }, { transaction: t });

            // Optional clone from existing budget in same year
            if (payload.cloneFromBudgetId) {
                const src = await Budget.findOne({ where: { id: payload.cloneFromBudgetId, userId }, transaction: t });
                if (src) {
                    const [incomes, expenses] = await Promise.all([
                        BudgetIncomeItem.findAll({ where: { userId, budgetId: src.id }, transaction: t }),
                        BudgetExpenseItem.findAll({ where: { userId, budgetId: src.id }, transaction: t })
                    ]);
                    for (const i of incomes) {
                        const { id, createdAt, updatedAt, budgetId, ...rest } = i.toJSON();
                        await BudgetIncomeItem.create({ ...rest, budgetId: budget.id }, { transaction: t });
                    }
                    for (const e of expenses) {
                        const { id, createdAt, updatedAt, budgetId, ...rest } = e.toJSON();
                        await BudgetExpenseItem.create({ ...rest, budgetId: budget.id }, { transaction: t });
                    }
                }
            }

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'budget',
                entityId: budget.id,
                action: 'CREATE_BUDGET',
                versionNumber: 1,
                newValue: { name: budget.name, budgetType: budget.budgetType },
                correlationId,
                transaction: t
            });
            await t.commit();
            return budget;
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    static async approveBudget(userId, budgetId, { reason = 'Aprobación oficial de presupuesto' } = {}, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            const budget = await Budget.findOne({ where: { id: budgetId, userId }, transaction: t, lock: t.LOCK.UPDATE });
            if (!budget) throw createHttpError(404, 'Presupuesto no encontrado.');
            const fy = await this.assertFiscalYearWritable(budget.fiscalYearId, userId, t);

            const [incomes, expenses] = await Promise.all([
                BudgetIncomeItem.findAll({ where: { userId, budgetId: budget.id }, transaction: t }),
                BudgetExpenseItem.findAll({ where: { userId, budgetId: budget.id }, transaction: t })
            ]);
            const market = await this.getCurrentMarketContext();
            const mcam = computeMcamSummary({
                incomeItems: incomes.map(i => i.toJSON()),
                expenseItems: expenses.map(e => e.toJSON()),
                targetYear: fy.year,
                incomeTier: 'conservative',
                functionalCurrency: fy.currency,
                fxRates: market.fxRates,
                fuelPrices: market.fuelPrices
            });

            // Demote any previously official budget in this fiscal year without deleting it
            await Budget.update(
                { isOfficial: false, status: 'superseded' },
                { where: { userId, fiscalYearId: fy.id, isOfficial: true, id: { [Op.ne]: budget.id } }, transaction: t }
            );

            // Freeze immutable version snapshot
            const existingVersion = await BudgetVersion.findOne({
                where: { budgetId: budget.id, versionNumber: budget.activeVersionNumber },
                transaction: t
            });

            let versionRecord;
            const snapshot = {
                incomes: incomes.map(i => i.toJSON()),
                expenses: expenses.map(e => e.toJSON())
            };
            if (!existingVersion) {
                versionRecord = await BudgetVersion.create({
                    userId,
                    budgetId: budget.id,
                    versionNumber: budget.activeVersionNumber,
                    status: 'frozen',
                    reason,
                    snapshotJson: snapshot,
                    totalsJson: mcam.annual,
                    createdBy: userId,
                    approvedAt: new Date()
                }, { transaction: t });
            } else if (existingVersion.status === 'frozen') {
                // Already frozen: never mutate existing frozen version — create next numbered version
                const nextNum = budget.activeVersionNumber + 1;
                versionRecord = await BudgetVersion.create({
                    userId,
                    budgetId: budget.id,
                    versionNumber: nextNum,
                    status: 'frozen',
                    reason,
                    snapshotJson: snapshot,
                    totalsJson: mcam.annual,
                    createdBy: userId,
                    approvedAt: new Date()
                }, { transaction: t });
                budget.activeVersionNumber = nextNum;
            } else {
                await existingVersion.update({
                    status: 'frozen',
                    reason,
                    snapshotJson: snapshot,
                    totalsJson: mcam.annual,
                    approvedAt: new Date()
                }, { transaction: t });
                versionRecord = existingVersion;
            }

            await budget.update({
                budgetType: 'official',
                status: 'approved',
                isOfficial: true,
                activeVersionNumber: versionRecord.versionNumber,
                approvedAt: new Date(),
                approvedBy: userId
            }, { transaction: t });

            if (fy.status === 'draft') {
                await fy.update({ status: 'approved' }, { transaction: t });
            }

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'budget',
                entityId: budget.id,
                action: 'APPROVE_AND_FREEZE_BUDGET',
                versionNumber: versionRecord.versionNumber,
                newValue: { totals: mcam.annual, status: 'approved' },
                reason,
                correlationId,
                transaction: t
            });

            await t.commit();
            return { budget, version: versionRecord, mcam };
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    /**
     * Create a new editable revision of an approved budget WITHOUT altering the frozen baseline version!
     */
    static async createBudgetRevision(userId, budgetId, { reason = 'Revisión presupuestaria' } = {}, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            const budget = await Budget.findOne({ where: { id: budgetId, userId }, transaction: t, lock: t.LOCK.UPDATE });
            if (!budget) throw createHttpError(404, 'Presupuesto no encontrado.');
            const fy = await this.assertFiscalYearWritable(budget.fiscalYearId, userId, t);

            // Ensure current baseline is preserved as frozen before advancing
            const [incomes, expenses] = await Promise.all([
                BudgetIncomeItem.findAll({ where: { userId, budgetId: budget.id }, transaction: t }),
                BudgetExpenseItem.findAll({ where: { userId, budgetId: budget.id }, transaction: t })
            ]);
            const market = await this.getCurrentMarketContext();
            const mcam = computeMcamSummary({
                incomeItems: incomes.map(i => i.toJSON()),
                expenseItems: expenses.map(e => e.toJSON()),
                targetYear: fy.year,
                functionalCurrency: fy.currency,
                fxRates: market.fxRates,
                fuelPrices: market.fuelPrices
            });

            const existingCurrent = await BudgetVersion.findOne({
                where: { budgetId: budget.id, versionNumber: budget.activeVersionNumber },
                transaction: t
            });
            if (!existingCurrent) {
                await BudgetVersion.create({
                    userId,
                    budgetId: budget.id,
                    versionNumber: budget.activeVersionNumber,
                    status: 'frozen',
                    reason: 'Línea base congelada automáticamente antes de revisión',
                    snapshotJson: { incomes: incomes.map(i => i.toJSON()), expenses: expenses.map(e => e.toJSON()) },
                    totalsJson: mcam.annual,
                    createdBy: userId,
                    approvedAt: budget.approvedAt || new Date()
                }, { transaction: t });
            }

            const nextVersionNumber = budget.activeVersionNumber + 1;
            const newVersion = await BudgetVersion.create({
                userId,
                budgetId: budget.id,
                versionNumber: nextVersionNumber,
                status: 'draft',
                reason,
                snapshotJson: { incomes: incomes.map(i => i.toJSON()), expenses: expenses.map(e => e.toJSON()) },
                totalsJson: mcam.annual,
                createdBy: userId
            }, { transaction: t });

            await budget.update({ activeVersionNumber: nextVersionNumber }, { transaction: t });

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'budget_version',
                entityId: newVersion.id,
                action: 'CREATE_REVISION',
                versionNumber: nextVersionNumber,
                newValue: { versionNumber: nextVersionNumber, reason },
                reason,
                correlationId,
                transaction: t
            });

            await t.commit();
            return { budget, version: newVersion };
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    // --- INCOME ITEM CRUD (with strict salary version overlap validation) ---

    static async upsertIncomeItem(userId, budgetId, payload, itemId = null, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            const budget = await Budget.findOne({ where: { id: budgetId, userId }, transaction: t });
            if (!budget) throw createHttpError(404, 'Presupuesto no encontrado.');
            const fy = await this.assertFiscalYearWritable(budget.fiscalYearId, userId, t);

            // Prevent editing directly into a frozen-only version unless draft or active revision exists
            const currentVer = await BudgetVersion.findOne({
                where: { budgetId: budget.id, versionNumber: budget.activeVersionNumber },
                transaction: t
            });
            if (currentVer && currentVer.status === 'frozen') {
                throw createHttpError(409, 'La versión vigente está congelada (aprobada). Cree una nueva revisión para modificar partidas sin alterar la línea base.');
            }

            const grossMinor = parseMinorInput(payload.grossAmountMinor, payload.grossAmount ?? payload.amount);
            const afpMinor = parseMinorInput(payload.afpMinor, payload.afp);
            const sfsMinor = parseMinorInput(payload.sfsMinor, payload.sfs);
            const isrMinor = parseMinorInput(payload.isrMinor, payload.isr);
            const otherDeductionsJson = Array.isArray(payload.otherDeductionsJson) ? payload.otherDeductionsJson : [];
            const otherMinor = payload.otherDeductionsMinor !== undefined
                ? toBigIntSafe(payload.otherDeductionsMinor)
                : otherDeductionsJson.reduce((s, o) => s + toMinorUnitsBigInt(o.amount || 0), 0n);

            if (grossMinor < 0n || afpMinor < 0n || sfsMinor < 0n || isrMinor < 0n || otherMinor < 0n) {
                throw createHttpError(400, 'Los montos brutos y deducciones no pueden ser negativos.');
            }

            const { netMinor } = computeIncomeItemDeductions({
                grossAmountMinor: grossMinor,
                afpMinor,
                sfsMinor,
                isrMinor,
                otherDeductionsMinor: otherMinor
            });

            const existingItems = await BudgetIncomeItem.findAll({ where: { userId, budgetId: budget.id }, transaction: t });
            const conceptId = payload.conceptId || null;
            const candidate = {
                conceptId,
                name: String(payload.name || '').trim(),
                validFrom: payload.validFrom || null,
                validTo: payload.validTo || null,
                isActive: payload.isActive !== false
            };
            if (!candidate.name) throw createHttpError(400, 'El nombre de la fuente de ingreso es obligatorio.');

            const overlapCheck = validateConceptVersionOverlap(
                existingItems.map(i => i.toJSON()),
                candidate,
                itemId
            );
            if (!overlapCheck.valid) {
                throw createHttpError(409, overlapCheck.reason);
            }

            const isNonEcon = NON_ECONOMIC_INCOME_CLASSES.has(payload.incomeClass);
            const data = {
                userId,
                budgetId: budget.id,
                conceptId,
                name: candidate.name.slice(0, 160),
                category: String(payload.category || 'Salario').slice(0, 80),
                incomeClass: payload.incomeClass || 'fixed_salary',
                recurrenceType: payload.recurrenceType || 'recurring',
                certaintyLevel: payload.certaintyLevel || 'guaranteed',
                includeInConservative: isNonEcon ? false : (payload.includeInConservative !== undefined ? Boolean(payload.includeInConservative) : true),
                includeInExpected: isNonEcon ? false : (payload.includeInExpected !== undefined ? Boolean(payload.includeInExpected) : true),
                includeInFavorable: isNonEcon ? false : (payload.includeInFavorable !== undefined ? Boolean(payload.includeInFavorable) : true),
                expectedWeightPct: Number(payload.expectedWeightPct ?? 100),
                currency: (payload.currency || fy.currency || 'DOP').toUpperCase(),
                grossAmountMinor: grossMinor.toString(),
                afpMinor: afpMinor.toString(),
                sfsMinor: sfsMinor.toString(),
                isrMinor: isrMinor.toString(),
                otherDeductionsMinor: otherMinor.toString(),
                otherDeductionsJson,
                netAmountMinor: netMinor.toString(),
                frequency: payload.frequency || 'Mensual',
                validFrom: candidate.validFrom,
                validTo: candidate.validTo,
                applicableMonthsJson: Array.isArray(payload.applicableMonths) && payload.applicableMonths.length > 0
                    ? payload.applicableMonths.map(Number)
                    : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
                monthlyOverridesJson: payload.monthlyOverrides && typeof payload.monthlyOverrides === 'object' ? payload.monthlyOverrides : {},
                isActive: candidate.isActive,
                notes: payload.notes || null
            };

            let record;
            let prev = null;
            if (itemId) {
                record = await BudgetIncomeItem.findOne({ where: { id: itemId, budgetId: budget.id, userId }, transaction: t });
                if (!record) throw createHttpError(404, 'Partida de ingreso no encontrada.');
                prev = record.toJSON();
                await record.update(data, { transaction: t });
            } else {
                record = await BudgetIncomeItem.create(data, { transaction: t });
            }

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'budget_income_item',
                entityId: record.id,
                action: itemId ? 'UPDATE_INCOME_ITEM' : 'CREATE_INCOME_ITEM',
                versionNumber: budget.activeVersionNumber,
                previousValue: prev,
                newValue: record.toJSON(),
                correlationId,
                transaction: t
            });

            await t.commit();
            return record;
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    static async deleteIncomeItem(userId, budgetId, itemId, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            const budget = await Budget.findOne({ where: { id: budgetId, userId }, transaction: t });
            if (!budget) throw createHttpError(404, 'Presupuesto no encontrado.');
            const fy = await this.assertFiscalYearWritable(budget.fiscalYearId, userId, t);

            const currentVer = await BudgetVersion.findOne({
                where: { budgetId: budget.id, versionNumber: budget.activeVersionNumber },
                transaction: t
            });
            if (currentVer && currentVer.status === 'frozen') {
                throw createHttpError(409, 'La versión vigente está congelada. Cree una revisión antes de eliminar partidas.');
            }

            const item = await BudgetIncomeItem.findOne({ where: { id: itemId, budgetId: budget.id, userId }, transaction: t });
            if (!item) throw createHttpError(404, 'Partida de ingreso no encontrada.');
            const prev = item.toJSON();
            await item.destroy({ transaction: t });

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'budget_income_item',
                entityId: itemId,
                action: 'DELETE_INCOME_ITEM',
                versionNumber: budget.activeVersionNumber,
                previousValue: prev,
                correlationId,
                transaction: t
            });
            await t.commit();
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    // --- EXPENSE ITEM CRUD ---

    static async upsertExpenseItem(userId, budgetId, payload, itemId = null, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            const budget = await Budget.findOne({ where: { id: budgetId, userId }, transaction: t });
            if (!budget) throw createHttpError(404, 'Presupuesto no encontrado.');
            const fy = await this.assertFiscalYearWritable(budget.fiscalYearId, userId, t);

            const currentVer = await BudgetVersion.findOne({
                where: { budgetId: budget.id, versionNumber: budget.activeVersionNumber },
                transaction: t
            });
            if (currentVer && currentVer.status === 'frozen') {
                throw createHttpError(409, 'La versión vigente está congelada (aprobada). Cree una nueva revisión para modificar gastos.');
            }

            const name = String(payload.name || '').trim();
            if (!name) throw createHttpError(400, 'El nombre de la partida de gasto es obligatorio.');
            const amountMinor = parseMinorInput(payload.amountMinor, payload.amount);
            if (amountMinor < 0n) throw createHttpError(400, 'El importe presupuestado no puede ser negativo.');

            if (payload.fundId) {
                const fund = await FinancialFund.findOne({ where: { id: payload.fundId, userId }, transaction: t });
                if (!fund) throw createHttpError(404, 'Fondo vinculado no encontrado o no pertenece al usuario.');
            }

            let monthlyAmountsMinorJson = [];
            if (Array.isArray(payload.monthlyAmounts) && payload.monthlyAmounts.length === 12) {
                monthlyAmountsMinorJson = payload.monthlyAmounts.map(v => toMinorUnitsBigInt(v).toString());
            } else if (Array.isArray(payload.monthlyAmountsMinor) && payload.monthlyAmountsMinor.length === 12) {
                monthlyAmountsMinorJson = payload.monthlyAmountsMinor.map(v => toBigIntSafe(v).toString());
            }

            const data = {
                userId,
                budgetId: budget.id,
                name: name.slice(0, 160),
                category: String(payload.category || 'General').slice(0, 80),
                subcategory: payload.subcategory ? String(payload.subcategory).slice(0, 80) : null,
                mcamBucket: payload.mcamBucket || 'operating',
                expenseNature: payload.expenseNature || 'operating',
                isSurvivalEssential: Boolean(payload.isSurvivalEssential),
                priority: Math.min(10, Math.max(1, Number(payload.priority || 5))),
                currency: (payload.currency || fy.currency || 'DOP').toUpperCase(),
                amountMinor: amountMinor.toString(),
                frequency: payload.frequency || 'Mensual',
                budgetingMethod: payload.budgetingMethod || 'fixed',
                inflationRatePct: Number(payload.inflationRatePct || 0),
                dueDay: payload.dueDay ? Math.min(31, Math.max(1, Number(payload.dueDay))) : null,
                parametricConfigJson: payload.parametricConfig && typeof payload.parametricConfig === 'object' ? payload.parametricConfig : {},
                monthlyAmountsMinorJson,
                fundId: payload.fundId || null,
                categoryId: payload.categoryId || null,
                assetReference: payload.assetReference || null,
                subscriptionReference: payload.subscriptionReference || null,
                status: payload.status || 'active',
                notes: payload.notes || null,
                evidenceSource: payload.evidenceSource || null
            };

            let record;
            let prev = null;
            if (itemId) {
                record = await BudgetExpenseItem.findOne({ where: { id: itemId, budgetId: budget.id, userId }, transaction: t });
                if (!record) throw createHttpError(404, 'Partida de gasto no encontrada.');
                prev = record.toJSON();
                await record.update(data, { transaction: t });
            } else {
                record = await BudgetExpenseItem.create(data, { transaction: t });
            }

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'budget_expense_item',
                entityId: record.id,
                action: itemId ? 'UPDATE_EXPENSE_ITEM' : 'CREATE_EXPENSE_ITEM',
                versionNumber: budget.activeVersionNumber,
                previousValue: prev,
                newValue: record.toJSON(),
                correlationId,
                transaction: t
            });

            await t.commit();
            return record;
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    static async deleteExpenseItem(userId, budgetId, itemId, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            const budget = await Budget.findOne({ where: { id: budgetId, userId }, transaction: t });
            if (!budget) throw createHttpError(404, 'Presupuesto no encontrado.');
            const fy = await this.assertFiscalYearWritable(budget.fiscalYearId, userId, t);

            const currentVer = await BudgetVersion.findOne({
                where: { budgetId: budget.id, versionNumber: budget.activeVersionNumber },
                transaction: t
            });
            if (currentVer && currentVer.status === 'frozen') {
                throw createHttpError(409, 'La versión vigente está congelada. Cree una revisión antes de eliminar gastos.');
            }

            const item = await BudgetExpenseItem.findOne({ where: { id: itemId, budgetId: budget.id, userId }, transaction: t });
            if (!item) throw createHttpError(404, 'Partida de gasto no encontrada.');
            const prev = item.toJSON();
            await item.destroy({ transaction: t });

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'budget_expense_item',
                entityId: itemId,
                action: 'DELETE_EXPENSE_ITEM',
                versionNumber: budget.activeVersionNumber,
                previousValue: prev,
                correlationId,
                transaction: t
            });
            await t.commit();
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    // =========================================================================
    // 4. SINKING FUNDS, RESERVES & CAPITAL ALLOCATION ENGINE
    // =========================================================================

    static async getEligibleLiquidCashMinor(userId, currency = 'DOP') {
        const balances = await LedgerReadService.getBalances({ userId, currency, isArchived: false });
        let liquidMinor = 0n;
        let investmentMinor = 0n;
        for (const acc of balances.accounts) {
            const bal = toBigIntSafe(acc.derivedBalanceMinor);
            if (LIQUID_ACCOUNT_TYPES.has(acc.type)) {
                liquidMinor += bal;
            } else if (acc.type === 'investment') {
                investmentMinor += bal;
            }
        }
        return { liquidMinor, investmentMinor, accounts: balances.accounts };
    }

    static async listFundsWithAudit(userId, fiscalYearId) {
        const fy = await FiscalYear.findOne({ where: { id: fiscalYearId, userId } });
        if (!fy) throw createHttpError(404, 'Ejercicio financiero no encontrado.');

        const funds = await FinancialFund.findAll({
            where: { userId, fiscalYearId: fy.id },
            include: [
                { model: FundMovement, as: 'movements', order: [['date', 'DESC']] },
                { model: Account, as: 'linkedAccount', attributes: ['id', 'name', 'type', 'currency', 'currentBalanceMinor'] },
                { model: SavingsGoal, as: 'linkedSavingsGoal', attributes: ['id', 'name', 'targetAmountMinor', 'currentAmountMinor'] }
            ],
            order: [['priority', 'ASC'], ['name', 'ASC']]
        });

        const { liquidMinor, investmentMinor } = await this.getEligibleLiquidCashMinor(userId, fy.currency);
        const backingAudit = auditFundsBacking({
            funds: funds.map(f => f.toJSON()),
            eligibleLiquidCashMinor: liquidMinor
        });

        const formattedFunds = funds.map(f => {
            const json = f.toJSON();
            const calc = computeFundBalanceMinor(json.openingBalanceMinor, json.movements || []);
            const targetBig = toBigIntSafe(json.targetAmountMinor);
            const curBig = calc.finalBalanceMinor;
            const progressPct = targetBig > 0n
                ? Math.min(100, Math.round((Number(curBig > 0n ? curBig : 0n) / Number(targetBig)) * 10000) / 100)
                : 0;

            return {
                ...json,
                openingBalance: fromMinorUnits(json.openingBalanceMinor),
                currentBalance: fromMinorUnits(curBig),
                currentBalanceMinor: curBig.toString(),
                plannedMonthlyContribution: fromMinorUnits(json.plannedMonthlyContributionMinor),
                targetAmount: fromMinorUnits(json.targetAmountMinor),
                contributionsTotal: fromMinorUnits(calc.contributionsMinor),
                withdrawalsTotal: fromMinorUnits(calc.withdrawalsMinor),
                progressPct,
                movements: (json.movements || []).map(m => ({
                    ...m,
                    amount: fromMinorUnits(m.amountMinor)
                }))
            };
        });

        return {
            fiscalYearId: fy.id,
            year: fy.year,
            currency: fy.currency,
            funds: formattedFunds,
            backingAudit,
            investmentAccountsMinor: investmentMinor.toString(),
            investmentAccounts: fromMinorUnits(investmentMinor)
        };
    }

    static async createFund(userId, fiscalYearId, payload, correlationId = null) {
        const fy = await this.assertFiscalYearWritable(fiscalYearId, userId);
        const t = await sequelize.transaction();
        try {
            if (payload.linkedAccountId) {
                const acc = await Account.findOne({ where: { id: payload.linkedAccountId, userId }, transaction: t });
                if (!acc) throw createHttpError(404, 'Cuenta financiera vinculada no encontrada.');
            }
            if (payload.linkedSavingsGoalId) {
                const goal = await SavingsGoal.findOne({ where: { id: payload.linkedSavingsGoalId, userId }, transaction: t });
                if (!goal) throw createHttpError(404, 'Meta de ahorro vinculada no encontrada.');
            }

            const openingMinor = parseMinorInput(payload.openingBalanceMinor, payload.openingBalance);
            const plannedMinor = parseMinorInput(payload.plannedMonthlyContributionMinor, payload.plannedMonthlyContribution);
            const targetMinor = parseMinorInput(payload.targetAmountMinor, payload.targetAmount);

            const fund = await FinancialFund.create({
                userId,
                fiscalYearId: fy.id,
                name: String(payload.name || '').trim().slice(0, 160),
                fundType: payload.fundType || 'sinking_fund',
                categoryCode: payload.categoryCode || null,
                purpose: payload.purpose || null,
                currency: (payload.currency || fy.currency || 'DOP').toUpperCase(),
                openingBalanceMinor: openingMinor.toString(),
                currentBalanceMinor: openingMinor.toString(),
                plannedMonthlyContributionMinor: plannedMinor.toString(),
                targetAmountMinor: targetMinor.toString(),
                targetDate: payload.targetDate || null,
                priority: Math.min(10, Math.max(1, Number(payload.priority || 5))),
                linkedAccountId: payload.linkedAccountId || null,
                linkedSavingsGoalId: payload.linkedSavingsGoalId || null,
                accumulationPolicy: payload.accumulationPolicy || 'monthly_fixed',
                rolloverPolicy: payload.rolloverPolicy || 'carry_full',
                rolloverCapMinor: payload.rolloverCapMinor ? toBigIntSafe(payload.rolloverCapMinor).toString() : null,
                notes: payload.notes || null
            }, { transaction: t });

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'financial_fund',
                entityId: fund.id,
                action: 'CREATE_FUND',
                newValue: fund.toJSON(),
                correlationId,
                transaction: t
            });
            await t.commit();
            return fund;
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    /**
     * Record a fund contribution, withdrawal, yield, fee, or fund-to-fund transfer.
     * ACCOUNTING INVARIANT:
     * - Contribution to a sinking fund is an INTERNAL ALLOCATION — never creates an expense in Ledger!
     * - Withdrawal deducts from the fund and can optionally reference a real Ledger transaction so it is never double-counted.
     */
    static async recordFundMovement(userId, fundId, payload, correlationId = null) {
        const t = await sequelize.transaction();
        try {
            const fund = await FinancialFund.findOne({
                where: { id: fundId, userId },
                transaction: t,
                lock: t.LOCK.UPDATE
            });
            if (!fund) throw createHttpError(404, 'Fondo no encontrado.');
            const fy = await this.assertFiscalYearWritable(fund.fiscalYearId, userId, t);

            const movementType = payload.movementType;
            const validTypes = ['contribution', 'withdrawal', 'transfer_in', 'transfer_out', 'yield', 'fee'];
            if (!validTypes.includes(movementType)) {
                throw createHttpError(400, `Tipo de movimiento inválido: ${movementType}`);
            }

            const amountMinor = parseMinorInput(payload.amountMinor, payload.amount);
            if (amountMinor <= 0n) {
                throw createHttpError(400, 'El importe del movimiento debe ser mayor que cero.');
            }

            if (movementType === 'transfer_out') {
                if (!payload.counterpartyFundId) {
                    throw createHttpError(400, 'Debe especificar el fondo destino (counterpartyFundId) para una transferencia entre fondos.');
                }
                if (payload.counterpartyFundId === fund.id) {
                    throw createHttpError(400, 'No se puede transferir un fondo hacia sí mismo.');
                }
            }

            // Enforce sufficient fund balance invariant on outflows (withdrawal, transfer_out, fee)
            if (movementType === 'withdrawal' || movementType === 'transfer_out' || movementType === 'fee') {
                const existingMovs = await FundMovement.findAll({ where: { fundId: fund.id }, transaction: t });
                const currentCalc = computeFundBalanceMinor(fund.openingBalanceMinor, existingMovs);
                if (amountMinor > currentCalc.finalBalanceMinor) {
                    throw createHttpError(
                        409,
                        `Fondos insuficientes en "${fund.name}": saldo disponible ${fromMinorUnits(currentCalc.finalBalanceMinor)}, solicitado ${fromMinorUnits(amountMinor)}.`
                    );
                }
            }

            if (payload.ledgerTransactionId) {
                const ltx = await LedgerTransaction.findOne({
                    where: { id: payload.ledgerTransactionId, userId },
                    transaction: t
                });
                if (!ltx) throw createHttpError(404, 'Transacción del Ledger no encontrada para este usuario.');
            }

            const date = payload.date || new Date().toISOString().slice(0, 10);

            const movement = await FundMovement.create({
                userId,
                fundId: fund.id,
                fiscalYearId: fy.id,
                movementType,
                amountMinor: amountMinor.toString(),
                date,
                ledgerTransactionId: payload.ledgerTransactionId || null,
                counterpartyFundId: payload.counterpartyFundId || null,
                isBacked: payload.isBacked !== false,
                notes: payload.notes || null
            }, { transaction: t });

            // If transfer_out to another fund, create symmetric transfer_in atomically
            if (movementType === 'transfer_out' && payload.counterpartyFundId) {
                const targetFund = await FinancialFund.findOne({
                    where: { id: payload.counterpartyFundId, userId },
                    transaction: t,
                    lock: t.LOCK.UPDATE
                });
                if (!targetFund) throw createHttpError(404, 'Fondo destino no encontrado.');
                await FundMovement.create({
                    userId,
                    fundId: targetFund.id,
                    fiscalYearId: targetFund.fiscalYearId,
                    movementType: 'transfer_in',
                    amountMinor: amountMinor.toString(),
                    date,
                    counterpartyFundId: fund.id,
                    isBacked: true,
                    notes: payload.notes || `Transferencia desde ${fund.name}`
                }, { transaction: t });

                const targetMovs = await FundMovement.findAll({ where: { fundId: targetFund.id }, transaction: t });
                const targetCalc = computeFundBalanceMinor(targetFund.openingBalanceMinor, targetMovs);
                await targetFund.update({ currentBalanceMinor: targetCalc.finalBalanceMinor.toString() }, { transaction: t });
            }

            // Recompute exact source fund balance from opening + all movements
            const allMovs = await FundMovement.findAll({ where: { fundId: fund.id }, transaction: t });
            const calc = computeFundBalanceMinor(fund.openingBalanceMinor, allMovs);
            const prevBal = fund.currentBalanceMinor;
            await fund.update({ currentBalanceMinor: calc.finalBalanceMinor.toString() }, { transaction: t });

            // Link ledger transaction as fund_funded_expense on withdrawal to prevent double-counting
            if (movementType === 'withdrawal' && payload.ledgerTransactionId) {
                const period = date.slice(0, 7);
                const [link, created] = await BudgetTransactionLink.findOrCreate({
                    where: { userId, fiscalYearId: fy.id, ledgerTransactionId: payload.ledgerTransactionId },
                    defaults: {
                        userId,
                        fiscalYearId: fy.id,
                        period,
                        ledgerTransactionId: payload.ledgerTransactionId,
                        fundId: fund.id,
                        classificationType: 'fund_funded_expense',
                        reviewStatus: 'confirmed',
                        notes: `Desembolso financiado desde fondo: ${fund.name}`
                    },
                    transaction: t
                });
                if (!created) {
                    await link.update({
                        fundId: fund.id,
                        classificationType: 'fund_funded_expense',
                        reviewStatus: 'confirmed'
                    }, { transaction: t });
                }
            }

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'fund_movement',
                entityId: movement.id,
                action: `FUND_${movementType.toUpperCase()}`,
                previousValue: { currentBalanceMinor: prevBal },
                newValue: { currentBalanceMinor: calc.finalBalanceMinor.toString(), amountMinor: amountMinor.toString() },
                reason: payload.notes || null,
                correlationId,
                transaction: t
            });

            await t.commit();

            // Compute post-movement backing status
            const { liquidMinor } = await this.getEligibleLiquidCashMinor(userId, fy.currency);
            const allFyFunds = await FinancialFund.findAll({ where: { userId, fiscalYearId: fy.id, isActive: true } });
            const backingAudit = auditFundsBacking({
                funds: allFyFunds.map(f => f.toJSON()),
                eligibleLiquidCashMinor: liquidMinor
            });

            return {
                movement: { ...movement.toJSON(), amount: fromMinorUnits(amountMinor) },
                fundBalanceMinor: calc.finalBalanceMinor.toString(),
                fundBalance: fromMinorUnits(calc.finalBalanceMinor),
                backingAudit
            };
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    static async upsertAllocationRule(userId, fiscalYearId, payload, ruleId = null, correlationId = null) {
        const fy = await this.assertFiscalYearWritable(fiscalYearId, userId);
        const t = await sequelize.transaction();
        try {
            if (payload.targetFundId) {
                const f = await FinancialFund.findOne({ where: { id: payload.targetFundId, userId }, transaction: t });
                if (!f) throw createHttpError(404, 'Fondo destino no encontrado.');
            }
            const data = {
                userId,
                fiscalYearId: fy.id,
                name: String(payload.name || '').trim().slice(0, 160),
                priority: Math.min(100, Math.max(1, Number(payload.priority || 1))),
                triggerIncomeType: payload.triggerIncomeType || 'all',
                ruleType: payload.ruleType || 'percentage',
                targetFundId: payload.targetFundId || null,
                targetBucket: payload.targetBucket || 'reserve',
                percentageBps: Math.min(10000, Math.max(0, Math.round(Number(payload.percentage ?? (payload.percentageBps ? payload.percentageBps / 100 : 0)) * 100))),
                fixedAmountMinor: parseMinorInput(payload.fixedAmountMinor, payload.fixedAmount).toString(),
                conditionJson: payload.condition || {},
                isActive: payload.isActive !== false,
                notes: payload.notes || null
            };
            if (!data.name) throw createHttpError(400, 'El nombre de la regla de asignación es obligatorio.');

            let rule;
            if (ruleId) {
                rule = await AllocationRule.findOne({ where: { id: ruleId, userId, fiscalYearId: fy.id }, transaction: t });
                if (!rule) throw createHttpError(404, 'Regla de asignación no encontrada.');
                await rule.update(data, { transaction: t });
            } else {
                rule = await AllocationRule.create(data, { transaction: t });
            }

            await this.recordAudit({
                userId,
                fiscalYearId: fy.id,
                entityType: 'allocation_rule',
                entityId: rule.id,
                action: ruleId ? 'UPDATE_ALLOCATION_RULE' : 'CREATE_ALLOCATION_RULE',
                newValue: rule.toJSON(),
                correlationId,
                transaction: t
            });
            await t.commit();
            return rule;
        } catch (err) {
            await t.rollback();
            throw err;
        }
    }

    static async deleteAllocationRule(userId, fiscalYearId, ruleId) {
        await this.assertFiscalYearWritable(fiscalYearId, userId);
        const deleted = await AllocationRule.destroy({ where: { id: ruleId, fiscalYearId, userId } });
        if (!deleted) throw createHttpError(404, 'Regla de asignación no encontrada.');
    }

    // =========================================================================
    // 5. LEDGER INTEGRATION, BUDGET VS. ACTUAL VS. FORECAST & CONTROL
    // =========================================================================

    static async getExecutionAndForecast(userId, fiscalYearId, { budgetId = null, period = null, incomeTier = 'conservative' } = {}) {
        const fy = await FiscalYear.findOne({ where: { id: fiscalYearId, userId } });
        if (!fy) throw createHttpError(404, 'Ejercicio financiero no encontrado.');

        const budget = budgetId
            ? await Budget.findOne({ where: { id: budgetId, fiscalYearId: fy.id, userId } })
            : await Budget.findOne({
                where: { fiscalYearId: fy.id, userId },
                order: [['is_official', 'DESC'], ['created_at', 'ASC']]
            });

        const [incomes, expenses, links, fundsData, market] = await Promise.all([
            budget ? BudgetIncomeItem.findAll({ where: { userId, budgetId: budget.id } }) : [],
            budget ? BudgetExpenseItem.findAll({ where: { userId, budgetId: budget.id } }) : [],
            BudgetTransactionLink.findAll({ where: { userId, fiscalYearId: fy.id } }),
            this.listFundsWithAudit(userId, fy.id),
            this.getCurrentMarketContext()
        ]);

        const mcam = computeMcamSummary({
            incomeItems: incomes.map(i => i.toJSON()),
            expenseItems: expenses.map(e => e.toJSON()),
            targetYear: fy.year,
            incomeTier,
            functionalCurrency: fy.currency,
            fxRates: market.fxRates,
            fuelPrices: market.fuelPrices
        });

        // Query real Ledger transactions strictly within [fy.startDate, fy.endDate] (no year leakage!)
        const ledgerTxs = await LedgerTransaction.findAll({
            where: {
                userId,
                date: { [Op.gte]: fy.startDate, [Op.lte]: fy.endDate }
            },
            include: [{
                model: TransactionLine,
                as: 'lines',
                include: [
                    { model: Account, as: 'account', attributes: ['id', 'name', 'type', 'currency', 'userId'], required: false },
                    { model: Category, as: 'category', attributes: ['id', 'name', 'group', 'type'], required: false }
                ]
            }],
            order: [['date', 'DESC']]
        });

        const linkByTxId = new Map(links.map(l => [l.ledgerTransactionId, l.toJSON()]));
        const expenseById = new Map(expenses.map(e => [e.id, e.toJSON()]));
        const expenseByCategoryLower = new Map();
        for (const exp of expenses) {
            const k = (exp.category || '').toLowerCase();
            if (k && !expenseByCategoryLower.has(k)) expenseByCategoryLower.set(k, exp.id);
        }

        const monthlyActualIncome = Array(12).fill(0n);
        const monthlyActualOperatingExpense = Array(12).fill(0n);
        const monthlyActualFundFunded = Array(12).fill(0n);
        const monthlyActualInvested = Array(12).fill(0n);

        const actualByExpenseItemId = new Map();
        const txDetailsByExpenseItemId = new Map();
        const unclassifiedTransactions = [];
        const suspiciousDuplicates = [];
        const duplicateFingerprintMap = new Map();

        let totalRealExternalIncomeMinor = 0n;
        let totalRealConsumptionExpenseMinor = 0n;
        let totalInternalTransfersMinor = 0n;
        let totalFundFundedMinor = 0n;

        for (const tx of ledgerTxs) {
            const allLines = tx.lines || [];
            const ownAccountLines = allLines.filter(l => l.accountId && (!l.account || l.account.userId === userId));
            const nonAccountLines = allLines.filter(l => !l.accountId);
            const catLine = allLines.find(l => l.categoryId);
            const txPeriod = tx.date.slice(0, 7);
            const monthIdx = Math.min(11, Math.max(0, Number(tx.date.slice(5, 7)) - 1));

            // Detect true internal transfer between user's own accounts
            let isInternalTransfer = tx.type === 'transfer';
            if (!isInternalTransfer && nonAccountLines.length === 0 && ownAccountLines.length >= 2) {
                const netSum = ownAccountLines.reduce((s, l) => s + toBigIntSafe(l.amountMinor), 0n);
                if (netSum === 0n) isInternalTransfer = true;
            }

            // Net account movement in functional currency
            let txAbsMinor = 0n;
            for (const l of ownAccountLines) {
                const amt = toBigIntSafe(l.amountMinor);
                txAbsMinor += amt < 0n ? -amt : amt;
            }
            if (isInternalTransfer && ownAccountLines.length >= 2) {
                txAbsMinor = txAbsMinor / 2n;
            }

            const existingLink = linkByTxId.get(tx.id);
            const classificationType = existingLink?.classificationType
                || (isInternalTransfer ? 'internal_transfer' : 'unclassified');

            // Duplicate detection heuristic (flag ONLY — never auto-delete!)
            const fingerprint = `${tx.date}|${tx.type}|${txAbsMinor.toString()}|${(tx.payeeName || '').trim().toLowerCase()}`;
            if (duplicateFingerprintMap.has(fingerprint)) {
                suspiciousDuplicates.push({
                    transactionId: tx.id,
                    duplicateOfTransactionId: duplicateFingerprintMap.get(fingerprint),
                    date: tx.date,
                    payeeName: tx.payeeName,
                    amountMinor: txAbsMinor.toString(),
                    amount: fromMinorUnits(txAbsMinor),
                    type: tx.type,
                    reason: 'Misma fecha, importe y contraparte detectados (marcado para revisión).'
                });
            } else {
                duplicateFingerprintMap.set(fingerprint, tx.id);
            }

            if (period && txPeriod !== period) {
                // Still include in annual monthly arrays below, skip period-only drilldown
            }

            if (isInternalTransfer || ['internal_transfer', 'reimbursement', 'loan', 'loan_recovery', 'voided', 'reconciliation_adjustment'].includes(classificationType)) {
                if (isInternalTransfer || classificationType === 'internal_transfer') {
                    totalInternalTransfersMinor += txAbsMinor;
                }
                continue;
            }

            if (tx.type === 'income') {
                monthlyActualIncome[monthIdx] += txAbsMinor;
                totalRealExternalIncomeMinor += txAbsMinor;
            } else if (tx.type === 'investment') {
                monthlyActualInvested[monthIdx] += txAbsMinor;
            } else {
                // Expense — distinguish fund-funded expense vs operating budget consumption
                if (classificationType === 'fund_funded_expense') {
                    monthlyActualFundFunded[monthIdx] += txAbsMinor;
                    totalFundFundedMinor += txAbsMinor;
                } else {
                    monthlyActualOperatingExpense[monthIdx] += txAbsMinor;
                    totalRealConsumptionExpenseMinor += txAbsMinor;
                }

                // Resolve matched budget expense item (explicit link or category fallback)
                const matchedItemId = existingLink?.budgetExpenseItemId
                    || (catLine?.category?.name ? expenseByCategoryLower.get(catLine.category.name.toLowerCase()) : null);

                if (matchedItemId && expenseById.has(matchedItemId)) {
                    actualByExpenseItemId.set(matchedItemId, (actualByExpenseItemId.get(matchedItemId) || 0n) + txAbsMinor);
                    const arr = txDetailsByExpenseItemId.get(matchedItemId) || [];
                    arr.push({
                        transactionId: tx.id,
                        date: tx.date,
                        payeeName: tx.payeeName || tx.memo || 'Movimiento',
                        category: catLine?.category?.name || null,
                        amountMinor: txAbsMinor.toString(),
                        amount: fromMinorUnits(txAbsMinor),
                        classificationType,
                        linkedExplicitly: Boolean(existingLink)
                    });
                    txDetailsByExpenseItemId.set(matchedItemId, arr);
                } else if (!existingLink) {
                    unclassifiedTransactions.push({
                        transactionId: tx.id,
                        date: tx.date,
                        period: txPeriod,
                        payeeName: tx.payeeName || tx.memo || 'Sin descripción',
                        category: catLine?.category?.name || 'Sin categoría',
                        type: tx.type,
                        amountMinor: txAbsMinor.toString(),
                        amount: fromMinorUnits(txAbsMinor)
                    });
                }
            }
        }

        // Determine closed months count for Forecast
        const now = new Date();
        const currentYear = now.getFullYear();
        let closedMonthsCount = 0;
        if (fy.year < currentYear) closedMonthsCount = 12;
        else if (fy.year === currentYear) closedMonthsCount = now.getMonth(); // months fully elapsed
        else closedMonthsCount = 0;

        // If user already has actuals in months beyond current clock (e.g., testing/early closing), detect highest month with actuals
        let lastMonthWithActuals = 0;
        for (let i = 0; i < 12; i++) {
            if (monthlyActualIncome[i] > 0n || monthlyActualOperatingExpense[i] > 0n) {
                lastMonthWithActuals = i + 1;
            }
        }
        const effectiveClosedMonths = Math.max(closedMonthsCount, lastMonthWithActuals);

        const monthlyBudgetIncome = mcam.monthlyTimeline.map(m => toBigIntSafe(m.incomeMinor));
        const monthlyBudgetOperating = mcam.monthlyTimeline.map(m => toBigIntSafe(m.operatingMinor));

        const incomeForecast = computeAnnualForecast({
            monthlyBudgetMinor: monthlyBudgetIncome,
            monthlyActualMinor: monthlyActualIncome,
            closedMonthsCount: effectiveClosedMonths,
            runRateWeight: 0.4
        });
        const expenseForecast = computeAnnualForecast({
            monthlyBudgetMinor: monthlyBudgetOperating,
            monthlyActualMinor: monthlyActualOperatingExpense,
            closedMonthsCount: effectiveClosedMonths,
            runRateWeight: 0.5
        });

        const projectedClosingFreeCapitalMinor = toBigIntSafe(incomeForecast.forecastAnnualMinor)
            - toBigIntSafe(expenseForecast.forecastAnnualMinor)
            - toBigIntSafe(mcam.annual.fundContributionsMinor)
            - toBigIntSafe(mcam.annual.operatingMarginMinor);

        // Per-item Budget vs Actual with drill-down transactions
        const itemComparison = mcam.expenseBreakdowns.map(eb => {
            const actualMinor = actualByExpenseItemId.get(eb.id) || 0n;
            const variance = computeVarianceMetrics({
                budgetedMinor: toBigIntSafe(eb.annualMinor),
                actualMinor,
                kind: 'expense'
            });
            return {
                ...eb,
                ...variance,
                transactions: txDetailsByExpenseItemId.get(eb.id) || []
            };
        });

        // Monthly Budget vs Actual timeline
        const monthlyComparison = mcam.monthlyTimeline.map((m, idx) => {
            const incVar = computeVarianceMetrics({
                budgetedMinor: toBigIntSafe(m.incomeMinor),
                actualMinor: monthlyActualIncome[idx],
                kind: 'income'
            });
            const expVar = computeVarianceMetrics({
                budgetedMinor: toBigIntSafe(m.operatingMinor),
                actualMinor: monthlyActualOperatingExpense[idx],
                kind: 'expense'
            });
            return {
                month: m.month,
                period: m.period,
                budgetIncome: m.income,
                actualIncome: fromMinorUnits(monthlyActualIncome[idx]),
                budgetOperating: m.operating,
                actualOperating: fromMinorUnits(monthlyActualOperatingExpense[idx]),
                fundFundedActual: fromMinorUnits(monthlyActualFundFunded[idx]),
                budgetCommitments: m.commitments,
                budgetFreeCapital: m.freeCapital,
                actualEconomicSavings: fromMinorUnits(monthlyActualIncome[idx] - monthlyActualOperatingExpense[idx]),
                incomeVariance: incVar,
                expenseVariance: expVar
            };
        });

        // Real Economic Savings = External Real Income - Consumption Real Expenses
        const realEconomicSavingsMinor = totalRealExternalIncomeMinor - totalRealConsumptionExpenseMinor;

        // Liquidity & Resilience Engine
        const emergencyReserveFund = fundsData.funds.find(f => f.fundType === 'emergency_reserve');
        const emergencyReserveMinor = emergencyReserveFund ? toBigIntSafe(emergencyReserveFund.currentBalanceMinor) : 0n;
        const liquidityResilience = computeLiquidityResilience({
            totalLiquidMinor: toBigIntSafe(fundsData.backingAudit.eligibleLiquidCashMinor),
            emergencyReserveMinor,
            emergencyReserveTargetMinor: toBigIntSafe(fy.emergencyReserveTargetMinor),
            committedFundsMinor: toBigIntSafe(fundsData.backingAudit.totalSinkingFundsMinor),
            lowLiquidityAssetsMinor: toBigIntSafe(fundsData.investmentAccountsMinor),
            monthlyEssentialExpenseMinor: toBigIntSafe(mcam.monthlyAvg.operatingExpensesMinor),
            monthlySurvivalExpenseMinor: toBigIntSafe(mcam.annual.survivalExpenseMinor) / 12n,
            survivalMode: fy.survivalModeEnabled
        });

        return {
            fiscalYear: {
                ...fy.toJSON(),
                openingBalance: fromMinorUnits(fy.openingBalanceMinor),
                emergencyReserveTarget: fromMinorUnits(fy.emergencyReserveTargetMinor)
            },
            budget: budget ? budget.toJSON() : null,
            mcam,
            execution: {
                totalIncomeVariance: computeVarianceMetrics({
                    budgetedMinor: toBigIntSafe(mcam.annual.budgetedIncomeMinor),
                    actualMinor: totalRealExternalIncomeMinor,
                    kind: 'income'
                }),
                totalOperatingVariance: computeVarianceMetrics({
                    budgetedMinor: toBigIntSafe(mcam.annual.operatingExpensesMinor),
                    actualMinor: totalRealConsumptionExpenseMinor,
                    kind: 'expense'
                }),
                realEconomicSavingsMinor: realEconomicSavingsMinor.toString(),
                realEconomicSavings: fromMinorUnits(realEconomicSavingsMinor),
                totalInternalTransfersMinor: totalInternalTransfersMinor.toString(),
                totalInternalTransfers: fromMinorUnits(totalInternalTransfersMinor),
                totalFundFundedMinor: totalFundFundedMinor.toString(),
                totalFundFunded: fromMinorUnits(totalFundFundedMinor),
                monthlyComparison,
                itemComparison,
                unclassifiedTransactions,
                suspiciousDuplicates,
                ledgerTransactionsCount: ledgerTxs.length
            },
            forecast: {
                income: incomeForecast,
                operatingExpense: expenseForecast,
                projectedClosingFreeCapitalMinor: projectedClosingFreeCapitalMinor.toString(),
                projectedClosingFreeCapital: fromMinorUnits(projectedClosingFreeCapitalMinor),
                isProjectedDeficit: projectedClosingFreeCapitalMinor < 0n
            },
            fundsSummary: fundsData.backingAudit,
            liquidityResilience,
            marketContext: market
        };
    }

    static async linkLedgerTransaction(userId, fiscalYearId, payload, correlationId = null) {
        const fy = await this.assertFiscalYearWritable(fiscalYearId, userId);
        const ltx = await LedgerTransaction.findOne({ where: { id: payload.ledgerTransactionId, userId } });
        if (!ltx) throw createHttpError(404, 'Transacción real del Ledger no encontrada.');

        const period = payload.period || ltx.date.slice(0, 7);
        const [link, created] = await BudgetTransactionLink.findOrCreate({
            where: { userId, fiscalYearId: fy.id, ledgerTransactionId: ltx.id },
            defaults: {
                userId,
                fiscalYearId: fy.id,
                period,
                ledgerTransactionId: ltx.id,
                budgetExpenseItemId: payload.budgetExpenseItemId || null,
                budgetIncomeItemId: payload.budgetIncomeItemId || null,
                fundId: payload.fundId || null,
                classificationType: payload.classificationType || 'budgeted',
                reviewStatus: payload.reviewStatus || 'confirmed',
                notes: payload.notes || null
            }
        });

        if (!created) {
            await link.update({
                period,
                budgetExpenseItemId: payload.budgetExpenseItemId ?? link.budgetExpenseItemId,
                budgetIncomeItemId: payload.budgetIncomeItemId ?? link.budgetIncomeItemId,
                fundId: payload.fundId ?? link.fundId,
                classificationType: payload.classificationType || link.classificationType,
                reviewStatus: payload.reviewStatus || 'confirmed',
                notes: payload.notes ?? link.notes
            });
        }

        await this.recordAudit({
            userId,
            fiscalYearId: fy.id,
            entityType: 'budget_transaction_link',
            entityId: link.id,
            action: created ? 'LINK_LEDGER_TRANSACTION' : 'UPDATE_TRANSACTION_LINK',
            newValue: link.toJSON(),
            correlationId
        });
        return link;
    }

    // =========================================================================
    // 6. ALERTS ENGINE (GROUPED & DEDUPLICATED)
    // =========================================================================

    static async evaluateAndSyncAlerts(userId, fiscalYearId, { budgetId = null } = {}) {
        const summary = await this.getExecutionAndForecast(userId, fiscalYearId, { budgetId });
        const [threshold] = await BudgetAlertThreshold.findOrCreate({
            where: { userId, fiscalYearId },
            defaults: { userId, fiscalYearId }
        });

        const candidates = [];
        const warnPct = Number(threshold.budgetWarningPct || 80);
        const critPct = Number(threshold.budgetCriticalPct || 100);

        // 1. Unbacked Sinking Funds (CRITICAL)
        if (summary.fundsSummary.hasUnbackedFunds) {
            candidates.push({
                alertKey: 'unbacked_funds',
                severity: 'critical',
                category: 'funds',
                title: 'Fondos sin respaldo suficiente en efectivo líquido',
                message: `Las asignaciones a fondos (${summary.fundsSummary.totalAllocatedFunds}) superan la liquidez elegible (${summary.fundsSummary.eligibleLiquidCash}) por RD$${summary.fundsSummary.unbackedGap}.`,
                metricJson: summary.fundsSummary
            });
        }

        // 2. Budget Deficit Projected (CRITICAL)
        if (summary.mcam.ratios.isDeficit) {
            candidates.push({
                alertKey: 'budget_mcam_deficit',
                severity: 'critical',
                category: 'mcam',
                title: 'Déficit presupuestario proyectado',
                message: `El capital libre proyectado anual es negativo (${summary.mcam.annual.projectedFreeCapital}). Revise compromisos o ingresos antes de aprobar.`,
                metricJson: { projectedFreeCapital: summary.mcam.annual.projectedFreeCapital }
            });
        }

        // 3. Forecast Deficit (WARNING)
        if (summary.forecast.isProjectedDeficit) {
            candidates.push({
                alertKey: 'forecast_closing_deficit',
                severity: 'warning',
                category: 'forecast',
                title: 'Forecast de cierre anual deficitario',
                message: `La proyección de cierre estima un capital libre de ${summary.forecast.projectedClosingFreeCapital}.`,
                metricJson: { projectedClosingFreeCapital: summary.forecast.projectedClosingFreeCapital }
            });
        }

        // 4. Emergency Reserve below target (PREVENTIVE)
        if (toBigIntSafe(summary.liquidityResilience.reserveGapMinor) > 0n) {
            candidates.push({
                alertKey: 'emergency_reserve_gap',
                severity: 'preventive',
                category: 'resilience',
                title: 'Reserva de emergencia por debajo de la meta',
                message: `Progreso actual: ${summary.liquidityResilience.reserveProgressPct}%. Brecha pendiente: RD$${summary.liquidityResilience.reserveGap}.`,
                metricJson: {
                    progressPct: summary.liquidityResilience.reserveProgressPct,
                    gap: summary.liquidityResilience.reserveGap
                }
            });
        }

        // 5. Category / Item execution thresholds (80% warning / 100% critical)
        for (const item of summary.execution.itemComparison) {
            if (item.executionPct === null) continue;
            if (item.executionPct >= critPct) {
                candidates.push({
                    alertKey: `expense_exceeded_${item.id}`,
                    severity: 'critical',
                    category: 'execution',
                    title: `Presupuesto superado: ${item.name}`,
                    message: `Ejecución al ${item.executionPct}% (${item.actual} de ${item.budgeted}).`,
                    metricJson: { itemId: item.id, executionPct: item.executionPct }
                });
            } else if (item.executionPct >= warnPct) {
                candidates.push({
                    alertKey: `expense_threshold_${item.id}`,
                    severity: 'warning',
                    category: 'execution',
                    title: `Consumo elevado (${item.executionPct}%): ${item.name}`,
                    message: `Superó el umbral preventivo del ${warnPct}% en la partida ${item.name}.`,
                    metricJson: { itemId: item.id, executionPct: item.executionPct }
                });
            }
        }

        // 6. Unclassified Ledger transactions
        if (summary.execution.unclassifiedTransactions.length > 0) {
            candidates.push({
                alertKey: 'unclassified_transactions',
                severity: 'info',
                category: 'reconciliation',
                title: `${summary.execution.unclassifiedTransactions.length} movimiento(s) sin clasificación presupuestaria`,
                message: 'Vincule las transacciones reales del Ledger a sus partidas o márquelas como transferencias/reembolsos.',
                metricJson: { count: summary.execution.unclassifiedTransactions.length }
            });
        }

        // 7. Suspicious duplicate transactions
        if (summary.execution.suspiciousDuplicates.length > 0) {
            candidates.push({
                alertKey: 'suspicious_duplicates',
                severity: 'warning',
                category: 'reconciliation',
                title: `${summary.execution.suspiciousDuplicates.length} posible(s) transacción(es) duplicada(s)`,
                message: 'Movimientos con igual fecha, importe y contraparte marcados para revisión manual.',
                metricJson: { count: summary.execution.suspiciousDuplicates.length }
            });
        }

        // 8. Provisional Opening Balance reminder
        if (summary.fiscalYear.openingBalanceProvisional) {
            candidates.push({
                alertKey: 'provisional_opening_balance',
                severity: 'info',
                category: 'reconciliation',
                title: `Saldo de apertura FY ${summary.fiscalYear.year} provisional`,
                message: 'Pendiente de conciliación definitiva del cierre del ejercicio anterior.',
                metricJson: { year: summary.fiscalYear.year }
            });
        }

        // Upsert deduplicated alerts & resolve cleared ones
        const activeKeys = new Set(candidates.map(c => c.alertKey));
        for (const c of candidates) {
            const existing = await BudgetAlert.findOne({
                where: { userId, fiscalYearId, alertKey: c.alertKey }
            });
            if (existing) {
                await existing.update({
                    severity: c.severity,
                    title: c.title,
                    message: c.message,
                    metricJson: c.metricJson,
                    status: existing.status === 'acknowledged' ? 'acknowledged' : 'active',
                    occurrenceCount: existing.occurrenceCount + 1,
                    lastTriggeredAt: new Date()
                });
            } else {
                await BudgetAlert.create({
                    userId,
                    fiscalYearId,
                    ...c,
                    status: 'active',
                    occurrenceCount: 1,
                    lastTriggeredAt: new Date()
                });
            }
        }

        // Auto-resolve alerts whose condition no longer holds
        const allAlerts = await BudgetAlert.findAll({ where: { userId, fiscalYearId } });
        for (const alert of allAlerts) {
            if (!activeKeys.has(alert.alertKey) && alert.status !== 'resolved') {
                await alert.update({ status: 'resolved' });
            }
        }

        return BudgetAlert.findAll({
            where: { userId, fiscalYearId },
            order: [['status', 'ASC'], ['last_triggered_at', 'DESC']]
        });
    }

    // =========================================================================
    // 7. INTER-ANNUAL COMPARISON & STRESS TESTING
    // =========================================================================

    static async compareFiscalYears(userId, yearAId, yearBId) {
        const [a, b] = await Promise.all([
            this.getExecutionAndForecast(userId, yearAId),
            this.getExecutionAndForecast(userId, yearBId)
        ]);
        return {
            yearA: {
                id: a.fiscalYear.id,
                year: a.fiscalYear.year,
                status: a.fiscalYear.status,
                mcamAnnual: a.mcam.annual,
                execution: {
                    incomeActual: a.execution.totalIncomeVariance.actual,
                    operatingActual: a.execution.totalOperatingVariance.actual,
                    realEconomicSavings: a.execution.realEconomicSavings
                }
            },
            yearB: {
                id: b.fiscalYear.id,
                year: b.fiscalYear.year,
                status: b.fiscalYear.status,
                mcamAnnual: b.mcam.annual,
                execution: {
                    incomeActual: b.execution.totalIncomeVariance.actual,
                    operatingActual: b.execution.totalOperatingVariance.actual,
                    realEconomicSavings: b.execution.realEconomicSavings
                }
            },
            deltas: {
                budgetedIncomeDelta: fromMinorUnits(toBigIntSafe(b.mcam.annual.budgetedIncomeMinor) - toBigIntSafe(a.mcam.annual.budgetedIncomeMinor)),
                operatingDelta: fromMinorUnits(toBigIntSafe(b.mcam.annual.operatingExpensesMinor) - toBigIntSafe(a.mcam.annual.operatingExpensesMinor)),
                fundContributionsDelta: fromMinorUnits(toBigIntSafe(b.mcam.annual.fundContributionsMinor) - toBigIntSafe(a.mcam.annual.fundContributionsMinor)),
                freeCapitalDelta: fromMinorUnits(toBigIntSafe(b.mcam.annual.projectedFreeCapitalMinor) - toBigIntSafe(a.mcam.annual.projectedFreeCapitalMinor))
            }
        };
    }

    static async runAndSaveScenario(userId, fiscalYearId, payload, correlationId = null) {
        const summary = await this.getExecutionAndForecast(userId, fiscalYearId, { budgetId: payload.baseBudgetId });
        const results = runDeterministicStressTest({
            baseMcam: summary.mcam,
            liquidAssetsMinor: toBigIntSafe(summary.liquidityResilience.totalLiquidMinor),
            emergencyReserveMinor: toBigIntSafe(summary.liquidityResilience.emergencyReserveMinor),
            emergencyReserveTargetMinor: toBigIntSafe(summary.liquidityResilience.emergencyReserveTargetMinor),
            assumptions: payload.assumptions || {}
        });

        if (payload.save === false) {
            return { results, saved: false };
        }

        const scenario = await BudgetScenario.create({
            userId,
            fiscalYearId,
            baseBudgetId: summary.budget?.id || null,
            name: String(payload.name || `Escenario ${payload.scenarioType || 'personalizado'}`).slice(0, 160),
            scenarioType: payload.scenarioType || 'custom',
            assumptionsJson: payload.assumptions || {},
            resultsJson: results,
            notes: payload.notes || null
        });

        await this.recordAudit({
            userId,
            fiscalYearId,
            entityType: 'budget_scenario',
            entityId: scenario.id,
            action: 'CREATE_SCENARIO',
            newValue: { name: scenario.name, scenarioType: scenario.scenarioType },
            correlationId
        });

        return { scenario, results, saved: true };
    }

    // =========================================================================
    // 8. OPTIONAL PROVIDENCE ECOSYSTEM SOFT-CONNECTORS (VAUL & GARAGE)
    // =========================================================================

    static async getEcosystemIntegrationStatus() {
        const checkOptional = async (name, urlEnv) => {
            const url = process.env[urlEnv];
            if (!url) {
                return { name, configured: false, status: 'OPTIONAL_UNCONFIGURED', mode: 'manual_fallback' };
            }
            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 1500);
                const res = await fetch(`${url.replace(/\/$/, '')}/health`, { signal: controller.signal });
                clearTimeout(timer);
                return { name, configured: true, status: res.ok ? 'ONLINE' : 'DEGRADED', mode: res.ok ? 'live' : 'manual_fallback' };
            } catch {
                return { name, configured: true, status: 'OFFLINE', mode: 'manual_fallback' };
            }
        };

        const [vaul, garage] = await Promise.all([
            checkOptional('VAUL (Activos)', 'VAUL_API_URL'),
            checkOptional('Providence Garage (Vehicular)', 'GARAGE_API_URL')
        ]);

        return { vaul, garage };
    }
}

export default StrategicBudgetService;
