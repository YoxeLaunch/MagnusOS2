import { apiFetch } from '../../../shared/utils/apiFetch';

const BASE = '/api/finanza/budget';

const request = async <T = any>(path: string, options: RequestInit = {}): Promise<T> => {
    const res = await apiFetch(`${BASE}${path}`, {
        ...options,
        headers: {
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...(options.headers || {})
        }
    });
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
    }
    return data as T;
};

export interface FiscalYearSummary {
    id: string;
    userId: string;
    year: number;
    startDate: string;
    endDate: string;
    currency: 'DOP' | 'USD' | 'EUR';
    status: 'draft' | 'approved' | 'active' | 'closing' | 'closed' | 'archived';
    openingBalanceMinor: string;
    openingBalance: number;
    openingBalanceProvisional: boolean;
    emergencyReserveTargetMinor: string;
    emergencyReserveTarget: number;
    survivalModeEnabled: boolean;
    objectivesJson: any[];
    notes?: string;
    budgets?: BudgetSummary[];
    budgetsCount?: number;
    officialBudgetId?: string | null;
}

export interface BudgetSummary {
    id: string;
    fiscalYearId: string;
    name: string;
    code?: string | null;
    budgetType: 'official' | 'draft' | 'alternative' | 'scenario';
    status: 'draft' | 'approved' | 'active' | 'superseded' | 'archived';
    isOfficial: boolean;
    activeVersionNumber: number;
    approvedAt?: string | null;
    notes?: string | null;
}

export interface ExecutiveOverviewResponse {
    fiscalYear: FiscalYearSummary;
    budget: BudgetSummary | null;
    budgets: BudgetSummary[];
    versions: any[];
    mcam: any;
    execution: any;
    forecast: any;
    fundsSummary: any;
    liquidityResilience: any;
    marketContext: any;
    incomeItems: any[];
    expenseItems: any[];
    funds: any[];
    allocationRules: any[];
    allocationPreview: any;
    alerts: any[];
    calendarEvents: any[];
    mpi: any;
    scenarios: any[];
    ecosystem: any;
    historicalBaseline?: any;
    economicHypotheses?: any;
    targetLaborIncome?: any;
    scenarioFundPlans?: Record<string, Record<string, number>>;
    pendingReconciliation?: Array<{ key: string; label: string; classification: string }>;
}

