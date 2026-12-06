import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CashFlow } from '../apps/finanza/pages/CashFlow';
import { ToastProvider } from '../shared/context/ToastContext';
import {
    calculateAnnualAmountV2,
    calculateDeductionsAnnualAmountV2,
    calculateGrossAnnualAmountV2
} from '../apps/finanza/utils/calculations';
import '@testing-library/jest-dom';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, fallback?: string) => fallback || key,
        i18n: { changeLanguage: () => new Promise(() => {}) }
    })
}));

jest.mock('recharts', () => {
    const Fake = ({ children }: any) => <div>{children}</div>;
    return {
        ResponsiveContainer: Fake,
        ComposedChart: Fake,
        PieChart: Fake,
        Pie: Fake,
        Cell: Fake,
        Bar: Fake,
        Line: Fake,
        XAxis: Fake,
        YAxis: Fake,
        CartesianGrid: Fake,
        Tooltip: Fake,
        Legend: Fake
    };
});

jest.mock('../apps/finanza/api/finanzaApi', () => ({
    __esModule: true,
    default: {
        cashFlow: {
            getCashFlow: jest.fn().mockResolvedValue({
                period: { startDate: '2027-01-01', endDate: '2027-12-31' },
                currency: 'DOP',
                totalIncomeMinor: '33858840',
                totalExpenseMinor: '17400000',
                totalInvestedMinor: '0',
                netCashFlowMinor: '16458840',
                totalIncome: 338588.40,
                totalExpense: 174000,
                totalInvested: 0,
                netCashFlow: 164588.40,
                transactionCount: 1,
                timeline: []
            })
        }
    }
}));

