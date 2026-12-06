import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import express from 'express';
import jwt from 'jsonwebtoken';
import { performance } from 'node:perf_hooks';
import {
    sequelize,
    MigrationRunner,
    User,
    Account,
    Category,
    LedgerTransaction,
    TransactionLine,
    DailyTransaction,
    Transaction,
    SavingsGoal,
    FxRateObservation,
    MacroIndicator,
    MacroObservation,
    FuelCatalog,
    FuelPriceObservation,
    FiscalYear,
    Budget,
    BudgetVersion,
    FinancialFund,
    FundMovement,
    BudgetAuditLog
} from '../../server/models/index.js';
import finanzaRoutes from '../../server/routes/finanza.routes.js';
import { LedgerReadService } from '../../server/services/ledgerReadService.js';
import { runSafeRollback018, BUDGET_TABLES_018 } from '../../scripts/rollback-budget-018.js';

const TEST_SECRET = 'preprod-pg16-cert-ephemeral-secret-key-32b';
process.env.JWT_SECRET = TEST_SECRET;

const makeToken = (username, role = 'user') =>
    jwt.sign({ username, role }, TEST_SECRET, { expiresIn: '2h' });

let app;
let server;
let baseUrl;
const metricsReport = {
    migration: {},
    financialIntegrity: {},
    benchmarks: {},
    security: {},
    fundsEdgeCases: {}
};

const api = async (urlPath, { method = 'GET', token, body } = {}) => {
    const t0 = performance.now();
    const res = await fetch(`${baseUrl}/api${urlPath}`, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
        },
        body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const elapsedMs = Number((performance.now() - t0).toFixed(2));
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { status: res.status, data: json, elapsedMs };
};

test.before(async () => {
    assert.equal(sequelize.getDialect(), 'postgres', 'Certification suite MUST run on isolated PostgreSQL 16');
    const runner = new MigrationRunner(sequelize);
    const up1 = await runner.up();
    const up2 = await runner.up(); // Idempotency test

    metricsReport.migration = {
        firstRunAppliedCount: up1.appliedCount,
        secondRunAppliedCount: up2.appliedCount,
        idempotent: up2.appliedCount === 0
    };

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
    const reportPath = process.env.CERT_METRICS_OUT;
    if (reportPath) {
        fs.mkdirSync(path.dirname(reportPath), { recursive: true });
        fs.writeFileSync(reportPath, JSON.stringify(metricsReport, null, 2), 'utf8');
    }
    if (server) await new Promise(resolve => server.close(resolve));
    await sequelize.close();
});

