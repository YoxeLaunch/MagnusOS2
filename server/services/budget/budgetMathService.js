/**
 * ============================================================================
 * MAGNUS CAPITAL // STRATEGIC BUDGET & MCAM MATHEMATICAL ENGINE
 * ============================================================================
 * Pure, deterministic, BIGINT minor-unit financial formulas shared across
 * backend services, API responses, and automated tests.
 *
 * Conventions:
 * - All monetary values are integer BigInt minor units (centavos: 1.00 = 100n).
 * - Never clamp negative free capital / deficits to zero.
 * - Non-economic inflows (loan_recovery, reimbursement, internal_transfer,
 *   reconciliation_adjustment) are NEVER counted as economic income.
 * - Sinking fund contributions are capital allocations, NOT consumption expenses.
 * ============================================================================
 */

import { toMinorUnitsBigInt, fromMinorUnits, minorToDecimalString } from '../../models/account.js';
import { round } from '../mece/meceMathUtils.js';

export const NON_ECONOMIC_INCOME_CLASSES = new Set([
    'loan_recovery',
    'reimbursement',
    'internal_transfer',
    'reconciliation_adjustment'
]);

export const COVERAGE_TIERS_MONTHS = [1, 3, 6, 9, 12];

export const KM_PER_MILE = 1.609344;

export const toBigIntSafe = (val) => {
    if (val === null || val === undefined || val === '') return 0n;
    if (typeof val === 'bigint') return val;
    if (typeof val === 'number') {
        if (!Number.isFinite(val)) return 0n;
        return BigInt(Math.trunc(val));
    }
    const str = String(val).trim();
    if (!/^[+-]?\d+$/.test(str)) return 0n;
    return BigInt(str);
};

/**
 * Exact half-up integer scaling: round(minor * numerator / denominator)
 */
export const scaleMinorHalfUp = (minorBigInt, numeratorBigInt, denominatorBigInt) => {
    if (denominatorBigInt === 0n) return 0n;
    const negative = (minorBigInt < 0n) !== (numeratorBigInt < 0n) !== (denominatorBigInt < 0n);
    const a = minorBigInt < 0n ? -minorBigInt : minorBigInt;
    const b = numeratorBigInt < 0n ? -numeratorBigInt : numeratorBigInt;
    const d = denominatorBigInt < 0n ? -denominatorBigInt : denominatorBigInt;
    const prod = a * b;
    const quotient = (prod + d / 2n) / d;
    return negative ? -quotient : quotient;
};

/**
 * Convert an amount in minor units from `currency` to `functionalCurrency`
 * using 6-decimal scaled integer FX rates (no floating-point drift).
 */
export const convertMinorCurrency = (amountMinor, currency = 'DOP', functionalCurrency = 'DOP', fxRates = { USD: 60.0, EUR: 65.0 }) => {
    const minor = toBigIntSafe(amountMinor);
    const src = (currency || 'DOP').toUpperCase();
    const dst = (functionalCurrency || 'DOP').toUpperCase();
    if (src === dst || minor === 0n) return minor;

    const SCALE = 1_000_000n;
    const rateToDop = (code) => {
        if (code === 'DOP') return SCALE;
        const r = Number(fxRates?.[code] ?? fxRates?.[code.toLowerCase()]);
        if (!Number.isFinite(r) || r <= 0) return null;
        return BigInt(Math.round(r * 1_000_000));
    };

    const srcRate = rateToDop(src);
    const dstRate = rateToDop(dst);
    if (!srcRate || !dstRate) return minor;

    return scaleMinorHalfUp(minor, srcRate, dstRate);
};

/**
 * Safe percentage from two BigInt minor values (2 decimals), returns null on zero denominator.
 */
export const pctFromMinor = (numeratorMinor, denominatorMinor, decimals = 2) => {
    const num = toBigIntSafe(numeratorMinor);
    const den = toBigIntSafe(denominatorMinor);
    if (den === 0n) return null;
    const factor = BigInt(10 ** (decimals + 2));
    const scaled = scaleMinorHalfUp(num, factor, den);
    return Number(scaled) / (10 ** decimals);
};

/**
 * Parse ISO YYYY-MM-DD safely without timezone drift.
 */
export const parseIsoDateParts = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.slice(0, 10));
    if (!match) return null;
    return {
        year: Number(match[1]),
        month: Number(match[2]),
        day: Number(match[3])
    };
};

/**
 * Check if two [validFrom, validTo] date intervals overlap.
 * Open bounds (null/undefined) extend to -Infinity / +Infinity.
 */
export const doDateRangesOverlap = (aFrom, aTo, bFrom, bTo) => {
    const startA = aFrom ? aFrom.slice(0, 10) : '0000-01-01';
    const endA = aTo ? aTo.slice(0, 10) : '9999-12-31';
    const startB = bFrom ? bFrom.slice(0, 10) : '0000-01-01';
    const endB = bTo ? bTo.slice(0, 10) : '9999-12-31';
    return startA <= endB && startB <= endA;
};

/**
 * Validates that versions sharing the same conceptId do NOT have overlapping validity windows.
 */
export const validateConceptVersionOverlap = (items, candidate, excludeId = null) => {
    if (!candidate.conceptId) return { valid: true };
    if (candidate.validFrom && candidate.validTo && candidate.validTo < candidate.validFrom) {
        return { valid: false, reason: 'La fecha validTo no puede ser anterior a validFrom.' };
    }
    const siblings = (items || []).filter(item =>
        item.conceptId === candidate.conceptId &&
        item.id !== excludeId &&
        item.isActive !== false
    );
    for (const sib of siblings) {
        if (doDateRangesOverlap(candidate.validFrom, candidate.validTo, sib.validFrom, sib.validTo)) {
            return {
                valid: false,
                conflictWithId: sib.id,
                reason: `Solapamiento temporal detectado para concepto "${candidate.conceptId}" con versión "${sib.name}" (${sib.validFrom || 'inicio'} a ${sib.validTo || 'abierto'}).`
            };
        }
    }
    return { valid: true };
};

/**
 * Compute exact total deductions and net amount for a single income item (NO double subtraction).
 */
export const computeIncomeItemDeductions = (item) => {
    const gross = toBigIntSafe(item.grossAmountMinor ?? toMinorUnitsBigInt(item.grossAmount ?? 0));
    const afp = toBigIntSafe(item.afpMinor ?? toMinorUnitsBigInt(item.afp ?? 0));
    const sfs = toBigIntSafe(item.sfsMinor ?? toMinorUnitsBigInt(item.sfs ?? 0));
    const isr = toBigIntSafe(item.isrMinor ?? toMinorUnitsBigInt(item.isr ?? 0));

    let othersMinor = toBigIntSafe(item.otherDeductionsMinor ?? 0n);
    if (Array.isArray(item.otherDeductionsJson) && item.otherDeductionsJson.length > 0 && othersMinor === 0n) {
        othersMinor = item.otherDeductionsJson.reduce(
            (sum, o) => sum + toMinorUnitsBigInt(o.amount ?? 0),
            0n
        );
    }

    const totalDeductionsMinor = afp + sfs + isr + othersMinor;
    const netMinor = gross - totalDeductionsMinor;

    return {
        grossMinor: gross,
        afpMinor: afp,
        sfsMinor: sfs,
        isrMinor: isr,
        otherDeductionsMinor: othersMinor,
        totalDeductionsMinor,
        netMinor
    };
};

/**
 * Returns a 12-element BigInt array [m1..m12] for an income item in `targetYear`,
 * respecting validFrom/validTo, frequency, applicableMonthsJson, and monthlyOverridesJson.
 */