const mockOverview = {
    fiscalYear: {
        id: 'fy-2027',
        year: 2027,
        startDate: '2027-01-01',
        endDate: '2027-12-31',
        currency: 'DOP',
        status: 'draft',
        openingBalance: 0,
        openingBalanceProvisional: true,
        emergencyReserveTarget: 110000,
        survivalModeEnabled: false
    },
    budget: {
        id: 'b-2027',
        name: 'Borrador Original 2027 (RD$20,500/mes)',
        isOfficial: false,
        activeVersionNumber: 1,
        status: 'draft',
        budgetType: 'draft'
    },
    budgets: [
        { id: 'b-2027', name: 'Borrador Original 2027 (RD$20,500/mes)', isOfficial: false, activeVersionNumber: 1, budgetType: 'draft' },
        { id: 'b-2027-cons', name: 'Escenario Conservador Corregido 2027 (RD$20,750/mes)', isOfficial: false, activeVersionNumber: 1, budgetType: 'alternative' }
    ],
    versions: [],
    mcam: {
        incomeProjections: {
            conservativeAnnual: 338588.40,
            conservativeMonthlyAvg: 28215.70,
            expectedAnnual: 394000,
            expectedMonthlyAvg: 32833.33,
            favorableAnnual: 440205.24,
            favorableMonthlyAvg: 36683.77,
            deductionsAnnual: 21267.60,
            deductionsBreakdown: { afpAnnual: 10327.92, sfsAnnual: 10939.68, isrAnnual: 0, otherAnnual: 0 },
            items: [
                {
                    id: 'inc-1',
                    annualNet: 338588.40,
                    activeMonthsCount: 12,
                    isNonEconomic: false
                }
            ]
        },
        annual: {
            budgetedIncome: 338588.40,
            operatingExpenses: 174000,
            fundContributions: 66000,
            operatingMargin: 6000,
            totalCommitments: 246000,
            projectedFreeCapital: 92588.40,
            reserveAllocations: 0,
            savingsAllocations: 0,
            investmentAllocations: 0,
            unallocatedCapital: 92588.40
        },
        monthlyAvg: {
            budgetedIncome: 28215.70,
            operatingExpenses: 14500,
            fundContributions: 5500,
            operatingMargin: 500,
            totalCommitments: 20500,
            projectedFreeCapital: 7715.70,
            survivalExpense: 15750
        },
        ratios: { committedIncomePct: 72.65, savingsCapacityPct: 46.84, capitalizationRatePct: 19.49, isDeficit: false },
        topCategory: { name: 'Transporte', monthlyAvg: 6750, annual: 81000, sharePct: 32.9 },
        monthlyTimeline: Array.from({ length: 12 }, (_, idx) => ({
            month: idx + 1,
            period: `2027-${String(idx + 1).padStart(2, '0')}`,
            income: 28215.70,
            operating: 14500,
            fundContributions: 5500,
            operatingMargin: 500,
            commitments: 20500,
            freeCapital: 7715.70
        })),
        expenseBreakdowns: [
            { id: 'exp-1', name: 'Gasolina', category: 'Transporte', mcamBucket: 'operating', expenseNature: 'essential', monthlyAvg: 5500, annual: 66000, monthly: Array(12).fill(5500) }
        ]
    },
    execution: {
        totalIncomeVariance: { budgeted: 338588.40, actual: 28215.70, executionPct: 8.33 },
        totalOperatingVariance: { budgeted: 174000, actual: 5500, available: 168500, executionPct: 3.16 },
        realEconomicSavings: 22715.70,
        totalInternalTransfers: 0,
        totalFundFunded: 0,
        monthlyComparison: [],
        itemComparison: [
            { id: 'exp-1', name: 'Gasolina', budgeted: 66000, actual: 5500, absoluteVariance: -60500, available: 60500, executionPct: 8.33, isFavorable: true, transactions: [] }
        ],
        unclassifiedTransactions: [],
        suspiciousDuplicates: [],
        ledgerTransactionsCount: 2
    },
    forecast: {
        income: { forecastAnnual: 338588.40, ytdActual: 28215.70, closedMonthsCount: 1 },
        operatingExpense: { forecastAnnual: 174000, remainingProjected: 168500 },
        projectedClosingFreeCapital: 92588.40,
        isProjectedDeficit: false
    },
    fundsSummary: {
        eligibleLiquidCash: 100000,
        totalAllocatedFunds: 1500,
        backedFunds: 1500,
        unbackedGap: 0,
        hasUnbackedFunds: false
    },
    liquidityResilience: {
        totalLiquid: 100000,
        committedFunds: 1500,
        emergencyReserve: 0,
        emergencyReserveTarget: 110000,
        freeLiquid: 98500,
        lowLiquidityAssets: 0,
        reserveGap: 110000,
        reserveProgressPct: 0,
        operationalCoverageMonths: 6.9,
        runwayDays: 206.9,
        survivalMode: false,
        tiers: [{ months: 1, required: 14500, gap: 0, achieved: true, progressPct: 100 }]
    },
    marketContext: { fxRates: { USD: 60.5, EUR: 65.2 }, fuelPrices: { gasolina_regular: 290.1 }, sources: {} },
    incomeItems: [
        {
            id: 'inc-1', name: 'Nómina neta habitual', category: 'Salario', incomeClass: 'fixed_salary',
            certaintyLevel: 'guaranteed', currency: 'DOP', frequency: 'Mensual',
            grossAmount: 29988, afp: 860.66, sfs: 911.64, isr: 0, otherDeductions: 0, netAmount: 28215.70,
            includeInConservative: true, includeInExpected: true, includeInFavorable: true, expectedWeightPct: 100
        }
    ],
    expenseItems: [
        {
            id: 'exp-1', name: 'Gasolina', category: 'Transporte', subcategory: 'Combustible',
            mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true,
            amount: 5500, currency: 'DOP', frequency: 'Mensual'
        }
    ],
    funds: [
        {
            id: 'fund-1', name: 'Fondo de Equipos y Tecnología', fundType: 'sinking_fund',
            purpose: 'Reposición de equipos', currentBalance: 1500, targetAmount: 36000,
            plannedMonthlyContribution: 1500, priority: 3, progressPct: 4.17
        }
    ],
    allocationRules: [
        { id: 'rule-1', name: 'Prioridad 1: Reserva', priority: 1, ruleType: 'percentage', targetBucket: 'reserve', percentage: 60, fixedAmount: 0 }
    ],
    allocationPreview: { status: 'PREVIEW_READY', suggestions: [], unallocated: 7715.70 },
    alerts: [],
    calendarEvents: [
        { id: 'ev-1', title: 'Nómina Mensual (01/2027)', eventType: 'payroll', eventDate: '2027-01-25', amount: 28215.70 }
    ],
    mpi: { status: 'INCOMPLETE', mpi: null, items: [] },
    scenarios: [
        {
            id: 'sc-base',
            name: 'Escenario Base 2027 (Hipótesis)',
            scenarioType: 'base',
            assumptionsJson: { isPlanningHypothesis: true, nationalInflationPct: 4.5, personalInflationMpiPct: 5.2, gasolinePriceDopPerGallon: 330, usdDopRate: 63.5 }
        }
    ],
    ecosystem: { vaul: { status: 'OPTIONAL_UNCONFIGURED' }, garage: { status: 'OPTIONAL_UNCONFIGURED' } },
    targetLaborIncome: { targetAmount: 32000, currentNetReference: 28215.70 },
    economicHypotheses: {
        vehicle: { model: 'Toyota Corolla 2019', referenceMpg: 31.1, estimatedMonthlyKm: 1000 },
        subscriptions: { digitalSubscriptionsUsd: 92.12, telephonyDop: 1000 },
        mpi2026Provisional: { valuePct: 4.34 }
    },
    historicalBaseline: {
        referenceYear: 2026,
        totalTransactionsAnalyzed: 12,
        completeMonthsCount: 11,
        decemberIncomplete: true,
        completePeriodStats: { monthlyAverageIncome: 28215.70, monthlyMedianIncome: 28215.70, monthlyAverageExpense: 14500, monthlyMedianExpense: 14500 },
        decemberSummary: { txCount: 2, income: 0, expense: 0 },
        domainSlices: { vehicularTotal: 55000, subscriptionsTotal: 44000, incentivesTotal: 20000 },
        totals: { internalTransfers: 15000, savingsAndInvestments: 15000 },
        recurringCategories: [{ category: 'Transporte', activeMonths: 11, monthlyAverage: 5500, monthlyMedian: 5500 }],
        existingSalarySources: [{ id: 'sal-1', name: 'Nómina 2026' }]
    }
};

