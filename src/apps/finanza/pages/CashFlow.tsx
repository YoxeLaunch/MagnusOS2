import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
    ArrowRightLeft, ArrowUpCircle, ArrowDownCircle, ShieldCheck, Activity, Calendar,
    LayoutDashboard, Layers, Sliders, TrendingUp, History, FileSpreadsheet, Plus,
    Printer, Download, Sparkles, X, CheckCircle2, Lock
} from 'lucide-react';
import { formatCurrency } from '../utils/calculations';
import { exportToCSV } from '../../../shared/utils/csvExport';
import { PrintOptionsModal, PrintOptions } from '../components/PrintOptionsModal';
import { DatePicker } from '../../../shared/components/ui/DatePicker';
import finanzaApi, { CashFlowResponse } from '../api/finanzaApi';
import strategicBudgetApi, {
    FiscalYearSummary,
    ExecutiveOverviewResponse
} from '../api/strategicBudgetApi';
import { useToast } from '../../../shared/context/ToastContext';

import { ExecutiveSummaryTab } from '../components/budget/ExecutiveSummaryTab';
import { AnnualPlanningTab } from '../components/budget/AnnualPlanningTab';
import { IncomePlanTab } from '../components/budget/IncomePlanTab';
import { ExpensePlanTab } from '../components/budget/ExpensePlanTab';
import { FundsProvisionsTab } from '../components/budget/FundsProvisionsTab';
import { CapitalAllocationTab } from '../components/budget/CapitalAllocationTab';
import { ExecutionControlTab } from '../components/budget/ExecutionControlTab';
import { ForecastIntelligenceTab } from '../components/budget/ForecastIntelligenceTab';
import { FinancialCalendarTab, HistoryAuditTab } from '../components/budget/CalendarAuditTabs';
import { Initialize2027PreviewModal } from '../components/budget/Initialize2027PreviewModal';

type BudgetTabId =
    | 'summary'
    | 'planning'
    | 'incomes'
    | 'expenses'
    | 'funds'
    | 'capital'
    | 'execution'
    | 'forecast'
    | 'calendar'
    | 'audit';

const SUB_TABS: Array<{ id: BudgetTabId; label: string; icon: React.ElementType }> = [
    { id: 'summary', label: 'Resumen Ejecutivo', icon: LayoutDashboard },
    { id: 'planning', label: 'Planificación Anual', icon: FileSpreadsheet },
    { id: 'incomes', label: 'Plan Ingresos', icon: ArrowUpCircle },
    { id: 'expenses', label: 'Plan Gastos', icon: ArrowDownCircle },
    { id: 'funds', label: 'Fondos y Provisiones', icon: Layers },
    { id: 'capital', label: 'Asignación de Capital', icon: Sliders },
    { id: 'execution', label: 'Ejecución Presupuestaria', icon: ShieldCheck },
    { id: 'forecast', label: 'Forecast', icon: TrendingUp },
    { id: 'calendar', label: 'Calendario Financiero', icon: Calendar },
    { id: 'audit', label: 'Histórico y Auditoría', icon: History }
];

const STATUS_BADGE: Record<string, string> = {
    draft: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
    approved: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
    active: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
    closing: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    closed: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
    archived: 'bg-slate-600/20 text-slate-400 border-slate-600/30'
};

