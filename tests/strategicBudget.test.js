import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import {
    initDb,
    sequelize,
    User,
    Account,
    Category,
    LedgerTransaction,
    TransactionLine,
    DailyTransaction,
    FiscalYear,
    Budget,
    BudgetVersion,
    FinancialFund,
    BudgetIncomeItem,
    BudgetExpenseItem,
    BudgetAuditLog,
    toMinorUnitsBigInt
} from '../server/models/index.js';
import finanzaRoutes from '../server/routes/finanza.routes.js';
import {
    computeMcamSummary,
    computeIncomeProjections,
    computeVehicularFuelMonthlyMinor,
    computeFxSubscriptionsMonthlyMinor,
    computeMpiIndex,
    runDeterministicStressTest,
    validateConceptVersionOverlap
} from '../server/services/budget/budgetMathService.js';
import { StrategicBudgetService } from '../server/services/budget/strategicBudgetService.js';

const TEST_SECRET = 'test-strategic-budget-ephemeral-secret-32bytes-ok';
process.env.JWT_SECRET = TEST_SECRET;

const makeToken = (username, role = 'user') =>
    jwt.sign({ username, role }, TEST_SECRET, { expiresIn: '1h' });

let app;
let server;
let baseUrl;

const api = async (path, { method = 'GET', token, body } = {}) => {
    const res = await fetch(`${baseUrl}/api${path}`, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
        },
        body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { status: res.status, data: json };
};