jest.mock('../apps/finanza/api/strategicBudgetApi', () => {
    const mockApi = {
        listFiscalYears: jest.fn().mockResolvedValue([
            {
                id: 'fy-2027',
                userId: 'testuser',
                year: 2027,
                startDate: '2027-01-01',
                endDate: '2027-12-31',
                currency: 'DOP',
                status: 'draft',
                openingBalanceMinor: '0',
                openingBalance: 0,
                openingBalanceProvisional: true,
                emergencyReserveTargetMinor: '11000000',
                emergencyReserveTarget: 110000,
                survivalModeEnabled: false,
                objectivesJson: []
            }
        ]),
        getOverview: jest.fn().mockImplementation(() => Promise.resolve(mockOverview)),
        preview2027Initialization: jest.fn().mockImplementation(() => Promise.resolve({
            alreadyExists: true,
            hasMissingData: false,
            fiscalYearPreview: { year: 2027, status: 'draft', openingBalanceProvisional: true, emergencyReserveTarget: 110000 },
            incomesPreview: [{ conceptId: 'payroll-primary', name: 'Nómina neta habitual', recurrenceType: 'recurring', guaranteed: true, afpMonthly: 860.66, sfsMonthly: 911.64, netMonthly: 28215.70 }],
            targetLaborIncome: { targetAmount: 32000 },
            existingSalarySources: [],
            drafts: [
                { code: 'original_2027', name: 'Original', totalMonthly: 20500, exists: true, expenses: [{ name: 'Gasolina', monthlyAmount: 5500 }] },
                { code: 'conservative_corrected_2027', name: 'Conservador', totalMonthly: 20750, exists: true, expenses: [{ name: 'Gasolina', monthlyAmount: 6000 }] },
                { code: 'strategic_expanded_2027', name: 'Estratégico', totalMonthly: 22900, exists: true, expenses: [{ name: 'Gasolina', monthlyAmount: 6350 }] }
            ],
            funds: [{ categoryCode: 'emergency_reserve', name: 'Reserva de Emergencia', targetAmount: 110000, exists: true }],
            economicScenarios: [{ scenarioType: 'base', name: 'Escenario Base 2027 (Hipótesis)', assumptions: { nationalInflationPct: 4.5, personalInflationMpiPct: 5.2, gasolinePriceDopPerGallon: 330, usdDopRate: 63.5 }, exists: true }],
            economicHypotheses: mockOverview.economicHypotheses,
            pendingReconciliation: [{ key: 'dec', label: 'Conciliación definitiva de diciembre 2026', classification: 'pendiente_conciliacion' }],
            historical2026Summary: { totalTransactionsAnalyzed: 12, completeMonthsCount: 11, completePeriodStats: { monthlyAverageIncome: 28215.70 } },
            missingCounts: { budgets: 0, funds: 0, scenarios: 0 }
        })),
        listAuditLogs: jest.fn().mockResolvedValue({ total: 1, data: [{ id: 'log-1', userId: 'testuser', action: 'INITIALIZE_2027_BLUEPRINT', entityType: 'fiscal_year', versionNumber: 1, created_at: '2026-12-06T16:00:00Z' }] })
    };
    return {
        __esModule: true,
        default: mockApi,
        strategicBudgetApi: mockApi
    };
});

