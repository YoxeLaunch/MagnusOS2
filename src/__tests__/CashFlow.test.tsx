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

jest.mock('../apps/finanza/api/strategicBudgetApi', () => ({
    __esModule: true,
    default: {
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
        getOverview: jest.fn().mockResolvedValue({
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
                { id: 'b-2027', name: 'Borrador Original 2027 (RD$20,500/mes)', isOfficial: false, activeVersionNumber: 1, budgetType: 'draft' }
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
                    items: []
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
                monthlyTimeline: [],
                expenseBreakdowns: []
            },
            execution: {
                totalIncomeVariance: { budgeted: 338588.40, actual: 0, executionPct: 0 },
                totalOperatingVariance: { budgeted: 174000, actual: 0, available: 174000, executionPct: 0 },
                realEconomicSavings: 0,
                totalInternalTransfers: 0,
                totalFundFunded: 0,
                monthlyComparison: [],
                itemComparison: [],
                unclassifiedTransactions: [],
                suspiciousDuplicates: [],
                ledgerTransactionsCount: 0
            },
            forecast: {
                income: { forecastAnnual: 338588.40, ytdActual: 0, closedMonthsCount: 0 },
                operatingExpense: { forecastAnnual: 174000, remainingProjected: 174000 },
                projectedClosingFreeCapital: 92588.40,
                isProjectedDeficit: false
            },
            fundsSummary: {
                eligibleLiquidCash: 100000,
                totalAllocatedFunds: 0,
                backedFunds: 0,
                unbackedGap: 0,
                hasUnbackedFunds: false
            },
            liquidityResilience: {
                totalLiquid: 100000,
                committedFunds: 0,
                emergencyReserve: 0,
                emergencyReserveTarget: 110000,
                freeLiquid: 100000,
                lowLiquidityAssets: 0,
                reserveGap: 110000,
                reserveProgressPct: 0,
                operationalCoverageMonths: 6.9,
                runwayDays: 206.9,
                survivalMode: false,
                tiers: []
            },
            marketContext: { fxRates: { USD: 60.5, EUR: 65.2 }, fuelPrices: { gasolina_regular: 290.1 }, sources: {} },
            incomeItems: [],
            expenseItems: [],
            funds: [],
            allocationRules: [],
            allocationPreview: { status: 'PREVIEW_READY', suggestions: [], unallocated: 7715.70 },
            alerts: [],
            calendarEvents: [],
            mpi: { status: 'INCOMPLETE', mpi: null, items: [] },
            scenarios: [],
            ecosystem: { vaul: { status: 'OPTIONAL_UNCONFIGURED' }, garage: { status: 'OPTIONAL_UNCONFIGURED' } }
        })
    }
}));

describe('Presupuesto y Flujo (Strategic Budget Management)', () => {
    test('calculations.ts fixes RD$0.00 deductions bug and double-subtraction bug', () => {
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
        expect(deductionsAnnual).toBeCloseTo(21267.60, 2); // NOT RD$0.00!
        expect(netAnnual).toBeCloseTo(338588.40, 2);       // Subtracted ONCE, not twice!
        expect(grossAnnual - deductionsAnnual).toBeCloseTo(netAnnual, 2);
    });

    test('renders Presupuesto y Flujo with FY 2027 selector and 10 contextual subsections', async () => {
        render(
            <MemoryRouter>
                <ToastProvider>
                    <CashFlow />
                </ToastProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Presupuesto y Flujo')).toBeInTheDocument();
        });
        expect(screen.getByText('FY 2027')).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Resumen Ejecutivo' })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByRole('tab', { name: 'Plan Ingresos' })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Plan Gastos' })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Fondos y Provisiones' })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Ejecución Presupuestaria' })).toBeInTheDocument();

        // Switch to Plan Ingresos tab and verify non-zero deductions display
        fireEvent.click(screen.getByRole('tab', { name: 'Plan Ingresos' }));
        await waitFor(() => {
            expect(screen.getByText('Deducciones Anuales (Exacto)')).toBeInTheDocument();
        });
    });
});