test.before(async () => {
    await initDb();
    app = express();
    app.use(express.json());
    app.use('/api', finanzaRoutes);
    await new Promise(resolve => {
        server = app.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
});

test('1-2. Create FY 2027 without modifying FY 2026 & switch exercises without mixing transactions', async () => {
    const token = makeToken('alice_budget');
    const fy26 = await api('/finanza/budget/fiscal-years', {
        method: 'POST',
        token,
        body: { year: 2026, openingBalance: 50000, openingBalanceProvisional: false }
    });
    assert.equal(fy26.status, 201);

    const fy27 = await api('/finanza/budget/fiscal-years/initialize-2027', {
        method: 'POST',
        token
    });
    assert.equal(fy27.status, 201);

    // Create real Ledger account & transactions in 2026 AND 2027
    const acc = await Account.create({
        userId: 'alice_budget',
        name: 'Cuenta Corriente DOP',
        type: 'checking',
        currency: 'DOP',
        openingBalanceMinor: '15000000',
        currentBalanceMinor: '15000000'
    });
    const catGas = await Category.create({ userId: 'alice_budget', name: 'Transporte', type: 'expense' });

    const tx26 = await LedgerTransaction.create({
        userId: 'alice_budget', date: '2026-06-15', payeeName: 'Bomba 2026', type: 'expense', status: 'cleared'
    });
    await TransactionLine.bulkCreate([
        { transactionId: tx26.id, accountId: acc.id, amountMinor: '-400000', currency: 'DOP' },
        { transactionId: tx26.id, categoryId: catGas.id, amountMinor: '400000', currency: 'DOP' }
    ]);

    const tx27 = await LedgerTransaction.create({
        userId: 'alice_budget', date: '2027-01-15', payeeName: 'Bomba 2027', type: 'expense', status: 'cleared'
    });
    await TransactionLine.bulkCreate([
        { transactionId: tx27.id, accountId: acc.id, amountMinor: '-550000', currency: 'DOP' },
        { transactionId: tx27.id, categoryId: catGas.id, amountMinor: '550000', currency: 'DOP' }
    ]);

    const ov26 = await api(`/finanza/budget/fiscal-years/${fy26.data.id}/overview`, { token });
    const ov27 = await api(`/finanza/budget/fiscal-years/${fy27.data.fiscalYear.id}/overview`, { token });

    assert.equal(ov26.status, 200);
    assert.equal(ov27.status, 200);
    assert.equal(ov26.data.execution.totalOperatingVariance.actual, 4000);
    assert.equal(ov27.data.execution.totalOperatingVariance.actual, 5500);
    assert.equal(ov26.data.fiscalYear.openingBalance, 50000);
    assert.equal(ov27.data.fiscalYear.openingBalanceProvisional, true);
});

test('3. Exact Financial Acceptance Proof (Section 25): RD$28,215.70 net payroll, RD$20,500 commitments => RD$7,715.70 free capital', async () => {
    const token = makeToken('alice_budget');
    const years = await api('/finanza/budget/fiscal-years', { token });
    const fy27 = years.data.find(y => y.year === 2027);
    const originalDraft = fy27.budgets.find(b => b.code === 'original_2027');
    assert.ok(originalDraft, 'Borrador Original 2027 must exist');
    assert.equal(originalDraft.status, 'draft', '2027 blueprints must start as draft, never auto-approved');

    const ov = await api(`/finanza/budget/fiscal-years/${fy27.id}/overview?budgetId=${originalDraft.id}&incomeTier=conservative`, { token });
    assert.equal(ov.status, 200);

    const { annual, monthlyAvg, incomeProjections } = ov.data.mcam;
    // Exact monthly values
    assert.equal(monthlyAvg.budgetedIncome, 28215.70);
    assert.equal(monthlyAvg.operatingExpenses, 14500.00);
    assert.equal(monthlyAvg.fundContributions, 5500.00);
    assert.equal(monthlyAvg.operatingMargin, 500.00);
    assert.equal(monthlyAvg.totalCommitments, 20500.00);
    assert.equal(monthlyAvg.projectedFreeCapital, 7715.70);

    // Exact annual values
    assert.equal(annual.budgetedIncome, 338588.40);
    assert.equal(annual.totalCommitments, 246000.00);
    assert.equal(annual.projectedFreeCapital, 92588.40);

    // Deductions bug regression proof (AFP + SFS MUST NOT be RD$0.00!)
    assert.ok(incomeProjections.deductionsAnnual > 0, 'Deductions must never silently drop to RD$0.00');
    assert.equal(incomeProjections.deductionsBreakdown.afpAnnual, 10327.92); // 860.66 * 12
    assert.equal(incomeProjections.deductionsBreakdown.sfsAnnual, 10939.68); // 911.64 * 12
});

test('4-6. Salary version non-overlap validation & prorated annual income + 3-tier certainty', () => {
    const v1 = {
        id: 'sal-1',
        conceptId: 'payroll-main',
        name: 'Salario Ene-Jun',
        category: 'Salario',
        incomeClass: 'fixed_salary',
        includeInConservative: true,
        includeInExpected: true,
        includeInFavorable: true,
        expectedWeightPct: 100,
        currency: 'DOP',
        grossAmountMinor: '3000000',
        afpMinor: '86100',
        sfsMinor: '91200',
        isrMinor: '0',
        otherDeductionsMinor: '0',
        frequency: 'Mensual',
        validFrom: '2027-01-01',
        validTo: '2027-06-30',
        isActive: true
    };
    const v2Overlapping = {
        conceptId: 'payroll-main',
        name: 'Salario Solapado',
        validFrom: '2027-06-01',
        validTo: '2027-12-31'
    };
    const overlapCheck = validateConceptVersionOverlap([v1], v2Overlapping);
    assert.equal(overlapCheck.valid, false, 'Overlapping salary versions must be rejected');

    const v2Valid = {
        ...v1,
        id: 'sal-2',
        name: 'Salario Jul-Dic',
        grossAmountMinor: '3500000',
        afpMinor: '100450',
        sfsMinor: '106400',
        validFrom: '2027-07-01',
        validTo: '2027-12-31'
    };
    assert.equal(validateConceptVersionOverlap([v1], v2Valid).valid, true);

    const nonEconomicLoanRecovery = {
        id: 'loan-rec-1',
        name: 'Devolución préstamo amigo',
        incomeClass: 'loan_recovery',
        includeInConservative: true,
        includeInExpected: true,
        includeInFavorable: true,
        currency: 'DOP',
        grossAmountMinor: '1000000',
        frequency: 'Anual',
        applicableMonthsJson: [3],
        isActive: true
    };

    const proj = computeIncomeProjections([v1, v2Valid, nonEconomicLoanRecovery], 2027, 'DOP');
    // 6 * (30000 - 1773) + 6 * (35000 - 2068.50) = 169362 + 197589 = 366951.00
    assert.equal(proj.conservativeAnnual, 366951.00);
    // Loan recovery is excluded from economic income and tracked separately
    assert.equal(proj.nonEconomicAnnual, 10000.00);
    assert.equal(proj.deductionsAnnual, 23049.00); // 6*1773 + 6*2068.50
});

test('7-8. Create budget from template, approve & freeze baseline, create revision without altering original', async () => {
    const token = makeToken('bob_governance');
    const init27 = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token });
    const fy27 = init27.data.fiscalYear;
    const origBudget = init27.data.budgets.find(b => b.code === 'original_2027');

    // Approve & freeze v1
    const approved = await api(`/finanza/budget/budgets/${origBudget.id}/approve`, {
        method: 'POST',
        token,
        body: { reason: 'Aprobación oficial FY 2027' }
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.data.version.status, 'frozen');
    assert.equal(approved.data.version.versionNumber, 1);

    // Direct mutation on frozen v1 must be blocked (409)
    const blockedEdit = await api(`/finanza/budget/budgets/${origBudget.id}/expenses`, {
        method: 'POST',
        token,
        body: { name: 'Intento sin revisión', amount: 1000 }
    });
    assert.equal(blockedEdit.status, 409);

    // Create v2 revision — leaves v1 frozen & intact!
    const rev2 = await api(`/finanza/budget/budgets/${origBudget.id}/revisions`, {
        method: 'POST',
        token,
        body: { reason: 'Ajuste combustible Q2' }
    });
    assert.equal(rev2.status, 201);
    assert.equal(rev2.data.version.versionNumber, 2);

    // Now adding expense to v2 succeeds, while v1 snapshot stays unchanged
    const added = await api(`/finanza/budget/budgets/${origBudget.id}/expenses`, {
        method: 'POST',
        token,
        body: { name: 'Peaje adicional', amount: 500, mcamBucket: 'operating', category: 'Transporte' }
    });
    assert.equal(added.status, 201);

    const v1Record = await BudgetVersion.findOne({ where: { budgetId: origBudget.id, versionNumber: 1 } });
    assert.equal(v1Record.status, 'frozen');
    assert.equal(v1Record.totalsJson.totalCommitments, 246000);

    // Clone FY 2028 from FY 2027 template
    const fy28 = await api('/finanza/budget/fiscal-years', {
        method: 'POST',
        token,
        body: { year: 2028, cloneFromFiscalYearId: fy27.id }
    });
    assert.equal(fy28.status, 201);
    const ov28 = await api(`/finanza/budget/fiscal-years/${fy28.data.id}/overview`, { token });
    assert.equal(ov28.status, 200);
    assert.ok(ov28.data.expenseItems.length >= 9, 'Template clone must import active recurring expenses');
});

test('9-12. Sinking Funds: contribution avoids double-counting, withdrawal links Ledger tx, detects unbacked funds', async () => {
    const token = makeToken('carol_funds');
    const init27 = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token });
    const fy27 = init27.data.fiscalYear;

    // Create bank account with RD$5,000 liquid cash
    const acc = await Account.create({
        userId: 'carol_funds',
        name: 'Ahorro Popular',
        type: 'savings',
        currency: 'DOP',
        openingBalanceMinor: '500000',
        currentBalanceMinor: '500000'
    });

    const fundsRes = await api(`/finanza/budget/fiscal-years/${fy27.id}/funds`, { token });
    const techFund = fundsRes.data.funds.find(f => f.categoryCode === 'tech_equipment');
    assert.ok(techFund);

    // Contribution of RD$1,500 -> does NOT create a Ledger expense and stays backed by RD$5,000 cash
    const contrib = await api(`/finanza/budget/funds/${techFund.id}/movements`, {
        method: 'POST',
        token,
        body: { movementType: 'contribution', amount: 1500, date: '2027-01-31', notes: 'Aporte enero equipos' }
    });
    assert.equal(contrib.status, 201);
    assert.equal(contrib.data.fundBalance, 1500);
    assert.equal(contrib.data.backingAudit.hasUnbackedFunds, false);

    // Verify Ledger has 0 expenses created by fund contribution (NO double-counting!)
    const ledgerCountBefore = await LedgerTransaction.count({ where: { userId: 'carol_funds' } });
    assert.equal(ledgerCountBefore, 0);

    // Real purchase in Ledger funded by tech fund (RD$1,000) -> linked via withdrawal
    const catTech = await Category.create({ userId: 'carol_funds', name: 'Tecnología', type: 'expense' });
    const ltx = await LedgerTransaction.create({
        userId: 'carol_funds', date: '2027-02-10', payeeName: 'Compra SSD', type: 'expense', status: 'cleared'
    });
    await TransactionLine.bulkCreate([
        { transactionId: ltx.id, accountId: acc.id, amountMinor: '-100000', currency: 'DOP' },
        { transactionId: ltx.id, categoryId: catTech.id, amountMinor: '100000', currency: 'DOP' }
    ]);

    const withdrawal = await api(`/finanza/budget/funds/${techFund.id}/movements`, {
        method: 'POST',
        token,
        body: {
            movementType: 'withdrawal',
            amount: 1000,
            date: '2027-02-10',
            ledgerTransactionId: ltx.id,
            notes: 'Compra SSD financiada por fondo equipos'
        }
    });
    assert.equal(withdrawal.status, 201);
    assert.equal(withdrawal.data.fundBalance, 500);

    // Verify operating expense does NOT double-count the fund-funded outlay
    const ov = await api(`/finanza/budget/fiscal-years/${fy27.id}/overview`, { token });
    assert.equal(ov.data.execution.totalFundFunded, 1000);
    assert.equal(ov.data.execution.totalOperatingVariance.actual, 0);

    // Now allocate RD$10,000 into Emergency Reserve (exceeds remaining RD$4,000 liquid cash!) -> MUST detect unbacked funds!
    const resFund = fundsRes.data.funds.find(f => f.categoryCode === 'emergency_reserve');
    const overContrib = await api(`/finanza/budget/funds/${resFund.id}/movements`, {
        method: 'POST',
        token,
        body: { movementType: 'contribution', amount: 10000, date: '2027-02-15' }
    });
    assert.equal(overContrib.status, 201);
    assert.equal(overContrib.data.backingAudit.hasUnbackedFunds, true);
    assert.equal(overContrib.data.backingAudit.unbackedGap, 6500); // 10500 allocated - 4000 liquid = 6500 unbacked
});

