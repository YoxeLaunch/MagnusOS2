import React, { useState } from 'react';
import {
    ShieldCheck, AlertTriangle, Link2, ChevronDown, ChevronRight, Activity, Copy
} from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';
import { ExecutiveOverviewResponse, strategicBudgetApi } from '../../api/strategicBudgetApi';
import { useToast } from '../../../../shared/context/ToastContext';

interface Props {
    overview: ExecutiveOverviewResponse;
    onRefresh: () => Promise<void>;
    ledgerSubView: React.ReactNode;
}

export const ExecutionControlTab: React.FC<Props> = ({ overview, onRefresh, ledgerSubView }) => {
    const toast = useToast();
    const { fiscalYear, execution, expenseItems } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';

    const [subMode, setSubMode] = useState<'bva' | 'ledger'>('bva');
    const [expandedItem, setExpandedItem] = useState<string | null>(null);
    const [linkSelection, setLinkSelection] = useState<Record<string, string>>({});

    const handleLinkTx = async (txId: string, classificationType = 'budgeted') => {
        try {
            const targetExpenseId = linkSelection[txId] || undefined;
            await strategicBudgetApi.linkTransaction(fiscalYear.id, {
                ledgerTransactionId: txId,
                budgetExpenseItemId: classificationType === 'budgeted' ? targetExpenseId : null,
                classificationType
            });
            toast.success('Transacción vinculada sin modificar el asiento real del Ledger.');
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const incVar = execution?.totalIncomeVariance || {};
    const expVar = execution?.totalOperatingVariance || {};

    return (
        <div className="space-y-6">
            {/* Mode Switcher: Budget vs Actual vs Preserved Flujo Real (Ledger) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-neutral-900 border border-slate-200 dark:border-white/10">
                    <button
                        onClick={() => setSubMode('bva')}
                        className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            subMode === 'bva'
                                ? 'bg-white dark:bg-neutral-800 text-sky-600 dark:text-sky-400 shadow-sm'
                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                        }`}
                    >
                        Presupuesto vs. Real (Control)
                    </button>
                    <button
                        onClick={() => setSubMode('ledger')}
                        className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            subMode === 'ledger'
                                ? 'bg-white dark:bg-neutral-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                        }`}
                    >
                        <ShieldCheck size={14} /> Flujo Real (Ledger)
                    </button>
                </div>
                <span className="text-xs text-slate-400">
                    Fuente única de verdad: PostgreSQL Double-Entry Ledger ({execution?.ledgerTransactionsCount || 0} asientos en FY {fiscalYear.year})
                </span>
            </div>

            {subMode === 'ledger' ? (
                <div>{ledgerSubView}</div>
            ) : (
                <div className="space-y-6">
                    {/* Executive Variance Summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                            <div className="text-xs font-bold uppercase text-slate-400">Ingresos Reales vs. Presupuesto</div>
                            <div className="mt-2 text-2xl font-mono font-bold text-emerald-500">
                                {formatCurrency(incVar.actual || 0, currency)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">
                                Meta: {formatCurrency(incVar.budgeted || 0, currency)} ({incVar.executionPct ?? 0}%)
                            </div>
                        </div>

                        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                            <div className="text-xs font-bold uppercase text-slate-400">Gastos Operativos Reales</div>
                            <div className="mt-2 text-2xl font-mono font-bold text-red-500">
                                {formatCurrency(expVar.actual || 0, currency)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">
                                Disponible: {formatCurrency(expVar.available || 0, currency)} ({expVar.executionPct ?? 0}%)
                            </div>
                        </div>

                        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                            <div className="text-xs font-bold uppercase text-slate-400">Financiado por Fondos</div>
                            <div className="mt-2 text-2xl font-mono font-bold text-amber-500">
                                {formatCurrency(execution?.totalFundFunded || 0, currency)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">Excluido de doble conteo operativo</div>
                        </div>

                        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                            <div className="text-xs font-bold uppercase text-slate-400">Transferencias Internas</div>
                            <div className="mt-2 text-2xl font-mono font-bold text-sky-500">
                                {formatCurrency(execution?.totalInternalTransfers || 0, currency)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">Neutras para gasto e ingreso económico</div>
                        </div>
                    </div>

                    {/* Suspicious Duplicates Banner */}
                    {(execution?.suspiciousDuplicates || []).length > 0 && (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                            <div className="font-bold text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
                                <Copy size={14} /> Posibles Transacciones Duplicadas Detectadas ({execution.suspiciousDuplicates.length})
                            </div>
                            <p className="text-amber-700/80 dark:text-amber-200/80">
                                Marcadas únicamente para revisión manual (nunca se eliminan automáticamente).
                            </p>
                            <div className="space-y-1">
                                {execution.suspiciousDuplicates.map((dup: any) => (
                                    <div key={dup.transactionId} className="flex justify-between font-mono text-[11px] text-slate-700 dark:text-slate-200">
                                        <span>{dup.date} · {dup.payeeName}</span>
                                        <span>{formatCurrency(dup.amount, currency)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Item-level Budget vs Actual with Drill-Down */}
                    <div className="rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 overflow-hidden">
                        <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                            <h3 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <Activity size={15} className="text-sky-500" /> Desviaciones por Partida (Clic para auditar transacciones reales)
                            </h3>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 uppercase font-semibold border-b border-slate-200 dark:border-white/10">
                                    <tr>
                                        <th className="p-3">Partida</th>
                                        <th className="p-3 text-right">Presupuesto Anual</th>
                                        <th className="p-3 text-right">Real (Ledger)</th>
                                        <th className="p-3 text-right">Desviación</th>
                                        <th className="p-3 text-right">Disponible</th>
                                        <th className="p-3 text-right">Ejecución %</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                                    {(execution?.itemComparison || []).map((row: any) => {
                                        const isOpen = expandedItem === row.id;
                                        return (
                                            <React.Fragment key={row.id}>
                                                <tr
                                                    onClick={() => setExpandedItem(isOpen ? null : row.id)}
                                                    className="hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                                                >
                                                    <td className="p-3 font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                                        {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                        <span>{row.name}</span>
                                                        <span className="text-[10px] text-slate-400">({row.transactions?.length || 0} movs)</span>
                                                    </td>
                                                    <td className="p-3 text-right font-mono">{formatCurrency(row.budgeted, currency)}</td>
                                                    <td className="p-3 text-right font-mono font-bold">{formatCurrency(row.actual, currency)}</td>
                                                    <td className={`p-3 text-right font-mono font-bold ${row.isFavorable ? 'text-emerald-500' : 'text-red-500'}`}>
                                                        {row.absoluteVariance > 0 ? '+' : ''}{formatCurrency(row.absoluteVariance, currency)}
                                                    </td>
                                                    <td className="p-3 text-right font-mono">{formatCurrency(row.available, currency)}</td>
                                                    <td className="p-3 text-right font-mono">
                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                            (row.executionPct || 0) >= 100 ? 'bg-red-500/20 text-red-500'
                                                                : (row.executionPct || 0) >= 80 ? 'bg-amber-500/20 text-amber-500'
                                                                    : 'bg-emerald-500/15 text-emerald-500'
                                                        }`}>
                                                            {row.executionPct !== null ? `${row.executionPct}%` : '—'}
                                                        </span>
                                                    </td>
                                                </tr>
                                                {isOpen && (
                                                    <tr className="bg-slate-50/70 dark:bg-black/30">
                                                        <td colSpan={6} className="p-3 pl-10">
                                                            {(row.transactions || []).length === 0 ? (
                                                                <span className="text-slate-400">Sin transacciones reales vinculadas a esta partida en FY {fiscalYear.year}.</span>
                                                            ) : (
                                                                <div className="space-y-1">
                                                                    {row.transactions.map((tx: any) => (
                                                                        <div key={tx.transactionId} className="flex justify-between font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                                                            <span>{tx.date} · {tx.payeeName} {tx.linkedExplicitly ? '(Vinculado)' : '(Por categoría)'}</span>
                                                                            <span className="font-bold">{formatCurrency(tx.amount, currency)}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Unclassified Real Transactions Queue */}
                    <div className="rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 overflow-hidden">
                        <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                            <h3 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <AlertTriangle size={15} className="text-amber-500" />
                                Movimientos Reales Sin Clasificación Presupuestaria ({(execution?.unclassifiedTransactions || []).length})
                            </h3>
                        </div>
                        {(execution?.unclassifiedTransactions || []).length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-400">
                                Todas las transacciones del ejercicio FY {fiscalYear.year} están clasificadas o conciliadas.
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100 dark:divide-white/5">
                                {execution.unclassifiedTransactions.map((tx: any) => (
                                    <div key={tx.transactionId} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                                        <div>
                                            <div className="font-bold text-slate-900 dark:text-white">{tx.payeeName}</div>
                                            <div className="text-[11px] text-slate-400 font-mono">
                                                {tx.date} · {tx.category} · {formatCurrency(tx.amount, currency)}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <select
                                                value={linkSelection[tx.transactionId] || ''}
                                                onChange={(e) => setLinkSelection(prev => ({ ...prev, [tx.transactionId]: e.target.value }))}
                                                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-xs"
                                            >
                                                <option value="">Elegir partida...</option>
                                                {(expenseItems || []).map((e: any) => (
                                                    <option key={e.id} value={e.id}>{e.name}</option>
                                                ))}
                                            </select>
                                            <button
                                                onClick={() => handleLinkTx(tx.transactionId, 'budgeted')}
                                                disabled={!linkSelection[tx.transactionId]}
                                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold disabled:opacity-40"
                                            >
                                                <Link2 size={13} /> Vincular
                                            </button>
                                            <button
                                                onClick={() => handleLinkTx(tx.transactionId, 'reimbursement')}
                                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 font-semibold"
                                            >
                                                Reembolso
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