export const computeIncomeMonthlyArrays = (item, targetYear, functionalCurrency = 'DOP', fxRates = { USD: 60, EUR: 65 }) => {
    const grossMonthly = Array(12).fill(0n);
    const deductionsMonthly = Array(12).fill(0n);
    const netMonthly = Array(12).fill(0n);

    if (item.isActive === false) {
        return { grossMonthly, deductionsMonthly, netMonthly, activeMonthsCount: 0 };
    }

    const { grossMinor, totalDeductionsMinor, netMinor } = computeIncomeItemDeductions(item);
    const grossFunc = convertMinorCurrency(grossMinor, item.currency, functionalCurrency, fxRates);
    const dedFunc = convertMinorCurrency(totalDeductionsMinor, item.currency, functionalCurrency, fxRates);
    const netFunc = grossFunc - dedFunc;

    const fromParts = parseIsoDateParts(item.validFrom);
    const toParts = parseIsoDateParts(item.validTo);

    if (fromParts && fromParts.year > targetYear) {
        return { grossMonthly, deductionsMonthly, netMonthly, activeMonthsCount: 0 };
    }
    if (toParts && toParts.year < targetYear) {
        return { grossMonthly, deductionsMonthly, netMonthly, activeMonthsCount: 0 };
    }

    const startMonth = fromParts && fromParts.year === targetYear ? fromParts.month : 1;
    const endMonth = toParts && toParts.year === targetYear ? toParts.month : 12;

    const applicableSet = new Set(
        Array.isArray(item.applicableMonthsJson) && item.applicableMonthsJson.length > 0
            ? item.applicableMonthsJson.map(Number)
            : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    );
    const overrides = item.monthlyOverridesJson && typeof item.monthlyOverridesJson === 'object'
        ? item.monthlyOverridesJson
        : {};

    const freq = (item.frequency || 'Mensual').toLowerCase();
    let activeMonthsCount = 0;

    for (let m = startMonth; m <= endMonth; m++) {
        if (!applicableSet.has(m)) continue;

        let applies = false;
        let monthGross = grossFunc;
        let monthDed = dedFunc;

        if (freq === 'mensual' || freq === 'fijo' || freq === 'variable') {
            applies = true;
        } else if (freq === 'quincenal') {
            applies = true;
            monthGross = grossFunc * 2n;
            monthDed = dedFunc * 2n;
        } else if (freq === 'trimestral') {
            applies = m % 3 === 0;
        } else if (freq === 'semestral') {
            applies = m === 6 || m === 12;
        } else if (freq === 'anual' || freq === 'unico' || freq === 'único') {
            // Applies on the first applicable month within [startMonth..endMonth]
            const firstEligible = Array.from(applicableSet)
                .filter(x => x >= startMonth && x <= endMonth)
                .sort((a, b) => a - b)[0];
            applies = m === firstEligible;
        } else {
            applies = true;
        }

        if (!applies) continue;

        const overrideKey = String(m);
        if (overrides[overrideKey] !== undefined && overrides[overrideKey] !== null) {
            const overrideNet = convertMinorCurrency(
                toBigIntSafe(overrides[overrideKey]),
                item.currency,
                functionalCurrency,
                fxRates
            );
            netMonthly[m - 1] = overrideNet;
            grossMonthly[m - 1] = overrideNet + monthDed;
            deductionsMonthly[m - 1] = monthDed;
        } else {
            grossMonthly[m - 1] = monthGross;
            deductionsMonthly[m - 1] = monthDed;
            netMonthly[m - 1] = monthGross - monthDed;
        }
        activeMonthsCount++;
    }

    return { grossMonthly, deductionsMonthly, netMonthly, activeMonthsCount };
};

/**
 * Compute 3-tier Income Projection (Conservador / Esperado / Favorable) + Deductions totals.
 * Strictly excludes NON_ECONOMIC_INCOME_CLASSES from economic income tiers.
 */
export const computeIncomeProjections = (incomeItems, targetYear, functionalCurrency = 'DOP', fxRates = { USD: 60, EUR: 65 }) => {
    const conservativeMonthly = Array(12).fill(0n);
    const expectedMonthly = Array(12).fill(0n);
    const favorableMonthly = Array(12).fill(0n);
    const grossMonthly = Array(12).fill(0n);
    const deductionsMonthly = Array(12).fill(0n);
    const nonEconomicMonthly = Array(12).fill(0n);

    let afpAnnualMinor = 0n;
    let sfsAnnualMinor = 0n;
    let isrAnnualMinor = 0n;
    let otherDeductionsAnnualMinor = 0n;

    const itemBreakdowns = [];

    for (const item of incomeItems || []) {
        const isNonEconomic = NON_ECONOMIC_INCOME_CLASSES.has(item.incomeClass);
        const { grossMonthly: gm, deductionsMonthly: dm, netMonthly: nm, activeMonthsCount } =
            computeIncomeMonthlyArrays(item, targetYear, functionalCurrency, fxRates);

        const annualGross = gm.reduce((a, b) => a + b, 0n);
        const annualDeductions = dm.reduce((a, b) => a + b, 0n);
        const annualNet = nm.reduce((a, b) => a + b, 0n);

        // Track legal deduction components proportionally to active months
        const dParts = computeIncomeItemDeductions(item);
        const freqMultiplier = (item.frequency || '').toLowerCase() === 'quincenal' ? 2n : 1n;
        const activeCountBig = BigInt(activeMonthsCount);
        afpAnnualMinor += convertMinorCurrency(dParts.afpMinor * freqMultiplier * activeCountBig, item.currency, functionalCurrency, fxRates);
        sfsAnnualMinor += convertMinorCurrency(dParts.sfsMinor * freqMultiplier * activeCountBig, item.currency, functionalCurrency, fxRates);
        isrAnnualMinor += convertMinorCurrency(dParts.isrMinor * freqMultiplier * activeCountBig, item.currency, functionalCurrency, fxRates);
        otherDeductionsAnnualMinor += convertMinorCurrency(dParts.otherDeductionsMinor * freqMultiplier * activeCountBig, item.currency, functionalCurrency, fxRates);

        const weightBps = BigInt(Math.round(Number(item.expectedWeightPct ?? 100) * 100));

        for (let i = 0; i < 12; i++) {
            if (isNonEconomic) {
                nonEconomicMonthly[i] += nm[i];
                continue;
            }
            grossMonthly[i] += gm[i];
            deductionsMonthly[i] += dm[i];

            if (item.includeInConservative) {
                conservativeMonthly[i] += nm[i];
            }
            if (item.includeInExpected) {
                expectedMonthly[i] += scaleMinorHalfUp(nm[i], weightBps, 10000n);
            }
            if (item.includeInFavorable) {
                favorableMonthly[i] += nm[i];
            }
        }

        itemBreakdowns.push({
            id: item.id,
            conceptId: item.conceptId || null,
            name: item.name,
            category: item.category,
            incomeClass: item.incomeClass,
            recurrenceType: item.recurrenceType,
            certaintyLevel: item.certaintyLevel,
            isNonEconomic,
            activeMonthsCount,
            annualGrossMinor: annualGross.toString(),
            annualDeductionsMinor: annualDeductions.toString(),
            annualNetMinor: annualNet.toString(),
            annualGross: fromMinorUnits(annualGross),
            annualDeductions: fromMinorUnits(annualDeductions),
            annualNet: fromMinorUnits(annualNet),
            monthlyNet: nm.map(v => fromMinorUnits(v)),
            monthlyNetMinor: nm.map(v => v.toString())
        });
    }

    const sum = (arr) => arr.reduce((a, b) => a + b, 0n);
    const conservativeAnnual = sum(conservativeMonthly);
    const expectedAnnual = sum(expectedMonthly);
    const favorableAnnual = sum(favorableMonthly);
    const grossAnnual = sum(grossMonthly);
    const deductionsAnnual = sum(deductionsMonthly);
    const nonEconomicAnnual = sum(nonEconomicMonthly);

    return {
        conservativeAnnualMinor: conservativeAnnual.toString(),
        expectedAnnualMinor: expectedAnnual.toString(),
        favorableAnnualMinor: favorableAnnual.toString(),
        grossAnnualMinor: grossAnnual.toString(),
        deductionsAnnualMinor: deductionsAnnual.toString(),
        nonEconomicAnnualMinor: nonEconomicAnnual.toString(),
        conservativeAnnual: fromMinorUnits(conservativeAnnual),
        expectedAnnual: fromMinorUnits(expectedAnnual),
        favorableAnnual: fromMinorUnits(favorableAnnual),
        conservativeMonthlyAvg: fromMinorUnits(scaleMinorHalfUp(conservativeAnnual, 1n, 12n)),
        expectedMonthlyAvg: fromMinorUnits(scaleMinorHalfUp(expectedAnnual, 1n, 12n)),
        favorableMonthlyAvg: fromMinorUnits(scaleMinorHalfUp(favorableAnnual, 1n, 12n)),
        grossAnnual: fromMinorUnits(grossAnnual),
        deductionsAnnual: fromMinorUnits(deductionsAnnual),
        nonEconomicAnnual: fromMinorUnits(nonEconomicAnnual),
        deductionsBreakdown: {
            afpAnnualMinor: afpAnnualMinor.toString(),
            sfsAnnualMinor: sfsAnnualMinor.toString(),
            isrAnnualMinor: isrAnnualMinor.toString(),
            otherAnnualMinor: otherDeductionsAnnualMinor.toString(),
            afpAnnual: fromMinorUnits(afpAnnualMinor),
            sfsAnnual: fromMinorUnits(sfsAnnualMinor),
            isrAnnual: fromMinorUnits(isrAnnualMinor),
            otherAnnual: fromMinorUnits(otherDeductionsAnnualMinor)
        },
        conservativeMonthlyMinor: conservativeMonthly.map(v => v.toString()),
        expectedMonthlyMinor: expectedMonthly.map(v => v.toString()),
        favorableMonthlyMinor: favorableMonthly.map(v => v.toString()),
        items: itemBreakdowns
    };
};