test('13-16. Deficit stays negative (never clamped to 0), unclassified transactions detected, Forecast & Budget vs Actual', async () => {
    const mcamDeficit = computeMcamSummary({
        incomeItems: [{
            id: 'i1', name: 'Salario bajo', incomeClass: 'fixed_salary',
            includeInConservative: true, includeInExpected: true, includeInFavorable: true,
            grossAmountMinor: '1500000', afpMinor: '0', sfsMinor: '0', isrMinor: '0', otherDeductionsMinor: '0',
            currency: 'DOP', frequency: 'Mensual', isActive: true
        }],
        expenseItems: [{
            id: 'e1', name: 'Alquiler y gastos', mcamBucket: 'operating', expenseNature: 'essential',
            amountMinor: '2000000', currency: 'DOP', frequency: 'Mensual', status: 'active'
        }],
        targetYear: 2027
    });
    assert.equal(mcamDeficit.monthlyAvg.projectedFreeCapital, -5000);
    assert.equal(mcamDeficit.annual.projectedFreeCapital, -60000);
    assert.equal(mcamDeficit.ratios.isDeficit, true);

    // Unclassified tx + Forecast via API
    const token = makeToken('dave_control');
    const init27 = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token });
    const fy27 = init27.data.fiscalYear;
    const acc = await Account.create({
        userId: 'dave_control', name: 'Efectivo', type: 'cash', currency: 'DOP',
        openingBalanceMinor: '10000000', currentBalanceMinor: '10000000'
    });
    const catMisc = await Category.create({ userId: 'dave_control', name: 'Cafetería Misc', type: 'expense' });
    const tx = await LedgerTransaction.create({
        userId: 'dave_control', date: '2027-01-20', payeeName: 'Café Especial', type: 'expense', status: 'cleared'
    });
    await TransactionLine.bulkCreate([
        { transactionId: tx.id, accountId: acc.id, amountMinor: '-120000', currency: 'DOP' },
        { transactionId: tx.id, categoryId: catMisc.id, amountMinor: '120000', currency: 'DOP' }
    ]);

    const ov = await api(`/finanza/budget/fiscal-years/${fy27.id}/overview`, { token });
    assert.equal(ov.status, 200);
    assert.equal(ov.data.execution.unclassifiedTransactions.length, 1);
    assert.equal(ov.data.execution.unclassifiedTransactions[0].transactionId, tx.id);
    assert.ok(ov.data.forecast.operatingExpense.forecastAnnual > 0);
});