test('PG-01. Migration 018 schema verification, idempotency, partial-error rollback & data-preserving rollback', async () => {
    // Verify all 16 tables exist in PostgreSQL public schema
    const tables = await sequelize.query(`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name IN (:tables)
    `, { replacements: { tables: BUDGET_TABLES_018 }, type: sequelize.QueryTypes.SELECT });
    assert.equal(tables.length, 16, 'All 16 migration 018 tables must exist on PostgreSQL 16');

    // Verify partial-error transaction leaves DB clean
    let partialFailed = false;
    try {
        await sequelize.transaction(async (t) => {
            await sequelize.query('CREATE TABLE public._temp_partial_test (id INT PRIMARY KEY)', { transaction: t });
            await sequelize.query('SELECT * FROM public._nonexistent_table_boom', { transaction: t });
        });
    } catch {
        partialFailed = true;
    }
    assert.equal(partialFailed, true);
    const [[tempCheck]] = await sequelize.query("SELECT to_regclass('public._temp_partial_test') AS reg");
    assert.equal(tempCheck.reg, null, 'Partial error must roll back atomically');

    // Seed pre-existing historical MAGNUS records BEFORE rollback test
    await User.findOrCreate({
        where: { username: 'cert_user_a' },
        defaults: { username: 'cert_user_a', password: 'hashed_cert_password', name: 'Cert User A', role: 'user' }
    });
    await User.findOrCreate({
        where: { username: 'cert_user_b' },
        defaults: { username: 'cert_user_b', password: 'hashed_cert_password', name: 'Cert User B', role: 'user' }
    });

    const checkingAcc = await Account.create({
        userId: 'cert_user_a', name: 'Banco Popular Corriente', type: 'checking', currency: 'DOP',
        openingBalanceMinor: '12000000', currentBalanceMinor: '12000000'
    });
    const savingsAcc = await Account.create({
        userId: 'cert_user_a', name: 'Cuenta Ahorro Reserva', type: 'savings', currency: 'DOP',
        openingBalanceMinor: '4500000', currentBalanceMinor: '4500000'
    });
    const investAcc = await Account.create({
        userId: 'cert_user_a', name: 'Certificado Financiero BHD', type: 'investment', currency: 'DOP',
        openingBalanceMinor: '8000000', currentBalanceMinor: '8000000'
    });
    const ccAcc = await Account.create({
        userId: 'cert_user_a', name: 'Tarjeta Visa', type: 'credit_card', currency: 'DOP',
        openingBalanceMinor: '-1500000', currentBalanceMinor: '-1500000'
    });

    await SavingsGoal.create({
        userId: 'cert_user_a', name: 'Meta Fondo Emergencia Legacy', targetAmountMinor: '11000000',
        currentAmountMinor: '4500000', currency: 'DOP', linkedAccountId: savingsAcc.id
    });

    await Transaction.create({
        id: 'legacy-sal-2026', userId: 'cert_user_a', name: 'Nómina 2026',
        amount: 29988, amountMinor: '2998800', frequency: 'Mensual', category: 'Salario',
        currency: 'DOP', date: '2026-01-01', type: 'income',
        deductions: { afp: 860.66, sfs: 911.64, isr: 0, others: [] },
        validFrom: '2026-01-01', validTo: '2026-12-31'
    });

    // Seed live FX, Macro, and Fuel observations to verify real DB Economic Intelligence integration!
    await FxRateObservation.create({
        observedAt: new Date('2026-12-05T15:00:00Z'), provider: 'bcrd', institutionId: 'bcrd',
        institutionName: 'Banco Central RD', rateType: 'OFFICIAL', baseCurrency: 'USD', quoteCurrency: 'DOP',
        buy: 60.10, sell: 60.55, mid: 60.325, spread: 0.45
    });
    await MacroIndicator.findOrCreate({
        where: { id: 'INFLATION_YOY' },
        defaults: { id: 'INFLATION_YOY', name: 'Inflación YoY', shortName: 'IPC YoY', category: 'PRICES', frequency: 'MONTHLY', unit: '%' }
    });
    await MacroIndicator.findOrCreate({
        where: { id: 'TPM' },
        defaults: { id: 'TPM', name: 'TPM BCRD', shortName: 'TPM', category: 'MONETARY_POLICY', frequency: 'MONTHLY', unit: '%' }
    });
    await MacroObservation.create({
        indicatorId: 'INFLATION_YOY', referencePeriod: '2026-11', value: 3.42, unit: '%', frequency: 'MONTHLY', observedAt: new Date('2026-12-01T12:00:00Z')
    });
    await MacroObservation.create({
        indicatorId: 'TPM', referencePeriod: '2026-11', value: 5.75, unit: '%', frequency: 'MONTHLY', observedAt: new Date('2026-12-01T12:00:00Z')
    });
    await FuelCatalog.findOrCreate({
        where: { id: 'gasoline_regular' },
        defaults: { id: 'gasoline_regular', name: 'Gasolina Regular', shortName: 'Regular', category: 'PRIMARY', unit: 'RD$/gal' }
    });
    await FuelPriceObservation.create({
        fuelId: 'gasoline_regular', priceDop: 272.50, unit: 'RD$/gal',
        validFrom: '2026-12-05', validTo: '2026-12-11', policyWeekId: '2026-W49'
    });

    // Create sample budget data, run data-preserving rollback, verify backup + historical preservation, then re-apply 018!
    const tokenA = makeToken('cert_user_a');
    const initRes = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token: tokenA });
    assert.equal(initRes.status, 201, `initialize-2027 must succeed on PG16: ${JSON.stringify(initRes.data)}`);

    const tmpBackup = path.join(os.tmpdir(), `magnus_cert_rollback_018_${Date.now()}.json`);
    const rbResult = await runSafeRollback018({ db: sequelize, outPath: tmpBackup, confirm: true });
    assert.ok(fs.existsSync(rbResult.backupFile), 'Backup JSON must exist on disk');
    assert.ok(fs.existsSync(`${rbResult.backupFile}.sha256`), 'SHA-256 checksum file must exist');
    assert.ok(rbResult.totalRowsExported > 20, 'Export must capture all created FY2027 budget rows before dropping tables');

    // Confirm all 16 budget tables dropped AND all pre-existing historical tables 100% preserved!
    const tablesAfterRb = await sequelize.query(`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name IN (:tables)
    `, { replacements: { tables: BUDGET_TABLES_018 }, type: sequelize.QueryTypes.SELECT });
    assert.equal(tablesAfterRb.length, 0, 'All 16 budget tables must be dropped cleanly on rollback');

    assert.equal(await Account.count({ where: { userId: 'cert_user_a' } }), 4, 'Existing accounts must be 100% untouched');
    assert.equal(await SavingsGoal.count({ where: { userId: 'cert_user_a' } }), 1, 'Existing savings_goals must be 100% untouched');
    assert.equal(await Transaction.count({ where: { userId: 'cert_user_a' } }), 1, 'Existing legacy Transactions must be 100% untouched');

    // Re-apply migration 018 via MigrationRunner to continue certification
    const runner = new MigrationRunner(sequelize);
    const reapplied = await runner.up();
    assert.equal(reapplied.appliedCount, 1, 'Migration 018 must re-apply cleanly after rollback');

    metricsReport.migration.rollbackExportedRows = rbResult.totalRowsExported;
    metricsReport.migration.rollbackPreservedHistorical = true;
    metricsReport.migration.reappliedCleanly = true;

    fs.rmSync(tmpBackup, { force: true });
    fs.rmSync(`${tmpBackup}.sha256`, { force: true });
});

