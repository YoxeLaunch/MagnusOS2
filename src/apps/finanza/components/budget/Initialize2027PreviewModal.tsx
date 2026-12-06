import React from 'react';
import {
    Sparkles, X, ShieldCheck, CheckCircle2, AlertTriangle, Layers, Globe, ArrowUpCircle, FileSpreadsheet
} from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';

interface Props {
    isOpen: boolean;
    loading: boolean;
    confirming: boolean;
    preview: any | null;
    onClose: () => void;
    onConfirm: () => Promise<void>;
}

const BADGE_CLASS: Record<string, string> = {
    historico: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
    provisional: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    estimado: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
    proyectado: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    pendiente_conciliacion: 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
};

export const Initialize2027PreviewModal: React.FC<Props> = ({
    isOpen,
    loading,
    confirming,
    preview,
    onClose,
    onConfirm
}) => {
    if (!isOpen) return null;

    const alreadyExists = Boolean(preview?.alreadyExists);
    const hasMissing = Boolean(preview?.hasMissingData);

    return (
        <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Vista previa de inicialización FY 2027"
        >
            <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="p-5 border-b border-slate-200 dark:border-white/10 flex items-start justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <Sparkles size={18} className="text-theme-gold" />
                            <h3 className="text-lg font-serif font-bold text-slate-900 dark:text-white">
                                {alreadyExists
                                    ? 'Comparación de Datos Preliminares FY 2027 (Existentes vs. Faltantes)'
                                    : 'Vista Previa de Inicialización — MAGNUS FY 2027'}
                            </h3>
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold">
                                Borradores no aprobados
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {alreadyExists
                                ? 'FY 2027 ya existe. Solo se completarán los elementos preliminares faltantes; ninguna edición previa será sobrescrita.'
                                : 'Revisa la estructura preliminar basada en MAGNUS Intelligence 2027 antes de confirmar. No altera 2026 ni crea saldos ficticios.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar vista previa"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto custom-scrollbar space-y-5 text-xs">
                    {loading || !preview ? (
                        <div className="py-12 text-center text-slate-400">
                            Analizando estado actual y datos históricos de solo lectura...
                        </div>
                    ) : (
                        <>
                            {/* Non-Destructive Guarantees Strip */}
                            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                                <span className="flex items-center gap-1 font-bold"><ShieldCheck size={14} /> Garantías:</span>
                                <span>2026 permanece abierto sin modificar transacciones reales</span>
                                <span>· Ningún borrador se aprueba automáticamente</span>
                                <span>· Saldos de fondos y reservas en RD$0.00 (sin ficción)</span>
                                <span>· Idempotente sin sobrescribir cambios previos</span>
                            </div>

                            {/* 1. Fiscal Year & Historical 2026 Reference */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1.5">
                                    <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                                        <span className="flex items-center gap-1.5"><FileSpreadsheet size={14} className="text-sky-500" /> Ejercicio FY 2027</span>
                                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                                            {alreadyExists ? 'YA EXISTE' : 'SE CREARÁ'}
                                        </span>
                                    </div>
                                    <div className="text-slate-600 dark:text-slate-300">
                                        Estado: <strong>{preview.fiscalYearPreview?.status}</strong> · Saldo inicial: <strong>Provisional</strong>
                                    </div>
                                    <div className="text-slate-600 dark:text-slate-300">
                                        Meta Reserva de Emergencia (provisional): <strong className="font-mono">{formatCurrency(preview.fiscalYearPreview?.emergencyReserveTarget || 110000, 'DOP')}</strong>
                                    </div>
                                </div>
                                <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1.5">
                                    <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                                        <span>Referencia Histórica 2026 (Solo lectura)</span>
                                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-500">
                                            {preview.historical2026Summary?.totalTransactionsAnalyzed || 0} movs
                                        </span>
                                    </div>
                                    <div className="text-slate-600 dark:text-slate-300">
                                        Meses completos analizados (sin dic.): <strong>{preview.historical2026Summary?.completeMonthsCount || 0}</strong> · Promedio ingreso: <strong className="font-mono">{formatCurrency(preview.historical2026Summary?.completePeriodStats?.monthlyAverageIncome || 0, 'DOP')}</strong>
                                    </div>
                                    <div className="text-slate-500 dark:text-slate-400">
                                        Fuentes salariales detectadas en historial: <strong>{(preview.existingSalarySources || []).length}</strong> (no se duplican ni modifican)
                                    </div>
                                </div>
                            </div>

                            {/* 2. Alternative Budgets & 10 Expense Rows Comparison */}
                            <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                                <div className="px-4 py-2.5 bg-slate-50 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                                    <span className="font-bold text-slate-900 dark:text-white">3 Presupuestos Alternativos Independientes (DOP / mes)</span>
                                    <span className="text-[11px] text-slate-400">Faltantes por crear: {preview.missingCounts?.budgets ?? 0}</span>
                                </div>
                                <div className="overflow-x-auto custom-scrollbar">
                                    <table className="w-full text-left text-[11px]">
                                        <thead className="bg-slate-50/70 dark:bg-black/20 text-slate-500 uppercase border-b border-slate-200 dark:border-white/10">
                                            <tr>
                                                <th className="p-2.5">Partida</th>
                                                {(preview.drafts || []).map((d: any) => (
                                                    <th key={d.code} className="p-2.5 text-right">
                                                        <div>{d.code === 'original_2027' ? 'Original' : d.code === 'conservative_corrected_2027' ? 'Conservador' : 'Estratégico'}</div>
                                                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${d.exists ? 'bg-emerald-500/15 text-emerald-500' : 'bg-sky-500/15 text-sky-500'}`}>
                                                            {d.exists ? 'Existe' : 'Nuevo'}
                                                        </span>
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                                            {(preview.drafts?.[0]?.expenses || []).map((row: any, idx: number) => (
                                                <tr key={row.name}>
                                                    <td className="p-2 font-medium text-slate-800 dark:text-slate-200">{row.name}</td>
                                                    {(preview.drafts || []).map((d: any) => (
                                                        <td key={d.code} className="p-2 text-right font-mono text-slate-700 dark:text-slate-300">
                                                            {formatCurrency(d.expenses?.[idx]?.monthlyAmount || 0, 'DOP')}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}
                                            <tr className="bg-slate-50 dark:bg-white/5 font-bold">
                                                <td className="p-2.5 text-slate-900 dark:text-white">Total Mensual Compromisos</td>
                                                {(preview.drafts || []).map((d: any) => (
                                                    <td key={d.code} className="p-2.5 text-right font-mono text-theme-gold">
                                                        {formatCurrency(d.totalMonthly || 0, 'DOP')}
                                                    </td>
                                                ))}
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 3. Preliminary Incomes & Target Labor Income */}
                            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                        <ArrowUpCircle size={14} className="text-emerald-500" /> Referencias Preliminares de Ingresos (Editables)
                                    </span>
                                    <span className="text-[11px] font-mono text-sky-500">
                                        Meta laboral objetivo: {formatCurrency(preview.targetLaborIncome?.targetAmount || 32000, 'DOP')}/mes
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {(preview.incomesPreview || []).map((inc: any) => (
                                        <div key={inc.conceptId} className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/5 flex items-center justify-between gap-2">
                                            <div>
                                                <div className="font-semibold text-slate-800 dark:text-slate-200">{inc.name}</div>
                                                <div className="text-[10px] text-slate-400">
                                                    {inc.recurrenceType} · {inc.guaranteed ? 'Base garantizada' : 'NO garantizado'}
                                                    {inc.afpMonthly > 0 ? ` · AFP ${inc.afpMonthly} / SFS ${inc.sfsMonthly}` : ''}
                                                </div>
                                            </div>
                                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                                {inc.netMonthly > 0 ? formatCurrency(inc.netMonthly, 'DOP') : 'Pendiente'}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* 4. 10 Funds & 4 Economic Scenarios */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-2">
                                    <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                                        <span className="flex items-center gap-1.5"><Layers size={14} className="text-amber-500" /> 10 Fondos y Reservas (Apertura pendiente · Ejecutado RD$0.00)</span>
                                        <span className="text-[10px] text-slate-400">+{preview.missingCounts?.funds ?? 0} nuevos</span>
                                    </div>
                                    <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar pr-1">
                                        {(preview.funds || []).map((f: any) => (
                                            <div key={f.categoryCode} className="flex items-center justify-between text-[11px]">
                                                <span className="text-slate-700 dark:text-slate-300 truncate">{f.name}</span>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="font-mono text-slate-400">
                                                        {f.targetAmount > 0 ? `Meta ${formatCurrency(f.targetAmount, 'DOP')}` : 'Pendiente'}
                                                    </span>
                                                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${f.exists ? 'bg-emerald-500/15 text-emerald-500' : 'bg-sky-500/15 text-sky-500'}`}>
                                                        {f.exists ? 'Existe' : 'Nuevo'}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-2">
                                    <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                                        <span className="flex items-center gap-1.5"><Globe size={14} className="text-sky-500" /> 4 Escenarios Económicos (Hipótesis Editables)</span>
                                        <span className="text-[10px] text-slate-400">+{preview.missingCounts?.scenarios ?? 0} nuevos</span>
                                    </div>
                                    <div className="space-y-1.5 text-[11px]">
                                        {(preview.economicScenarios || []).map((s: any) => (
                                            <div key={s.scenarioType} className="flex items-center justify-between gap-2 p-1.5 rounded bg-slate-50 dark:bg-white/5">
                                                <span className="font-semibold text-slate-800 dark:text-slate-200">{s.name.replace(' 2027 (Hipótesis)', '')}</span>
                                                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                                    IPC {s.assumptions.nationalInflationPct}% · MPI {s.assumptions.personalInflationMpiPct}% · Gas RD${s.assumptions.gasolinePriceDopPerGallon} · FX {s.assumptions.usdDopRate}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="pt-1 text-[10px] text-slate-500 dark:text-slate-400 space-y-0.5">
                                        <div>Vehículo ref.: <strong>{preview.economicHypotheses?.vehicle?.model}</strong> ({preview.economicHypotheses?.vehicle?.referenceMpg} MPG · {preview.economicHypotheses?.vehicle?.estimatedMonthlyKm} km/mes)</div>
                                        <div>Suscripciones ref.: <strong>US${preview.economicHypotheses?.subscriptions?.digitalSubscriptionsUsd}</strong> + Telefonía <strong>RD${preview.economicHypotheses?.subscriptions?.telephonyDop}</strong> · MPI 2026: <strong>{preview.economicHypotheses?.mpi2026Provisional?.valuePct}% (Provisional)</strong></div>
                                    </div>
                                </div>
                            </div>

                            {/* 5. Pending Reconciliation Checklist */}
                            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-2">
                                <div className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                                    <AlertTriangle size={14} /> Datos Marcados como Pendientes de Conciliación / Provisionales
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                                    {(preview.pendingReconciliation || []).map((item: any) => (
                                        <div key={item.key} className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${BADGE_CLASS[item.classification] || BADGE_CLASS.provisional}`}>
                                                {item.classification.replace('_', ' ')}
                                            </span>
                                            <span>{item.label}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-black/20">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {alreadyExists && !hasMissing
                            ? 'Todos los datos preliminares de FY 2027 ya están inicializados.'
                            : 'Puedes editar libremente cualquier valor después de inicializar.'}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            disabled={loading || confirming || (alreadyExists && !hasMissing)}
                            onClick={onConfirm}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-gold hover:bg-yellow-500 text-slate-950 text-xs font-bold shadow-sm disabled:opacity-40"
                        >
                            <CheckCircle2 size={15} />
                            {confirming
                                ? 'Aplicando...'
                                : alreadyExists
                                    ? 'Completar Datos Faltantes'
                                    : 'Confirmar Inicialización FY 2027'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