test('17-18. Year-end closing & fund rollover transfers balances cleanly without duplicating balances', async () => {
    const token = makeToken('eve_rollover');
    const init27 = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token });
    const fy27 = init27.data.fiscalYear;
    const fundsRes = await api(`/finanza/budget/fiscal-years/${fy27.id}/funds`, { token });
    const vehicleFund = fundsRes.data.funds.find(f => f.categoryCode === 'vehicle_maintenance');

    await api(`/finanza/budget/funds/${vehicleFund.id}/movements`, {
        method: 'POST',
        token,
        body: { movementType: 'contribution', amount: 15000, date: '2027-06-01' }
    });

    const closeRes = await api(`/finanza/budget/fiscal-years/${fy27.id}/close-rollover`, {
        method: 'POST',
        token,
        body: { targetYear: 2028, reason: 'Cierre oficial 2027' }
    });
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.data.totalRolled, 15000);

    // Closed FY 2027 must reject re-closing (409 — prevents double rollover!)
    const retryClose = await api(`/finanza/budget/fiscal-years/${fy27.id}/close-rollover`, {
        method: 'POST',
        token,
        body: { targetYear: 2028 }
    });
    assert.equal(retryClose.status, 409);

    // Check closed year fund is zeroed out and 2028 fund has exact RD$15,000 (NO double count!)
    const funds27After = await api(`/finanza/budget/fiscal-years/${fy27.id}/funds`, { token });
    const funds28 = await api(`/finanza/budget/fiscal-years/${closeRes.data.targetFiscalYearId}/funds`, { token });

    const veh27 = funds27After.data.funds.find(f => f.categoryCode === 'vehicle_maintenance');
    const veh28 = funds28.data.funds.find(f => f.categoryCode === 'vehicle_maintenance');
    assert.equal(veh27.currentBalance, 0);
    assert.equal(veh28.currentBalance, 15000);
});