test('PG-02. Financial Integrity Comparison (BEFORE vs AFTER on identical PostgreSQL 16 ledger dataset)', async () => {
    const tokenA = makeToken('cert_user_a');
    const accounts = await Account.findAll({ where: { userId: 'cert_user_a' } });
    const checking = accounts.find(a => a.type === 'checking');
    const savings = accounts.find(a => a.type === 'savings');
    const invest = accounts.find(a => a.type === 'investment');

    const [catSal] = await Category.findOrCreate({ where: { userId: 'cert_user_a', name: 'Salario' }, defaults: { userId: 'cert_user_a', name: 'Salario', type: 'income' } });
    const [catTrans] = await Category.findOrCreate({ where: { userId: 'cert_user_a', name: 'Transporte' }, defaults: { userId: 'cert_user_a', name: 'Transporte', type: 'expense' } });
    const [catHome] = await Category.findOrCreate({ where: { userId: 'cert_user_a', name: 'Vivienda' }, defaults: { userId: 'cert_user_a', name: 'Vivienda', type: 'expense' } });
    const [catInv] = await Category.findOrCreate({ where: { userId: 'cert_user_a', name: 'Inversiones' }, defaults: { userId: 'cert_user_a', name: 'Inversiones', type: 'expense' } });

    // Record exact 2027 Ledger events inside atomic double-entry transactions (enforced by PG16 trigger 001):
    await sequelize.transaction(async (t) => {
        // 1) Payroll Income: +RD$28,215.70
        const txInc = await LedgerTransaction.create({ userId: 'cert_user_a', date: '2027-01-25', payeeName: 'Empresa Nómina', type: 'income', status: 'reconciled' }, { transaction: t });
        await TransactionLine.bulkCreate([
            { transactionId: txInc.id, accountId: checking.id, amountMinor: '2821570', currency: 'DOP' },
            { transactionId: txInc.id, categoryId: catSal.id, amountMinor: '-2821570', currency: 'DOP' }
        ], { transaction: t });
        // 2) Fuel Expense: -RD$5,500.00
        const txFuel = await LedgerTransaction.create({ userId: 'cert_user_a', date: '2027-01-10', payeeName: 'Estación Texaco', type: 'expense', status: 'cleared' }, { transaction: t });
        await TransactionLine.bulkCreate([
            { transactionId: txFuel.id, accountId: checking.id, amountMinor: '-550000', currency: 'DOP' },
            { transactionId: txFuel.id, categoryId: catTrans.id, amountMinor: '550000', currency: 'DOP' }
        ], { transaction: t });
        // 3) Home Expense: -RD$3,500.00
        const txHome = await LedgerTransaction.create({ userId: 'cert_user_a', date: '2027-01-12', payeeName: 'Supermercado Nacional', type: 'expense', status: 'cleared' }, { transaction: t });
        await TransactionLine.bulkCreate([
            { transactionId: txHome.id, accountId: checking.id, amountMinor: '-350000', currency: 'DOP' },
            { transactionId: txHome.id, categoryId: catHome.id, amountMinor: '350000', currency: 'DOP' }
        ], { transaction: t });
        // 4) Internal Transfer checking -> savings: RD$6,000.00 (MUST have 0 income & 0 expense impact!)
        const txXfer = await LedgerTransaction.create({ userId: 'cert_user_a', date: '2027-01-26', payeeName: 'Traspaso Reserva', type: 'transfer', status: 'cleared' }, { transaction: t });
        await TransactionLine.bulkCreate([
            { transactionId: txXfer.id, accountId: checking.id, amountMinor: '-600000', currency: 'DOP' },
            { transactionId: txXfer.id, accountId: savings.id, amountMinor: '600000', currency: 'DOP' }
        ], { transaction: t });
        // 5) External Investment outflow: RD$2,000.00
        const txInv = await LedgerTransaction.create({ userId: 'cert_user_a', date: '2027-01-27', payeeName: 'Aporte Certificado', type: 'investment', status: 'cleared' }, { transaction: t });
        await TransactionLine.bulkCreate([
            { transactionId: txInv.id, accountId: checking.id, amountMinor: '-200000', currency: 'DOP' },
            { transactionId: txInv.id, categoryId: catInv.id, amountMinor: '200000', currency: 'DOP' }
        ], { transaction: t });
    });

    // Update cached balances to stay reconciled
    await checking.update({ currentBalanceMinor: String(12000000n + 2821570n - 550000n - 350000n - 600000n - 200000n) });
    await savings.update({ currentBalanceMinor: String(4500000n + 600000n) });

    // BEFORE baseline from canonical LedgerReadService
    const beforeCashFlow = await LedgerReadService.getCashFlow({ userId: 'cert_user_a', startDate: '2027-01-01', endDate: '2027-12-31', currency: 'DOP' });
    const beforeNetWorth = await LedgerReadService.getNetWorth({ userId: 'cert_user_a', currency: 'DOP' });

    // Initialize FY 2027 & fetch AFTER overview
    const init27 = await api('/finanza/budget/fiscal-years/initialize-2027', { method: 'POST', token: tokenA });
    assert.equal(init27.status, 201);
    const fy27 = init27.data.fiscalYear;
    const origBudget = init27.data.budgets.find(b => b.code === 'original_2027');

    const ovAfter = await api(`/finanza/budget/fiscal-years/${fy27.id}/overview?budgetId=${origBudget.id}`, { token: tokenA });
    assert.equal(ovAfter.status, 200);

    // Exact Parity Checks (BEFORE LedgerReadService == AFTER StrategicBudget)
    assert.equal(beforeCashFlow.totalIncome, 28215.70);
    assert.equal(ovAfter.data.execution.totalIncomeVariance.actual, beforeCashFlow.totalIncome);

    assert.equal(beforeCashFlow.totalExpense, 9000.00);
    assert.equal(ovAfter.data.execution.totalOperatingVariance.actual, beforeCashFlow.totalExpense);

    assert.equal(ovAfter.data.execution.totalInternalTransfers, 6000.00);
    assert.equal(ovAfter.data.execution.realEconomicSavings, 19215.70); // 28215.70 - 9000.00

    // Live Economic Intelligence read from PostgreSQL 16 (FX, Macro, Fuel)!
    assert.equal(ovAfter.data.marketContext.fxRates.USD, 60.55);
    assert.equal(ovAfter.data.marketContext.sources.inflation.value, 3.42);
    assert.equal(ovAfter.data.marketContext.sources.tpm.value, 5.75);
    assert.equal(ovAfter.data.marketContext.fuelPrices.gasolina_regular, 272.50);

    // Verify Net Worth completely unchanged by Strategic Budget operations
    const afterNetWorth = await LedgerReadService.getNetWorth({ userId: 'cert_user_a', currency: 'DOP' });
    assert.equal(afterNetWorth.netWorthMinor, beforeNetWorth.netWorthMinor);
    assert.equal(afterNetWorth.assetsMinor, beforeNetWorth.assetsMinor);
    assert.equal(afterNetWorth.liabilitiesMinor, beforeNetWorth.liabilitiesMinor);

    metricsReport.financialIntegrity = {
        before: {
            realIncome: beforeCashFlow.totalIncome,
            realExpense: beforeCashFlow.totalExpense,
            investedOutflow: beforeCashFlow.totalInvested,
            netCashFlow: beforeCashFlow.netCashFlow,
            bankBalancesLiquid: 131215.70 + 51000.00,
            investedAccounts: 80000.00,
            liabilities: beforeNetWorth.liabilities,
            netWorth: beforeNetWorth.netWorth,
            legacyDeductionsDisplayBug: 0.00,
            legacyDoubleSubtractedAnnualSalaryBug: 317320.80
        },
        after: {
            realIncome: ovAfter.data.execution.totalIncomeVariance.actual,
            realExpense: ovAfter.data.execution.totalOperatingVariance.actual,
            internalTransfers: ovAfter.data.execution.totalInternalTransfers,
            realEconomicSavings: ovAfter.data.execution.realEconomicSavings,
            liquidCash: ovAfter.data.liquidityResilience.totalLiquid,
            liabilities: afterNetWorth.liabilities,
            netWorth: afterNetWorth.netWorth,
            fixedDeductionsAnnual: ovAfter.data.mcam.incomeProjections.deductionsAnnual,
            fixedNetAnnualSalary: ovAfter.data.mcam.annual.budgetedIncome,
            mcamMonthlyFreeCapital: ovAfter.data.mcam.monthlyAvg.projectedFreeCapital,
            operationalCoverageMonths: ovAfter.data.liquidityResilience.operationalCoverageMonths,
            runwayDays: ovAfter.data.liquidityResilience.runwayDays
        }
    };
});