describe('Presupuesto y Flujo (Strategic Budget Management) — Full 10-Subsection UI Verification', () => {
    test('1. calculations.ts fixes RD$0.00 deductions bug and double-subtraction bug', () => {
        const salaryTx: any = {
            id: 'sal-2027',
            name: 'Nómina habitual',
            amount: 29988,
            frequency: 'Mensual',
            category: 'Salario',
            currency: 'DOP',
            type: 'income',
            deductions: { afp: 860.66, sfs: 911.64, isr: 0, others: [] },
            validFrom: '2027-01-01',
            validTo: '2027-12-31'
        };

        const grossAnnual = calculateGrossAnnualAmountV2(salaryTx, undefined, 2027);
        const deductionsAnnual = calculateDeductionsAnnualAmountV2(salaryTx, undefined, 2027);
        const netAnnual = calculateAnnualAmountV2(salaryTx, undefined, 2027);

        expect(grossAnnual).toBeCloseTo(359856, 2);
        expect(deductionsAnnual).toBeCloseTo(21267.60, 2);
        expect(netAnnual).toBeCloseTo(338588.40, 2);
        expect(grossAnnual - deductionsAnnual).toBeCloseTo(netAnnual, 2);
    });

    test('2. navigates across all 10 subsections and renders live financial controls cleanly', async () => {
        render(
            <MemoryRouter>
                <ToastProvider>
                    <CashFlow />
                </ToastProvider>
            </MemoryRouter>
        );

        // 1. Resumen Ejecutivo + Preview Modal (Section 9)
        await waitFor(() => expect(screen.getByText('Presupuesto y Flujo')).toBeInTheDocument());
        await waitFor(() => expect(screen.getByText('FY 2027')).toBeInTheDocument());
        await waitFor(() => expect(screen.getByText(/Saldo de apertura provisional/i)).toBeInTheDocument());
        fireEvent.click(screen.getByRole('button', { name: /Comparar \/ Completar FY 2027/i }));
        await waitFor(() => expect(screen.getByRole('dialog', { name: /Vista previa de inicialización FY 2027/i })).toBeInTheDocument());
        expect(screen.getByText(/3 Presupuestos Alternativos Independientes/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

        // 2. Planificación Anual (+ Consolidated Budget clone button)
        fireEvent.click(screen.getByRole('tab', { name: 'Planificación Anual' }));
        await waitFor(() => expect(screen.getByText(/Matriz de Planificación Anual/i)).toBeInTheDocument());
        expect(screen.getByText(/Confirmar Apertura/i)).toBeInTheDocument();
        expect(screen.getByText(/Presupuesto Consolidado/i)).toBeInTheDocument();

        // 3. Plan Ingresos (verifies non-zero deductions + target labor income RD$32,000 + inline edit)
        fireEvent.click(screen.getByRole('tab', { name: 'Plan Ingresos' }));
        await waitFor(() => expect(screen.getByText('Deducciones Anuales (Exacto)')).toBeInTheDocument());
        expect(screen.getByText(/Ingreso Laboral Objetivo:/i)).toBeInTheDocument();
        expect(screen.getByText('Nómina neta habitual')).toBeInTheDocument();
        expect(screen.getByLabelText('Editar Nómina neta habitual')).toBeInTheDocument();

        // 4. Plan Gastos (verifies dynamic top category, parametric calculators, inline edit + 12-month matrix)
        fireEvent.click(screen.getByRole('tab', { name: 'Plan Gastos' }));
        await waitFor(() => expect(screen.getByText('Mayor Categoría (Dinámico)')).toBeInTheDocument());
        expect(screen.getByText(/Calculadora Paramétrica de Combustible/i)).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Editar Gasolina'));
        await waitFor(() => expect(screen.getByText(/distribución variable para los 12 meses/i)).toBeInTheDocument());

        // 5. Fondos y Provisiones
        fireEvent.click(screen.getByRole('tab', { name: 'Fondos y Provisiones' }));
        await waitFor(() => expect(screen.getByText('Fondo de Equipos y Tecnología')).toBeInTheDocument());
        expect(screen.getByText('Fondos Respaldados')).toBeInTheDocument();

        // 6. Asignación de Capital
        fireEvent.click(screen.getByRole('tab', { name: 'Asignación de Capital' }));
        await waitFor(() => expect(screen.getByText(/MAGNUS Capital Allocation Model/i)).toBeInTheDocument());
        expect(screen.getByText(/Vista Previa de Distribución/i)).toBeInTheDocument();

        // 7. Ejecución Presupuestaria (+ Flujo Real Ledger)
        fireEvent.click(screen.getByRole('tab', { name: 'Ejecución Presupuestaria' }));
        await waitFor(() => expect(screen.getByText(/Desviaciones por Partida/i)).toBeInTheDocument());
        fireEvent.click(screen.getByRole('button', { name: /Flujo Real \(Ledger\)/i }));
        await waitFor(() => expect(screen.getByText(/PostgreSQL Double-Entry Engine/i)).toBeInTheDocument());

        // 8. Forecast (+ Editable Economic Hypotheses + Read-Only 2026 Historical Baseline)
        fireEvent.click(screen.getByRole('tab', { name: 'Forecast' }));
        await waitFor(() => expect(screen.getByText(/MAGNUS Personal Inflation Index \(MPI\)/i)).toBeInTheDocument());
        expect(screen.getByText(/Hipótesis de Inteligencia Económica/i)).toBeInTheDocument();
        expect(screen.getByText(/Toyota Corolla 2019/i)).toBeInTheDocument();
        expect(screen.getByText(/Referencia Histórica 2026/i)).toBeInTheDocument();
        expect(screen.getByText(/Simulación y Stress Testing Determinista/i)).toBeInTheDocument();

        // 9. Calendario Financiero
        fireEvent.click(screen.getByRole('tab', { name: 'Calendario Financiero' }));
        await waitFor(() => expect(screen.getByText(/Calendario Financiero Inteligente/i)).toBeInTheDocument());
        expect(screen.getByText('Nómina Mensual (01/2027)')).toBeInTheDocument();

        // 10. Histórico y Auditoría
        fireEvent.click(screen.getByRole('tab', { name: 'Histórico y Auditoría' }));
        await waitFor(() => expect(screen.getByText(/Registro de Auditoría Inmutable/i)).toBeInTheDocument());
        await waitFor(() => expect(screen.getByText('INITIALIZE_2027_BLUEPRINT')).toBeInTheDocument());
    });
});