/**
 * Vehicular Fuel Monthly Cost Formula (Section 18):
 * CostoCombustibleMensual = ((KilometrosMensuales / 1.609344) / MPG) * PrecioGalon
 */
export const computeVehicularFuelMonthlyMinor = ({ kmPerMonth, mpg, pricePerGallon }) => {
    const km = Number(kmPerMonth);
    const eff = Number(mpg);
    const price = Number(pricePerGallon);
    if (!Number.isFinite(km) || !Number.isFinite(eff) || !Number.isFinite(price) || km <= 0 || eff <= 0 || price <= 0) {
        return { monthlyMinor: 0n, gallonsPerMonth: 0, milesPerMonth: 0 };
    }
    const miles = km / KM_PER_MILE;
    const gallons = miles / eff;
    const cost = gallons * price;
    return {
        monthlyMinor: toMinorUnitsBigInt(round(cost, 2)),
        gallonsPerMonth: round(gallons, 3),
        milesPerMonth: round(miles, 2)
    };
};

/**
 * FX Exposure Subscriptions Cost Formula (Section 18):
 * CostoSuscripcionesDOP = SUM(ImportesUSD * TipoCambioAplicable) + ComisionesAplicables
 */
export const computeFxSubscriptionsMonthlyMinor = ({ itemsUsd = [], fxRate = 60.0, feePct = 0, flatFeeDop = 0 }) => {
    const rate = Number(fxRate);
    if (!Number.isFinite(rate) || rate <= 0) {
        return { totalDopMinor: 0n, totalUsdMinor: 0n, feesDopMinor: 0n };
    }
    let totalUsdMinor = 0n;
    for (const usd of itemsUsd) {
        totalUsdMinor += toMinorUnitsBigInt(usd);
    }
    const baseDopMinor = convertMinorCurrency(totalUsdMinor, 'USD', 'DOP', { USD: rate });
    const feeBps = BigInt(Math.round(Number(feePct || 0) * 100));
    const pctFeeMinor = scaleMinorHalfUp(baseDopMinor, feeBps, 10000n);
    const flatMinor = toMinorUnitsBigInt(flatFeeDop || 0);
    const feesDopMinor = pctFeeMinor + flatMinor;

    return {
        totalUsdMinor,
        baseDopMinor,
        feesDopMinor,
        totalDopMinor: baseDopMinor + feesDopMinor
    };
};

/**
 * Resolve 12-month BigInt array [m1..m12] for an expense / commitment item,
 * supporting all 9 budgeting methods, inflation adjustment, and parametric formulas.
 */
export const computeExpenseMonthlyArray = (item, {
    functionalCurrency = 'DOP',
    fxRates = { USD: 60.0, EUR: 65.0 },
    fuelPrices = {},
    monthlyIncomeReferenceMinor = Array(12).fill(0n)
} = {}) => {
    if (item.status && item.status !== 'active') {
        return Array(12).fill(0n);
    }

    // Explicit 12-month manual distribution takes priority if valid
    if (Array.isArray(item.monthlyAmountsMinorJson) && item.monthlyAmountsMinorJson.length === 12) {
        return item.monthlyAmountsMinorJson.map(v =>
            convertMinorCurrency(toBigIntSafe(v), item.currency, functionalCurrency, fxRates)
        );
    }

    const method = item.budgetingMethod || 'fixed';
    const param = item.parametricConfigJson || {};
    let baseMonthlyMinor = 0n;

    if (method === 'price_x_qty' && param.kmPerMonth && param.mpg) {
        const fuelPrice = param.pricePerGallon
            || fuelPrices?.[param.fuelType || 'gasolina_regular']
            || fuelPrices?.regular
            || 0;
        const fuel = computeVehicularFuelMonthlyMinor({
            kmPerMonth: param.kmPerMonth,
            mpg: param.mpg,
            pricePerGallon: fuelPrice
        });
        baseMonthlyMinor = fuel.monthlyMinor > 0n
            ? fuel.monthlyMinor
            : convertMinorCurrency(toBigIntSafe(item.amountMinor), item.currency, functionalCurrency, fxRates);
    } else if (method === 'price_x_qty' && param.unitPrice && param.quantity) {
        const calc = toMinorUnitsBigInt(round(Number(param.unitPrice) * Number(param.quantity), 2));
        baseMonthlyMinor = convertMinorCurrency(calc, item.currency, functionalCurrency, fxRates);
    } else if (method === 'fx_projected' && (Array.isArray(param.itemsUsd) || param.usdAmount)) {
        const itemsUsd = Array.isArray(param.itemsUsd) ? param.itemsUsd : [param.usdAmount];
        const fx = computeFxSubscriptionsMonthlyMinor({
            itemsUsd,
            fxRate: param.fxRate || fxRates?.USD || 60.0,
            feePct: param.feePct || 0,
            flatFeeDop: param.flatFeeDop || 0
        });
        baseMonthlyMinor = fx.totalDopMinor;
    } else if (method === 'pct_of_income' && param.incomePct) {
        const bps = BigInt(Math.round(Number(param.incomePct) * 100));
        return monthlyIncomeReferenceMinor.map(inc => scaleMinorHalfUp(inc, bps, 10000n));
    } else {
        const raw = convertMinorCurrency(toBigIntSafe(item.amountMinor), item.currency, functionalCurrency, fxRates);
        const freq = (item.frequency || 'Mensual').toLowerCase();
        if (freq === 'anual') {
            const arr = Array(12).fill(0n);
            const monthIdx = Math.min(11, Math.max(0, Number(param.billingMonth || 12) - 1));
            arr[monthIdx] = raw;
            return arr;
        }
        if (freq === 'trimestral') {
            return Array.from({ length: 12 }, (_, i) => ((i + 1) % 3 === 0 ? raw : 0n));
        }
        if (freq === 'semestral') {
            return Array.from({ length: 12 }, (_, i) => (i === 5 || i === 11 ? raw : 0n));
        }
        baseMonthlyMinor = raw;
    }

    // Apply inflation adjustment if requested
    if (method === 'inflation_adjusted' && Number(item.inflationRatePct) > 0) {
        const inflBps = 10000n + BigInt(Math.round(Number(item.inflationRatePct) * 100));
        baseMonthlyMinor = scaleMinorHalfUp(baseMonthlyMinor, inflBps, 10000n);
    }

    // Seasonal multipliers if configured (e.g. { "12": 1.25 })
    const seasonal = param.seasonalMultipliers && typeof param.seasonalMultipliers === 'object'
        ? param.seasonalMultipliers
        : null;

    return Array.from({ length: 12 }, (_, idx) => {
        if (!seasonal) return baseMonthlyMinor;
        const mult = Number(seasonal[String(idx + 1)]);
        if (!Number.isFinite(mult) || mult <= 0) return baseMonthlyMinor;
        return scaleMinorHalfUp(baseMonthlyMinor, BigInt(Math.round(mult * 10000)), 10000n);
    });
};