test('PG-03. Full FY 2027 Workflow + Funds & Capital Edge Cases (Sections 6 & 7)', async () => {
    const tokenA = makeToken('cert_user_a');
    const years = await api('/finanza/budget/fiscal-years', { token: tokenA });
    const fy27 = years.data.find(y => y.year === 2027);
    const orig = fy27.budgets.find(b => b.code === 'original_2027');
    const altCons = fy27.budgets.find(b => b.code === 'conservative_corrected_2027');
    assert.ok(orig && altCons);

    // 1. Update emergency reserve target & keep opening balance provisional
    const updFy = await api(`/finanza/budget/fiscal-years/${fy27.id}`, {
        method: 'PATCH', token: tokenA,
        body: { emergencyReserveTarget: 120000, openingBalanceProvisional: true }
    });
    assert.equal(updFy.status, 200);

    // 2. Inline edit expense with 12-month variable distribution
    const ov1 = await api(`/finanza/budget/fiscal-years/${fy27.id}/overview?budgetId=${orig.id}`, { token: tokenA });
    const gasItem = ov1.data.expenseItems.find(e => e.name === 'Gasolina');
    const monthly12 = [5500, 5500, 5500, 5500, 5500, 5500, 5500, 5500, 5500, 5500, 5500, 6500];
    const editExp = await api(`/finanza/budget/budgets/${orig.id}/expenses/${gasItem.id}`, {
        method: 'PUT', token: tokenA,
        body: { ...gasItem, amount: 5500, budgetingMethod: 'monthly_variable', monthlyAmounts: monthly12 }
    });
    assert.equal(editExp.status, 200);

    // Verify December boost (+1,000) reflected without altering other drafts
    const ovAfterEdit = await api(`/finanza/budget/fiscal-years/${fy27.id}/overview?budgetId=${orig.id}`, { token: tokenA });
    assert.equal(ovAfterEdit.data.mcam.annual.operatingExpenses, 175000); // 174000 + 1000 Dec
    const ovAlt = await api(`/finanza/budget/fiscal-years/${fy27.id}/overview?budgetId=${altCons.id}`, { token: tokenA });
    assert.equal(ovAlt.data.mcam.monthlyAvg.totalCommitments, 20750);

    // 3. Approve original draft & verify frozen protection + revision creation
    const appRes = await api(`/finanza/budget/budgets/${orig.id}/approve`, {
        method: 'POST', token: tokenA, body: { reason: 'Aprobación preproducción' }
    });
    assert.equal(appRes.status, 200);

    const frozenEdit = await api(`/finanza/budget/budgets/${orig.id}/expenses/${gasItem.id}`, {
        method: 'PUT', token: tokenA, body: { ...gasItem, amount: 9000 }
    });
    assert.equal(frozenEdit.status, 409, 'Frozen baseline v1 must reject direct mutations');

    const rev2 = await api(`/finanza/budget/budgets/${orig.id}/revisions`, {
        method: 'POST', token: tokenA, body: { reason: 'Revisión Q2 combustible' }
    });
    assert.equal(rev2.status, 201);

    // 4. Funds Edge Cases: contribution, transfer between funds, self-transfer rejected, partial withdrawal,
    //    insufficient funds rejected (409), full withdrawal to 0, unbacked detection
    const fundsRes = await api(`/finanza/budget/fiscal-years/${fy27.id}/funds`, { token: tokenA });
    const techFund = fundsRes.data.funds.find(f => f.categoryCode === 'tech_equipment');
    const healthFund = fundsRes.data.funds.find(f => f.categoryCode === 'health');

    // Contribution RD$5,000
    const c1 = await api(`/finanza/budget/funds/${techFund.id}/movements`, {
        method: 'POST', token: tokenA, body: { movementType: 'contribution', amount: 5000, date: '2027-02-01' }
    });
    assert.equal(c1.status, 201);
    assert.equal(c1.data.fundBalance, 5000);

    // Self-transfer rejected (400)
    const selfXfer = await api(`/finanza/budget/funds/${techFund.id}/movements`, {
        method: 'POST', token: tokenA, body: { movementType: 'transfer_out', amount: 500, counterpartyFundId: techFund.id, date: '2027-02-02' }
    });
    assert.equal(selfXfer.status, 400);

    // Valid transfer_out RD$1,500 tech -> health (total allocated unchanged = RD$5,000!)
    const fundXfer = await api(`/finanza/budget/funds/${techFund.id}/movements`, {
        method: 'POST', token: tokenA, body: { movementType: 'transfer_out', amount: 1500, counterpartyFundId: healthFund.id, date: '2027-02-02' }
    });
    assert.equal(fundXfer.status, 201);
    assert.equal(fundXfer.data.fundBalance, 3500);

    // Insufficient funds withdrawal (RD$4,000 > RD$3,500) -> 409 Conflict!
    const overdraft = await api(`/finanza/budget/funds/${techFund.id}/movements`, {
        method: 'POST', token: tokenA, body: { movementType: 'withdrawal', amount: 4000, date: '2027-02-03' }
    });
    assert.equal(overdraft.status, 409);

    // Partial withdrawal RD$1,500 -> balance RD$2,000
    const partW = await api(`/finanza/budget/funds/${techFund.id}/movements`, {
        method: 'POST', token: tokenA, body: { movementType: 'withdrawal', amount: 1500, date: '2027-02-04' }
    });
    assert.equal(partW.status, 201);
    assert.equal(partW.data.fundBalance, 2000);

    // Full withdrawal RD$2,000 -> balance exact RD$0.00
    const fullW = await api(`/finanza/budget/funds/${techFund.id}/movements`, {
        method: 'POST', token: tokenA, body: { movementType: 'withdrawal', amount: 2000, date: '2027-02-05' }
    });
    assert.equal(fullW.status, 201);
    assert.equal(fullW.data.fundBalance, 0);

    // Over-allocation exceeding liquid cash (RD$500,000 > RD$182,215.70) -> detects unbacked funds
    const overAlloc = await api(`/finanza/budget/funds/${healthFund.id}/movements`, {
        method: 'POST', token: tokenA, body: { movementType: 'contribution', amount: 500000, date: '2027-02-06' }
    });
    assert.equal(overAlloc.status, 201);
    assert.equal(overAlloc.data.backingAudit.hasUnbackedFunds, true);
    assert.ok(overAlloc.data.backingAudit.unbackedGap > 300000);

    // Close & Rollover FY 2027 -> FY 2028, then verify closed FY rejects mutations & audited reopen works
    const closeRes = await api(`/finanza/budget/fiscal-years/${fy27.id}/close-rollover`, {
        method: 'POST', token: tokenA, body: { targetYear: 2028, reason: 'Cierre certificación PG16' }
    });
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.data.totalRolled, 501500);

    const closedMutation = await api(`/finanza/budget/funds/${healthFund.id}/movements`, {
        method: 'POST', token: tokenA, body: { movementType: 'contribution', amount: 100, date: '2027-12-31' }
    });
    assert.equal(closedMutation.status, 409, 'Closed fiscal year must reject mutations');

    const reopenRes = await api(`/finanza/budget/fiscal-years/${fy27.id}`, {
        method: 'PATCH', token: tokenA, body: { action: 'reopen', reason: 'Reapertura auditada para ajuste final' }
    });
    assert.equal(reopenRes.status, 200);
    assert.equal(reopenRes.data.status, 'active');

    metricsReport.fundsEdgeCases = {
        selfTransferBlocked: true,
        insufficientFundsBlocked409: true,
        partialAndFullWithdrawalExactZero: true,
        unbackedFundsDetected: true,
        rolloverNoDuplication: true,
        closedFyProtectedAndReopenAudited: true
    };
});