test('19. Strict multi-tenant user_id isolation (IDOR prevention)', async () => {
    const tokenA = makeToken('tenant_a');
    const tokenB = makeToken('tenant_b');

    const fyA = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token: tokenA });
    const fyAId = fyA.data.fiscalYear.id;
    const budgetAId = fyA.data.budgets[0].id;

    // Tenant B must NOT read or mutate Tenant A's fiscal year or budget
    const readAttempt = await api(`/finanza/budget/fiscal-years/${fyAId}/overview`, { token: tokenB });
    assert.equal(readAttempt.status, 404);

    const mutateAttempt = await api(`/finanza/budget/budgets/${budgetAId}/approve`, {
        method: 'POST',
        token: tokenB,
        body: { reason: 'Unauthorized hijack attempt' }
    });
    assert.equal(mutateAttempt.status, 404);

    // Unauthenticated request rejected (401)
    const unauth = await api('/finanza/budget/fiscal-years');
    assert.equal(unauth.status, 401);
});

test('20-23. Parametric Fuel & FX formulas, MPI incomplete/complete handling, Stress Testing, & DailyTransaction compatibility', async () => {
    // Fuel: 1000 km / 1.609344 = 621.3712 miles / 25 MPG = 24.8548 gal * RD$290.10 = RD$7,210.39
    const fuel = computeVehicularFuelMonthlyMinor({ kmPerMonth: 1000, mpg: 25, pricePerGallon: 290.10 });
    assert.equal(Number(fuel.monthlyMinor), 721039);

    // FX Subscriptions: (15 + 20) USD * 61.50 = RD$2,152.50 + 2% fee (43.05) = RD$2,195.55
    const fx = computeFxSubscriptionsMonthlyMinor({ itemsUsd: [15, 20], fxRate: 61.50, feePct: 2 });
    assert.equal(Number(fx.totalDopMinor), 219555);

    // MPI with missing price returns ESTIMATED (never fabricates price!)
    const mpiPartial = computeMpiIndex([
        { id: '1', itemName: 'Gasolina Regular', category: 'Transporte', weightPct: 60, basePriceMinor: '27200', currentPriceMinor: '29010', volumeChangeExcluded: true },
        { id: '2', itemName: 'Internet Fibra', category: 'Servicios', weightPct: 40, basePriceMinor: '250000', currentPriceMinor: null, volumeChangeExcluded: true }
    ]);
    assert.equal(mpiPartial.status, 'ESTIMATED');
    assert.equal(mpiPartial.missingPriceItemsCount, 1);
    assert.equal(mpiPartial.mpi, 106.65);

    // DailyTransaction legacy compatibility preserved
    const token = makeToken('frank_compat');
    await User.create({ username: 'frank_compat', password: 'hashed_test_password', name: 'Frank' });
    await Account.create({
        userId: 'frank_compat',
        name: 'Efectivo',
        type: 'cash',
        currency: 'DOP',
        openingBalanceMinor: '1000000',
        currentBalanceMinor: '1000000'
    });
    const dailyRes = await api('/daily-transactions', {
        method: 'POST',
        token,
        body: { date: '2026-12-06', amount: 1250, description: 'Supermercado prueba', type: 'expense', category: 'Alimentación' }
    });
    assert.equal(dailyRes.status, 201);

    // Net Worth compatibility preserved
    const nwRes = await api('/finanza/wealth/net-worth', { token });
    assert.equal(nwRes.status, 200);
    assert.ok(nwRes.data.netWorthMinor !== undefined);

    // Deterministic Stress Testing with 3 months unemployment
    const baseMcam = computeMcamSummary({
        incomeItems: [{
            id: 'i1', name: 'Nómina', incomeClass: 'fixed_salary',
            includeInConservative: true, includeInExpected: true, includeInFavorable: true,
            grossAmountMinor: '2821570', afpMinor: '0', sfsMinor: '0', isrMinor: '0', otherDeductionsMinor: '0',
            currency: 'DOP', frequency: 'Mensual', isActive: true
        }],
        expenseItems: [{
            id: 'e1', name: 'Operativos', mcamBucket: 'operating', expenseNature: 'essential',
            amountMinor: '1450000', currency: 'DOP', frequency: 'Mensual', status: 'active'
        }],
        targetYear: 2027
    });
    const stress = runDeterministicStressTest({
        baseMcam,
        liquidAssetsMinor: '10000000',
        assumptions: { unemploymentMonths: 3, inflationShockPct: 8 }
    });
    assert.ok(stress.stressed.annualIncome < stress.base.annualIncome);
    assert.ok(stress.stressed.annualOperating > stress.base.annualOperating);
    assert.ok(stress.rupturePoints.maxIncomeDropPctBeforeDeficit > 0);
});

