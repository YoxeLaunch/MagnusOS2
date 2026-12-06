import React, { useState } from 'react';
import { Layers, Plus, ArrowUpCircle, ArrowDownCircle, AlertTriangle, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';
import { ExecutiveOverviewResponse, strategicBudgetApi } from '../../api/strategicBudgetApi';
import { useToast } from '../../../../shared/context/ToastContext';

interface Props {
    overview: ExecutiveOverviewResponse;
    onRefresh: () => Promise<void>;
}

export const FundsProvisionsTab: React.FC<Props> = ({ overview, onRefresh }) => {
    const toast = useToast();
    const { fiscalYear, funds, fundsSummary } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';

    const [showNewFund, setShowNewFund] = useState(false);
    const [newFund, setNewFund] = useState({
        name: '',
        fundType: 'sinking_fund',
        purpose: '',
        plannedMonthlyContribution: '',
        targetAmount: '',
        rolloverPolicy: 'carry_full'
    });
    const [activeMoveFundId, setActiveMoveFundId] = useState<string | null>(null);
    const [moveForm, setMoveForm] = useState({
        movementType: 'contribution',
        amount: '',
        date: new Date().toISOString().slice(0, 10),
        counterpartyFundId: '',
        notes: ''
    });

    const handleCreateFund = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await strategicBudgetApi.createFund(fiscalYear.id, {
                name: newFund.name,
                fundType: newFund.fundType,
                purpose: newFund.purpose,
                plannedMonthlyContribution: parseFloat(newFund.plannedMonthlyContribution) || 0,
                targetAmount: parseFloat(newFund.targetAmount) || 0,
                rolloverPolicy: newFund.rolloverPolicy
            });
            toast.success('Fondo creado correctamente.');
            setShowNewFund(false);
            setNewFund({ name: '', fundType: 'sinking_fund', purpose: '', plannedMonthlyContribution: '', targetAmount: '', rolloverPolicy: 'carry_full' });
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleRecordMovement = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeMoveFundId) return;
        try {
            const res = await strategicBudgetApi.recordFundMovement(activeMoveFundId, {
                movementType: moveForm.movementType,
                amount: parseFloat(moveForm.amount) || 0,
                date: moveForm.date,
                counterpartyFundId: moveForm.movementType === 'transfer_out' ? (moveForm.counterpartyFundId || null) : null,
                notes: moveForm.notes
            });
            if (res.backingAudit?.hasUnbackedFunds) {
                toast.warning(`Movimiento registrado. Advertencia: RD$${res.backingAudit.unbackedGap} en fondos sin respaldo de efectivo.`);
            } else {
                toast.success('Movimiento de fondo registrado sin duplicar gasto.');
            }
            setActiveMoveFundId(null);
            setMoveForm({ movementType: 'contribution', amount: '', date: new Date().toISOString().slice(0, 10), counterpartyFundId: '', notes: '' });
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    return (
        <div className="space-y-6">
            {/* Backing Audit Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="text-xs font-bold uppercase text-slate-400">Liquidez Elegible Real</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(fundsSummary?.eligibleLiquidCash || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">Cuentas efectivo / corriente / ahorro</div>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="text-xs font-bold uppercase text-amber-500">Total Asignado a Fondos</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-amber-600 dark:text-amber-400">
                        {formatCurrency(fundsSummary?.totalAllocatedFunds || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">Reservas + Sinking Funds activos</div>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-emerald-500/30">
                    <div className="text-xs font-bold uppercase text-emerald-500 flex items-center gap-1">
                        <ShieldCheck size={13} /> Fondos Respaldados
                    </div>
                    <div className="mt-2 text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(fundsSummary?.backedFunds || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">Cubiertos 1:1 con efectivo real</div>
                </div>
                <div className={`p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border ${fundsSummary?.hasUnbackedFunds ? 'border-red-500/50 bg-red-500/5' : 'border-slate-200 dark:border-white/10'}`}>
                    <div className="text-xs font-bold uppercase text-red-500 flex items-center gap-1">
                        <AlertTriangle size={13} /> Fondos Sin Respaldo
                    </div>
                    <div className={`mt-2 text-2xl font-mono font-bold ${fundsSummary?.hasUnbackedFunds ? 'text-red-500' : 'text-slate-400'}`}>
                        {formatCurrency(fundsSummary?.unbackedGap || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                        {fundsSummary?.hasUnbackedFunds ? 'Excede el efectivo elegible' : 'Respaldo íntegro (0 brecha)'}
                    </div>
                </div>
            </div>

            {/* Accounting Rule Callout + Add Button */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    Regla contable: apartar dinero a un fondo de provisión <strong>no</strong> es un gasto consumido ni reduce el patrimonio neto. El gasto real solo se descuenta del fondo al ejecutarse el desembolso.
                </p>
                <button
                    onClick={() => setShowNewFund(v => !v)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-gold hover:bg-yellow-500 text-slate-950 text-xs font-bold"
                >
                    <Plus size={15} /> Nuevo Fondo / Provisión
                </button>
            </div>

            {showNewFund && (
                <form onSubmit={handleCreateFund} className="p-5 rounded-2xl bg-white dark:bg-neutral-900/80 border border-theme-gold/40 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                        <input required placeholder="Nombre del fondo (ej. Fondo Reparaciones)" value={newFund.name} onChange={e => setNewFund({ ...newFund, name: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <select value={newFund.fundType} onChange={e => setNewFund({ ...newFund, fundType: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                            <option value="sinking_fund">Fondo de Provisión (Sinking Fund)</option>
                            <option value="emergency_reserve">Reserva de Emergencia</option>
                            <option value="medical_reserve">Reserva Médica</option>
                            <option value="unemployment_reserve">Reserva Desempleo</option>
                            <option value="contingency_reserve">Reserva de Contingencia</option>
                            <option value="strategic_savings">Ahorro Estratégico</option>
                            <option value="investment_allocation">Asignación de Inversión</option>
                        </select>
                        <select value={newFund.rolloverPolicy} onChange={e => setNewFund({ ...newFund, rolloverPolicy: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                            <option value="carry_full">Traslado completo al siguiente ejercicio</option>
                            <option value="carry_capped">Traslado con tope</option>
                            <option value="reset_to_free">Liberar remanente al cierre</option>
                        </select>
                        <input type="number" step="0.01" placeholder="Aporte mensual planificado" value={newFund.plannedMonthlyContribution} onChange={e => setNewFund({ ...newFund, plannedMonthlyContribution: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <input type="number" step="0.01" placeholder="Meta objetivo" value={newFund.targetAmount} onChange={e => setNewFund({ ...newFund, targetAmount: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <input placeholder="Finalidad / propósito" value={newFund.purpose} onChange={e => setNewFund({ ...newFund, purpose: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowNewFund(false)} className="px-3 py-1.5 text-xs text-slate-500">Cancelar</button>
                        <button type="submit" className="px-4 py-1.5 rounded-xl bg-theme-gold text-slate-950 text-xs font-bold">Crear Fondo</button>
                    </div>
                </form>
            )}

            {/* Movement Form Modal-inline */}
            {activeMoveFundId && (
                <form onSubmit={handleRecordMovement} className="p-5 rounded-2xl bg-sky-500/5 border border-sky-500/30 space-y-3">
                    <div className="text-xs font-bold text-sky-600 dark:text-sky-400">
                        Registrar Movimiento en Fondo: {(funds || []).find((f: any) => f.id === activeMoveFundId)?.name}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                        <select value={moveForm.movementType} onChange={e => setMoveForm({ ...moveForm, movementType: e.target.value })} className="px-3 py-2 rounded-xl bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                            <option value="contribution">Aporte al fondo (+)</option>
                            <option value="withdrawal">Retiro / Uso del fondo (−)</option>
                            <option value="transfer_out">Transferir a otro fondo (→)</option>
                            <option value="yield">Rendimiento asignado (+)</option>
                            <option value="fee">Comisión aplicable (−)</option>
                        </select>
                        {moveForm.movementType === 'transfer_out' && (
                            <select
                                required
                                value={moveForm.counterpartyFundId}
                                onChange={e => setMoveForm({ ...moveForm, counterpartyFundId: e.target.value })}
                                className="px-3 py-2 rounded-xl bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                            >
                                <option value="">Seleccionar fondo destino...</option>
                                {(funds || []).filter((f: any) => f.id !== activeMoveFundId).map((f: any) => (
                                    <option key={f.id} value={f.id}>{f.name}</option>
                                ))}
                            </select>
                        )}
                        <input type="number" step="0.01" required placeholder="Importe" value={moveForm.amount} onChange={e => setMoveForm({ ...moveForm, amount: e.target.value })} className="px-3 py-2 rounded-xl bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <input type="date" value={moveForm.date} onChange={e => setMoveForm({ ...moveForm, date: e.target.value })} className="px-3 py-2 rounded-xl bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <input placeholder="Notas / referencia" value={moveForm.notes} onChange={e => setMoveForm({ ...moveForm, notes: e.target.value })} className="px-3 py-2 rounded-xl bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setActiveMoveFundId(null)} className="px-3 py-1.5 text-xs text-slate-500">Cancelar</button>
                        <button type="submit" className="px-4 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold">Registrar Movimiento</button>
                    </div>
                </form>
            )}

            {/* Funds Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(funds || []).map((fund: any) => {
                    const activeBudgetCode = overview.budget?.code || '';
                    const scenarioPlanned = activeBudgetCode && overview.scenarioFundPlans?.[activeBudgetCode]?.[fund.categoryCode] !== undefined
                        ? overview.scenarioFundPlans[activeBudgetCode][fund.categoryCode]
                        : (fund.plannedMonthlyContribution || 0);
                    return (
                    <div key={fund.id} className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 flex flex-col justify-between space-y-4">
                        <div>
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300">
                                        {fund.fundType.replace('_', ' ')}
                                    </span>
                                    <h4 className="mt-1.5 font-serif font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                        <Layers size={15} className="text-theme-gold shrink-0" />
                                        {fund.name}
                                    </h4>
                                </div>
                                <span className="text-[10px] font-mono text-slate-400">P{fund.priority}</span>
                            </div>
                            {fund.purpose && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{fund.purpose}</p>}

                            <div className="mt-4 flex items-baseline justify-between">
                                <span className="text-2xl font-mono font-bold text-slate-900 dark:text-white">
                                    {formatCurrency(fund.currentBalance || 0, currency)}
                                </span>
                                <span className="text-xs font-mono text-slate-400">
                                    / {fund.targetAmount > 0 ? formatCurrency(fund.targetAmount, currency) : 'Meta pendiente'}
                                </span>
                            </div>

                            <div className="mt-2 h-2 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-theme-gold to-emerald-500 transition-all"
                                    style={{ width: `${Math.min(100, fund.progressPct || 0)}%` }}
                                />
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                                <span>
                                    Saldo inicial:{' '}
                                    {fiscalYear.openingBalanceProvisional ? (
                                        <strong className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-mono">Pendiente conciliación</strong>
                                    ) : (
                                        <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(fund.openingBalance || 0, currency)} (Confirmado)</strong>
                                    )}
                                </span>
                                <span className="text-right">Aporte escenario: <strong className="font-mono text-sky-600 dark:text-sky-400">{formatCurrency(scenarioPlanned, currency)}/mes</strong></span>
                                <span>Ejecutado real: <strong className="font-mono text-slate-700 dark:text-slate-200">{formatCurrency(fund.currentBalance || 0, currency)}</strong></span>
                                <span className="text-right">Respaldo: <strong className={fundsSummary?.hasUnbackedFunds ? 'text-amber-500' : 'text-emerald-500'}>{fundsSummary?.hasUnbackedFunds ? 'Parcial' : 'Íntegro'}</strong></span>
                            </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2">
                            <button
                                onClick={() => {
                                    setActiveMoveFundId(fund.id);
                                    setMoveForm(prev => ({ ...prev, movementType: 'contribution' }));
                                }}
                                className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold"
                            >
                                <ArrowUpCircle size={13} /> Aportar
                            </button>
                            <button
                                onClick={() => {
                                    setActiveMoveFundId(fund.id);
                                    setMoveForm(prev => ({ ...prev, movementType: 'withdrawal' }));
                                }}
                                className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-500 text-xs font-semibold"
                            >
                                <ArrowDownCircle size={13} /> Retirar
                            </button>
                        </div>
                    </div>
                    );
                })}
            </div>
        </div>
    );
};