export const strategicBudgetApi = {
    listFiscalYears: () => request<FiscalYearSummary[]>('/fiscal-years'),

    createFiscalYear: (payload: {
        year: number;
        currency?: string;
        openingBalance?: number;
        openingBalanceProvisional?: boolean;
        emergencyReserveTarget?: number;
        cloneFromFiscalYearId?: string;
        budgetName?: string;
        notes?: string;
    }) => request<FiscalYearSummary>('/fiscal-years', { method: 'POST', body: JSON.stringify(payload) }),

    preview2027Initialization: () =>
        request<any>('/fiscal-years/preview-2027'),

    getHistoricalBaseline: (year = 2026) =>
        request<any>(`/historical-baseline?year=${encodeURIComponent(String(year))}`),

    initialize2027Blueprint: () =>
        request<{ fiscalYear: FiscalYearSummary; budgets: BudgetSummary[]; seededSummary?: any }>('/fiscal-years/initialize-2027', {
            method: 'POST'
        }),

    updateEconomicScenario: (fyId: string, scenarioId: string, payload: Record<string, any>) =>
        request<any>(`/fiscal-years/${fyId}/scenarios/${scenarioId}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
        }),

    updateFiscalYear: (fyId: string, payload: Record<string, any>) =>
        request<FiscalYearSummary>(`/fiscal-years/${fyId}`, { method: 'PATCH', body: JSON.stringify(payload) }),

    closeAndRollover: (fyId: string, payload: { targetYear?: number; reason?: string }) =>
        request<any>(`/fiscal-years/${fyId}/close-rollover`, { method: 'POST', body: JSON.stringify(payload) }),

    compareFiscalYears: (yearAId: string, yearBId: string) =>
        request<any>(`/fiscal-years/compare?yearAId=${encodeURIComponent(yearAId)}&yearBId=${encodeURIComponent(yearBId)}`),

    getOverview: (fyId: string, params?: { budgetId?: string; period?: string; incomeTier?: 'conservative' | 'expected' | 'favorable' }) => {
        const search = new URLSearchParams();
        if (params?.budgetId) search.set('budgetId', params.budgetId);
        if (params?.period) search.set('period', params.period);
        if (params?.incomeTier) search.set('incomeTier', params.incomeTier);
        const qs = search.toString() ? `?${search.toString()}` : '';
        return request<ExecutiveOverviewResponse>(`/fiscal-years/${fyId}/overview${qs}`);
    },

    createBudget: (fyId: string, payload: { name: string; budgetType?: string; cloneFromBudgetId?: string; notes?: string }) =>
        request<BudgetSummary>(`/fiscal-years/${fyId}/budgets`, { method: 'POST', body: JSON.stringify(payload) }),

    approveBudget: (budgetId: string, reason?: string) =>
        request<any>(`/budgets/${budgetId}/approve`, { method: 'POST', body: JSON.stringify({ reason }) }),

    createRevision: (budgetId: string, reason: string) =>
        request<any>(`/budgets/${budgetId}/revisions`, { method: 'POST', body: JSON.stringify({ reason }) }),

    createIncomeItem: (budgetId: string, payload: Record<string, any>) =>
        request<any>(`/budgets/${budgetId}/incomes`, { method: 'POST', body: JSON.stringify(payload) }),

    updateIncomeItem: (budgetId: string, itemId: string, payload: Record<string, any>) =>
        request<any>(`/budgets/${budgetId}/incomes/${itemId}`, { method: 'PUT', body: JSON.stringify(payload) }),

    deleteIncomeItem: (budgetId: string, itemId: string) =>
        request<void>(`/budgets/${budgetId}/incomes/${itemId}`, { method: 'DELETE' }),

    createExpenseItem: (budgetId: string, payload: Record<string, any>) =>
        request<any>(`/budgets/${budgetId}/expenses`, { method: 'POST', body: JSON.stringify(payload) }),

    updateExpenseItem: (budgetId: string, itemId: string, payload: Record<string, any>) =>
        request<any>(`/budgets/${budgetId}/expenses/${itemId}`, { method: 'PUT', body: JSON.stringify(payload) }),

    deleteExpenseItem: (budgetId: string, itemId: string) =>
        request<void>(`/budgets/${budgetId}/expenses/${itemId}`, { method: 'DELETE' }),

    createFund: (fyId: string, payload: Record<string, any>) =>
        request<any>(`/fiscal-years/${fyId}/funds`, { method: 'POST', body: JSON.stringify(payload) }),

    recordFundMovement: (fundId: string, payload: Record<string, any>) =>
        request<any>(`/funds/${fundId}/movements`, { method: 'POST', body: JSON.stringify(payload) }),

    createAllocationRule: (fyId: string, payload: Record<string, any>) =>
        request<any>(`/fiscal-years/${fyId}/allocation-rules`, { method: 'POST', body: JSON.stringify(payload) }),

    deleteAllocationRule: (fyId: string, ruleId: string) =>
        request<void>(`/fiscal-years/${fyId}/allocation-rules/${ruleId}`, { method: 'DELETE' }),

    previewAllocation: (fyId: string, payload: { amount: number; incomeType?: string }) =>
        request<any>(`/fiscal-years/${fyId}/allocation-preview`, { method: 'POST', body: JSON.stringify(payload) }),

    linkTransaction: (fyId: string, payload: Record<string, any>) =>
        request<any>(`/fiscal-years/${fyId}/transaction-links`, { method: 'POST', body: JSON.stringify(payload) }),

    createCalendarEvent: (fyId: string, payload: Record<string, any>) =>
        request<any>(`/fiscal-years/${fyId}/calendar-events`, { method: 'POST', body: JSON.stringify(payload) }),

    deleteCalendarEvent: (fyId: string, eventId: string) =>
        request<void>(`/fiscal-years/${fyId}/calendar-events/${eventId}`, { method: 'DELETE' }),

    createMpiItem: (fyId: string, payload: Record<string, any>) =>
        request<any>(`/fiscal-years/${fyId}/mpi-items`, { method: 'POST', body: JSON.stringify(payload) }),

    deleteMpiItem: (fyId: string, itemId: string) =>
        request<void>(`/fiscal-years/${fyId}/mpi-items/${itemId}`, { method: 'DELETE' }),

    runStressTest: (fyId: string, payload: Record<string, any>) =>
        request<any>(`/fiscal-years/${fyId}/stress-test`, { method: 'POST', body: JSON.stringify(payload) }),

    parametricPreview: (payload: Record<string, any>) =>
        request<any>('/parametric-preview', { method: 'POST', body: JSON.stringify(payload) }),

    getActiveGlobalAlerts: () => request<any[]>('/alerts/active'),

    acknowledgeAlert: (alertId: string) =>
        request<any>(`/alerts/${alertId}/acknowledge`, { method: 'PATCH' }),

    updateAlertThresholds: (fyId: string, payload: Record<string, any>) =>
        request<any>(`/fiscal-years/${fyId}/alert-thresholds`, { method: 'PUT', body: JSON.stringify(payload) }),

    listAuditLogs: (fyId: string, limit = 100) =>
        request<{ total: number; data: any[] }>(`/fiscal-years/${fyId}/audit-logs?limit=${limit}`)
};

export default strategicBudgetApi;