test('26-30. FY 2027 Preliminary Baseline: Preview/Diff, Idempotency without overwrite, 10 funds, 4 economic scenarios & 2026 read-only historical baseline (Dec excluded)', async () => {
    const tokenA = makeToken('grace_baseline');
    const tokenB = makeToken('henry_other');
    await User.create({ username: 'grace_baseline', password: 'hashed_test_password', name: 'Grace' });
    await User.create({ username: 'henry_other', password: 'hashed_test_password', name: 'Henry' });

    const accA = await Account.create({ userId: 'grace_baseline', name: 'Cuenta Grace', type: 'checking', currency: 'DOP', openingBalanceMinor: '5000000', currentBalanceMinor: '5000000' });
    const accB = await Account.create({ userId: 'henry_other', name: 'Cuenta Henry', type: 'checking', currency: 'DOP', openingBalanceMinor: '9999900', currentBalanceMinor: '9999900' });
    const catSal = await Category.create({ userId: 'grace_baseline', name: 'Salario', type: 'income' });
    const catGas = await Category.create({ userId: 'grace_baseline', name: 'Transporte', type: 'expense' });
    const catSalB = await Category.create({ userId: 'henry_other', name: 'Salario', type: 'income' });

    // Seed 2026 Ledger rows for Grace: Jan & Feb complete, Dec incomplete (should NOT distort averages!)
    const addTx = async (userId, accountId, categoryId, date, type, payeeName, amtMinor) => {
        const tx = await LedgerTransaction.create({ userId, date, payeeName, type, status: 'reconciled' });
        const accSign = type === 'income' ? amtMinor : -amtMinor;
        await TransactionLine.bulkCreate([
            { transactionId: tx.id, accountId, amountMinor: String(accSign), currency: 'DOP' },
            { transactionId: tx.id, categoryId, amountMinor: String(-accSign), currency: 'DOP' }
        ]);
    };
    await addTx('grace_baseline', accA.id, catSal.id, '2026-01-25', 'income', 'Nómina Ene', 2821570);
    await addTx('grace_baseline', accA.id, catGas.id, '2026-01-12', 'expense', 'Texaco Gasolina', 500000);
    await addTx('grace_baseline', accA.id, catSal.id, '2026-02-25', 'income', 'Nómina Feb', 2821570);
    await addTx('grace_baseline', accA.id, catGas.id, '2026-02-14', 'expense', 'Texaco Gasolina', 500000);
    // Incomplete December (small partial entries)
    await addTx('grace_baseline', accA.id, catSal.id, '2026-12-02', 'income', 'Ajuste Parcial Dic', 100000);
    await addTx('grace_baseline', accA.id, catGas.id, '2026-12-03', 'expense', 'Texaco Dic', 20000);
    // Other tenant Henry 2026 income (must NEVER leak to Grace!)
    await addTx('henry_other', accB.id, catSalB.id, '2026-01-25', 'income', 'Nómina Henry', 9900000);

    // 1. Preview BEFORE initialization
    const prevBefore = await api('/finanza/budget/fiscal-years/preview-2027', { token: tokenA });
    assert.equal(prevBefore.status, 200);
    assert.equal(prevBefore.data.alreadyExists, false);
    assert.equal(prevBefore.data.drafts.length, 3);
    assert.deepEqual(prevBefore.data.drafts.map(d => d.totalMonthly), [20500, 20750, 22900]);
    assert.equal(prevBefore.data.funds.length, 10);
    assert.equal(prevBefore.data.economicScenarios.length, 4);
    assert.equal(prevBefore.data.targetLaborIncome.targetAmount, 32000);
    assert.equal(prevBefore.data.economicHypotheses.vehicle.model, 'Toyota Corolla 2019');
    assert.equal(prevBefore.data.economicHypotheses.mpi2026Provisional.valuePct, 4.34);

    // 2. Historical baseline 2026 excludes incomplete December from monthly averages & isolates tenants
    const histRes = await api('/finanza/budget/historical-baseline?year=2026', { token: tokenA });
    assert.equal(histRes.status, 200);
    assert.equal(histRes.data.decemberIncomplete, true);
    assert.equal(histRes.data.completeMonthsCount, 2);
    assert.equal(histRes.data.completePeriodStats.monthlyAverageIncome, 28215.70);
    assert.equal(histRes.data.completePeriodStats.monthlyAverageExpense, 5000);
    assert.equal(histRes.data.decemberSummary.income, 1000);
    assert.equal(histRes.data.decemberSummary.expense, 200);

    // 3. Initialize FY 2027: verify 10 funds (all 0 opening/current balance), 3 unapproved drafts, 5 incomes, 10 expenses, 4 scenarios
    const init1 = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token: tokenA });
    assert.equal(init1.status, 201);
    assert.equal(init1.data.funds.length, 10);
    assert.equal(init1.data.scenarios.length, 4);
    for (const f of init1.data.funds) {
        assert.equal(String(f.openingBalanceMinor), '0');
        assert.equal(String(f.currentBalanceMinor), '0');
    }
    for (const b of init1.data.budgets) {
        assert.equal(b.isOfficial, false);
        assert.equal(b.status, 'draft');
    }

    const fy27Id = init1.data.fiscalYear.id;
    const origBudget = init1.data.budgets.find(b => b.code === 'original_2027');
    const ov1 = await api(`/finanza/budget/fiscal-years/${fy27Id}/overview?budgetId=${origBudget.id}`, { token: tokenA });
    assert.equal(ov1.status, 200);
    assert.equal(ov1.data.incomeItems.length, 5);
    assert.equal(ov1.data.expenseItems.length, 10);
    assert.equal(ov1.data.mcam.monthlyAvg.budgetedIncome, 28215.70);
    assert.equal(ov1.data.mcam.monthlyAvg.totalCommitments, 20500);

    // 4. User modifies Gasolina (5500 -> 5900) and Base Scenario USD/DOP (63.50 -> 64.25)
    const gasItem = ov1.data.expenseItems.find(e => e.name === 'Gasolina');
    const editGas = await api(`/finanza/budget/budgets/${origBudget.id}/expenses/${gasItem.id}`, {
        method: 'PUT', token: tokenA, body: { name: gasItem.name, category: gasItem.category, mcamBucket: gasItem.mcamBucket, amount: 5900 }
    });
    assert.equal(editGas.status, 200);

    const baseSc = ov1.data.scenarios.find(s => s.scenarioType === 'base');
    const editSc = await api(`/finanza/budget/fiscal-years/${fy27Id}/scenarios/${baseSc.id}`, {
        method: 'PUT', token: tokenA, body: { assumptions: { usdDopRate: 64.25 } }
    });
    assert.equal(editSc.status, 200);

    // 5. Re-run initialize-2027: MUST be 100% idempotent AND preserve user's edits!
    const init2 = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token: tokenA });
    assert.equal(init2.status, 201);
    assert.equal(init2.data.seededSummary.createdFiscalYear, false);
    assert.equal(init2.data.seededSummary.createdFunds.length, 0);
    assert.equal(init2.data.seededSummary.createdBudgets.length, 0);
    assert.equal(init2.data.seededSummary.createdScenarios.length, 0);

    const ov2 = await api(`/finanza/budget/fiscal-years/${fy27Id}/overview?budgetId=${origBudget.id}`, { token: tokenA });
    assert.equal(ov2.data.expenseItems.find(e => e.id === gasItem.id).amount, 5900, 'User edit to Gasolina MUST NOT be overwritten');
    assert.equal(ov2.data.scenarios.find(s => s.id === baseSc.id).assumptionsJson.usdDopRate, 64.25, 'User edit to Scenario MUST NOT be overwritten');
    assert.equal(ov2.data.funds.length, 10, 'Funds must not duplicate on repeat init');

    // 6. Preview AFTER init reports alreadyExists: true & hasMissingData: false
    const prevAfter = await api('/finanza/budget/fiscal-years/preview-2027', { token: tokenA });
    assert.equal(prevAfter.status, 200);
    assert.equal(prevAfter.data.alreadyExists, true);
    assert.equal(prevAfter.data.hasMissingData, false);

    // 7. Duplicate draft as 4th "MAGNUS FY 2027 — Presupuesto Consolidado" (unapproved)
    const dupRes = await api(`/finanza/budget/fiscal-years/${fy27Id}/budgets`, {
        method: 'POST', token: tokenA,
        body: { name: 'MAGNUS FY 2027 — Presupuesto Consolidado', budgetType: 'alternative', cloneFromBudgetId: origBudget.id }
    });
    assert.equal(dupRes.status, 201);
    assert.equal(dupRes.data.isOfficial, false);
    assert.equal(dupRes.data.status, 'draft');

    // 8. Verify 2026 Ledger rows completely untouched (exact 6 rows for Grace)
    assert.equal(await LedgerTransaction.count({ where: { userId: 'grace_baseline' } }), 6);
});
