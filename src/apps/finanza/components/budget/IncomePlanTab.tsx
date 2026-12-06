import React, { useState } from 'react';
import { Plus, Trash2, Pencil, ShieldCheck, TrendingUp, AlertCircle, Calculator } from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';
import { SUGGESTED_RATES, calculateISR } from '../../utils/salaryCalculations';
import { ExecutiveOverviewResponse, strategicBudgetApi } from '../../api/strategicBudgetApi';
import { useToast } from '../../../../shared/context/ToastContext';

interface Props {
    overview: ExecutiveOverviewResponse;
    onRefresh: () => Promise<void>;
}

const INCOME_CLASSES = [
    { value: 'fixed_salary', label: 'Salario fijo' },
    { value: 'incentive', label: 'Incentivos laborales' },
    { value: 'bonus', label: 'Bonificaciones' },
    { value: 'christmas_bonus', label: 'Regalía pascual' },
    { value: 'family_contribution', label: 'Aportes familiares' },
    { value: 'carpooling', label: 'Carpooling' },
    { value: 'secondary', label: 'Ingresos secundarios' },
    { value: 'financial_yield', label: 'Rendimientos financieros' },
    { value: 'extraordinary', label: 'Ingresos extraordinarios' },
    { value: 'loan_recovery', label: 'Recuperación de préstamo (No económico)' },
    { value: 'reimbursement', label: 'Reembolso (No económico)' },
    { value: 'internal_transfer', label: 'Transferencia interna (No económico)' },
    { value: 'reconciliation_adjustment', label: 'Ajuste conciliación (No económico)' }
];

