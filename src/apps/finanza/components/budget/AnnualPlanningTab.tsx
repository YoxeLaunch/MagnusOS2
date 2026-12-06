import React, { useState } from 'react';
import {
    CheckCircle2, Copy, GitBranch, Lock, Plus, ShieldCheck, CalendarClock, ArrowRightCircle
} from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';
import { ExecutiveOverviewResponse, strategicBudgetApi } from '../../api/strategicBudgetApi';
import { useToast } from '../../../../shared/context/ToastContext';

interface Props {
    overview: ExecutiveOverviewResponse;
    selectedBudgetId: string | null;
    onSelectBudget: (budgetId: string) => void;
    onRefresh: () => Promise<void>;
}

const MONTH_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export const AnnualPlanningTab: React.FC<Props> = ({
    overview,
    selectedBudgetId,
    onSelectBudget,
    onRefresh
}) => {
    const toast = useToast();
    const { fiscalYear, budget, budgets, versions, mcam } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';

    const [newDraftName, setNewDraftName] = useState('');
    const [revisionReason, setRevisionReason] = useState('');
    const [closeReason, setCloseReason] = useState('');
    const [reopenReason, setReopenReason] = useState('');
    const [reserveTargetInput, setReserveTargetInput] = useState(String(fiscalYear?.emergencyReserveTarget ?? 110000));
    const [openingBalInput, setOpeningBalInput] = useState(String(fiscalYear?.openingBalance ?? 0));
    const [busy, setBusy] = useState(false);

    const handleSaveFyParams = async (confirmOpening = false) => {
        setBusy(true);
        try {
            await strategicBudgetApi.updateFiscalYear(fiscalYear.id, {
                emergencyReserveTarget: parseFloat(reserveTargetInput) || 0,
                openingBalance: parseFloat(openingBalInput) || 0,
                ...(confirmOpening ? { openingBalanceProvisional: false } : {})
            });
            toast.success(confirmOpening ? 'Saldo de apertura conciliado y parámetros actualizados.' : 'Parámetros de reserva y apertura guardados.');
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleReopenFy = async () => {
        if (!reopenReason.trim() || reopenReason.trim().length < 5) {
            toast.error('Ingrese un motivo auditable (mínimo 5 caracteres) para reabrir.');
            return;
        }
        setBusy(true);
        try {
            await strategicBudgetApi.updateFiscalYear(fiscalYear.id, { action: 'reopen', reason: reopenReason.trim() });
            setReopenReason('');
            toast.success(`FY ${fiscalYear.year} reabierto mediante procedimiento auditado.`);
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    const activeVersion = (versions || []).find((v: any) => v.versionNumber === budget?.activeVersionNumber);
    const isFrozen = activeVersion?.status === 'frozen';

    const handleApprove = async () => {
        if (!budget) return;
        setBusy(true);
        try {
            await strategicBudgetApi.approveBudget(budget.id, `Aprobación oficial de ${budget.name} (FY ${fiscalYear.year})`);
            toast.success(`Presupuesto "${budget.name}" aprobado y congelado como línea base.`);
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleCreateRevision = async () => {
        if (!budget) return;
        setBusy(true);
        try {
            await strategicBudgetApi.createRevision(budget.id, revisionReason.trim() || 'Revisión presupuestaria ordinaria');
            setRevisionReason('');
            toast.success('Nueva revisión creada sin alterar la línea base original.');
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleCreateDraft = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newDraftName.trim()) return;
        setBusy(true);
        try {
            const created = await strategicBudgetApi.createBudget(fiscalYear.id, {
                name: newDraftName.trim(),
                budgetType: 'alternative',
                cloneFromBudgetId: budget?.id
            });
            setNewDraftName('');
            toast.success(`Borrador alternativo "${created.name}" creado.`);
            onSelectBudget(created.id);
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleCloseRollover = async () => {
        setBusy(true);
        try {
            const res = await strategicBudgetApi.closeAndRollover(fiscalYear.id, {
                targetYear: fiscalYear.year + 1,
                reason: closeReason.trim() || `Cierre anual FY ${fiscalYear.year}`
            });
            setCloseReason('');
            toast.success(`FY ${fiscalYear.year} cerrado. Trasladados ${formatCurrency(res.totalRolled, currency)} a FY ${res.targetYear}.`);
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Budget Drafts Selector & Governance Bar */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                                Borradores y Presupuestos de FY {fiscalYear.year}
                            </h3>
                            <p className="text-xs text-slate-400">
                                Seleccione un borrador para evaluar o apruébelo como presupuesto oficial congelado.
                            </p>
                        </div>
                        {budget && !isFrozen && fiscalYear.status !== 'closed' && (
                            <button
                                onClick={handleApprove}
                                disabled={busy}
                                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-gold hover:bg-yellow-500 text-slate-950 font-bold text-xs shadow-sm disabled:opacity-50"
                            >
                                <ShieldCheck size={15} /> Aprobar y Congelar Oficial
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {(budgets || []).map((b: any) => {
                            const selected = b.id === (selectedBudgetId || budget?.id);
                            return (
                                <button
                                    key={b.id}
                                    onClick={() => onSelectBudget(b.id)}
                                    className={`text-left p-4 rounded-xl border transition-all ${
                                        selected
                                            ? 'bg-sky-500/10 border-sky-500/50 ring-1 ring-sky-500/30'
                                            : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-1">
                                        <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full font-bold ${
                                            b.isOfficial
                                                ? 'bg-emerald-500/20 text-emerald-500'
                                                : 'bg-amber-500/15 text-amber-500'
                                        }`}>
                                            {b.isOfficial ? 'Oficial' : b.budgetType}
                                        </span>
                                        <span className="text-[10px] font-mono text-slate-400">v{b.activeVersionNumber}</span>
                                    </div>
                                    <div className="mt-2 font-bold text-sm text-slate-900 dark:text-white line-clamp-2">
                                        {b.name}
                                    </div>
                                    {b.notes && (
                                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                            {b.notes}
                                        </p>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* Create Alternative Draft or 4th Consolidated Budget */}
                    {fiscalYear.status !== 'closed' && (
                        <div className="pt-3 border-t border-slate-100 dark:border-white/5 space-y-2.5">
                            <form onSubmit={handleCreateDraft} className="flex flex-wrap gap-2">
                                <input
                                    type="text"
                                    value={newDraftName}
                                    onChange={(e) => setNewDraftName(e.target.value)}
                                    placeholder="Nombre de nuevo borrador alternativo (clona partidas del actual)..."
                                    className="flex-1 min-w-[220px] px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white outline-none focus:border-sky-500"
                                />
                                <button
                                    type="submit"
                                    disabled={busy || !newDraftName.trim()}
                                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white/10 hover:bg-slate-800 dark:hover:bg-white/20 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    <Copy size={14} /> Clonar Borrador
                                </button>
                            </form>
                            {budget && !(budgets || []).some((b: any) => String(b.name || '').includes('Presupuesto Consolidado')) && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={async () => {
                                        setBusy(true);
                                        try {
                                            const consolidatedName = `MAGNUS FY ${fiscalYear.year} — Presupuesto Consolidado`;
                                            const created = await strategicBudgetApi.createBudget(fiscalYear.id, {
                                                name: consolidatedName,
                                                budgetType: 'alternative',
                                                cloneFromBudgetId: budget.id,
                                                notes: `Duplicado desde "${budget.name}" como presupuesto consolidado editable.`
                                            });
                                            toast.success(`Creado "${created.name}" sin aprobar automáticamente.`);
                                            onSelectBudget(created.id);
                                            await onRefresh();
                                        } catch (err: any) {
                                            toast.error(err.message);
                                        } finally {
                                            setBusy(false);
                                        }
                                    }}
                                    className="w-full sm:w-auto flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-600 dark:text-sky-400 text-xs font-semibold disabled:opacity-50"
                                >
                                    <Copy size={13} /> Duplicar como «MAGNUS FY {fiscalYear.year} — Presupuesto Consolidado»
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Version Control & Year Closing Governance */}
                <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                    <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <GitBranch size={16} className="text-sky-500" />
                        Versionado Inmutable
                    </h3>

                    <div className="space-y-2 max-h-[150px] overflow-y-auto">
                        {(versions || []).length === 0 ? (
                            <div className="text-xs text-slate-400">
                                Versión v1 en borrador editable. Al aprobar se congela como línea base inalterable.
                            </div>
                        ) : (
                            versions.map((v: any) => (
                                <div key={v.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs">
                                    <div className="flex items-center justify-between font-bold text-slate-800 dark:text-white">
                                        <span className="flex items-center gap-1.5">
                                            {v.status === 'frozen' ? <Lock size={12} className="text-theme-gold" /> : <CheckCircle2 size={12} className="text-sky-500" />}
                                            Versión v{v.versionNumber}
                                        </span>
                                        <span className="text-[10px] font-mono uppercase text-slate-400">{v.status}</span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{v.reason || 'Sin motivo'}</div>
                                </div>
                            ))
                        )}
                    </div>

                    {isFrozen && fiscalYear.status !== 'closed' && (
                        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5">
                            <input
                                type="text"
                                value={revisionReason}
                                onChange={(e) => setRevisionReason(e.target.value)}
                                placeholder="Motivo de nueva revisión..."
                                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                            />
                            <button
                                onClick={handleCreateRevision}
                                disabled={busy}
                                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                            >
                                <Plus size={14} /> Crear Revisión v{(budget?.activeVersionNumber || 1) + 1}
                            </button>
                        </div>
                    )}

                    {/* Emergency Reserve Target & Opening Balance Reconciliation */}
                    {fiscalYear.status !== 'closed' && (
                        <div className="pt-3 border-t border-slate-100 dark:border-white/5 space-y-2 text-xs">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Meta Reserva y Saldo Inicial
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="text-[10px] text-slate-400">Meta Reserva ({currency})</label>
                                    <input
                                        type="number"
                                        step="100"
                                        value={reserveTargetInput}
                                        onChange={e => setReserveTargetInput(e.target.value)}
                                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] text-slate-400">Saldo Apertura ({currency})</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={openingBalInput}
                                        onChange={e => setOpeningBalInput(e.target.value)}
                                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white"
                                    />
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleSaveFyParams(false)}
                                    disabled={busy}
                                    className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 font-semibold"
                                >
                                    Guardar Metas
                                </button>
                                {fiscalYear.openingBalanceProvisional && (
                                    <button
                                        type="button"
                                        onClick={() => handleSaveFyParams(true)}
                                        disabled={busy}
                                        className="flex-1 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-semibold"
                                    >
                                        Confirmar Apertura
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Audited Reopen if Closed */}
                    {fiscalYear.status === 'closed' && (
                        <div className="pt-3 border-t border-slate-100 dark:border-white/5 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-500">
                                Ejercicio Cerrado (Protegido)
                            </div>
                            <input
                                type="text"
                                value={reopenReason}
                                onChange={e => setReopenReason(e.target.value)}
                                placeholder="Motivo auditable para reapertura..."
                                className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                            />
                            <button
                                onClick={handleReopenFy}
                                disabled={busy}
                                className="w-full py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-xs font-bold"
                            >
                                Reabrir FY {fiscalYear.year} (Auditado)
                            </button>
                        </div>
                    )}

                    {/* Year-End Close & Rollover */}
                    {fiscalYear.status !== 'closed' && (
                        <div className="pt-3 border-t border-slate-100 dark:border-white/5 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                <CalendarClock size={12} /> Cierre Anual y Traslado
                            </div>
                            <input
                                type="text"
                                value={closeReason}
                                onChange={(e) => setCloseReason(e.target.value)}
                                placeholder={`Motivo de cierre FY ${fiscalYear.year}...`}
                                className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                            />
                            <button
                                onClick={handleCloseRollover}
                                disabled={busy}
                                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-xs font-bold"
                            >
                                <ArrowRightCircle size={14} /> Cerrar FY {fiscalYear.year} → Trasladar Fondos a {fiscalYear.year + 1}
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* 12-Month MCAM Annual Matrix */}
            <div className="rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 overflow-hidden">
                <div className="p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                    <div>
                        <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                            Matriz de Planificación Anual (12 Meses — FY {fiscalYear.year})
                        </h3>
                        <p className="text-xs text-slate-400">
                            Desglose mensual completo del modelo MCAM en {currency}
                        </p>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-white/10">
                            <tr>
                                <th className="p-3 text-left sticky left-0 bg-slate-50 dark:bg-neutral-900">Concepto MCAM</th>
                                {MONTH_SHORT.map(m => <th key={m} className="p-3">{m}</th>)}
                                <th className="p-3 font-bold text-slate-900 dark:text-white">Total Anual</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5 font-mono">
                            <tr>
                                <td className="p-3 text-left font-sans font-semibold text-emerald-600 dark:text-emerald-400 sticky left-0 bg-white dark:bg-neutral-900">Ingresos Presupuestados</td>
                                {(mcam?.monthlyTimeline || []).map((m: any) => <td key={m.month} className="p-3 text-emerald-600 dark:text-emerald-400">{formatCurrency(m.income, currency)}</td>)}
                                <td className="p-3 font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(mcam?.annual?.budgetedIncome || 0, currency)}</td>
                            </tr>
                            <tr>
                                <td className="p-3 text-left font-sans font-medium text-red-500 sticky left-0 bg-white dark:bg-neutral-900">− Gastos Operativos</td>
                                {(mcam?.monthlyTimeline || []).map((m: any) => <td key={m.month} className="p-3 text-red-500">{formatCurrency(m.operating, currency)}</td>)}
                                <td className="p-3 font-bold text-red-500">{formatCurrency(mcam?.annual?.operatingExpenses || 0, currency)}</td>
                            </tr>
                            <tr>
                                <td className="p-3 text-left font-sans font-medium text-amber-500 sticky left-0 bg-white dark:bg-neutral-900">− Aportes a Fondos</td>
                                {(mcam?.monthlyTimeline || []).map((m: any) => <td key={m.month} className="p-3 text-amber-500">{formatCurrency(m.fundContributions, currency)}</td>)}
                                <td className="p-3 font-bold text-amber-500">{formatCurrency(mcam?.annual?.fundContributions || 0, currency)}</td>
                            </tr>
                            <tr>
                                <td className="p-3 text-left font-sans font-medium text-slate-500 sticky left-0 bg-white dark:bg-neutral-900">− Margen Operativo</td>
                                {(mcam?.monthlyTimeline || []).map((m: any) => <td key={m.month} className="p-3 text-slate-500">{formatCurrency(m.operatingMargin, currency)}</td>)}
                                <td className="p-3 font-bold text-slate-500">{formatCurrency(mcam?.annual?.operatingMargin || 0, currency)}</td>
                            </tr>
                            <tr className="bg-theme-gold/5 font-bold">
                                <td className="p-3 text-left font-sans text-theme-gold sticky left-0 bg-amber-50/60 dark:bg-neutral-900">= Capital Libre Proyectado</td>
                                {(mcam?.monthlyTimeline || []).map((m: any) => (
                                    <td key={m.month} className={`p-3 ${m.freeCapital < 0 ? 'text-red-500' : 'text-theme-gold'}`}>
                                        {formatCurrency(m.freeCapital, currency)}
                                    </td>
                                ))}
                                <td className={`p-3 ${(mcam?.annual?.projectedFreeCapital || 0) < 0 ? 'text-red-500' : 'text-theme-gold'}`}>
                                    {formatCurrency(mcam?.annual?.projectedFreeCapital || 0, currency)}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
