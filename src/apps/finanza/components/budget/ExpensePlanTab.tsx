import React, { useState } from 'react';
import { Plus, Trash2, Pencil, Fuel, DollarSign, ShieldAlert, Flame } from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';
import { ExecutiveOverviewResponse, strategicBudgetApi } from '../../api/strategicBudgetApi';
import { useToast } from '../../../../shared/context/ToastContext';

interface Props {
    overview: ExecutiveOverviewResponse;
    onRefresh: () => Promise<void>;
}

const BUCKET_LABELS: Record<string, { label: string; color: string }> = {
    operating: { label: 'Gasto Operativo', color: 'bg-red-500/15 text-red-500' },
    fund_contribution: { label: 'Aporte a Fondo', color: 'bg-amber-500/15 text-amber-500' },
    operating_margin: { label: 'Margen Operativo', color: 'bg-slate-500/15 text-slate-400' },
    reserve: { label: 'Reserva', color: 'bg-emerald-500/15 text-emerald-500' },
    savings: { label: 'Ahorro Estratégico', color: 'bg-sky-500/15 text-sky-500' },
    investment: { label: 'Inversión', color: 'bg-theme-gold/20 text-theme-gold' }
};

export const ExpensePlanTab: React.FC<Props> = ({ overview, onRefresh }) => {
    const toast = useToast();
    const { fiscalYear, budget, expenseItems, funds, mcam, marketContext } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';

    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [useMonthlyMatrix, setUseMonthlyMatrix] = useState(false);
    const [monthlyDraft, setMonthlyDraft] = useState<string[]>(Array(12).fill(''));
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        name: '',
        category: 'Transporte',
        subcategory: '',
        mcamBucket: 'operating',
        expenseNature: 'essential',
        isSurvivalEssential: true,
        amount: '',
        currency: 'DOP',
        frequency: 'Mensual',
        budgetingMethod: 'fixed',
        inflationRatePct: '0',
        fundId: '',
        notes: ''
    });

    // Parametric interactive calculators (Fuel & FX USD)
    const [fuelKm, setFuelKm] = useState('800');
    const [fuelMpg, setFuelMpg] = useState('25');
    const [fuelPrice, setFuelPrice] = useState(String(marketContext?.fuelPrices?.gasolina_regular || 290.10));
    const [fxUsd, setFxUsd] = useState('65');
    const [fxRate, setFxRate] = useState(String(marketContext?.fxRates?.USD || 60.5));
    const [fxFeePct, setFxFeePct] = useState('2');

    const fuelCalcMonthly = (() => {
        const km = parseFloat(fuelKm) || 0;
        const mpg = parseFloat(fuelMpg) || 0;
        const price = parseFloat(fuelPrice) || 0;
        if (km <= 0 || mpg <= 0 || price <= 0) return 0;
        return ((km / 1.609344) / mpg) * price;
    })();

    const fxCalcMonthly = (() => {
        const usd = parseFloat(fxUsd) || 0;
        const r = parseFloat(fxRate) || 0;
        const fee = parseFloat(fxFeePct) || 0;
        return usd * r * (1 + fee / 100);
    })();

    const handleEdit = (item: any) => {
        const bd = breakdownById.get(item.id);
        setEditingId(item.id);
        setForm({
            name: item.name || '',
            category: item.category || 'General',
            subcategory: item.subcategory || '',
            mcamBucket: item.mcamBucket || 'operating',
            expenseNature: item.expenseNature || 'operating',
            isSurvivalEssential: Boolean(item.isSurvivalEssential),
            amount: String(item.amount ?? ''),
            currency: item.currency || 'DOP',
            frequency: item.frequency || 'Mensual',
            budgetingMethod: item.budgetingMethod || 'fixed',
            inflationRatePct: String(item.inflationRatePct ?? 0),
            fundId: item.fundId || '',
            notes: item.notes || ''
        });
        const hasCustomMonths = Array.isArray(item.monthlyAmountsMinorJson) && item.monthlyAmountsMinorJson.length === 12;
        setUseMonthlyMatrix(hasCustomMonths);
        setMonthlyDraft(
            hasCustomMonths && bd?.monthly
                ? bd.monthly.map((v: number) => String(v))
                : Array(12).fill(String(item.amount ?? ''))
        );
        setShowForm(true);
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!budget) return;
        setSaving(true);
        try {
            const payload: Record<string, any> = {
                name: form.name,
                category: form.category,
                subcategory: form.subcategory || null,
                mcamBucket: form.mcamBucket,
                expenseNature: form.expenseNature,
                isSurvivalEssential: form.isSurvivalEssential,
                amount: parseFloat(form.amount) || 0,
                currency: form.currency,
                frequency: form.frequency,
                budgetingMethod: useMonthlyMatrix ? 'monthly_variable' : form.budgetingMethod,
                inflationRatePct: parseFloat(form.inflationRatePct) || 0,
                fundId: form.fundId || null,
                notes: form.notes
            };
            if (useMonthlyMatrix) {
                payload.monthlyAmounts = monthlyDraft.map(v => parseFloat(v) || 0);
            }
            if (editingId) {
                await strategicBudgetApi.updateExpenseItem(budget.id, editingId, payload);
                toast.success('Partida presupuestaria actualizada.');
            } else {
                await strategicBudgetApi.createExpenseItem(budget.id, payload);
                toast.success('Partida presupuestaria registrada.');
            }
            setShowForm(false);
            setEditingId(null);
            setUseMonthlyMatrix(false);
            setForm(prev => ({ ...prev, name: '', amount: '', notes: '' }));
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
            await strategicBudgetApi.deleteExpenseItem(budget.id, itemId);
            toast.success('Partida eliminada.');
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const breakdownById = new Map<string, any>((mcam?.expenseBreakdowns || []).map((b: any) => [b.id, b]));
    const topCat = mcam?.topCategory;

    return (
        <div className="space-y-6">
            {/* Summary Cards — Dynamic Top Category (Fixes hardcoded "Transporte 6000" bug!) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="text-xs font-bold uppercase text-slate-400">Compromisos Mensuales</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(mcam?.monthlyAvg?.totalCommitments || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                        Operativo {formatCurrency(mcam?.monthlyAvg?.operatingExpenses || 0, currency)} · Fondos {formatCurrency(mcam?.monthlyAvg?.fundContributions || 0, currency)}
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="text-xs font-bold uppercase text-slate-400">Impacto Anual Compromisos</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-red-600 dark:text-red-400">
                        {formatCurrency(mcam?.annual?.totalCommitments || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                        Margen operativo: {formatCurrency(mcam?.annual?.operatingMargin || 0, currency)}
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="text-xs font-bold uppercase text-slate-400">Mayor Categoría (Dinámico)</div>
                    <div className="mt-2 text-2xl font-serif font-bold text-slate-900 dark:text-white truncate">
                        {topCat ? topCat.name : 'Sin partidas'}
                    </div>
                    <div className="text-[11px] text-amber-500 font-semibold mt-1">
                        {topCat ? `${topCat.sharePct ?? 0}% (${formatCurrency(topCat.monthlyAvg, currency)}/mes)` : '—'}
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-amber-500/30">
                    <div className="text-xs font-bold uppercase text-amber-500 flex items-center gap-1">
                        <Flame size={13} /> Gasto de Supervivencia
                    </div>
                    <div className="mt-2 text-2xl font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(mcam?.monthlyAvg?.survivalExpense || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                        Mensual mínimo ante interrupción de ingresos
                    </div>
                </div>
            </div>

            {/* Parametric Calculators (Fuel & USD Subscriptions) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                            <Fuel size={14} className="text-amber-500" /> Calculadora Paramétrica de Combustible
                        </span>
                        <span className="text-xs font-mono font-bold text-amber-500">
                            {formatCurrency(fuelCalcMonthly, currency)}/mes
                        </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                            <label className="text-[10px] text-slate-400">Km/mes</label>
                            <input type="number" value={fuelKm} onChange={e => setFuelKm(e.target.value)} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">MPG</label>
                            <input type="number" value={fuelMpg} onChange={e => setFuelMpg(e.target.value)} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">RD$/Galón (MICM)</label>
                            <input type="number" step="0.1" value={fuelPrice} onChange={e => setFuelPrice(e.target.value)} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                        </div>
                    </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                            <DollarSign size={14} className="text-sky-500" /> Calculadora de Exposición Cambiaria (USD)
                        </span>
                        <span className="text-xs font-mono font-bold text-sky-500">
                            {formatCurrency(fxCalcMonthly, currency)}/mes
                        </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                            <label className="text-[10px] text-slate-400">Total USD/mes</label>
                            <input type="number" step="0.01" value={fxUsd} onChange={e => setFxUsd(e.target.value)} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">Tasa USD/DOP</label>
                            <input type="number" step="0.01" value={fxRate} onChange={e => setFxRate(e.target.value)} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">Comisión (%)</label>
                            <input type="number" step="0.1" value={fxFeePct} onChange={e => setFxFeePct(e.target.value)} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Add Button + Form */}
            <div className="flex justify-end">
                <button
                    onClick={() => { setEditingId(null); setUseMonthlyMatrix(false); setShowForm(v => !v); }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm"
                >
                    <Plus size={15} /> Nueva Partida de Gasto / Compromiso
                </button>
            </div>

            {showForm && (
                <form onSubmit={handleCreate} className="p-5 rounded-2xl bg-white dark:bg-neutral-900/80 border border-red-500/30 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <input
                            required placeholder="Concepto (ej. Gasolina)"
                            value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <input
                            placeholder="Categoría" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <select
                            value={form.mcamBucket} onChange={e => setForm({ ...form, mcamBucket: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        >
                            {Object.entries(BUCKET_LABELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                        <select
                            value={form.expenseNature} onChange={e => setForm({ ...form, expenseNature: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        >
                            <option value="essential">Esencial</option>
                            <option value="operating">Operativo</option>
                            <option value="recurring">Recurrente</option>
                            <option value="discretionary">Discrecional</option>
                            <option value="seasonal">Estacional</option>
                            <option value="extraordinary">Extraordinario</option>
                            <option value="financial_obligation">Obligación financiera</option>
                            <option value="fx_commitment">Compromiso USD/FX</option>
                        </select>

                        <input
                            type="number" step="0.01" required placeholder="Importe"
                            value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <select
                            value={form.frequency} onChange={e => setForm({ ...form, frequency: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        >
                            <option value="Mensual">Mensual</option>
                            <option value="Trimestral">Trimestral</option>
                            <option value="Semestral">Semestral</option>
                            <option value="Anual">Anual</option>
                        </select>
                        <select
                            value={form.fundId} onChange={e => setForm({ ...form, fundId: e.target.value })}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        >
                            <option value="">Sin fondo vinculado</option>
                            {(funds || []).map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
                        </select>
                        <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 px-2">
                            <input type="checkbox" checked={form.isSurvivalEssential} onChange={e => setForm({ ...form, isSurvivalEssential: e.target.checked })} />
                            Esencial en supervivencia
                        </label>
                    </div>
                    <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-2 text-xs">
                        <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-semibold">
                            <input
                                type="checkbox"
                                checked={useMonthlyMatrix}
                                onChange={e => {
                                    setUseMonthlyMatrix(e.target.checked);
                                    if (e.target.checked && monthlyDraft.every(x => !x)) {
                                        setMonthlyDraft(Array(12).fill(form.amount || '0'));
                                    }
                                }}
                            />
                            Configurar distribución variable para los 12 meses
                        </label>
                        {useMonthlyMatrix && (
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                {['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'].map((mLabel, idx) => (
                                    <div key={mLabel}>
                                        <label className="text-[10px] text-slate-400">{mLabel}</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={monthlyDraft[idx]}
                                            onChange={e => {
                                                const copy = [...monthlyDraft];
                                                copy[idx] = e.target.value;
                                                setMonthlyDraft(copy);
                                            }}
                                            className="w-full px-2 py-1 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="px-3 py-1.5 rounded-xl text-xs text-slate-500">Cancelar</button>
                        <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold">{editingId ? 'Actualizar Partida' : 'Guardar Partida'}</button>
                    </div>
                </form>
            )}

            {/* Expenses Table */}
            <div className="rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-white/10">
                            <tr>
                                <th className="p-4">Partida / Categoría</th>
                                <th className="p-4">Bloque MCAM</th>
                                <th className="p-4">Naturaleza</th>
                                <th className="p-4 text-right">Mensual Est.</th>
                                <th className="p-4 text-right">Impacto Anual</th>
                                <th className="p-4 text-center">Supervivencia</th>
                                <th className="p-4 text-center">Acción</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {(expenseItems || []).map((item: any) => {
                                const bd = breakdownById.get(item.id);
                                const bucketMeta = BUCKET_LABELS[item.mcamBucket] || BUCKET_LABELS.operating;
                                return (
                                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                                        <td className="p-4">
                                            <div className="font-bold text-slate-900 dark:text-white">{item.name}</div>
                                            <div className="text-[11px] text-slate-400">
                                                {item.category}{item.subcategory ? ` · ${item.subcategory}` : ''} ({item.frequency})
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${bucketMeta.color}`}>
                                                {bucketMeta.label}
                                            </span>
                                        </td>
                                        <td className="p-4 text-slate-500 dark:text-slate-400 capitalize">{item.expenseNature}</td>
                                        <td className="p-4 text-right font-mono font-semibold text-slate-900 dark:text-white">
                                            {formatCurrency(bd?.monthlyAvg ?? item.amount, currency)}
                                        </td>
                                        <td className="p-4 text-right font-mono font-bold text-slate-700 dark:text-slate-200">
                                            {formatCurrency(bd?.annual ?? 0, currency)}
                                        </td>
                                        <td className="p-4 text-center">
                                            {item.isSurvivalEssential
                                                ? <span className="inline-flex items-center gap-1 text-amber-500 font-semibold"><ShieldAlert size={13} /> Sí</span>
                                                : <span className="text-slate-400">No</span>}
                                        </td>
                                        <td className="p-4 text-center whitespace-nowrap">
                                            <button
                                                onClick={() => handleEdit(item)}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-sky-500 hover:bg-sky-500/10 mr-1"
                                                title="Editar partida"
                                                aria-label={`Editar ${item.name}`}
                                            >
                                                <Pencil size={14} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(item.id)}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                                                title="Eliminar partida"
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