/**
 * ============================================================================
 * MAGNUS CAPITAL ALLOCATION MODEL — MCAM
 * ============================================================================
 * CapitalLibreProyectado =
 *   IngresosPresupuestados
 *   - GastosOperativosPresupuestados
 *   - AportesAFondosPresupuestados
 *   - MargenOperativoPresupuestado
 *
 * CapitalNoAsignado =
 *   CapitalLibreProyectado
 *   - AsignacionReservas
 *   - AsignacionAhorros
 *   - AsignacionInversiones
 */
export const computeMcamSummary = ({
    incomeItems = [],
    expenseItems = [],
    targetYear,
    incomeTier = 'conservative',
    functionalCurrency = 'DOP',
    fxRates = { USD: 60.0, EUR: 65.0 },
    fuelPrices = {}
}) => {
    const incomeProj = computeIncomeProjections(incomeItems, targetYear, functionalCurrency, fxRates);

    const selectedIncomeMonthly = (
        incomeTier === 'favorable' ? incomeProj.favorableMonthlyMinor
            : incomeTier === 'expected' ? incomeProj.expectedMonthlyMinor
                : incomeProj.conservativeMonthlyMinor
    ).map(toBigIntSafe);

    const buckets = {
        operating: Array(12).fill(0n),
        fund_contribution: Array(12).fill(0n),
        operating_margin: Array(12).fill(0n),
        reserve: Array(12).fill(0n),
        savings: Array(12).fill(0n),
        investment: Array(12).fill(0n)
    };
    const survivalMonthly = Array(12).fill(0n);
    const essentialMonthly = Array(12).fill(0n);
    const categoryTotals = new Map();
    const expenseBreakdowns = [];

    for (const item of expenseItems || []) {
        const monthly = computeExpenseMonthlyArray(item, {
            functionalCurrency,
            fxRates,
            fuelPrices,
            monthlyIncomeReferenceMinor: selectedIncomeMonthly
        });
        const bucket = buckets[item.mcamBucket] ? item.mcamBucket : 'operating';
        const annualMinor = monthly.reduce((a, b) => a + b, 0n);

        for (let i = 0; i < 12; i++) {
            buckets[bucket][i] += monthly[i];
            if (item.isSurvivalEssential) {
                survivalMonthly[i] += monthly[i];
            }
            if (item.expenseNature === 'essential' || item.isSurvivalEssential || bucket === 'operating') {
                if (item.expenseNature === 'essential' || item.isSurvivalEssential) {
                    essentialMonthly[i] += monthly[i];
                }
            }
        }

        const catKey = item.category || 'General';
        categoryTotals.set(catKey, (categoryTotals.get(catKey) || 0n) + annualMinor);

        expenseBreakdowns.push({
            id: item.id,
            name: item.name,
            category: catKey,
            subcategory: item.subcategory || null,
            mcamBucket: bucket,
            expenseNature: item.expenseNature,
            isSurvivalEssential: Boolean(item.isSurvivalEssential),
            fundId: item.fundId || null,
            annualMinor: annualMinor.toString(),
            annual: fromMinorUnits(annualMinor),
            monthlyAvgMinor: scaleMinorHalfUp(annualMinor, 1n, 12n).toString(),
            monthlyAvg: fromMinorUnits(scaleMinorHalfUp(annualMinor, 1n, 12n)),
            monthlyMinor: monthly.map(v => v.toString()),
            monthly: monthly.map(v => fromMinorUnits(v))
        });
    }

    const sum = (arr) => arr.reduce((a, b) => a + b, 0n);
    const budgetedIncomeAnnual = sum(selectedIncomeMonthly);
    const operatingAnnual = sum(buckets.operating);
    const fundContribAnnual = sum(buckets.fund_contribution);
    const operatingMarginAnnual = sum(buckets.operating_margin);
    const totalCommitmentsAnnual = operatingAnnual + fundContribAnnual + operatingMarginAnnual;

    // Strictly signed — NEVER clamp deficit to 0
    const projectedFreeCapitalAnnual = budgetedIncomeAnnual - totalCommitmentsAnnual;

    const reserveAllocAnnual = sum(buckets.reserve);
    const savingsAllocAnnual = sum(buckets.savings);
    const investmentAllocAnnual = sum(buckets.investment);
    const totalCapitalAllocatedAnnual = reserveAllocAnnual + savingsAllocAnnual + investmentAllocAnnual;
    const unallocatedCapitalAnnual = projectedFreeCapitalAnnual - totalCapitalAllocatedAnnual;

    const survivalAnnual = sum(survivalMonthly);
    const essentialAnnual = sum(essentialMonthly) > 0n ? sum(essentialMonthly) : operatingAnnual;

    const monthlyTimeline = Array.from({ length: 12 }, (_, i) => {
        const inc = selectedIncomeMonthly[i];
        const op = buckets.operating[i];
        const funds = buckets.fund_contribution[i];
        const margin = buckets.operating_margin[i];
        const commitments = op + funds + margin;
        const freeCap = inc - commitments;
        const res = buckets.reserve[i];
        const sav = buckets.savings[i];
        const inv = buckets.investment[i];
        const unalloc = freeCap - res - sav - inv;

        return {
            month: i + 1,
            period: `${targetYear}-${String(i + 1).padStart(2, '0')}`,
            incomeMinor: inc.toString(),
            operatingMinor: op.toString(),
            fundContributionsMinor: funds.toString(),
            operatingMarginMinor: margin.toString(),
            commitmentsMinor: commitments.toString(),
            freeCapitalMinor: freeCap.toString(),
            reserveMinor: res.toString(),
            savingsMinor: sav.toString(),
            investmentMinor: inv.toString(),
            unallocatedCapitalMinor: unalloc.toString(),
            income: fromMinorUnits(inc),
            operating: fromMinorUnits(op),
            fundContributions: fromMinorUnits(funds),
            operatingMargin: fromMinorUnits(margin),
            commitments: fromMinorUnits(commitments),
            freeCapital: fromMinorUnits(freeCap),
            reserve: fromMinorUnits(res),
            savings: fromMinorUnits(sav),
            investment: fromMinorUnits(inv),
            unallocatedCapital: fromMinorUnits(unalloc)
        };
    });

    // Dynamic top category (fixes hardcoded "Transporte" 6000 bug!)
    let topCategory = null;
    for (const [catName, totalMinor] of categoryTotals.entries()) {
        if (!topCategory || totalMinor > topCategory.totalMinor) {
            topCategory = { name: catName, totalMinor };
        }
    }

    const monthlyDiv = (v) => scaleMinorHalfUp(v, 1n, 12n);

    return {
        targetYear,
        incomeTier,
        currency: functionalCurrency,
        incomeProjections: incomeProj,
        annual: {
            budgetedIncomeMinor: budgetedIncomeAnnual.toString(),
            operatingExpensesMinor: operatingAnnual.toString(),
            fundContributionsMinor: fundContribAnnual.toString(),
            operatingMarginMinor: operatingMarginAnnual.toString(),
            totalCommitmentsMinor: totalCommitmentsAnnual.toString(),
            projectedFreeCapitalMinor: projectedFreeCapitalAnnual.toString(),
            reserveAllocationsMinor: reserveAllocAnnual.toString(),
            savingsAllocationsMinor: savingsAllocAnnual.toString(),
            investmentAllocationsMinor: investmentAllocAnnual.toString(),
            totalCapitalAllocatedMinor: totalCapitalAllocatedAnnual.toString(),
            unallocatedCapitalMinor: unallocatedCapitalAnnual.toString(),
            survivalExpenseMinor: survivalAnnual.toString(),
            essentialExpenseMinor: essentialAnnual.toString(),
            budgetedIncome: fromMinorUnits(budgetedIncomeAnnual),
            operatingExpenses: fromMinorUnits(operatingAnnual),
            fundContributions: fromMinorUnits(fundContribAnnual),
            operatingMargin: fromMinorUnits(operatingMarginAnnual),
            totalCommitments: fromMinorUnits(totalCommitmentsAnnual),
            projectedFreeCapital: fromMinorUnits(projectedFreeCapitalAnnual),
            reserveAllocations: fromMinorUnits(reserveAllocAnnual),
            savingsAllocations: fromMinorUnits(savingsAllocAnnual),
            investmentAllocations: fromMinorUnits(investmentAllocAnnual),
            totalCapitalAllocated: fromMinorUnits(totalCapitalAllocatedAnnual),
            unallocatedCapital: fromMinorUnits(unallocatedCapitalAnnual),
            survivalExpense: fromMinorUnits(survivalAnnual),
            essentialExpense: fromMinorUnits(essentialAnnual)
        },
        monthlyAvg: {
            budgetedIncomeMinor: monthlyDiv(budgetedIncomeAnnual).toString(),
            operatingExpensesMinor: monthlyDiv(operatingAnnual).toString(),
            fundContributionsMinor: monthlyDiv(fundContribAnnual).toString(),
            operatingMarginMinor: monthlyDiv(operatingMarginAnnual).toString(),
            totalCommitmentsMinor: monthlyDiv(totalCommitmentsAnnual).toString(),
            projectedFreeCapitalMinor: monthlyDiv(projectedFreeCapitalAnnual).toString(),
            unallocatedCapitalMinor: monthlyDiv(unallocatedCapitalAnnual).toString(),
            budgetedIncome: fromMinorUnits(monthlyDiv(budgetedIncomeAnnual)),
            operatingExpenses: fromMinorUnits(monthlyDiv(operatingAnnual)),
            fundContributions: fromMinorUnits(monthlyDiv(fundContribAnnual)),
            operatingMargin: fromMinorUnits(monthlyDiv(operatingMarginAnnual)),
            totalCommitments: fromMinorUnits(monthlyDiv(totalCommitmentsAnnual)),
            projectedFreeCapital: fromMinorUnits(monthlyDiv(projectedFreeCapitalAnnual)),
            unallocatedCapital: fromMinorUnits(monthlyDiv(unallocatedCapitalAnnual)),
            survivalExpense: fromMinorUnits(monthlyDiv(survivalAnnual)),
            essentialExpense: fromMinorUnits(monthlyDiv(essentialAnnual))
        },
        ratios: {
            committedIncomePct: pctFromMinor(totalCommitmentsAnnual, budgetedIncomeAnnual),
            availableCapitalPct: pctFromMinor(projectedFreeCapitalAnnual, budgetedIncomeAnnual),
            allocatedCapitalPct: pctFromMinor(totalCapitalAllocatedAnnual, projectedFreeCapitalAnnual > 0n ? projectedFreeCapitalAnnual : 0n),
            savingsCapacityPct: pctFromMinor(projectedFreeCapitalAnnual + fundContribAnnual, budgetedIncomeAnnual),
            capitalizationRatePct: pctFromMinor(totalCapitalAllocatedAnnual + fundContribAnnual, budgetedIncomeAnnual),
            isDeficit: projectedFreeCapitalAnnual < 0n
        },
        topCategory: topCategory ? {
            name: topCategory.name,
            annualMinor: topCategory.totalMinor.toString(),
            annual: fromMinorUnits(topCategory.totalMinor),
            monthlyAvg: fromMinorUnits(monthlyDiv(topCategory.totalMinor)),
            sharePct: pctFromMinor(topCategory.totalMinor, totalCommitmentsAnnual + totalCapitalAllocatedAnnual)
        } : null,
        monthlyTimeline,
        expenseBreakdowns
    };
};

