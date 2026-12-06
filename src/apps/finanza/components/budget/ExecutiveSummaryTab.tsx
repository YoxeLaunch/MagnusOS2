import React, { useMemo } from 'react';
import {
    ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
    PieChart, Pie, Cell
} from 'recharts';
import {
    TrendingUp, ShieldCheck, AlertTriangle, Wallet, Layers, Target, Activity,
    ArrowRight, CheckCircle2, Flame, Lock, Info
} from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';
import { ExecutiveOverviewResponse } from '../../api/strategicBudgetApi';

interface Props {
    overview: ExecutiveOverviewResponse;
    viewGranularity: 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'ytd';
    onNavigateTab: (tab: string) => void;
    onToggleSurvivalMode: (enabled: boolean) => void;
}

const MONTH_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const PIE_COLORS = ['#ef4444', '#f59e0b', '#64748b', '#10b981', '#0ea5e9', '#D4AF37'];

export const ExecutiveSummaryTab: React.FC<Props> = ({
    overview,
    viewGranularity,
    onNavigateTab,
    onToggleSurvivalMode
}) => {
    const { fiscalYear, mcam, execution, forecast, fundsSummary, liquidityResilience, alerts } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';
    const isMonthlyView = viewGranularity === 'monthly';

    const scaleFactor = useMemo(() => {
        if (viewGranularity === 'monthly') return 1 / 12;
        if (viewGranularity === 'quarterly') return 1 / 4;
        if (viewGranularity === 'semiannual') return 1 / 2;
        return 1;
    }, [viewGranularity]);

    const periodLabel = useMemo(() => {
        const labels: Record<string, string> = {
            monthly: 'Promedio Mensual',
            quarterly: 'Trimestral',
            semiannual: 'Semestral',
            annual: 'Anual Completo',
            ytd: 'Acumulado YTD'
        };
        return labels[viewGranularity] || 'Anual';
    }, [viewGranularity]);

    const chartTimeline = useMemo(() => {
        const months = execution?.monthlyComparison || [];
        if (viewGranularity === 'quarterly') {
            return [0, 1, 2, 3].map(q => {
                const slice = months.slice(q * 3, q * 3 + 3);
                return {
                    label: `Q${q + 1}`,
                    presupuestoIngreso: slice.reduce((s: number, m: any) => s + (m.budgetIncome || 0), 0),
                    realIngreso: slice.reduce((s: number, m: any) => s + (m.actualIncome || 0), 0),
                    presupuestoGasto: slice.reduce((s: number, m: any) => s + (m.budgetOperating || 0), 0),
                    realGasto: slice.reduce((s: number, m: any) => s + (m.actualOperating || 0), 0),
                    capitalLibre: slice.reduce((s: number, m: any) => s + (m.budgetFreeCapital || 0), 0)
                };
            });
        }
        if (viewGranularity === 'semiannual') {
            return [0, 1].map(h => {
                const slice = months.slice(h * 6, h * 6 + 6);
                return {
                    label: `H${h + 1}`,
                    presupuestoIngreso: slice.reduce((s: number, m: any) => s + (m.budgetIncome || 0), 0),
                    realIngreso: slice.reduce((s: number, m: any) => s + (m.actualIncome || 0), 0),
                    presupuestoGasto: slice.reduce((s: number, m: any) => s + (m.budgetOperating || 0), 0),
                    realGasto: slice.reduce((s: number, m: any) => s + (m.actualOperating || 0), 0),
                    capitalLibre: slice.reduce((s: number, m: any) => s + (m.budgetFreeCapital || 0), 0)
                };
            });
        }
        return months.map((m: any, idx: number) => ({
            label: MONTH_LABELS[idx] || m.period,
            presupuestoIngreso: m.budgetIncome || 0,
            realIngreso: m.actualIncome || 0,
            presupuestoGasto: m.budgetOperating || 0,
            realGasto: m.actualOperating || 0,
            capitalLibre: m.budgetFreeCapital || 0
        }));
    }, [execution?.monthlyComparison, viewGranularity]);

    const mcamDistribution = useMemo(() => {
        const a = mcam?.annual || {};
        return [
            { name: 'Gastos Operativos', value: Math.max(0, a.operatingExpenses || 0) },
            { name: 'Fondos y Provisiones', value: Math.max(0, a.fundContributions || 0) },
            { name: 'Margen Operativo', value: Math.max(0, a.operatingMargin || 0) },
            { name: 'Reservas Asignadas', value: Math.max(0, a.reserveAllocations || 0) },
            { name: 'Ahorro / Inversión', value: Math.max(0, (a.savingsAllocations || 0) + (a.investmentAllocations || 0)) },
            { name: 'Capital Libre No Asignado', value: Math.max(0, a.unallocatedCapital || 0) }
        ].filter(x => x.value > 0);
    }, [mcam?.annual]);

    const activeAlerts = (alerts || []).filter((a: any) => a.status === 'active');
    const ann = mcam?.annual || {};
    const avg = mcam?.monthlyAvg || {};
    const val = (annualAmt: number, monthlyAmt?: number) =>
        isMonthlyView && monthlyAmt !== undefined ? monthlyAmt : annualAmt * scaleFactor;

    const freeCapDisplay = val(ann.projectedFreeCapital || 0, avg.projectedFreeCapital);
    const isDeficit = freeCapDisplay < 0;

    return (
        <div className="space-y-6">
            {/* Provisional Opening Balance / Unbacked Funds Notices */}
            <div className="space-y-2">
                {fiscalYear?.openingBalanceProvisional && (
                    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs">
                        <div className="flex items-center gap-2">
                            <Info size={16} className="shrink-0" />
                            <span>
                                <strong>Saldo de apertura provisional (FY {fiscalYear.year}):</strong> Pendiente de conciliación definitiva de diciembre del ejercicio anterior. No duplica activos ni saldos reales.
                            </span>
                        </div>
                        <button
                            onClick={() => onNavigateTab('planning')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-semibold whitespace-nowrap"
                        >
                            Gestionar cierre
                        </button>
                    </div>
                )}

                {fundsSummary?.hasUnbackedFunds && (
                    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                        <div className="flex items-center gap-2">
                            <AlertTriangle size={16} className="shrink-0" />
                            <span>
                                <strong>Advertencia de fondos sin respaldo:</strong> Las asignaciones acumuladas ({formatCurrency(fundsSummary.totalAllocatedFunds, currency)}) exceden la liquidez elegible disponible ({formatCurrency(fundsSummary.eligibleLiquidCash, currency)}) por <strong>{formatCurrency(fundsSummary.unbackedGap, currency)}</strong>.
                            </span>
                        </div>
                        <button
                            onClick={() => onNavigateTab('funds')}
                            className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 font-semibold whitespace-nowrap"
                        >
                            Auditar fondos
                        </button>
                    </div>
                )}
            </div>

            {/* MCAM Primary KPI Strip (Drill-down clickable) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                    onClick={() => onNavigateTab('incomes')}
                    className="text-left p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 hover:border-emerald-500/40 transition-all group"
                >
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <span>Ingreso Presupuestado ({periodLabel})</span>
                        <TrendingUp size={15} className="text-emerald-500" />
                    </div>
                    <div className="mt-2 text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(val(ann.budgetedIncome || 0, avg.budgetedIncome), currency)}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Deducciones: {formatCurrency((mcam?.incomeProjections?.deductionsAnnual || 0) * scaleFactor, currency)}</span>
                        <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-500" />
                    </div>
                </button>

                <button
                    onClick={() => onNavigateTab('expenses')}
                    className="text-left p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 hover:border-red-500/40 transition-all group"
                >
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <span>Gastos Operativos ({periodLabel})</span>
                        <Activity size={15} className="text-red-500" />
                    </div>
                    <div className="mt-2 text-2xl font-mono font-bold text-red-600 dark:text-red-400">
                        {formatCurrency(val(ann.operatingExpenses || 0, avg.operatingExpenses), currency)}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Margen op.: {formatCurrency(val(ann.operatingMargin || 0, avg.operatingMargin), currency)}</span>
                        <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-red-500" />
                    </div>
                </button>

                <button
                    onClick={() => onNavigateTab('funds')}
                    className="text-left p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 hover:border-amber-500/40 transition-all group"
                >
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <span>Fondos y Provisiones ({periodLabel})</span>
                        <Layers size={15} className="text-amber-500" />
                    </div>
                    <div className="mt-2 text-2xl font-mono font-bold text-amber-600 dark:text-amber-400">
                        {formatCurrency(val(ann.fundContributions || 0, avg.fundContributions), currency)}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Compromisos totales: {mcam?.ratios?.committedIncomePct ?? 0}%</span>
                        <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-amber-500" />
                    </div>
                </button>

                <button
                    onClick={() => onNavigateTab('capital')}
                    className={`text-left p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border transition-all group ${
                        isDeficit
                            ? 'border-red-500/50 bg-red-500/5'
                            : 'border-theme-gold/40 hover:border-theme-gold'
                    }`}
                >
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <span>Capital Libre MCAM ({periodLabel})</span>
                        <Wallet size={15} className={isDeficit ? 'text-red-500' : 'text-theme-gold'} />
                    </div>
                    <div className={`mt-2 text-2xl font-mono font-bold ${isDeficit ? 'text-red-600 dark:text-red-400' : 'text-theme-gold'}`}>
                        {formatCurrency(freeCapDisplay, currency)}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{isDeficit ? 'Déficit presupuestario activo' : `Capacidad ahorro: ${mcam?.ratios?.savingsCapacityPct ?? 0}%`}</span>
                        <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-theme-gold" />
                    </div>
                </button>
            </div>

            {/* Secondary Executive Indicators Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10">
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Ejecución Operativa</div>
                    <div className="mt-1 text-lg font-mono font-bold text-slate-900 dark:text-white">
                        {execution?.totalOperatingVariance?.executionPct !== null && execution?.totalOperatingVariance?.executionPct !== undefined
                            ? `${execution.totalOperatingVariance.executionPct}%`
                            : '0.0%'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                        Real: {formatCurrency(execution?.totalOperatingVariance?.actual || 0, currency)}
                    </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10">
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Forecast Cierre Libre</div>
                    <div className={`mt-1 text-lg font-mono font-bold ${forecast?.isProjectedDeficit ? 'text-red-500' : 'text-sky-500'}`}>
                        {formatCurrency(forecast?.projectedClosingFreeCapital || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                        Cierre estimado FY {fiscalYear?.year}
                    </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10">
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Ahorro Económico Real</div>
                    <div className={`mt-1 text-lg font-mono font-bold ${(execution?.realEconomicSavings || 0) >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                        {formatCurrency(execution?.realEconomicSavings || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400">Ingresos ext. − Consumo</div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10">
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Liquidez Disponible</div>
                    <div className="mt-1 text-lg font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(liquidityResilience?.totalLiquid || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                        Cobertura: {liquidityResilience?.operationalCoverageMonths ?? '—'} meses
                    </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10">
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Reserva de Emergencia</div>
                    <div className="mt-1 text-lg font-mono font-bold text-theme-gold">
                        {liquidityResilience?.reserveProgressPct ?? 0}%
                    </div>
                    <div className="text-[11px] text-slate-400">
                        Meta: {formatCurrency(liquidityResilience?.emergencyReserveTarget || 0, currency)}
                    </div>
                </div>
            </div>

            {/* Charts Row: Budget vs Actual Timeline + MCAM Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                                Evolución Presupuestaria vs. Ejecución Real ({periodLabel})
                            </h3>
                            <p className="text-xs text-slate-400">
                                Comparativa de ingresos proyectados, gastos operativos y ejecución real desde Ledger
                            </p>
                        </div>
                        <button
                            onClick={() => onNavigateTab('execution')}
                            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                        >
                            Ver desviaciones →
                        </button>
                    </div>
                    <div className="h-[290px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={chartTimeline} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.15} />
                                <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                                <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', color: '#fff' }}
                                    formatter={(val: number) => formatCurrency(val, currency)}
                                />
                                <Legend />
                                <Bar dataKey="presupuestoIngreso" name="Ingreso Presup." fill="#10b981" radius={[4, 4, 0, 0]} opacity={0.35} />
                                <Bar dataKey="presupuestoGasto" name="Gasto Oper. Presup." fill="#ef4444" radius={[4, 4, 0, 0]} opacity={0.45} />
                                <Bar dataKey="realGasto" name="Gasto Real (Ledger)" fill="#f97316" radius={[4, 4, 0, 0]} />
                                <Line type="monotone" dataKey="capitalLibre" name="Capital Libre MCAM" stroke="#D4AF37" strokeWidth={2.5} dot={{ r: 3 }} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 flex flex-col justify-between">
                    <div>
                        <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                            Distribución del Ingreso (MCAM)
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Estructura anual sin reglas rígidas 50/30/20
                        </p>
                    </div>
                    {mcamDistribution.length > 0 ? (
                        <div className="h-[220px] my-2">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={mcamDistribution}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={52}
                                        outerRadius={82}
                                        paddingAngle={2}
                                    >
                                        {mcamDistribution.map((_, idx) => (
                                            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip formatter={(v: number) => formatCurrency(v, currency)} />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="h-[220px] flex items-center justify-center text-xs text-slate-400">
                            Configure ingresos y compromisos para visualizar la distribución MCAM.
                        </div>
                    )}
                    <div className="space-y-1.5 text-xs">
                        {mcamDistribution.map((slice, idx) => (
                            <div key={slice.name} className="flex items-center justify-between">
                                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                                    {slice.name}
                                </span>
                                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                    {formatCurrency(slice.value, currency)}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Liquidity & Resilience Engine + Active Alerts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <ShieldCheck size={18} className="text-sky-500" />
                                Motor de Liquidez y Resiliencia Financiera
                            </h3>
                            <p className="text-xs text-slate-400">
                                Cobertura operativa y de emergencia por horizonte ({liquidityResilience?.survivalMode ? 'Modo Supervivencia' : 'Gasto Operativo Normal'})
                            </p>
                        </div>
                        <button
                            onClick={() => onToggleSurvivalMode(!liquidityResilience?.survivalMode)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                                liquidityResilience?.survivalMode
                                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300'
                                    : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                        >
                            <Flame size={14} />
                            {liquidityResilience?.survivalMode ? 'Modo Supervivencia: ACTIVO' : 'Activar Modo Supervivencia'}
                        </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {(liquidityResilience?.tiers || []).map((tier: any) => (
                            <div
                                key={tier.months}
                                className={`p-3 rounded-xl border ${
                                    tier.achieved
                                        ? 'bg-emerald-500/10 border-emerald-500/30'
                                        : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10'
                                }`}
                            >
                                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                                    <span>{tier.months} {tier.months === 1 ? 'Mes' : 'Meses'}</span>
                                    {tier.achieved ? <CheckCircle2 size={14} className="text-emerald-500" /> : <Target size={13} className="text-slate-400" />}
                                </div>
                                <div className="mt-1 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                                    {formatCurrency(tier.required, currency)}
                                </div>
                                <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                    <div
                                        className={`h-full rounded-full ${tier.achieved ? 'bg-emerald-500' : 'bg-sky-500'}`}
                                        style={{ width: `${Math.min(100, tier.progressPct || 0)}%` }}
                                    />
                                </div>
                                <div className="mt-1 text-[10px] text-slate-400">
                                    {tier.achieved ? 'Cubierto' : `Brecha: ${formatCurrency(tier.gap, currency)}`}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-white/5 text-xs">
                        <div>
                            <span className="text-slate-400">Runway Diario:</span>
                            <div className="font-mono font-bold text-slate-900 dark:text-white">
                                {liquidityResilience?.runwayDays !== null ? `${liquidityResilience.runwayDays} días` : '—'}
                            </div>
                        </div>
                        <div>
                            <span className="text-slate-400">Liquidez Comprometida:</span>
                            <div className="font-mono font-bold text-amber-500">
                                {formatCurrency(liquidityResilience?.committedFunds || 0, currency)}
                            </div>
                        </div>
                        <div>
                            <span className="text-slate-400">Liquidez Libre:</span>
                            <div className={`font-mono font-bold ${(liquidityResilience?.freeLiquid || 0) >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                                {formatCurrency(liquidityResilience?.freeLiquid || 0, currency)}
                            </div>
                        </div>
                        <div>
                            <span className="text-slate-400">Activos Baja Liquidez:</span>
                            <div className="font-mono font-bold text-sky-500">
                                {formatCurrency(liquidityResilience?.lowLiquidityAssets || 0, currency)}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Active Alerts Panel */}
                <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                                Alertas Inteligentes ({activeAlerts.length})
                            </h3>
                            <button
                                onClick={() => onNavigateTab('audit')}
                                className="text-xs font-semibold text-sky-500 hover:underline"
                            >
                                Ver centro →
                            </button>
                        </div>

                        {activeAlerts.length === 0 ? (
                            <div className="py-8 text-center text-xs text-slate-400">
                                <CheckCircle2 size={28} className="mx-auto mb-2 text-emerald-500" />
                                Sin alertas críticas activas en FY {fiscalYear?.year}.
                            </div>
                        ) : (
                            <div className="space-y-2.5 max-h-[230px] overflow-y-auto pr-1">
                                {activeAlerts.slice(0, 5).map((alert: any) => {
                                    const badge = alert.severity === 'critical'
                                        ? 'bg-red-500/15 text-red-500 border-red-500/30'
                                        : alert.severity === 'warning'
                                            ? 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                                            : alert.severity === 'preventive'
                                                ? 'bg-sky-500/15 text-sky-500 border-sky-500/30'
                                                : 'bg-slate-500/15 text-slate-400 border-slate-500/30';
                                    return (
                                        <div key={alert.id} className={`p-3 rounded-xl border text-xs ${badge}`}>
                                            <div className="font-bold flex items-center justify-between gap-2">
                                                <span className="truncate">{alert.title}</span>
                                                <span className="text-[10px] uppercase font-mono">{alert.severity}</span>
                                            </div>
                                            <p className="mt-1 opacity-90 leading-relaxed">{alert.message}</p>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[11px] text-slate-400">
                        <span className="flex items-center gap-1"><Lock size={12} /> Línea base auditable</span>
                        <span>Deduplicación activa</span>
                    </div>
                </div>
            </div>
        </div>
    );
};
