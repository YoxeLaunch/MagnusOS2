import React, { useState, useEffect } from 'react';
import {
    Calendar, Plus, Trash2, Bell, CheckCircle2, History, Download, ArrowLeftRight
} from 'lucide-react';
import { formatCurrency } from '../../utils/calculations';
import { ExecutiveOverviewResponse, FiscalYearSummary, strategicBudgetApi } from '../../api/strategicBudgetApi';
import { exportToCSV } from '../../../../shared/utils/csvExport';
import { useToast } from '../../../../shared/context/ToastContext';

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export const FinancialCalendarTab: React.FC<{
    overview: ExecutiveOverviewResponse;
    onRefresh: () => Promise<void>;
}> = ({ overview, onRefresh }) => {
    const toast = useToast();
    const { fiscalYear, calendarEvents } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';

    const [viewMode, setViewMode] = useState<'annual' | 'monthly'>('annual');
    const [selectedMonth, setSelectedMonth] = useState(1);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({
        title: '',
        eventType: 'obligation',
        eventDate: `${fiscalYear?.year || 2027}-01-15`,
        amount: '',
        recurrence: 'once',
        notes: ''
    });

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await strategicBudgetApi.createCalendarEvent(fiscalYear.id, {
                title: form.title,
                eventType: form.eventType,
                eventDate: form.eventDate,
                amount: parseFloat(form.amount) || 0,
                recurrence: form.recurrence,
                notes: form.notes
            });
            toast.success('Evento de planificación añadido (no registra movimientos reales en Ledger).');
            setShowForm(false);
            setForm(prev => ({ ...prev, title: '', amount: '', notes: '' }));
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleDelete = async (eventId: string) => {
        try {
            await strategicBudgetApi.deleteCalendarEvent(fiscalYear.id, eventId);
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const eventsByMonth: Record<number, any[]> = {};
    for (let m = 1; m <= 12; m++) eventsByMonth[m] = [];
    for (const ev of calendarEvents || []) {
        const m = Number(String(ev.eventDate || '').slice(5, 7));
        if (m >= 1 && m <= 12) eventsByMonth[m].push(ev);
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Calendar size={17} className="text-sky-500" /> Calendario Financiero Inteligente — FY {fiscalYear.year}
                    </h3>
                    <p className="text-xs text-slate-400">
                        Solo planificación (nóminas, seguros, marbete, renovaciones, cierres). Nunca registra transacciones reales automáticamente.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-xs">
                        <button onClick={() => setViewMode('annual')} className={`px-3 py-1 rounded-lg font-bold ${viewMode === 'annual' ? 'bg-white dark:bg-neutral-800 text-sky-500' : 'text-slate-500'}`}>Anual</button>
                        <button onClick={() => setViewMode('monthly')} className={`px-3 py-1 rounded-lg font-bold ${viewMode === 'monthly' ? 'bg-white dark:bg-neutral-800 text-sky-500' : 'text-slate-500'}`}>Mensual</button>
                    </div>
                    <button onClick={() => setShowForm(v => !v)} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold">
                        <Plus size={14} /> Nuevo Evento
                    </button>
                </div>
            </div>

            {showForm && (
                <form onSubmit={handleCreate} className="p-4 rounded-2xl bg-white dark:bg-neutral-900/80 border border-sky-500/30 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
                    <input required placeholder="Título del evento" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                    <select value={form.eventType} onChange={e => setForm({ ...form, eventType: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                        <option value="payroll">Nómina</option>
                        <option value="incentive">Incentivo</option>
                        <option value="christmas_bonus">Regalía</option>
                        <option value="subscription_renewal">Renovación Suscripción</option>
                        <option value="insurance">Seguro</option>
                        <option value="vehicle_maintenance">Mant. Vehicular</option>
                        <option value="marbete_tax">Marbete / Trámites</option>
                        <option value="budget_review">Revisión Presupuestaria</option>
                        <option value="monthly_close">Cierre Mensual</option>
                        <option value="annual_close">Cierre Anual</option>
                        <option value="obligation">Obligación</option>
                    </select>
                    <input type="date" required value={form.eventDate} onChange={e => setForm({ ...form, eventDate: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                    <input type="number" step="0.01" placeholder="Importe est." value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                    <button type="submit" className="rounded-xl bg-sky-600 text-white font-bold">Guardar Evento</button>
                </form>
            )}

            {viewMode === 'annual' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {MONTH_NAMES.map((name, idx) => {
                        const m = idx + 1;
                        const list = eventsByMonth[m] || [];
                        return (
                            <div key={name} className="p-4 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-2.5">
                                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/5 pb-2">
                                    <span className="font-serif font-bold text-sm text-slate-900 dark:text-white">{name} {fiscalYear.year}</span>
                                    <span className="text-[10px] font-mono text-slate-400">{list.length} eventos</span>
                                </div>
                                {list.length === 0 ? (
                                    <div className="text-xs text-slate-400 py-2">Sin eventos planificados.</div>
                                ) : (
                                    <div className="space-y-1.5">
                                        {list.map((ev: any) => (
                                            <div key={ev.id} className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-slate-50 dark:bg-white/5">
                                                <div className="min-w-0">
                                                    <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">{ev.title}</div>
                                                    <div className="text-[10px] font-mono text-slate-400">{ev.eventDate} · {ev.eventType}</div>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    {ev.amount > 0 && <span className="font-mono font-bold text-sky-500">{formatCurrency(ev.amount, currency)}</span>}
                                                    <button onClick={() => handleDelete(ev.id)} className="text-slate-400 hover:text-red-500"><Trash2 size={12} /></button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                        {MONTH_NAMES.map((name, idx) => (
                            <button
                                key={name}
                                onClick={() => setSelectedMonth(idx + 1)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                                    selectedMonth === idx + 1
                                        ? 'bg-sky-600 text-white'
                                        : 'bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-slate-500'
                                }`}
                            >
                                {name.slice(0, 3)}
                            </button>
                        ))}
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-2">
                        <h4 className="font-serif font-bold text-slate-900 dark:text-white">{MONTH_NAMES[selectedMonth - 1]} {fiscalYear.year}</h4>
                        {(eventsByMonth[selectedMonth] || []).map((ev: any) => (
                            <div key={ev.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/5 text-xs">
                                <div>
                                    <div className="font-bold text-slate-900 dark:text-white">{ev.title}</div>
                                    <div className="text-[11px] text-slate-400">{ev.eventDate} · {ev.notes || ev.eventType}</div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="font-mono font-bold text-sky-500">{ev.amount > 0 ? formatCurrency(ev.amount, currency) : 'Hito'}</span>
                                    <button onClick={() => handleDelete(ev.id)} className="text-slate-400 hover:text-red-500"><Trash2 size={14} /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export const HistoryAuditTab: React.FC<{
    overview: ExecutiveOverviewResponse;
    fiscalYears: FiscalYearSummary[];
    onRefresh: () => Promise<void>;
}> = ({ overview, fiscalYears, onRefresh }) => {
    const toast = useToast();
    const { fiscalYear, alerts } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';

    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [compareOtherId, setCompareOtherId] = useState<string>('');
    const [comparison, setComparison] = useState<any>(null);

    useEffect(() => {
        if (!fiscalYear?.id) return;
        strategicBudgetApi.listAuditLogs(fiscalYear.id, 100)
            .then(res => setAuditLogs(res.data || []))
            .catch(() => setAuditLogs([]));
    }, [fiscalYear?.id]);

    const handleCompare = async () => {
        if (!compareOtherId) return;
        try {
            const res = await strategicBudgetApi.compareFiscalYears(compareOtherId, fiscalYear.id);
            setComparison(res);
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleAckAlert = async (alertId: string) => {
        try {
            await strategicBudgetApi.acknowledgeAlert(alertId);
            toast.success('Alerta marcada como reconocida.');
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const otherYears = (fiscalYears || []).filter(y => y.id !== fiscalYear.id);

    return (
        <div className="space-y-6">
            {/* Inter-Annual Comparison */}
            <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <ArrowLeftRight size={15} className="text-theme-gold" /> Comparativa Interanual de Ejercicios
                    </h3>
                    <div className="flex items-center gap-2 text-xs">
                        <select
                            value={compareOtherId}
                            onChange={e => setCompareOtherId(e.target.value)}
                            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                        >
                            <option value="">Comparar FY {fiscalYear.year} contra...</option>
                            {otherYears.map(y => <option key={y.id} value={y.id}>FY {y.year} ({y.status})</option>)}
                        </select>
                        <button
                            onClick={handleCompare}
                            disabled={!compareOtherId}
                            className="px-3.5 py-1.5 rounded-xl bg-theme-gold text-slate-950 font-bold disabled:opacity-40"
                        >
                            Comparar
                        </button>
                    </div>
                </div>

                {comparison && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs font-mono">
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                            <div className="font-sans text-slate-400">Δ Ingresos Presup.</div>
                            <div className="mt-1 text-sm font-bold text-emerald-500">{formatCurrency(comparison.deltas.budgetedIncomeDelta, currency)}</div>
                            <div className="text-[10px] text-slate-400">FY {comparison.yearA.year} → FY {comparison.yearB.year}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                            <div className="font-sans text-slate-400">Δ Gastos Operativos</div>
                            <div className="mt-1 text-sm font-bold text-red-500">{formatCurrency(comparison.deltas.operatingDelta, currency)}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                            <div className="font-sans text-slate-400">Δ Aportes a Fondos</div>
                            <div className="mt-1 text-sm font-bold text-amber-500">{formatCurrency(comparison.deltas.fundContributionsDelta, currency)}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                            <div className="font-sans text-slate-400">Δ Capital Libre</div>
                            <div className="mt-1 text-sm font-bold text-theme-gold">{formatCurrency(comparison.deltas.freeCapitalDelta, currency)}</div>
                        </div>
                    </div>
                )}
            </div>

            {/* Alert Center */}
            <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-3">
                <h3 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Bell size={15} className="text-amber-500" /> Centro de Alertas Presupuestarias ({(alerts || []).length})
                </h3>
                <div className="space-y-2">
                    {(alerts || []).map((a: any) => (
                        <div key={a.id} className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-mono ${
                                        a.severity === 'critical' ? 'bg-red-500/20 text-red-500'
                                            : a.severity === 'warning' ? 'bg-amber-500/20 text-amber-500'
                                                : 'bg-sky-500/20 text-sky-500'
                                    }`}>{a.severity}</span>
                                    {a.title}
                                </div>
                                <div className="text-slate-500 dark:text-slate-400 mt-0.5">{a.message}</div>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono text-slate-400">{a.status}</span>
                                {a.status === 'active' && (
                                    <button onClick={() => handleAckAlert(a.id)} className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 font-semibold">
                                        <CheckCircle2 size={12} /> Reconocer
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Immutable Audit Log */}
            <div className="rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                    <h3 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <History size={15} className="text-sky-500" /> Registro de Auditoría Inmutable (FY {fiscalYear.year})
                    </h3>
                    <button
                        onClick={() => exportToCSV(
                            auditLogs.map(l => ({
                                fecha: l.created_at || l.createdAt,
                                usuario: l.userId,
                                accion: l.action,
                                entidad: l.entityType,
                                version: l.versionNumber ?? '',
                                motivo: l.reason || ''
                            })),
                            `auditoria-presupuesto-fy${fiscalYear.year}`
                        )}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                        <Download size={13} /> Exportar CSV
                    </button>
                </div>
                <div className="overflow-x-auto max-h-[340px]">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 uppercase font-semibold border-b border-slate-200 dark:border-white/10">
                            <tr>
                                <th className="p-3">Fecha</th>
                                <th className="p-3">Usuario</th>
                                <th className="p-3">Acción</th>
                                <th className="p-3">Entidad</th>
                                <th className="p-3">Versión</th>
                                <th className="p-3">Motivo</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5 font-mono text-[11px]">
                            {auditLogs.map((log: any) => (
                                <tr key={log.id}>
                                    <td className="p-3 text-slate-400">{String(log.created_at || log.createdAt || '').slice(0, 19).replace('T', ' ')}</td>
                                    <td className="p-3 text-slate-700 dark:text-slate-200">{log.userId}</td>
                                    <td className="p-3 font-bold text-sky-500">{log.action}</td>
                                    <td className="p-3 text-slate-500">{log.entityType}</td>
                                    <td className="p-3">{log.versionNumber ? `v${log.versionNumber}` : '—'}</td>
                                    <td className="p-3 font-sans text-slate-500">{log.reason || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