/**
 * Sinking Fund Balance Formula (Section 10):
 * SaldoFinalFondo = SaldoInicial + AportesReales + TransferenciasRecibidas
 *   + RendimientosAsignados + RolloverIn - Retiros - TransferenciasEmitidas - Comisiones - RolloverOut
 */
export const computeFundBalanceMinor = (openingBalanceMinor, movements = []) => {
    let balance = toBigIntSafe(openingBalanceMinor);
    let contributions = 0n;
    let withdrawals = 0n;
    let transfersIn = 0n;
    let transfersOut = 0n;
    let yields = 0n;
    let fees = 0n;
    let rolloverIn = 0n;
    let rolloverOut = 0n;

    for (const m of movements || []) {
        const amt = toBigIntSafe(m.amountMinor);
        switch (m.movementType) {
            case 'contribution': contributions += amt; balance += amt; break;
            case 'transfer_in': transfersIn += amt; balance += amt; break;
            case 'yield': yields += amt; balance += amt; break;
            case 'rollover_in': rolloverIn += amt; balance += amt; break;
            case 'withdrawal': withdrawals += amt; balance -= amt; break;
            case 'transfer_out': transfersOut += amt; balance -= amt; break;
            case 'fee': fees += amt; balance -= amt; break;
            case 'rollover_out': rolloverOut += amt; balance -= amt; break;
            case 'opening':
                // Opening movement is audit trail; openingBalanceMinor already stores starting balance
                break;
            default: break;
        }
    }

    return {
        openingMinor: toBigIntSafe(openingBalanceMinor),
        contributionsMinor: contributions,
        withdrawalsMinor: withdrawals,
        transfersInMinor: transfersIn,
        transfersOutMinor: transfersOut,
        yieldsMinor: yields,
        feesMinor: fees,
        rolloverInMinor: rolloverIn,
        rolloverOutMinor: rolloverOut,
        finalBalanceMinor: balance
    };
};

/**
 * Audit whether total backed fund allocations exceed eligible liquid cash (Section 10 & 13).
 * Prevents double counting when a fund is virtually allocated over an existing bank account.
 */