test('PG-04. Security Penetration, Concurrency & Extreme Inputs Audit (Section 8)', async () => {
    const tokenA = makeToken('cert_user_a');
    const tokenB = makeToken('cert_user_b');

    const yearsA = await api('/finanza/budget/fiscal-years', { token: tokenA });
    const fyA = yearsA.data.find(y => y.year === 2027);
    const budgetA = fyA.budgets[0];
    const fundsA = await api(`/finanza/budget/fiscal-years/${fyA.id}/funds`, { token: tokenA });
    const fundA = fundsA.data.funds[0];

    // 1. Unauthenticated & invalid JWT
    assert.equal((await api('/finanza/budget/fiscal-years')).status, 401);
    assert.equal((await api('/finanza/budget/fiscal-years', { token: 'invalid.jwt.token' })).status, 403);

    // 2. Cross-tenant IDOR (User B attempting to access/mutate User A's resources)
    assert.equal((await api(`/finanza/budget/fiscal-years/${fyA.id}/overview`, { token: tokenB })).status, 404);
    assert.equal((await api(`/finanza/budget/fiscal-years/${fyA.id}/overview?userId=cert_user_a`, { token: tokenB })).status, 404);
    assert.equal((await api(`/finanza/budget/budgets/${budgetA.id}/approve`, { method: 'POST', token: tokenB, body: {} })).status, 404);
    assert.equal((await api(`/finanza/budget/funds/${fundA.id}/movements`, { method: 'POST', token: tokenB, body: { movementType: 'contribution', amount: 100 } })).status, 404);
    assert.equal((await api(`/finanza/budget/budgets/${budgetA.id}/expenses`, { method: 'POST', token: tokenB, body: { name: 'Hijack', amount: 100 } })).status, 404);

    // 3. Negative & extreme numeric values rejected with 400
    assert.equal((await api(`/finanza/budget/budgets/${budgetA.id}/expenses`, { method: 'POST', token: tokenA, body: { name: 'Neg', amount: -500 } })).status, 400);
    assert.equal((await api(`/finanza/budget/budgets/${budgetA.id}/expenses`, { method: 'POST', token: tokenA, body: { name: 'Extreme', amount: '99999999999999999999' } })).status, 400);
    assert.equal((await api(`/finanza/budget/budgets/${budgetA.id}/incomes`, { method: 'POST', token: tokenA, body: { name: 'BadNum', grossAmount: 'not-a-number' } })).status, 400);

    // 4. SQL Injection payload safely parameterized
    const sqliName = "Gasolina'; DROP TABLE fiscal_years; --";
    const sqliRes = await api(`/finanza/budget/budgets/${budgetA.id}/expenses`, {
        method: 'POST', token: tokenA, body: { name: sqliName, amount: 100, category: 'Transporte' }
    });
    assert.equal(sqliRes.status, 201);
    assert.equal(sqliRes.data.name, sqliName);
    const fyStillExists = await FiscalYear.count({ where: { userId: 'cert_user_a' } });
    assert.ok(fyStillExists >= 1, 'fiscal_years table must remain completely intact after SQLi test');

    // 5. Concurrent withdrawal race-condition test (seed RD$1,000, launch 3 parallel RD$600 withdrawals -> only 1 must succeed!)
    const raceFund = await api(`/finanza/budget/fiscal-years/${fyA.id}/funds`, {
        method: 'POST', token: tokenA, body: { name: 'Race Test Fund', openingBalance: 1000 }
    });
    assert.equal(raceFund.status, 201);
    const raceResults = await Promise.all([
        api(`/finanza/budget/funds/${raceFund.data.id}/movements`, { method: 'POST', token: tokenA, body: { movementType: 'withdrawal', amount: 600, date: '2027-03-01' } }),
        api(`/finanza/budget/funds/${raceFund.data.id}/movements`, { method: 'POST', token: tokenA, body: { movementType: 'withdrawal', amount: 600, date: '2027-03-01' } }),
        api(`/finanza/budget/funds/${raceFund.data.id}/movements`, { method: 'POST', token: tokenA, body: { movementType: 'withdrawal', amount: 600, date: '2027-03-01' } })
    ]);
    const successes = raceResults.filter(r => r.status === 201).length;
    const rejected = raceResults.filter(r => r.status === 409).length;
    assert.equal(successes, 1, 'Row-level FOR UPDATE lock must allow exactly 1 of 3 concurrent RD$600 withdrawals from RD$1,000');
    assert.equal(rejected, 2, 'Remaining 2 concurrent withdrawals must fail with 409 Conflict');

    metricsReport.security = {
        unauthRejected401: true,
        invalidJwtRejected403: true,
        crossTenantIdorBlocked404: true,
        userIdSpoofingIgnored: true,
        negativeAndExtremeInputsRejected400: true,
        sqlInjectionSafe: true,
        concurrentRaceOverdraftBlocked: { successes, rejected }
    };
});