export const CashFlow: React.FC = () => {
    const { t } = useTranslation(['cashflow', 'common']);
    const toast = useToast();

    const [activeTab, setActiveTab] = useState<BudgetTabId>('summary');
    const [fiscalYears, setFiscalYears] = useState<FiscalYearSummary[]>([]);
    const [selectedFyId, setSelectedFyId] = useState<string | null>(null);
    const [selectedBudgetId, setSelectedBudgetId] = useState<string | null>(null);
    const [incomeTier, setIncomeTier] = useState<'conservative' | 'expected' | 'favorable'>('conservative');
    const [viewGranularity, setViewGranularity] = useState<'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'ytd'>('annual');
    const [overview, setOverview] = useState<ExecutiveOverviewResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [showPrintModal, setShowPrintModal] = useState(false);
    const [showCreateFyModal, setShowCreateFyModal] = useState(false);
    const [showInitPreviewModal, setShowInitPreviewModal] = useState(false);
    const [initPreviewLoading, setInitPreviewLoading] = useState(false);
    const [initPreviewConfirming, setInitPreviewConfirming] = useState(false);
    const [initPreviewData, setInitPreviewData] = useState<any>(null);
    const [newFyForm, setNewFyForm] = useState({
        year: '2027',
        currency: 'DOP',
        openingBalance: '0',
        openingBalanceProvisional: true,
        emergencyReserveTarget: '110000',
        cloneFromFiscalYearId: ''
    });

    const loadFiscalYears = useCallback(async (preferredFyId?: string) => {
        try {
            const list = await strategicBudgetApi.listFiscalYears();
            setFiscalYears(list);
            if (preferredFyId && list.some(y => y.id === preferredFyId)) {
                setSelectedFyId(preferredFyId);
            } else if (list.length > 0 && (!selectedFyId || !list.some(y => y.id === selectedFyId))) {
                const fy2027 = list.find(y => y.year === 2027);
                setSelectedFyId((fy2027 || list[list.length - 1]).id);
            }
            return list;
        } catch (err: any) {
            setError(err.message || 'Error al cargar ejercicios financieros');
            return [];
        }
    }, [selectedFyId]);

    const loadOverview = useCallback(async (fyId: string, budgetId?: string | null) => {
        setIsLoading(true);
        setError(null);
        try {
            const data = await strategicBudgetApi.getOverview(fyId, {
                budgetId: budgetId || undefined,
                incomeTier
            });
            setOverview(data);
            if (!budgetId && data.budget?.id) {
                setSelectedBudgetId(data.budget.id);
            }
        } catch (err: any) {
            setError(err.message || 'Error al cargar el presupuesto estratégico');
        } finally {
            setIsLoading(false);
        }
    }, [incomeTier]);

    useEffect(() => {
        loadFiscalYears().then((list) => {
            if (!list || list.length === 0) setIsLoading(false);
        });
    }, []);

    useEffect(() => {
        if (selectedFyId) {
            loadOverview(selectedFyId, selectedBudgetId);
        }
    }, [selectedFyId, selectedBudgetId, incomeTier, loadOverview]);

    const handleSelectFy = (fyId: string) => {
        setSelectedFyId(fyId);
        setSelectedBudgetId(null);
    };

    const handleRefresh = async () => {
        await loadFiscalYears(selectedFyId || undefined);
        if (selectedFyId) {
            await loadOverview(selectedFyId, selectedBudgetId);
        }
    };

    const handleOpenInitPreview = async () => {
        setShowInitPreviewModal(true);
        setInitPreviewLoading(true);
        try {
            const preview = await strategicBudgetApi.preview2027Initialization();
            setInitPreviewData(preview);
        } catch (err: any) {
            toast.error(err.message || 'No se pudo cargar la vista previa de FY 2027');
            setShowInitPreviewModal(false);
        } finally {
            setInitPreviewLoading(false);
        }
    };

    const handleInitialize2027 = async () => {
        setInitPreviewConfirming(true);
        try {
            const res = await strategicBudgetApi.initialize2027Blueprint();
            const sum = res.seededSummary;
            const msg = sum && !sum.createdFiscalYear
                ? `FY 2027 complementado sin sobrescribir cambios (+${sum.createdFunds?.length || 0} fondos, +${sum.createdScenarios?.length || 0} escenarios, +${sum.addedIncomes || 0} ingresos, +${sum.addedExpenses || 0} gastos).`
                : 'Ejercicio FY 2027 inicializado con los 3 borradores, 10 fondos y 4 escenarios económicos MAGNUS Intelligence.';
            toast.success(msg);
            setShowInitPreviewModal(false);
            await loadFiscalYears(res.fiscalYear.id);
            setSelectedFyId(res.fiscalYear.id);
            setSelectedBudgetId(res.budgets?.[0]?.id || null);
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setInitPreviewConfirming(false);
        }
    };

    const handleCreateFiscalYear = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const created = await strategicBudgetApi.createFiscalYear({
                year: Number(newFyForm.year),
                currency: newFyForm.currency,
                openingBalance: parseFloat(newFyForm.openingBalance) || 0,
                openingBalanceProvisional: newFyForm.openingBalanceProvisional,
                emergencyReserveTarget: parseFloat(newFyForm.emergencyReserveTarget) || 110000,
                cloneFromFiscalYearId: newFyForm.cloneFromFiscalYearId || undefined
            });
            toast.success(`Ejercicio FY ${created.year} creado correctamente.`);
            setShowCreateFyModal(false);
            await loadFiscalYears(created.id);
            setSelectedFyId(created.id);
            setSelectedBudgetId(null);
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleToggleSurvivalMode = async (enabled: boolean) => {
        if (!selectedFyId) return;
        try {
            await strategicBudgetApi.updateFiscalYear(selectedFyId, { survivalModeEnabled: enabled });
            toast.success(enabled ? 'Modo Supervivencia activado.' : 'Modo Operativo Normal restaurado.');
            await handleRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleExportSummaryCsv = () => {
        if (!overview?.mcam?.expenseBreakdowns) return;
        const rows = overview.mcam.expenseBreakdowns.map((e: any) => ({
            ejercicio: overview.fiscalYear.year,
            presupuesto: overview.budget?.name || '',
            partida: e.name,
            categoria: e.category,
            bloque_mcam: e.mcamBucket,
            naturaleza: e.expenseNature,
            mensual_est: e.monthlyAvg,
            anual_est: e.annual
        }));
        exportToCSV(rows, `magnus-presupuesto-fy${overview.fiscalYear.year}`);
    };

    const handlePrint = (options: PrintOptions) => {
        const params = new URLSearchParams();
        if (options.includeSummary) params.append('summary', 'true');
        if (options.includeBudget) params.append('budget', 'true');
        if (options.includeInvestments) params.append('investments', 'true');
        if (options.includeForecast) params.append('forecast', 'true');
        if (options.includeAccountStatement) {
            params.append('daily', 'true');
            if (options.startDate) params.append('start', options.startDate);
            if (options.endDate) params.append('end', options.endDate);
        }
        window.open(`/finanza/print?${params.toString()}`, '_blank');
        setShowPrintModal(false);
    };

    const has2027 = fiscalYears.some(y => y.year === 2027);

    return (
        <div className="p-4 md:p-8 max-w-[1440px] mx-auto space-y-6 pb-24">
            {/* Institutional Header + Global Fiscal Year Engine Selector */}
            <header className="space-y-4 border-b border-slate-200 dark:border-white/10 pb-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h2 className="text-2xl md:text-3xl font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                                <ArrowRightLeft className="text-theme-gold" size={26} />
                                {t('cashflow:title', 'Presupuesto y Flujo')}
                            </h2>
                            <span className="text-[10px] font-mono uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-theme-gold/15 text-theme-gold border border-theme-gold/30 font-bold">
                                Strategic Budget Management
                            </span>
                            {overview?.fiscalYear && (
                                <span className={`text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full border font-bold ${STATUS_BADGE[overview.fiscalYear.status] || STATUS_BADGE.draft}`}>
                                    FY {overview.fiscalYear.year} · {overview.fiscalYear.status}
                                </span>
                            )}
                            {overview?.budget && (
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center gap-1">
                                    {overview.budget.isOfficial ? <CheckCircle2 size={11} className="text-emerald-500" /> : <Lock size={11} className="text-amber-500" />}
                                    v{overview.budget.activeVersionNumber} · {overview.budget.isOfficial ? 'Oficial' : 'Borrador'}
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Gobernanza presupuestaria multianual, modelo de asignación de capital MCAM, fondos respaldados y control en vivo contra el Ledger.
                        </p>
                    </div>

                    {/* Global Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={handleOpenInitPreview}
                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm transition-all ${
                                has2027
                                    ? 'bg-theme-gold/15 hover:bg-theme-gold/25 text-amber-700 dark:text-theme-gold border border-theme-gold/40'
                                    : 'bg-theme-gold hover:bg-yellow-500 text-slate-950'
                            }`}
                        >
                            <Sparkles size={14} /> {has2027 ? 'Comparar / Completar FY 2027' : 'Inicializar Borradores 2027'}
                        </button>
                        <button
                            onClick={handleExportSummaryCsv}
                            disabled={!overview}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:border-sky-500/40 disabled:opacity-40"
                        >
                            <Download size={14} /> CSV
                        </button>
                        <button
                            onClick={() => setShowPrintModal(true)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:border-theme-gold/50"
                            aria-label="Imprimir Reporte"
                        >
                            <Printer size={14} /> Informe
                        </button>
                    </div>
                </div>

                {/* Fiscal Year Switcher + Income Tier + Granularity Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Selector de ejercicio financiero">
                        {fiscalYears.map(fy => {
                            const active = fy.id === selectedFyId;
                            return (
                                <button
                                    key={fy.id}
                                    onClick={() => handleSelectFy(fy.id)}
                                    className={`px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold transition-all border ${
                                        active
                                            ? 'bg-sky-500/15 border-sky-500/50 text-sky-600 dark:text-sky-400 shadow-sm'
                                            : 'bg-white dark:bg-neutral-900/60 border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                                    }`}
                                >
                                    FY {fy.year}
                                </button>
                            );
                        })}
                        <button
                            onClick={() => setShowCreateFyModal(true)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 border border-dashed border-slate-300 dark:border-white/20"
                        >
                            <Plus size={13} /> Crear ejercicio
                        </button>
                    </div>

                    {overview && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-neutral-900 border border-slate-200 dark:border-white/10">
                                {([
                                    ['conservative', 'Conservador'],
                                    ['expected', 'Esperado'],
                                    ['favorable', 'Favorable']
                                ] as const).map(([tier, label]) => (
                                    <button
                                        key={tier}
                                        onClick={() => setIncomeTier(tier)}
                                        className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                                            incomeTier === tier
                                                ? 'bg-white dark:bg-neutral-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                                                : 'text-slate-500'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>

                            <select
                                value={viewGranularity}
                                onChange={e => setViewGranularity(e.target.value as any)}
                                aria-label="Vista temporal"
                                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-semibold"
                            >
                                <option value="monthly">Vista Mensual</option>
                                <option value="quarterly">Vista Trimestral</option>
                                <option value="semiannual">Vista Semestral</option>
                                <option value="annual">Vista Anual</option>
                                <option value="ytd">Acumulado YTD</option>
                            </select>
                        </div>
                    )}
                </div>

                {/* 10 Contextual Secondary Sub-Navigation Tabs — Grouped & Wrapped on Desktop (No harsh horizontal scrollbar) */}
                <nav
                    className="flex items-center gap-1.5 overflow-x-auto md:overflow-x-visible md:flex-wrap pb-1 md:pb-0 custom-scrollbar"
                    role="tablist"
                    aria-label="Subsecciones de Presupuesto y Flujo"
                >
                    <div className="flex items-center gap-1 flex-nowrap md:flex-wrap">
                        {SUB_TABS.slice(0, 6).map(tab => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                                        active
                                            ? 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-400 shadow-sm'
                                            : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                                    }`}
                                >
                                    <Icon size={13} aria-hidden="true" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                    <span className="hidden md:inline-block h-4 w-px bg-slate-200 dark:bg-white/10 mx-1" aria-hidden="true" />
                    <div className="flex items-center gap-1 flex-nowrap md:flex-wrap">
                        {SUB_TABS.slice(6).map(tab => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                                        active
                                            ? 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-400 shadow-sm'
                                            : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                                    }`}
                                >
                                    <Icon size={13} aria-hidden="true" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                </nav>
            </header>

            {/* Empty Onboarding State (No Fiscal Years Yet) + Direct 2026 Historical Ledger Access */}
            {!isLoading && fiscalYears.length === 0 && (
                <div className="space-y-6">
                    <div className="p-8 md:p-10 rounded-3xl bg-white dark:bg-neutral-900/70 border border-theme-gold/30 text-center space-y-5">
                        <div className="w-14 h-14 mx-auto rounded-2xl bg-theme-gold/15 border border-theme-gold/30 flex items-center justify-center text-theme-gold">
                            <Sparkles size={26} />
                        </div>
                        <div className="max-w-xl mx-auto space-y-2">
                            <h3 className="text-xl font-serif font-bold text-slate-900 dark:text-white">
                                Inicia tu Gobernanza Presupuestaria Estratégica (2027–2030)
                            </h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                Inicializa el ejercicio <strong>FY 2027</strong> con los 3 borradores de referencia MAGNUS Intelligence (Original RD$20,500, Conservador Corregido RD$20,750 y Estratégico Ampliado RD$22,900) o crea un ejercicio desde cero. Ningún borrador se aprueba automáticamente.
                            </p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-3">
                            <button
                                onClick={handleOpenInitPreview}
                                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-theme-gold hover:bg-yellow-500 text-slate-950 font-bold text-sm shadow-lg"
                            >
                                <Sparkles size={16} /> Inicializar Borradores FY 2027
                            </button>
                            <button
                                onClick={() => setShowCreateFyModal(true)}
                                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white/10 text-white font-semibold text-sm"
                            >
                                <Plus size={16} /> Crear Ejercicio desde Cero
                            </button>
                        </div>
                    </div>

                    {/* Preserved 2026 Flujo Real (Ledger) always accessible even without FY 2027 */}
                    <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
                            <div>
                                <h4 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-emerald-500" /> Flujo Real Histórico 2026 (Ledger — Solo Lectura)
                                </h4>
                                <p className="text-xs text-slate-400">
                                    Accesible de forma independiente sin depender de la creación de FY 2027.
                                </p>
                            </div>
                        </div>
                        <LedgerCashFlowView defaultStartDate="2026-01-01" defaultEndDate="2026-12-31" currency="DOP" />
                    </div>
                </div>
            )}

            {/* Loading & Error States */}
            {isLoading && (
                <div className="p-12 text-center text-slate-500 animate-pulse text-sm">
                    <Activity className="animate-spin inline-block mr-2" size={18} />
                    Calculando modelo MCAM, fondos y control presupuestario...
                </div>
            )}

            {error && (
                <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center justify-between">
                    <span>{error}</span>
                    <button onClick={handleRefresh} className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold">
                        Reintentar
                    </button>
                </div>
            )}

            {/* Main Active Tab Content */}
            {!isLoading && overview && (
                <div className="animate-in fade-in duration-200">
                    {activeTab === 'summary' && (
                        <ExecutiveSummaryTab
                            overview={overview}
                            viewGranularity={viewGranularity}
                            onNavigateTab={(tab) => setActiveTab(tab as BudgetTabId)}
                            onToggleSurvivalMode={handleToggleSurvivalMode}
                        />
                    )}
                    {activeTab === 'planning' && (
                        <AnnualPlanningTab
                            overview={overview}
                            selectedBudgetId={selectedBudgetId}
                            onSelectBudget={(id) => setSelectedBudgetId(id)}
                            onRefresh={handleRefresh}
                        />
                    )}
                    {activeTab === 'incomes' && (
                        <IncomePlanTab overview={overview} onRefresh={handleRefresh} />
                    )}
                    {activeTab === 'expenses' && (
                        <ExpensePlanTab overview={overview} onRefresh={handleRefresh} />
                    )}
                    {activeTab === 'funds' && (
                        <FundsProvisionsTab overview={overview} onRefresh={handleRefresh} />
                    )}
                    {activeTab === 'capital' && (
                        <CapitalAllocationTab overview={overview} onRefresh={handleRefresh} />
                    )}
                    {activeTab === 'execution' && (
                        <ExecutionControlTab
                            overview={overview}
                            onRefresh={handleRefresh}
                            ledgerSubView={
                                <LedgerCashFlowView
                                    defaultStartDate={overview.fiscalYear.startDate}
                                    defaultEndDate={overview.fiscalYear.endDate}
                                    currency={overview.fiscalYear.currency}
                                />
                            }
                        />
                    )}
                    {activeTab === 'forecast' && (
                        <ForecastIntelligenceTab overview={overview} onRefresh={handleRefresh} />
                    )}
                    {activeTab === 'calendar' && (
                        <FinancialCalendarTab overview={overview} onRefresh={handleRefresh} />
                    )}
                    {activeTab === 'audit' && (
                        <HistoryAuditTab overview={overview} fiscalYears={fiscalYears} onRefresh={handleRefresh} />
                    )}
                </div>
            )}

            {/* Create Fiscal Year Modal */}
            {showCreateFyModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowCreateFyModal(false)}>
                    <form
                        onSubmit={handleCreateFiscalYear}
                        onClick={e => e.stopPropagation()}
                        className="w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 p-6 space-y-4 shadow-2xl"
                    >
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
                            <h3 className="font-serif font-bold text-lg text-slate-900 dark:text-white">Crear Ejercicio Financiero</h3>
                            <button type="button" onClick={() => setShowCreateFyModal(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
                        </div>
                        <div className="space-y-3 text-xs">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="font-semibold text-slate-500">Año Presupuestario</label>
                                    <input type="number" min={2020} max={2100} required value={newFyForm.year} onChange={e => setNewFyForm({ ...newFyForm, year: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                                </div>
                                <div>
                                    <label className="font-semibold text-slate-500">Moneda Funcional</label>
                                    <select value={newFyForm.currency} onChange={e => setNewFyForm({ ...newFyForm, currency: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                                        <option value="DOP">DOP</option>
                                        <option value="USD">USD</option>
                                        <option value="EUR">EUR</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="font-semibold text-slate-500">Usar ejercicio anterior como plantilla (opcional)</label>
                                <select value={newFyForm.cloneFromFiscalYearId} onChange={e => setNewFyForm({ ...newFyForm, cloneFromFiscalYearId: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                                    <option value="">Desde cero</option>
                                    {fiscalYears.map(fy => (
                                        <option key={fy.id} value={fy.id}>Clonar estructura de FY {fy.year}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="font-semibold text-slate-500">Saldo Inicial</label>
                                    <input type="number" step="0.01" value={newFyForm.openingBalance} onChange={e => setNewFyForm({ ...newFyForm, openingBalance: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                                </div>
                                <div>
                                    <label className="font-semibold text-slate-500">Meta Reserva Emergencia</label>
                                    <input type="number" step="0.01" value={newFyForm.emergencyReserveTarget} onChange={e => setNewFyForm({ ...newFyForm, emergencyReserveTarget: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                                </div>
                            </div>
                            <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                                <input type="checkbox" checked={newFyForm.openingBalanceProvisional} onChange={e => setNewFyForm({ ...newFyForm, openingBalanceProvisional: e.target.checked })} />
                                Marcar saldo de apertura como provisional (pendiente conciliación)
                            </label>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setShowCreateFyModal(false)} className="px-4 py-2 text-xs text-slate-500">Cancelar</button>
                            <button type="submit" className="px-5 py-2 rounded-xl bg-theme-gold text-slate-950 font-bold text-xs">Crear Ejercicio</button>
                        </div>
                    </form>
                </div>
            )}

            {/* Print Modal */}
            <PrintOptionsModal
                isOpen={showPrintModal}
                onClose={() => setShowPrintModal(false)}
                onPrint={handlePrint}
            />

            {/* FY 2027 Initialization Preview & Diff Modal (Section 9) */}
            <Initialize2027PreviewModal
                isOpen={showInitPreviewModal}
                loading={initPreviewLoading}
                confirming={initPreviewConfirming}
                preview={initPreviewData}
                onClose={() => setShowInitPreviewModal(false)}
                onConfirm={handleInitialize2027}
            />
        </div>
    );
};

// --- PRESERVED LEDGER REAL CASH FLOW VIEW (Phase II Unified Read Model) ---
const LedgerCashFlowView: React.FC<{
    defaultStartDate?: string;
    defaultEndDate?: string;
    currency?: 'DOP' | 'USD' | 'EUR';
}> = ({ defaultStartDate = '', defaultEndDate = '', currency = 'DOP' }) => {
    const [startDate, setStartDate] = useState(defaultStartDate);
    const [endDate, setEndDate] = useState(defaultEndDate);
    const [cashFlow, setCashFlow] = useState<CashFlowResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadCashFlow = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const data = await finanzaApi.cashFlow.getCashFlow({
                startDate: startDate || undefined,
                endDate: endDate || undefined,
                currency
            });
            setCashFlow(data);
        } catch (err: any) {
            setError(err.message || 'Error al conectar con LedgerReadService');
        } finally {
            setIsLoading(false);
        }
    }, [startDate, endDate, currency]);

    useEffect(() => {
        loadCashFlow();
    }, [loadCashFlow]);

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-neutral-900/70 p-4 rounded-xl border border-slate-200 dark:border-white/10">
                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                        <ShieldCheck size={14} /> PostgreSQL Double-Entry Engine
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                        Fuente centralizada: LedgerReadService (sin duplicar registros)
                    </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                        type="button"
                        onClick={() => { setStartDate('2026-01-01'); setEndDate('2026-12-31'); }}
                        className={`px-2.5 py-1.5 rounded-lg border font-semibold ${startDate.startsWith('2026') ? 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-400' : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}
                    >
                        Histórico 2026
                    </button>
                    <button
                        type="button"
                        onClick={() => { setStartDate('2027-01-01'); setEndDate('2027-12-31'); }}
                        className={`px-2.5 py-1.5 rounded-lg border font-semibold ${startDate.startsWith('2027') ? 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-400' : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}
                    >
                        Año 2027
                    </button>
                    <button
                        type="button"
                        onClick={() => { setStartDate(''); setEndDate(''); }}
                        className={`px-2.5 py-1.5 rounded-lg border font-semibold ${!startDate && !endDate ? 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-400' : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'}`}
                    >
                        Todo
                    </button>
                    <DatePicker size="sm" align="right" placeholder="Desde" value={startDate} onChange={setStartDate} className="w-36" />
                    <span className="text-xs text-slate-400 font-bold">-</span>
                    <DatePicker size="sm" align="right" placeholder="Hasta" value={endDate} onChange={setEndDate} className="w-36" />
                </div>
            </div>

            {isLoading && (
                <div className="p-10 text-center text-slate-500 animate-pulse text-xs">
                    <Activity className="animate-spin inline-block mr-2" size={16} />
                    Consultando balance y movimientos del Ledger...
                </div>
            )}

            {error && (
                <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/10 text-red-500 text-xs flex items-center justify-between">
                    <span>{error}</span>
                    <button onClick={loadCashFlow} className="px-3 py-1 bg-red-600 text-white rounded-lg font-bold">Reintentar</button>
                </div>
            )}

            {!isLoading && !error && cashFlow && (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                            <div className="text-xs text-slate-500 font-semibold uppercase">Ingresos Reales</div>
                            <div className="text-2xl font-mono font-bold text-emerald-500 mt-1">{formatCurrency(cashFlow.totalIncome, currency)}</div>
                        </div>
                        <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                            <div className="text-xs text-slate-500 font-semibold uppercase">Gastos Operativos</div>
                            <div className="text-2xl font-mono font-bold text-red-500 mt-1">{formatCurrency(cashFlow.totalExpense, currency)}</div>
                        </div>
                        <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                            <div className="text-xs text-slate-500 font-semibold uppercase">Inversiones</div>
                            <div className="text-2xl font-mono font-bold text-amber-500 mt-1">{formatCurrency(cashFlow.totalInvested, currency)}</div>
                        </div>
                        <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                            <div className="text-xs text-slate-500 font-semibold uppercase">Flujo de Caja Neto</div>
                            <div className={`text-2xl font-mono font-bold mt-1 ${BigInt(cashFlow.netCashFlowMinor) >= 0n ? 'text-sky-500' : 'text-red-500'}`}>
                                {formatCurrency(cashFlow.netCashFlow, currency)}
                            </div>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-neutral-900/70 rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                        <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <Calendar size={14} className="text-sky-500" /> Desglose Cronológico de Flujo Diario
                            </span>
                            <span className="text-slate-400">{cashFlow.timeline.length} días con actividad</span>
                        </div>
                        {cashFlow.timeline.length === 0 ? (
                            <div className="p-8 text-center text-slate-400 text-xs">No hay movimientos registrados en el período seleccionado.</div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 border-b border-slate-200 dark:border-white/10">
                                        <tr>
                                            <th className="p-3">Fecha</th>
                                            <th className="p-3 text-right">Ingresos</th>
                                            <th className="p-3 text-right">Gastos</th>
                                            <th className="p-3 text-right">Invertido</th>
                                            <th className="p-3 text-right">Neto Diario</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-white/5 font-mono">
                                        {cashFlow.timeline.map((day) => {
                                            const netMinor = BigInt(day.netMinor);
                                            return (
                                                <tr key={day.date} className="hover:bg-slate-50 dark:hover:bg-white/5">
                                                    <td className="p-3 text-slate-700 dark:text-slate-200">{day.date}</td>
                                                    <td className="p-3 text-right text-emerald-500">{BigInt(day.incomeMinor) > 0n ? formatCurrency(day.income, currency) : '—'}</td>
                                                    <td className="p-3 text-right text-red-500">{BigInt(day.expenseMinor) > 0n ? formatCurrency(day.expense, currency) : '—'}</td>
                                                    <td className="p-3 text-right text-amber-500">{BigInt(day.investedMinor) > 0n ? formatCurrency(day.invested, currency) : '—'}</td>
                                                    <td className={`p-3 text-right font-bold ${netMinor >= 0n ? 'text-sky-500' : 'text-red-500'}`}>{formatCurrency(day.net, currency)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};