export const auditFundsBacking = ({ funds = [], eligibleLiquidCashMinor = 0n }) => {
    const liquidCash = toBigIntSafe(eligibleLiquidCashMinor);
    let totalAllocatedFundsMinor = 0n;
    let totalReservesMinor = 0n;
    let totalSinkingFundsMinor = 0n;
    let totalStrategicSavingsMinor = 0n;
    let totalInvestmentAllocMinor = 0n;

    for (const f of funds) {
        if (f.isActive === false) continue;
        const bal = toBigIntSafe(f.currentBalanceMinor);
        const positiveBal = bal > 0n ? bal : 0n;
        totalAllocatedFundsMinor += positiveBal;

        if (f.fundType === 'sinking_fund') totalSinkingFundsMinor += positiveBal;
        else if (f.fundType.includes('reserve')) totalReservesMinor += positiveBal;
        else if (f.fundType === 'strategic_savings') totalStrategicSavingsMinor += positiveBal;
        else if (f.fundType === 'investment_allocation') totalInvestmentAllocMinor += positiveBal;
    }

    const backedFundsMinor = totalAllocatedFundsMinor <= liquidCash
        ? totalAllocatedFundsMinor
        : (liquidCash > 0n ? liquidCash : 0n);
    const unbackedGapMinor = totalAllocatedFundsMinor > liquidCash
        ? totalAllocatedFundsMinor - (liquidCash > 0n ? liquidCash : 0n)
        : 0n;
    const freeUncommittedLiquidMinor = liquidCash - totalAllocatedFundsMinor;

    return {
        eligibleLiquidCashMinor: liquidCash.toString(),
        totalAllocatedFundsMinor: totalAllocatedFundsMinor.toString(),
        totalReservesMinor: totalReservesMinor.toString(),
        totalSinkingFundsMinor: totalSinkingFundsMinor.toString(),
        totalStrategicSavingsMinor: totalStrategicSavingsMinor.toString(),
        totalInvestmentAllocMinor: totalInvestmentAllocMinor.toString(),
        backedFundsMinor: backedFundsMinor.toString(),
        unbackedGapMinor: unbackedGapMinor.toString(),
        freeUncommittedLiquidMinor: freeUncommittedLiquidMinor.toString(),
        hasUnbackedFunds: unbackedGapMinor > 0n,
        eligibleLiquidCash: fromMinorUnits(liquidCash),
        totalAllocatedFunds: fromMinorUnits(totalAllocatedFundsMinor),
        backedFunds: fromMinorUnits(backedFundsMinor),
        unbackedGap: fromMinorUnits(unbackedGapMinor),
        freeUncommittedLiquid: fromMinorUnits(freeUncommittedLiquidMinor)
    };
};

/**
 * Liquidity & Resilience Engine (Section 13)
 */
export const computeLiquidityResilience = ({
    totalLiquidMinor = 0n,
    emergencyReserveMinor = 0n,
    emergencyReserveTargetMinor = 10000000n,
    committedFundsMinor = 0n,
    lowLiquidityAssetsMinor = 0n,
    monthlyEssentialExpenseMinor = 0n,
    monthlySurvivalExpenseMinor = 0n,
    survivalMode = false
}) => {
    const liquid = toBigIntSafe(totalLiquidMinor);
    const reserve = toBigIntSafe(emergencyReserveMinor);
    const target = toBigIntSafe(emergencyReserveTargetMinor);
    const committed = toBigIntSafe(committedFundsMinor);
    const lowLiq = toBigIntSafe(lowLiquidityAssetsMinor);

    const activeMonthlyMinor = survivalMode && toBigIntSafe(monthlySurvivalExpenseMinor) > 0n
        ? toBigIntSafe(monthlySurvivalExpenseMinor)
        : toBigIntSafe(monthlyEssentialExpenseMinor);

    const freeLiquidMinor = liquid - committed - reserve;
    const reserveGapMinor = target > reserve ? target - reserve : 0n;
    const reserveProgressPct = pctFromMinor(reserve, target);

    const calcMonths = (poolMinor, monthlyMinor) => {
        if (monthlyMinor <= 0n) return null;
        return round(Number(poolMinor) / Number(monthlyMinor), 2);
    };

    const calcRunwayDays = (poolMinor, monthlyMinor) => {
        if (monthlyMinor <= 0n) return null;
        const daily = Number(monthlyMinor) / 30;
        return daily > 0 ? round(Number(poolMinor) / daily, 1) : null;
    };

    const operationalCoverageMonths = calcMonths(liquid, activeMonthlyMinor);
    const emergencyCoverageMonths = calcMonths(reserve > 0n ? reserve : liquid, activeMonthlyMinor);
    const runwayDays = calcRunwayDays(liquid, activeMonthlyMinor);

    const tiers = COVERAGE_TIERS_MONTHS.map(months => {
        const requiredMinor = activeMonthlyMinor * BigInt(months);
        const currentPool = reserve > 0n ? reserve : liquid;
        const gapMinor = requiredMinor > currentPool ? requiredMinor - currentPool : 0n;
        return {
            months,
            requiredMinor: requiredMinor.toString(),
            required: fromMinorUnits(requiredMinor),
            gapMinor: gapMinor.toString(),
            gap: fromMinorUnits(gapMinor),
            achieved: requiredMinor > 0n && currentPool >= requiredMinor,
            progressPct: pctFromMinor(currentPool > requiredMinor ? requiredMinor : currentPool, requiredMinor)
        };
    });

    return {
        survivalMode: Boolean(survivalMode),
        totalLiquidMinor: liquid.toString(),
        committedFundsMinor: committed.toString(),
        emergencyReserveMinor: reserve.toString(),
        emergencyReserveTargetMinor: target.toString(),
        freeLiquidMinor: freeLiquidMinor.toString(),
        lowLiquidityAssetsMinor: lowLiq.toString(),
        reserveGapMinor: reserveGapMinor.toString(),
        activeMonthlyExpenseMinor: activeMonthlyMinor.toString(),
        totalLiquid: fromMinorUnits(liquid),
        committedFunds: fromMinorUnits(committed),
        emergencyReserve: fromMinorUnits(reserve),
        emergencyReserveTarget: fromMinorUnits(target),
        freeLiquid: fromMinorUnits(freeLiquidMinor),
        lowLiquidityAssets: fromMinorUnits(lowLiq),
        reserveGap: fromMinorUnits(reserveGapMinor),
        reserveProgressPct: reserveProgressPct ?? 0,
        activeMonthlyExpense: fromMinorUnits(activeMonthlyMinor),
        operationalCoverageMonths,
        emergencyCoverageMonths,
        runwayDays,
        tiers
    };
};

/**
 * Capital Allocation Engine — Preview distribution of free capital based on ordered rules (Section 12).
 * Never fabricates money: stops once available free capital reaches zero or suspends discretionary rules on deficit.
 */
export const previewCapitalAllocation = ({
    availableFreeCapitalMinor = 0n,
    incomeType = 'all',
    rules = [],
    fundsById = new Map()
}) => {
    const totalAvailable = toBigIntSafe(availableFreeCapitalMinor);
    if (totalAvailable <= 0n) {
        return {
            status: totalAvailable < 0n ? 'DEFICIT_SUSPENDED' : 'ZERO_AVAILABLE',
            availableMinor: totalAvailable.toString(),
            available: fromMinorUnits(totalAvailable),
            allocatedMinor: '0',
            allocated: 0,
            unallocatedMinor: totalAvailable.toString(),
            unallocated: fromMinorUnits(totalAvailable),
            suggestions: []
        };
    }

    let remaining = totalAvailable;
    const sortedRules = [...(rules || [])]
        .filter(r => r.isActive !== false)
        .filter(r => r.triggerIncomeType === 'all' || r.triggerIncomeType === incomeType)
        .sort((a, b) => (a.priority || 1) - (b.priority || 1));

    const suggestions = [];

    for (const rule of sortedRules) {
        if (remaining <= 0n) break;
        const fund = rule.targetFundId ? fundsById.get(rule.targetFundId) : null;
        let suggested = 0n;

        if (rule.ruleType === 'fixed_amount') {
            const desired = toBigIntSafe(rule.fixedAmountMinor);
            suggested = desired <= remaining ? desired : remaining;
        } else if (rule.ruleType === 'percentage') {
            const bps = BigInt(rule.percentageBps || 0);
            const desired = scaleMinorHalfUp(totalAvailable, bps, 10000n);
            suggested = desired <= remaining ? desired : remaining;
        } else if (rule.ruleType === 'fill_target' || rule.ruleType === 'min_balance') {
            if (fund) {
                const target = toBigIntSafe(fund.targetAmountMinor);
                const current = toBigIntSafe(fund.currentBalanceMinor);
                const gap = target > current ? target - current : 0n;
                const cap = rule.fixedAmountMinor && toBigIntSafe(rule.fixedAmountMinor) > 0n
                    ? toBigIntSafe(rule.fixedAmountMinor)
                    : gap;
                const desired = gap < cap ? gap : cap;
                suggested = desired <= remaining ? desired : remaining;
            }
        } else if (rule.ruleType === 'deficit_suspend') {
            // Already handled when totalAvailable <= 0
            continue;
        }

        if (suggested > 0n) {
            remaining -= suggested;
            suggestions.push({
                ruleId: rule.id,
                ruleName: rule.name,
                ruleType: rule.ruleType,
                priority: rule.priority,
                targetBucket: rule.targetBucket,
                targetFundId: rule.targetFundId || null,
                targetFundName: fund?.name || null,
                stage: 'suggested',
                suggestedMinor: suggested.toString(),
                suggested: fromMinorUnits(suggested)
            });
        }
    }

    const allocated = totalAvailable - remaining;
    return {
        status: 'PREVIEW_READY',
        availableMinor: totalAvailable.toString(),
        available: fromMinorUnits(totalAvailable),
        allocatedMinor: allocated.toString(),
        allocated: fromMinorUnits(allocated),
        unallocatedMinor: remaining.toString(),
        unallocated: fromMinorUnits(remaining),
        suggestions
    };
};