export const IncomePlanTab: React.FC<Props> = ({ overview, onRefresh }) => {
    const toast = useToast();
    const { fiscalYear, budget, incomeItems, mcam } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';
    const proj = mcam?.incomeProjections || {};
    const ded = proj.deductionsBreakdown || {};

    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        name: '',
        conceptId: '',
        category: 'Salario',
        incomeClass: 'fixed_salary',
        recurrenceType: 'recurring',
        certaintyLevel: 'guaranteed',
        grossAmount: '',
        afp: '',
        sfs: '',
        isr: '',
        currency: 'DOP',
        frequency: 'Mensual',
        validFrom: `${fiscalYear?.year || 2027}-01-01`,
        validTo: `${fiscalYear?.year || 2027}-12-31`,
        includeInConservative: true,
        includeInExpected: true,
        includeInFavorable: true,
        expectedWeightPct: 100,
        notes: ''
    });

    const autoComputeStatutory = () => {
        const gross = parseFloat(form.grossAmount) || 0;
        const afp = Number((gross * SUGGESTED_RATES.AFP).toFixed(2));
        const sfs = Number((gross * SUGGESTED_RATES.SFS).toFixed(2));
        const taxable = Math.max(0, gross - afp - sfs);
        const isr = Number(calculateISR(taxable).toFixed(2));
        setForm(prev => ({ ...prev, afp: String(afp), sfs: String(sfs), isr: String(isr) }));
    };

    const handleEdit = (item: any) => {
        setEditingId(item.id);
        setForm({
            name: item.name || '',
            conceptId: item.conceptId || '',
            category: item.category || 'Salario',
            incomeClass: item.incomeClass || 'fixed_salary',
            recurrenceType: item.recurrenceType || 'recurring',
            certaintyLevel: item.certaintyLevel || 'guaranteed',
            grossAmount: String(item.grossAmount ?? ''),
            afp: String(item.afp ?? 0),
            sfs: String(item.sfs ?? 0),
            isr: String(item.isr ?? 0),
            currency: item.currency || 'DOP',
            frequency: item.frequency || 'Mensual',
            validFrom: item.validFrom || `${fiscalYear?.year || 2027}-01-01`,
            validTo: item.validTo || `${fiscalYear?.year || 2027}-12-31`,
            includeInConservative: Boolean(item.includeInConservative),
            includeInExpected: Boolean(item.includeInExpected),
            includeInFavorable: Boolean(item.includeInFavorable),
            expectedWeightPct: Number(item.expectedWeightPct ?? 100),
            notes: item.notes || ''
        });
        setShowForm(true);
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!budget) return;
        setSaving(true);
        try {
            const payload = {
                name: form.name,
                conceptId: form.conceptId || undefined,
                category: form.category,
                incomeClass: form.incomeClass,
                recurrenceType: form.recurrenceType,
                certaintyLevel: form.certaintyLevel,
                grossAmount: parseFloat(form.grossAmount) || 0,
                afp: parseFloat(form.afp) || 0,
                sfs: parseFloat(form.sfs) || 0,
                isr: parseFloat(form.isr) || 0,
                currency: form.currency,
                frequency: form.frequency,
                validFrom: form.validFrom || null,
                validTo: form.validTo || null,
                includeInConservative: form.includeInConservative,
                includeInExpected: form.includeInExpected,
                includeInFavorable: form.includeInFavorable,
                expectedWeightPct: Number(form.expectedWeightPct),
                notes: form.notes
            };
            if (editingId) {
                await strategicBudgetApi.updateIncomeItem(budget.id, editingId, payload);
                toast.success('Fuente de ingreso actualizada.');
            } else {
                await strategicBudgetApi.createIncomeItem(budget.id, payload);
                toast.success('Fuente de ingreso registrada.');
            }
            setShowForm(false);
            setEditingId(null);
            setForm(prev => ({ ...prev, name: '', grossAmount: '', afp: '', sfs: '', isr: '', notes: '' }));
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (itemId: string) => {
        if (!budget) return;
        try {
            await strategicBudgetApi.deleteIncomeItem(budget.id, itemId);
            toast.success('Fuente de ingreso eliminada.');
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const breakdownById = new Map<string, any>((proj.items || []).map((b: any) => [b.id, b]));

    return (
        <div className="space-y-6">
            {/* 3-Tier Income Projections + Fixed Deductions Card */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-emerald-500/30">
                    <div className="text-xs font-bold uppercase text-emerald-600 dark:text-emerald-400">Ingreso Conservador (Anual)</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(proj.conservativeAnnual || 0, currency)}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                        Promedio mensual: {formatCurrency(proj.conservativeMonthlyAvg || 0, currency)}
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-sky-500/30">
                    <div className="text-xs font-bold uppercase text-sky-600 dark:text-sky-400">Ingreso Esperado (Ponderado)</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(proj.expectedAnnual || 0, currency)}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                        Promedio mensual: {formatCurrency(proj.expectedMonthlyAvg || 0, currency)}
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-theme-gold/40">
                    <div className="text-xs font-bold uppercase text-theme-gold">Ingreso Favorable (No garantizado)</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(proj.favorableAnnual || 0, currency)}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                        Promedio mensual: {formatCurrency(proj.favorableMonthlyAvg || 0, currency)}
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-red-500/30">
                    <div className="text-xs font-bold uppercase text-red-500 flex items-center justify-between">
                        <span>Deducciones Anuales (Exacto)</span>
                        <ShieldCheck size={14} />
                    </div>
                    <div className="mt-2 text-2xl font-mono font-bold text-red-600 dark:text-red-400">
                        {formatCurrency(proj.deductionsAnnual || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap gap-x-2">
                        <span>AFP: {formatCurrency(ded.afpAnnual || 0, currency)}</span>
                        <span>SFS: {formatCurrency(ded.sfsAnnual || 0, currency)}</span>
                        {ded.isrAnnual > 0 && <span>ISR: {formatCurrency(ded.isrAnnual, currency)}</span>}
                    </div>
                </div>
            </div>

            {/* Target Labor Income Benchmark & Existing Legacy Salary Sources Notice (Section 2) */}
            {(overview.targetLaborIncome || (overview.historicalBaseline?.existingSalarySources || []).length > 0) && (
                <div className="p-4 rounded-2xl bg-sky-500/5 border border-sky-500/25 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                            <span>Ingreso Laboral Objetivo:</span>
                            <span className="font-mono text-sky-600 dark:text-sky-400">
                                {formatCurrency(overview.targetLaborIncome?.targetAmount || 32000, currency)}/mes
                            </span>
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                Proyectado · Meta Editable
                            </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Brecha mensual vs. base conservadora ({formatCurrency(proj.conservativeMonthlyAvg || 0, currency)}):{' '}
                            <strong className="font-mono text-slate-700 dark:text-slate-200">
                                +{formatCurrency(Math.max(0, (overview.targetLaborIncome?.targetAmount || 32000) - (proj.conservativeMonthlyAvg || 0)), currency)}
                            </strong>
                            {' '}· No se contabiliza como ingreso garantizado.
                        </div>
                    </div>
                    {(overview.historicalBaseline?.existingSalarySources || []).length > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Fuentes salariales en historial previo: <strong>{overview.historicalBaseline.existingSalarySources.length}</strong> (validadas sin duplicar)
                        </div>
                    )}
                </div>
            )}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <AlertCircle size={14} className="text-sky-500" />
                    <span>Las recuperaciones de préstamos, reembolsos, transferencias internas y ajustes se excluyen automáticamente del ingreso económico.</span>
                </div>
                <button
                    onClick={() => { setEditingId(null); setShowForm(v => !v); }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                >
                    <Plus size={15} /> Nueva Fuente de Ingreso
                </button>
            </div>

            {/* Create Form */}
            {showForm && (
                <form onSubmit={handleCreate} className="p-5 rounded-2xl bg-white dark:bg-neutral-900/80 border border-emerald-500/30 space-y-4">
                    <div className="flex items-center justify-between">
                        <h4 className="font-serif font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                            <TrendingUp size={16} className="text-emerald-500" /> Agregar Fuente de Ingreso Versionada
                        </h4>
                        <button
                            type="button"
                            onClick={autoComputeStatutory}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 text-xs font-semibold"
                        >
                            <Calculator size={13} /> Auto AFP (2.87%) / SFS (3.04%) / ISR
                        </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <input
                            required placeholder="Nombre (ej. Nómina Principal)"
                            value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <select
                            value={form.incomeClass} onChange={e => setForm({ ...form, incomeClass: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        >
                            {INCOME_CLASSES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </select>
                        <input
                            placeholder="ID Concepto (evita solapamiento salarial)"
                            value={form.conceptId} onChange={e => setForm({ ...form, conceptId: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <select
                            value={form.frequency} onChange={e => setForm({ ...form, frequency: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        >
                            <option value="Mensual">Mensual</option>
                            <option value="Quincenal">Quincenal</option>
                            <option value="Trimestral">Trimestral</option>
                            <option value="Semestral">Semestral</option>
                            <option value="Anual">Anual</option>
                        </select>

                        <input
                            type="number" step="0.01" required placeholder="Monto Bruto"
                            value={form.grossAmount} onChange={e => setForm({ ...form, grossAmount: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <input
                            type="number" step="0.01" placeholder="AFP"
                            value={form.afp} onChange={e => setForm({ ...form, afp: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <input
                            type="number" step="0.01" placeholder="SFS"
                            value={form.sfs} onChange={e => setForm({ ...form, sfs: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <input
                            type="number" step="0.01" placeholder="ISR"
                            value={form.isr} onChange={e => setForm({ ...form, isr: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />

                        <input
                            type="date" value={form.validFrom} onChange={e => setForm({ ...form, validFrom: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <input
                            type="date" value={form.validTo} onChange={e => setForm({ ...form, validTo: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <div className="flex items-center gap-3 col-span-1 sm:col-span-2">
                            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                <input type="checkbox" checked={form.includeInConservative} onChange={e => setForm({ ...form, includeInConservative: e.target.checked })} />
                                Conservador
                            </label>
                            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                <input type="checkbox" checked={form.includeInExpected} onChange={e => setForm({ ...form, includeInExpected: e.target.checked })} />
                                Esperado
                            </label>
                            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                <input type="checkbox" checked={form.includeInFavorable} onChange={e => setForm({ ...form, includeInFavorable: e.target.checked })} />
                                Favorable
                            </label>
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="px-3 py-1.5 rounded-xl text-xs text-slate-500">Cancelar</button>
                        <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-50">{editingId ? 'Actualizar Fuente' : 'Guardar Fuente'}</button>
                    </div>
                </form>
            )}

            {/* Income Sources Table */}
            <div className="rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-white/10">
                            <tr>
                                <th className="p-4">Fuente / Clasificación</th>
                                <th className="p-4">Vigencia / Frecuencia</th>
                                <th className="p-4 text-right">Bruto</th>
                                <th className="p-4 text-right">Deducciones (AFP/SFS/ISR)</th>
                                <th className="p-4 text-right">Neto Periódico</th>
                                <th className="p-4 text-right">Impacto Anual Neto</th>
                                <th className="p-4 text-center">Escenarios</th>
                                <th className="p-4 text-center">Acción</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {(incomeItems || []).map((item: any) => {
                                const bd = breakdownById.get(item.id);
                                const dedTotal = (item.afp || 0) + (item.sfs || 0) + (item.isr || 0) + (item.otherDeductions || 0);
                                return (
                                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                                        <td className="p-4">
                                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                                {item.name}
                                                {bd?.isNonEconomic && (
                                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-white/10 text-slate-500">
                                                        No económico
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[11px] text-slate-400">
                                                {item.incomeClass} · certidumbre: {item.certaintyLevel}
                                                {item.conceptId ? ` · concepto: ${item.conceptId}` : ''}
                                            </div>
                                        </td>
                                        <td className="p-4 text-slate-600 dark:text-slate-300">
                                            <span className="font-semibold">{item.frequency}</span>
                                            <div className="text-[11px] text-slate-400">
                                                {item.validFrom || 'Inicio'} → {item.validTo || 'Abierto'} ({bd?.activeMonthsCount ?? 12}m)
                                            </div>
                                        </td>
                                        <td className="p-4 text-right font-mono text-slate-600 dark:text-slate-300">
                                            {formatCurrency(item.grossAmount, item.currency)}
                                        </td>
                                        <td className="p-4 text-right font-mono text-red-500">
                                            <div>{formatCurrency(dedTotal, item.currency)}</div>
                                            {dedTotal > 0 && (
                                                <div className="text-[10px] text-slate-400">
                                                    AFP {formatCurrency(item.afp, item.currency)} · SFS {formatCurrency(item.sfs, item.currency)}
                                                </div>
                                            )}
                                        </td>
                                        <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                            {formatCurrency(item.netAmount, item.currency)}
                                        </td>
                                        <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                            {formatCurrency(bd?.annualNet ?? 0, currency)}
                                        </td>
                                        <td className="p-4 text-center">
                                            <div className="flex justify-center gap-1 text-[10px] font-mono">
                                                {item.includeInConservative && <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">C</span>}
                                                {item.includeInExpected && <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-500">E:{item.expectedWeightPct}%</span>}
                                                {item.includeInFavorable && <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">F</span>}
                                            </div>
                                        </td>
                                        <td className="p-4 text-center whitespace-nowrap">
                                            <button
                                                onClick={() => handleEdit(item)}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-sky-500 hover:bg-sky-500/10 mr-1"
                                                title="Editar fuente"
                                                aria-label={`Editar ${item.name}`}
                                            >
                                                <Pencil size={14} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(item.id)}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                                                title="Eliminar fuente"
                                                aria-label={`Eliminar ${item.name}`}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
