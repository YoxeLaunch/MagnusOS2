import React, { useState } from 'react';
import {
    TrendingUp, Globe, Flame, Plus, Trash2, AlertTriangle, Play, Link as LinkIcon
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatCurrency } from '../../utils/calculations';
import { ExecutiveOverviewResponse, strategicBudgetApi } from '../../api/strategicBudgetApi';
import { useToast } from '../../../../shared/context/ToastContext';

interface Props {
    overview: ExecutiveOverviewResponse;
    onRefresh: () => Promise<void>;
}

export const ForecastIntelligenceTab: React.FC<Props> = ({ overview, onRefresh }) => {
    const toast = useToast();
    const { fiscalYear, forecast, marketContext, mpi, scenarios, ecosystem } = overview;
    const currency = (fiscalYear?.currency || 'DOP') as 'DOP' | 'USD' | 'EUR';

    // MPI Form
    const [mpiForm, setMpiForm] = useState({
        itemName: '',
        category: 'Transporte',
        weightPct: '25',
        basePrice: '',
        currentPrice: '',
        unit: 'galón',
        priceSource: 'MICM / Observación manual'
    });

    // Deterministic Stress Testing State
    const [stressParams, setStressParams] = useState({
        name: 'Estrés Adverso 2027',
        scenarioType: 'adverse',
        salaryChangePct: 0,
        unemploymentMonths: 2,
        inflationShockPct: 6,
        fxDepreciationPct: 8,
        fuelPriceShockPct: 12,
        extraMedicalShockDop: 15000,
        extraVehicleRepairDop: 20000
    });
    const [stressResult, setStressResult] = useState<any>(scenarios?.[0]?.resultsJson || null);

    const handleAddMpi = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await strategicBudgetApi.createMpiItem(fiscalYear.id, {
                itemName: mpiForm.itemName,
                category: mpiForm.category,
                weightPct: parseFloat(mpiForm.weightPct) || 0,
                basePrice: parseFloat(mpiForm.basePrice) || 0,
                currentPrice: mpiForm.currentPrice ? parseFloat(mpiForm.currentPrice) : null,
                unit: mpiForm.unit,
                priceSource: mpiForm.priceSource,
                volumeChangeExcluded: true
            });
            toast.success('Partida añadida a la canasta MPI.');
            setMpiForm(prev => ({ ...prev, itemName: '', basePrice: '', currentPrice: '' }));
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleDeleteMpi = async (id: string) => {
        try {
            await strategicBudgetApi.deleteMpiItem(fiscalYear.id, id);
            await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleRunStress = async (save: boolean) => {
        try {
            const res = await strategicBudgetApi.runStressTest(fiscalYear.id, {
                name: stressParams.name,
                scenarioType: stressParams.scenarioType,
                save,
                assumptions: {
                    salaryChangePct: Number(stressParams.salaryChangePct),
                    unemploymentMonths: Number(stressParams.unemploymentMonths),
                    inflationShockPct: Number(stressParams.inflationShockPct),
                    fxDepreciationPct: Number(stressParams.fxDepreciationPct),
                    fuelPriceShockPct: Number(stressParams.fuelPriceShockPct),
                    extraMedicalShockDop: Number(stressParams.extraMedicalShockDop),
                    extraVehicleRepairDop: Number(stressParams.extraVehicleRepairDop)
                }
            });
            setStressResult(res.results);
            toast.success(save ? 'Escenario determinista guardado (separado del presupuesto oficial).' : 'Simulación determinista ejecutada.');
            if (save) await onRefresh();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const src = marketContext?.sources || {};

    return (
        <div className="space-y-6">
            {/* Forecast Closing Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="text-xs font-bold uppercase text-slate-400">Forecast Ingresos Cierre</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-emerald-500">
                        {formatCurrency(forecast?.income?.forecastAnnual || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                        YTD Real: {formatCurrency(forecast?.income?.ytdActual || 0, currency)} ({forecast?.income?.closedMonthsCount || 0}m cerrados)
                    </div>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10">
                    <div className="text-xs font-bold uppercase text-slate-400">Forecast Gastos Operativos</div>
                    <div className="mt-2 text-2xl font-mono font-bold text-red-500">
                        {formatCurrency(forecast?.operatingExpense?.forecastAnnual || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                        Proyección restante: {formatCurrency(forecast?.operatingExpense?.remainingProjected || 0, currency)}
                    </div>
                </div>
                <div className={`p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border ${forecast?.isProjectedDeficit ? 'border-red-500/40' : 'border-theme-gold/40'}`}>
                    <div className="text-xs font-bold uppercase text-theme-gold">Forecast Capital Libre Cierre</div>
                    <div className={`mt-2 text-2xl font-mono font-bold ${forecast?.isProjectedDeficit ? 'text-red-500' : 'text-theme-gold'}`}>
                        {formatCurrency(forecast?.projectedClosingFreeCapital || 0, currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                        Ejecución Real Acumulada + Proyección Restante
                    </div>
                </div>
            </div>

            {/* Live Economic Intelligence Strip (BCRD / MICM / FX — Never fabricated) */}
            <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Globe size={15} className="text-sky-500" /> Inteligencia Económica Conectada (Radar de Mercados)
                    </h3>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                        <span>VAUL: <strong className="text-slate-600 dark:text-slate-300">{ecosystem?.vaul?.status || 'OFFLINE'}</strong></span>
                        <span>Garage: <strong className="text-slate-600 dark:text-slate-300">{ecosystem?.garage?.status || 'OFFLINE'}</strong></span>
                        <Link to="/finanza/proyecciones" className="inline-flex items-center gap-1 text-sky-500 font-semibold hover:underline">
                            <LinkIcon size={12} /> Laboratorio Financiero
                        </Link>
                    </div>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                        <div className="text-slate-400">USD / DOP ({src.fx?.source || 'Sin dato'})</div>
                        <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white">
                            {marketContext?.fxRates?.USD ? `RD$${marketContext.fxRates.USD}` : 'No disponible'}
                        </div>
                        <div className="text-[10px] text-slate-400">Estado: {src.fx?.status || 'UNAVAILABLE'}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                        <div className="text-slate-400">Inflación RD YoY (BCRD)</div>
                        <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white">
                            {src.inflation?.value !== null && src.inflation?.value !== undefined ? `${src.inflation.value}%` : 'Sin observación'}
                        </div>
                        <div className="text-[10px] text-slate-400">Estado: {src.inflation?.status || 'UNAVAILABLE'}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                        <div className="text-slate-400">TPM BCRD</div>
                        <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white">
                            {src.tpm?.value !== null && src.tpm?.value !== undefined ? `${src.tpm.value}%` : 'Sin observación'}
                        </div>
                        <div className="text-[10px] text-slate-400">Estado: {src.tpm?.status || 'UNAVAILABLE'}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                        <div className="text-slate-400">Gasolina Regular (MICM)</div>
                        <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white">
                            {marketContext?.fuelPrices?.gasolina_regular ? `RD$${marketContext.fuelPrices.gasolina_regular}/gal` : 'Entrada manual'}
                        </div>
                        <div className="text-[10px] text-slate-400">Nunca se inventan precios</div>
                    </div>
                </div>
            </div>

            {/* MPI Personal Inflation Index + Deterministic Stress Testing */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* MPI Basket */}
                <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <TrendingUp size={15} className="text-amber-500" /> MAGNUS Personal Inflation Index (MPI)
                            </h3>
                            <p className="text-xs text-slate-400">Complementa el IPC BCRD aislando cambios de precio vs. volumen.</p>
                        </div>
                        <div className="text-right">
                            <div className="text-xl font-mono font-bold text-amber-500">
                                {mpi?.mpi !== null && mpi?.mpi !== undefined ? `${mpi.mpi}` : '—'}
                            </div>
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                                {mpi?.status || 'INCOMPLETE'}
                            </span>
                        </div>
                    </div>

                    <form onSubmit={handleAddMpi} className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                        <input required placeholder="Artículo (ej. Gasolina)" value={mpiForm.itemName} onChange={e => setMpiForm({ ...mpiForm, itemName: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <input type="number" step="0.1" required placeholder="Peso %" value={mpiForm.weightPct} onChange={e => setMpiForm({ ...mpiForm, weightPct: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <input type="number" step="0.01" required placeholder="Precio Base" value={mpiForm.basePrice} onChange={e => setMpiForm({ ...mpiForm, basePrice: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <input type="number" step="0.01" placeholder="Precio Actual" value={mpiForm.currentPrice} onChange={e => setMpiForm({ ...mpiForm, currentPrice: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <input placeholder="Categoría" value={mpiForm.category} onChange={e => setMpiForm({ ...mpiForm, category: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white" />
                        <button type="submit" className="flex items-center justify-center gap-1 rounded-lg bg-amber-500 text-slate-950 font-bold">
                            <Plus size={13} /> Añadir
                        </button>
                    </form>

                    <div className="space-y-1.5 max-h-[200px] overflow-y-auto text-xs">
                        {(mpi?.items || []).map((item: any) => (
                            <div key={item.id} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-white/5">
                                <div>
                                    <span className="font-bold text-slate-800 dark:text-white">{item.itemName}</span>
                                    <span className="text-slate-400 ml-2">({item.weightPct}%)</span>
                                    <div className="text-[10px] font-mono text-slate-400">
                                        Base: {formatCurrency(item.basePrice, currency)} → Actual: {item.currentPrice !== null ? formatCurrency(item.currentPrice, currency) : 'Sin precio'}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-amber-500">
                                        {item.inflationPct !== null ? `${item.inflationPct > 0 ? '+' : ''}${item.inflationPct}%` : 'Est.'}
                                    </span>
                                    <button onClick={() => handleDeleteMpi(item.id)} className="text-slate-400 hover:text-red-500"><Trash2 size={13} /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Deterministic Stress Testing */}
                <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900/70 border border-slate-200 dark:border-white/10 space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <Flame size={15} className="text-red-500" /> Simulación y Stress Testing Determinista
                            </h3>
                            <p className="text-xs text-slate-400">Escenarios reproducibles aislados del presupuesto oficial y del Ledger.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                        <div>
                            <label className="text-[10px] text-slate-400">Meses Desempleo</label>
                            <input type="number" min={0} max={12} value={stressParams.unemploymentMonths} onChange={e => setStressParams({ ...stressParams, unemploymentMonths: Number(e.target.value) })} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">Shock Inflación (%)</label>
                            <input type="number" value={stressParams.inflationShockPct} onChange={e => setStressParams({ ...stressParams, inflationShockPct: Number(e.target.value) })} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">Depreciación FX (%)</label>
                            <input type="number" value={stressParams.fxDepreciationPct} onChange={e => setStressParams({ ...stressParams, fxDepreciationPct: Number(e.target.value) })} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">Shock Combustible (%)</label>
                            <input type="number" value={stressParams.fuelPriceShockPct} onChange={e => setStressParams({ ...stressParams, fuelPriceShockPct: Number(e.target.value) })} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">Emergencia Médica (RD$)</label>
                            <input type="number" value={stressParams.extraMedicalShockDop} onChange={e => setStressParams({ ...stressParams, extraMedicalShockDop: Number(e.target.value) })} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white" />
                        </div>
                        <div>
                            <label className="text-[10px] text-slate-400">Reparación Vehículo (RD$)</label>
                            <input type="number" value={stressParams.extraVehicleRepairDop} onChange={e => setStressParams({ ...stressParams, extraVehicleRepairDop: Number(e.target.value) })} className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white" />
                        </div>
                    </div>

                    <div className="flex gap-2">
                        <button onClick={() => handleRunStress(false)} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold">
                            <Play size={13} /> Simular Impacto
                        </button>
                        <button onClick={() => handleRunStress(true)} className="px-4 py-2 rounded-xl bg-theme-gold text-slate-950 text-xs font-bold">
                            Guardar Escenario
                        </button>
                    </div>

                    {stressResult && (
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 space-y-2 text-xs">
                            <div className="flex justify-between">
                                <span className="text-slate-400">Capital Libre Anual Estresado:</span>
                                <span className={`font-mono font-bold ${stressResult.stressed?.isDeficit ? 'text-red-500' : 'text-emerald-500'}`}>
                                    {formatCurrency(stressResult.stressed?.annualFreeCapital || 0, currency)}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-400">Impacto vs. Base:</span>
                                <span className="font-mono font-bold text-amber-500">{formatCurrency(stressResult.delta?.freeCapitalDelta || 0, currency)}</span>
                            </div>
                            <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-white/10">
                                <span className="text-slate-400 flex items-center gap-1"><AlertTriangle size={12} className="text-red-500" /> Punto de Ruptura (Caída ingreso máx.):</span>
                                <span className="font-mono font-bold text-slate-900 dark:text-white">
                                    {stressResult.rupturePoints?.maxIncomeDropPctBeforeDeficit ?? 0}%
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