/**
 * Budget vs. Actual vs. Forecast Engine (Section 14)
 */
export const computeVarianceMetrics = ({ budgetedMinor, actualMinor, kind = 'expense' }) => {
    const budget = toBigIntSafe(budgetedMinor);
    const actual = toBigIntSafe(actualMinor);
    const absoluteVariance = actual - budget;
    const available = budget - actual;
    const executionPct = pctFromMinor(actual, budget);
    const variancePct = pctFromMinor(absoluteVariance, budget);

    // Revenue-coherent interpretation:
    // For expenses: actual > budget is unfavorable (overspend).
    // For income: actual > budget is favorable (surplus).
    const isFavorable = kind === 'income'
        ? absoluteVariance >= 0n
        : absoluteVariance <= 0n;

    return {
        budgetedMinor: budget.toString(),
        actualMinor: actual.toString(),
        absoluteVarianceMinor: absoluteVariance.toString(),
        availableMinor: available.toString(),
        budgeted: fromMinorUnits(budget),
        actual: fromMinorUnits(actual),
        absoluteVariance: fromMinorUnits(absoluteVariance),
        available: fromMinorUnits(available),
        executionPct,
        variancePct,
        isFavorable
    };
};

/**
 * Annual Closing Forecast Formula (Section 14):
 * ForecastAnual = EjecucionRealAcumulada + ProyeccionDePeriodosRestantes
 */
export const computeAnnualForecast = ({
    monthlyBudgetMinor = Array(12).fill(0n),
    monthlyActualMinor = Array(12).fill(0n),
    closedMonthsCount = 0,
    runRateWeight = 0.5
}) => {
    const closed = Math.max(0, Math.min(12, Number(closedMonthsCount) || 0));
    let ytdActual = 0n;
    let ytdBudget = 0n;
    let remainingBudget = 0n;

    for (let i = 0; i < 12; i++) {
        const b = toBigIntSafe(monthlyBudgetMinor[i]);
        const a = toBigIntSafe(monthlyActualMinor[i]);
        if (i < closed) {
            ytdActual += a;
            ytdBudget += b;
        } else {
            remainingBudget += b;
        }
    }

    const remainingMonths = 12 - closed;
    let remainingProjected = remainingBudget;

    if (closed > 0 && remainingMonths > 0 && runRateWeight > 0) {
        const avgMonthlyActual = scaleMinorHalfUp(ytdActual, 1n, BigInt(closed));
        const runRateRemaining = avgMonthlyActual * BigInt(remainingMonths);
        const wBps = BigInt(Math.round(Math.min(1, Math.max(0, runRateWeight)) * 10000));
        const invWBps = 10000n - wBps;
        remainingProjected = scaleMinorHalfUp(runRateRemaining, wBps, 10000n)
            + scaleMinorHalfUp(remainingBudget, invWBps, 10000n);
    }

    const forecastAnnual = ytdActual + remainingProjected;
    const annualBudget = ytdBudget + remainingBudget;

    return {
        closedMonthsCount: closed,
        remainingMonthsCount: remainingMonths,
        ytdActualMinor: ytdActual.toString(),
        ytdBudgetMinor: ytdBudget.toString(),
        remainingBudgetMinor: remainingBudget.toString(),
        remainingProjectedMinor: remainingProjected.toString(),
        forecastAnnualMinor: forecastAnnual.toString(),
        annualBudgetMinor: annualBudget.toString(),
        projectedVarianceMinor: (forecastAnnual - annualBudget).toString(),
        ytdActual: fromMinorUnits(ytdActual),
        ytdBudget: fromMinorUnits(ytdBudget),
        remainingProjected: fromMinorUnits(remainingProjected),
        forecastAnnual: fromMinorUnits(forecastAnnual),
        annualBudget: fromMinorUnits(annualBudget),
        projectedVariance: fromMinorUnits(forecastAnnual - annualBudget)
    };
};

/**
 * MAGNUS Personal Inflation Index — MPI (Section 17):
 * MPI = 100 * SUM(PesoCategoria * PrecioActual / PrecioBase)
 * Distinguishes COMPLETE vs ESTIMATED vs INCOMPLETE baskets.
 */
export const computeMpiIndex = (basketItems = []) => {
    if (!basketItems || basketItems.length === 0) {
        return {
            status: 'INCOMPLETE',
            mpi: null,
            personalInflationPct: null,
            totalConfiguredWeightPct: 0,
            coveredWeightPct: 0,
            comparableItemsCount: 0,
            missingPriceItemsCount: 0,
            items: []
        };
    }

    let totalWeight = 0;
    let coveredWeight = 0;
    let weightedRatioSum = 0;
    let missingCount = 0;
    const items = [];

    for (const item of basketItems) {
        const weight = Number(item.weightPct || 0);
        const base = Number(toBigIntSafe(item.basePriceMinor));
        const current = item.currentPriceMinor != null ? Number(toBigIntSafe(item.currentPriceMinor)) : null;

        totalWeight += weight;

        if (base > 0 && current !== null && current > 0) {
            const ratio = current / base;
            const itemInflationPct = round((ratio - 1) * 100, 2);
            coveredWeight += weight;
            weightedRatioSum += weight * ratio;
            items.push({
                id: item.id,
                itemName: item.itemName,
                category: item.category,
                weightPct: weight,
                basePrice: fromMinorUnits(item.basePriceMinor),
                currentPrice: fromMinorUnits(item.currentPriceMinor),
                ratio: round(ratio, 4),
                inflationPct: itemInflationPct,
                comparable: true,
                volumeChangeExcluded: Boolean(item.volumeChangeExcluded)
            });
        } else {
            missingCount++;
            items.push({
                id: item.id,
                itemName: item.itemName,
                category: item.category,
                weightPct: weight,
                basePrice: fromMinorUnits(item.basePriceMinor),
                currentPrice: null,
                ratio: null,
                inflationPct: null,
                comparable: false,
                volumeChangeExcluded: Boolean(item.volumeChangeExcluded)
            });
        }
    }

    if (coveredWeight <= 0) {
        return {
            status: 'INCOMPLETE',
            mpi: null,
            personalInflationPct: null,
            totalConfiguredWeightPct: round(totalWeight, 2),
            coveredWeightPct: 0,
            comparableItemsCount: 0,
            missingPriceItemsCount: missingCount,
            items
        };
    }

    const normalizedIndex = round(100 * (weightedRatioSum / coveredWeight), 2);
    const personalInflationPct = round(normalizedIndex - 100, 2);
    const isFullCoverage = missingCount === 0 && Math.abs(totalWeight - 100) < 0.05;

    return {
        status: isFullCoverage ? 'COMPLETE' : 'ESTIMATED',
        mpi: normalizedIndex,
        personalInflationPct,
        totalConfiguredWeightPct: round(totalWeight, 2),
        coveredWeightPct: round(coveredWeight, 2),
        comparableItemsCount: basketItems.length - missingCount,
        missingPriceItemsCount: missingCount,
        items
    };
};

