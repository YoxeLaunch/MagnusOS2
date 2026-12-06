import React, { useState } from 'react';
import { Sliders, Plus, Trash2, Play, ShieldCheck, Landmark, PiggyBank } from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';
import { ExecutiveOverviewResponse, strategicBudgetApi } from '../../api/strategicBudgetApi';
import { useToast } from '../../../../shared/context/ToastContext';

interface Props {
    overview: ExecutiveOverviewResponse;
    onRefresh: () => Promise<void>;
}

export const CapitalAllocationTab: React.FC<Props> = ({ overview, onRefresh }) => {
    const toast = useToast();
    const { fiscalYear, mcam, funds, allocationRules, allocationPreview } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';

    const [customAmount, setCustomAmount] = useState(String(Math.max(0, mcam?.monthlyAvg?.projectedFreeCapital || 0)));
    const [livePreview, setLivePreview] = useState<any>(allocationPreview);
    const [showRuleForm, setShowRuleForm] = useState(false);
    const [ruleForm, setRuleForm] = useState({
        name: '',
        priority: '1',
        ruleType: 'percentage',
        targetBucket: 'reserve',
        targetFundId: '',
        percentage: '50',
        fixedAmount: '0',
        triggerIncomeType: 'all'
    });

    const handlePreview = async () => {
        try {
            const res = await strategicBudgetApi.previewAllocation(fiscalYear.id, {
                amount: parseFloat(customAmount) || 0,
                incomeType: 'all'
            });
            setLivePreview(res);
            toast.success('Vista previa de asignación calculada (sin ejecutar transferencias reales).');
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleAddRule = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await strategicBudgetApi.createAllocationRule(fiscalYear.id, {
                name: ruleForm.name,
                priority: Number(ruleForm.priority) || 1,
                ruleType: ruleForm.ruleType,
                targetBucket: ruleForm.targetBucket,
                targetFundId: ruleForm.targetFundId || null,
                percentage: parseFloat(ruleForm.percentage) || 0,
                fixedAmount: parseFloat(ruleForm.fixedAmount) || 0,
                triggerIncomeType: ruleForm.triggerIncomeType
            });
            toast.success('Regla MCAM guardada.');
            setShowRuleForm(false);
            setRuleForm(prev => ({ ...prev, name: '' }));
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleDeleteRule = async (ruleId: string) => {
        try {
            await strategicBudgetApi.deleteAllocationRule(fiscalYear.id, ruleId);
            toast.success('Regla eliminada.');
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const preview = livePreview || allocationPreview;
    const reserves = (funds || []).filter((f: any) => f.fundType.includes('reserve'));
    const strategicSavings = (funds || []).filter((f: any) => f.fundType === 'strategic_savings');
    const investments = (funds || []).filter((f: any) => f.fundType === 'investment_allocation');

    return (
        <div className="space-y-6">
            {/* MCAM Structural Waterfall Summary */}
            <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-theme-gold/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                            MAGNUS Capital Allocation Model (MCAM) — Mensual Promedio
                        </h3>
                        <p className="text-xs text-slate-400">
                            Ingreso − Gastos Operativos − Fondos − Margen = Capital Libre Proyectado (déficit visible, nunca ocultado)
                        </p>
                    </div>
                    <span className="text-xs font-mono px-3 py-1 rounded-full bg-theme-gold/15 text-theme-gold font-bold">
                        Tasa Capitalización: {mcam?.ratios?.capitalizationRatePct ?? 0}%
                    </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                        <div className="text-slate-400">Ingreso Base</div>
                        <div className="mt-1 font-mono text-base font-bold text-emerald-500">{formatCurrency(mcam?.monthlyAvg?.budgetedIncome || 0, currency)}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                        <div className="text-slate-400">− Operativos</div>
                        <div className="mt-1 font-mono text-base font-bold text-red-500">{formatCurrency(mcam?.monthlyAvg?.operatingExpenses || 0, currency)}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                        <div className="text-slate-400">− Fondos</div>
                        <div className="mt-1 font-mono text-base font-bold text-amber-500">{formatCurrency(mcam?.monthlyAvg?.fundContributions || 0, currency)}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-500/10 border border-slate-500/20">
                        <div className="text-slate-400">− Margen Op.</div>
                        <div className="mt-1 font-mono text-base font-bold text-slate-400">{formatCurrency(mcam?.monthlyAvg?.operatingMargin || 0, currency)}</div>
                    </div>
                    <div className={`p-3 rounded-xl border ${(mcam?.monthlyAvg?.projectedFreeCapital || 0) < 0 ? 'bg-red-500/15 border-red-500/40' : 'bg-theme-gold/15 border-theme-gold/40'}`}>
                        <div className="text-slate-400">= Capital Libre</div>
                        <div className={`mt-1 font-mono text-base font-bold ${(mcam?.monthlyAvg?.projectedFreeCapital || 0) < 0 ? 'text-red-500' : 'text-theme-gold'}`}>
                            {formatCurrency(mcam?.monthlyAvg?.projectedFreeCapital || 0, currency)}
                        </div>
                    </div>
                </div>
            </div>

            {/* Reserves / Strategic Savings / Investments Separation (Section 11) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-500">
                        <ShieldCheck size={15} /> Reservas de Protección ({reserves.length})
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">Emergencia, médica, desempleo, contingencia.</p>
                    <div className="mt-3 space-y-2">
                        {reserves.map((r: any) => (
                            <div key={r.id} className="flex justify-between text-xs">
                                <span className="text-slate-700 dark:text-slate-300">{r.name}</span>
                                <span className="font-mono font-bold text-emerald-500">{formatCurrency(r.currentBalance, currency)} / {formatCurrency(r.targetAmount, currency)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-sky-500">
                        <PiggyBank size={15} /> Ahorros Estratégicos ({strategicSavings.length})
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">Conectables a Planificación Patrimonial sin duplicar metas.</p>
                    <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                        {strategicSavings.length === 0
                            ? 'Sin fondos de ahorro estratégico aún. Cree uno en Fondos y Provisiones.'
                            : strategicSavings.map((s: any) => (
                                <div key={s.id} className="flex justify-between py-1">
                                    <span>{s.name}</span>
                                    <span className="font-mono font-bold text-sky-500">{formatCurrency(s.currentBalance, currency)}</span>
                                </div>
                            ))}
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-theme-gold">
                        <Landmark size={15} /> Asignaciones de Inversión ({investments.length})
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">Planificación presupuestaria; posiciones reales permanecen en Patrimonio Global.</p>
                    <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                        {investments.length === 0
                            ? 'Las posiciones reales de inversión se consultan directamente en Patrimonio Global sin duplicación.'
                            : investments.map((i: any) => (
                                <div key={i.id} className="flex justify-between py-1">
                                    <span>{i.name}</span>
                                    <span className="font-mono font-bold text-theme-gold">{formatCurrency(i.currentBalance, currency)}</span>
                                </div>
                            ))}
                    </div>
                </div>
            </div>

            {/* Capital Allocation Rules Engine + Live Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                    <div className="flex items-center justify-between">
                        <h4 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Sliders size={15} className="text-sky-500" /> Reglas Configurables de Distribución
                        </h4>
                        <button
                            onClick={() => setShowRuleForm(v => !v)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
                        >
                            <Plus size={13} /> Nueva Regla
                        </button>
                    </div>

                    {showRuleForm && (
                        <form onSubmit={handleAddRule} className="p-4 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 space-y-2.5 text-xs">
                            <input required placeholder="Nombre de la regla" value={ruleForm.name} onChange={e => setRuleForm({ ...ruleForm, name: e.target.value })} className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                            <div className="grid grid-cols-2 gap-2">
                                <select value={ruleForm.ruleType} onChange={e => setRuleForm({ ...ruleForm, ruleType: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                                    <option value="percentage">Porcentaje (%)</option>
                                    <option value="fixed_amount">Importe fijo</option>
                                    <option value="fill_target">Completar meta de fondo</option>
                                    <option value="deficit_suspend">Suspender en déficit</option>
                                </select>
                                <select value={ruleForm.targetBucket} onChange={e => setRuleForm({ ...ruleForm, targetBucket: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                                    <option value="reserve">Reserva</option>
                                    <option value="savings">Ahorro</option>
                                    <option value="investment">Inversión</option>
                                    <option value="sinking_fund">Fondo</option>
                                </select>
                                <input type="number" placeholder="Prioridad (1-100)" value={ruleForm.priority} onChange={e => setRuleForm({ ...ruleForm, priority: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                                <input type="number" step="0.1" placeholder="% o Monto Fijo" value={ruleForm.ruleType === 'fixed_amount' ? ruleForm.fixedAmount : ruleForm.percentage} onChange={e => setRuleForm(ruleForm.ruleType === 'fixed_amount' ? { ...ruleForm, fixedAmount: e.target.value } : { ...ruleForm, percentage: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                            </div>
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setShowRuleForm(false)} className="text-slate-500">Cancelar</button>
                                <button type="submit" className="px-3 py-1 rounded-lg bg-sky-600 text-white font-bold">Guardar</button>
                            </div>
                        </form>
                    )}

                    <div className="space-y-2">
                        {(allocationRules || []).map((rule: any) => (
                            <div key={rule.id} className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-between text-xs">
                                <div>
                                    <div className="font-bold text-slate-900 dark:text-white">
                                        <span className="font-mono text-sky-500 mr-1.5">P{rule.priority}</span>
                                        {rule.name}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                        Tipo: {rule.ruleType} · Destino: {rule.targetBucket}
                                        {rule.percentage > 0 ? ` · ${rule.percentage}%` : ''}
                                        {rule.fixedAmount > 0 ? ` · ${formatCurrency(rule.fixedAmount, currency)}` : ''}
                                    </div>
                                </div>
                                <button onClick={() => handleDeleteRule(rule.id)} className="p-1.5 text-slate-400 hover:text-red-500">
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Allocation Preview */}
                <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                    <div>
                        <h4 className="text-sm font-serif font-bold text-slate-900 dark:text-white">
                            Vista Previa de Distribución (Sugerida vs. No Ejecutada)
                        </h4>
                        <p className="text-xs text-slate-400">
                            Simula cómo se repartiría el capital libre antes de aprobar cualquier transferencia real.
                        </p>
                    </div>

                    <div className="flex gap-2">
                        <input
                            type="number"
                            step="0.01"
                            value={customAmount}
                            onChange={e => setCustomAmount(e.target.value)}
                            className="flex-1 px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        />
                        <button
                            onClick={handlePreview}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-gold text-slate-950 text-xs font-bold"
                        >
                            <Play size={13} /> Previsualizar
                        </button>
                    </div>

                    {preview && (
                        <div className="space-y-3 text-xs">
                            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                                <span className="text-slate-500">Estado del Motor:</span>
                                <span className={`font-mono font-bold ${preview.status === 'DEFICIT_SUSPENDED' ? 'text-red-500' : 'text-emerald-500'}`}>
                                    {preview.status}
                                </span>
                            </div>
                            {(preview.suggestions || []).map((s: any) => (
                                <div key={s.ruleId} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-white/10">
                                    <div>
                                        <div className="font-semibold text-slate-900 dark:text-white">{s.ruleName}</div>
                                        <div className="text-[10px] uppercase font-mono text-amber-500">Etapa: {s.stage} (pendiente aprobación)</div>
                                    </div>
                                    <span className="font-mono font-bold text-emerald-500">{formatCurrency(s.suggested, currency)}</span>
                                </div>
                            ))}
                            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-white/10 font-bold">
                                <span className="text-slate-500">Excedente No Asignado:</span>
                                <span className="font-mono text-theme-gold">{formatCurrency(preview.unallocated || 0, currency)}</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