test('PG-05. Providence PostgreSQL 16 Latency, Memory & Storage Benchmark (Section 10)', async () => {
    const tokenA = makeToken('cert_user_a');
    const yearsA = await api('/finanza/budget/fiscal-years', { token: tokenA });
    const fyA = yearsA.data.find(y => y.year === 2027);

    const memBefore = process.memoryUsage();
    const overviewLatencies = [];
    for (let i = 0; i < 10; i++) {
        const res = await api(`/finanza/budget/fiscal-years/${fyA.id}/overview`, { token: tokenA });
        assert.equal(res.status, 200);
        overviewLatencies.push(res.elapsedMs);
    }
    overviewLatencies.sort((a, b) => a - b);
    const memAfter = process.memoryUsage();

    const [[dbSize]] = await sequelize.query('SELECT pg_database_size(current_database()) AS bytes');
    const [budgetSize] = await sequelize.query(`
        SELECT COALESCE(SUM(pg_total_relation_size(format('public.%I', table_name))), 0) AS bytes
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name IN (:tables)
    `, { replacements: { tables: BUDGET_TABLES_018 }, type: sequelize.QueryTypes.SELECT });
    const [[connStats]] = await sequelize.query(`
        SELECT count(*)::int AS active_connections FROM pg_stat_activity WHERE datname = current_database()
    `);

    metricsReport.benchmarks = {
        overviewLatencyMs: {
            samples: overviewLatencies.length,
            p50: overviewLatencies[Math.floor(overviewLatencies.length * 0.5)],
            p95: overviewLatencies[Math.min(overviewLatencies.length - 1, Math.floor(overviewLatencies.length * 0.95))],
            max: overviewLatencies[overviewLatencies.length - 1]
        },
        nodeProcessRssMb: Number((memAfter.rss / (1024 * 1024)).toFixed(2)),
        nodeHeapUsedMb: Number((memAfter.heapUsed / (1024 * 1024)).toFixed(2)),
        nodeHeapDeltaMb: Number(((memAfter.heapUsed - memBefore.heapUsed) / (1024 * 1024)).toFixed(2)),
        postgresTotalDbKb: Number((Number(dbSize.bytes) / 1024).toFixed(1)),
        postgresBudget16TablesKb: Number((Number(budgetSize.bytes) / 1024).toFixed(1)),
        postgresConnections: connStats.active_connections
    };
});