/**
 * Deterministic Stress Testing & Sensitivity Engine (Section 18)
 */
export const runDeterministicStressTest = ({
    baseMcam,
    liquidAssetsMinor = 0n,
    emergencyReserveMinor = 0n,
    emergencyReserveTargetMinor = 10000000n,
    assumptions = {}
}) => {
    const {
        salaryChangePct = 0,
        incentiveChangePct = 0,
        unemploymentMonths = 0,
        inflationShockPct = 0,
        fxDepreciationPct = 0,
        fuelPriceShockPct = 0,
        extraMedicalShockDop = 0,
        extraVehicleRepairDop = 0,
        extraSubscriptionMonthlyDop = 0,
        extraordinaryPurchaseDop = 0,
        annualYieldPct = 0
    } = assumptions;

    const baseAnnualIncome = toBigIntSafe(baseMcam.annual.budgetedIncomeMinor);
    const baseOperating = toBigIntSafe(baseMcam.annual.operatingExpensesMinor);
    const baseFundContrib = toBigIntSafe(baseMcam.annual.fundContributionsMinor);
    const baseMargin = toBigIntSafe(baseMcam.annual.operatingMarginMinor);

    // Apply salary & unemployment shocks deterministically
    const activeWorkMonths = Math.max(0, 12 - Math.min(12, Math.max(0, Number(unemploymentMonths) || 0)));
    const salaryFactorBps = BigInt(Math.round((1 + Number(salaryChangePct) / 100) * 10000));
    const workRatioIncome = scaleMinorHalfUp(baseAnnualIncome, BigInt(activeWorkMonths), 12n);
    const shockedIncome = scaleMinorHalfUp(workRatioIncome, salaryFactorBps, 10000n);

    // Inflation + fuel + FX shocks on operating expenses
    const combinedExpenseShockBps = BigInt(Math.round(
        (1 + (Number(inflationShockPct) + Number(fuelPriceShockPct) * 0.25 + Number(fxDepreciationPct) * 0.20) / 100) * 10000
    ));
    const shockedOperatingBase = scaleMinorHalfUp(baseOperating, combinedExpenseShockBps, 10000n);
    const extraShocksAnnual = toMinorUnitsBigInt(extraMedicalShockDop || 0)
        + toMinorUnitsBigInt(extraVehicleRepairDop || 0)
        + toMinorUnitsBigInt(extraordinaryPurchaseDop || 0)
        + toMinorUnitsBigInt(extraSubscriptionMonthlyDop || 0) * 12n;

    const shockedOperating = shockedOperatingBase + extraShocksAnnual;
    const shockedCommitments = shockedOperating + baseFundContrib + baseMargin;
    const shockedFreeCapital = shockedIncome - shockedCommitments;

    // Optional yield impact on existing liquid/reserve assets (never guaranteed, clearly labeled scenario)
    const yieldMinor = Number(annualYieldPct) > 0
        ? scaleMinorHalfUp(toBigIntSafe(liquidAssetsMinor), BigInt(Math.round(Number(annualYieldPct) * 100)), 10000n)
        : 0n;

    const projectedEndLiquid = toBigIntSafe(liquidAssetsMinor) + shockedFreeCapital + yieldMinor;
    const monthlyShockedOp = scaleMinorHalfUp(shockedOperating, 1n, 12n);
    const coverageMonthsAfter = monthlyShockedOp > 0n
        ? round(Number(projectedEndLiquid > 0n ? projectedEndLiquid : 0n) / Number(monthlyShockedOp), 2)
        : null;

    // Break-even / rupture analysis: max income drop % before free capital turns negative
    const baseFreeCap = toBigIntSafe(baseMcam.annual.projectedFreeCapitalMinor);
    const maxIncomeDropPct = baseAnnualIncome > 0n
        ? round((Number(baseFreeCap) / Number(baseAnnualIncome)) * 100, 2)
        : 0;
    const maxExpenseIncreasePct = baseOperating > 0n
        ? round((Number(baseFreeCap) / Number(baseOperating)) * 100, 2)
        : 0;

    return {
        assumptions,
        base: {
            annualIncome: fromMinorUnits(baseAnnualIncome),
            annualOperating: fromMinorUnits(baseOperating),
            annualCommitments: fromMinorUnits(baseOperating + baseFundContrib + baseMargin),
            annualFreeCapital: fromMinorUnits(baseFreeCap)
        },
        stressed: {
            annualIncomeMinor: shockedIncome.toString(),
            annualOperatingMinor: shockedOperating.toString(),
            annualCommitmentsMinor: shockedCommitments.toString(),
            annualFreeCapitalMinor: shockedFreeCapital.toString(),
            monthlyFreeCapitalMinor: scaleMinorHalfUp(shockedFreeCapital, 1n, 12n).toString(),
            projectedEndLiquidMinor: projectedEndLiquid.toString(),
            scenarioYieldMinor: yieldMinor.toString(),
            annualIncome: fromMinorUnits(shockedIncome),
            annualOperating: fromMinorUnits(shockedOperating),
            annualCommitments: fromMinorUnits(shockedCommitments),
            annualFreeCapital: fromMinorUnits(shockedFreeCapital),
            monthlyFreeCapital: fromMinorUnits(scaleMinorHalfUp(shockedFreeCapital, 1n, 12n)),
            projectedEndLiquid: fromMinorUnits(projectedEndLiquid),
            scenarioYield: fromMinorUnits(yieldMinor),
            coverageMonthsAfter,
            isDeficit: shockedFreeCapital < 0n,
            reserveDepleted: projectedEndLiquid < 0n
        },
        delta: {
            freeCapitalDeltaMinor: (shockedFreeCapital - baseFreeCap).toString(),
            freeCapitalDelta: fromMinorUnits(shockedFreeCapital - baseFreeCap)
        },
        rupturePoints: {
            maxIncomeDropPctBeforeDeficit: maxIncomeDropPct,
            maxOperatingExpenseIncreasePctBeforeDeficit: maxExpenseIncreasePct,
            reserveTargetMinor: toBigIntSafe(emergencyReserveTargetMinor).toString(),
            emergencyReserveMinor: toBigIntSafe(emergencyReserveMinor).toString()
        }
    };
};

export default {
    NON_ECONOMIC_INCOME_CLASSES,
    COVERAGE_TIERS_MONTHS,
    toBigIntSafe,
    scaleMinorHalfUp,
    convertMinorCurrency,
    pctFromMinor,
    doDateRangesOverlap,
    validateConceptVersionOverlap,
    computeIncomeItemDeductions,
    computeIncomeMonthlyArrays,
    computeIncomeProjections,
    computeVehicularFuelMonthlyMinor,
    computeFxSubscriptionsMonthlyMinor,
    computeExpenseMonthlyArray,
    computeMcamSummary,
    computeFundBalanceMinor,
    auditFundsBacking,
    computeLiquidityResilience,
    previewCapitalAllocation,
    computeVarianceMetrics,
    computeAnnualForecast,
    computeMpiIndex,
    runDeterministicStressTest
};
