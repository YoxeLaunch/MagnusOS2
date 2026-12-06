import { Transaction, CurrencyState } from '../types';

/**
 * Returns total periodic deductions for a transaction (AFP + SFS + ISR + others)
 * without mutating or double-subtracting.
 */
export const getTransactionDeductionsTotal = (t: Pick<Transaction, 'deductions'>): number => {
  if (!t?.deductions) return 0;
  return (
    (Number(t.deductions.afp) || 0) +
    (Number(t.deductions.sfs) || 0) +
    (Number(t.deductions.isr) || 0) +
    (t.deductions.others?.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0) || 0)
  );
};

const convertPeriodicToDOP = (amount: number, currency?: string, currencies?: CurrencyState): number => {
  if (currencies && currency) {
    if (currency === 'USD') return amount * currencies.usd.rate;
    if (currency === 'EUR') return amount * currencies.eur.rate;
  }
  return amount;
};

const annualizeByFrequency = (amountInDOP: number, frequency?: string): number => {
  switch (frequency) {
    case 'Mensual': return amountInDOP * 12;
    case 'Trimestral': return amountInDOP * 4;
    case 'Anual': return amountInDOP;
    case 'Fijo': return amountInDOP * 12;
    case 'Variable': return amountInDOP * 12;
    default: return amountInDOP;
  }
};

const prorateForYear = (baseAnnual: number, t: Transaction, targetYear: number): number => {
  if (!t.validFrom && !t.validTo) return baseAnnual;

  let startMonth = 0; // 0 = Enero
  let endMonth = 11;  // 11 = Diciembre

  if (t.validFrom) {
    const [fromYear, fromMonth] = t.validFrom.split('-').map(Number);
    if (fromYear === targetYear) startMonth = fromMonth - 1;
    else if (fromYear > targetYear) return 0;
  }

  if (t.validTo) {
    const [toYear, toMonth] = t.validTo.split('-').map(Number);
    if (toYear === targetYear) endMonth = toMonth - 1;
    else if (toYear < targetYear) return 0;
  }

  const activeMonths = Math.max(0, endMonth - startMonth + 1);
  if (t.frequency === 'Mensual' || t.frequency === 'Fijo' || t.frequency === 'Variable') {
    return (baseAnnual / 12) * activeMonths;
  }
  return baseAnnual;
};

/**
 * @deprecated Use calculateAnnualAmountV2 instead for historical accuracy.
 * Calcula el monto anualizado NETO de una transacción, considerando su frecuencia, deducciones y moneda.
 */
export const calculateAnnualAmount = (t: Transaction, currencies?: CurrencyState): number => {
  const totalDeductions = getTransactionDeductionsTotal(t);
  const netAmount = Math.max(0, (Number(t.amount) || 0) - totalDeductions);
  return annualizeByFrequency(convertPeriodicToDOP(netAmount, t.currency, currencies), t.frequency);
};

/**
 * Calcula el monto anualizado NETO (V2), respetando fechas de validez para el ejercicio `targetYear`.
 * NUNCA resta deducciones dos veces.
 */
export const calculateAnnualAmountV2 = (
  t: Transaction,
  currencies?: CurrencyState,
  targetYear: number = new Date().getFullYear()
): number => {
  const baseAnnual = calculateAnnualAmount(t, currencies);
  return prorateForYear(baseAnnual, t, targetYear);
};

/**
 * Calcula el monto anualizado BRUTO (antes de deducciones) para `targetYear`.
 */
export const calculateGrossAnnualAmountV2 = (
  t: Transaction,
  currencies?: CurrencyState,
  targetYear: number = new Date().getFullYear()
): number => {
  const baseAnnual = annualizeByFrequency(convertPeriodicToDOP(Number(t.amount) || 0, t.currency, currencies), t.frequency);
  return prorateForYear(baseAnnual, t, targetYear);
};

/**
 * Calcula el monto anualizado de DEDUCCIONES (AFP + SFS + ISR + otras) para `targetYear`.
 * Corrige el bug crítico que producía RD$0.00 al restar deducciones de sí mismas.
 */
export const calculateDeductionsAnnualAmountV2 = (
  t: Transaction,
  currencies?: CurrencyState,
  targetYear: number = new Date().getFullYear()
): number => {
  const periodicDeductions = getTransactionDeductionsTotal(t);
  if (periodicDeductions <= 0) return 0;
  const baseAnnual = annualizeByFrequency(convertPeriodicToDOP(periodicDeductions, t.currency, currencies), t.frequency);
  return prorateForYear(baseAnnual, t, targetYear);
};

/**
 * Indica si una transacción recurrente está vigente en la fecha de referencia,
 * según sus fechas de validez (validFrom/validTo, formato YYYY-MM-DD).
 * Sin fechas de validez se considera siempre vigente.
 * @param t - La transacción a evaluar.
 * @param refDate - Fecha de referencia (default: hoy).
 */
export const isTransactionCurrentlyValid = (t: Transaction, refDate: Date = new Date()): boolean => {
  // Comparación por string local YYYY-MM-DD para evitar desfases de zona horaria
  const ref = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}-${String(refDate.getDate()).padStart(2, '0')}`;
  if (t.validFrom && t.validFrom.slice(0, 10) > ref) return false;
  if (t.validTo && t.validTo.slice(0, 10) < ref) return false;
  return true;
};

/**
 * Calcula el monto mensual VIGENTE de una transacción recurrente.
 * A diferencia de calculateAnnualAmountV2/12 (que prorratea el año y por tanto
 * reparte un salario viejo y uno nuevo como dos fracciones simultáneas),
 * aquí solo cuenta la transacción cuyo ciclo está activo hoy: si su vigencia
 * terminó (validTo pasado) o aún no inicia (validFrom futuro), retorna 0.
 * @param t - La transacción a calcular.
 * @param currencies - Tasas de cambio (opcional).
 * @param refDate - Fecha de referencia (default: hoy).
 * @returns Monto mensual en DOP, o 0 si no está vigente.
 */
export const calculateCurrentMonthlyAmount = (t: Transaction, currencies?: CurrencyState, refDate: Date = new Date()): number => {
  if (!isTransactionCurrentlyValid(t, refDate)) return 0;
  return calculateAnnualAmount(t, currencies) / 12;
};

/**
 * @deprecated Use Array.prototype.reduce with calculateAnnualAmountV2 instead.
 * Calcula el total anual de una lista de transacciones.
 * @param transactions - Lista de transacciones.
 * @param currencies - Tasas de cambio (opcional).
 * @returns Suma total anualizada.
 */
export const calculateTotalAnnual = (transactions: Transaction[], currencies?: CurrencyState) => {
  return transactions.reduce((acc, curr) => acc + calculateAnnualAmount(curr, currencies), 0);
};

/**
 * Formatea un número como moneda.
 * @param amount - Cantidad numérica.
 * @param currency - Código de moneda ('DOP', 'USD', 'EUR'). Default: 'DOP'.
 * @returns String formateado (ej: RD$ 1,500.00).
 */
export const formatCurrency = (amount: number | string, currency: 'DOP' | 'USD' | 'EUR' = 'DOP') => {
  if (typeof amount === 'string' && /^[+-]?\d+(?:\.\d{1,2})?$/.test(amount)) {
    const negative = amount.startsWith('-');
    const unsigned = amount.replace(/^[+-]/, '');
    const [integer, fraction = ''] = unsigned.split('.');
    const grouped = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 0 }).format(BigInt(integer));
    const symbols = { DOP: 'RD$', USD: 'US$', EUR: '€' } as const;
    return `${negative ? '-' : ''}${symbols[currency]}\u00a0${grouped}.${fraction.padEnd(2, '0')}`;
  }
  return new Intl.NumberFormat('es-DO', { style: 'currency', currency }).format(Number(amount));
};

/**
 * Formatea un monto especificamente en USD (Locale US).
 * @param amount - Cantidad en dólares.
 * @returns String formateado (ej: $1,500.00).
 */
export const formatUSD = (amount: number) => {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
};

/** Converts exact minor units only when every cent remains representable for charting. */
export const minorUnitsToChartNumber = (minor: string): number | null => {
  const value = BigInt(minor);
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) return null;
  return Number(value) / 100;
};

export interface PortfolioSnapshot {
  accountsBalance: number;   // Saldo líquido declarado (efectivo/corrientes/ahorro), convertido a DOP
  dailyNet: number;          // income - expense - investment, todo el historial de dailyTransactions
  dailyInvestment: number;   // Solo la porción de inversión del registro diario (sin categoría propia)
  liquidAssets: number;      // accountsBalance si existe, si no dailyNet (nunca se suman ambas: ver Wealth.tsx)
  investedAssets: number;    // valor de inversiones declaradas + aportes registrados en el diario
  materialAssets: number;
  debts: number;
  netWorth: number;
}

/**
 * Fuente única de verdad para "cuánto dinero tienes": usada por Wealth.tsx, Investments.tsx,
 * PrintReport.tsx y Projections.tsx (Cash Runway / FIRE Calculator), para que el patrimonio
 * mostrado sea el mismo número en todas las pantallas.
 */
export const getPortfolioSnapshot = (data: any, dailyTransactions: any[] = [], currencies?: CurrencyState): PortfolioSnapshot => {
  const convertToDOP = (amount: number, currency?: string) => {
    if (currency === 'USD' && currencies?.usd) return amount * currencies.usd.rate;
    if (currency === 'EUR' && currencies?.eur) return amount * currencies.eur.rate;
    return amount;
  };

  // Las cuentas pueden estar denominadas en USD/EUR y los pasivos se guardan como
  // balances positivos. No se deben sumar como liquidez: una tarjeta/préstamo reduce
  // patrimonio y una cuenta de inversión pertenece al bloque de inversiones.
  const accountTotals = (data?.accounts || []).reduce((totals: { liquid: number; invested: number; debts: number }, acc: any) => {
    const balance = convertToDOP(Number(acc.currentBalance) || 0, acc.currency);

    if (acc.type === 'credit_card' || acc.type === 'loan') {
      if (balance < 0) totals.debts += -balance;
      else totals.liquid += balance; // overpayment / credit balance
    } else if (acc.type === 'investment') {
      totals.invested += balance;
    } else {
      totals.liquid += balance;
    }

    return totals;
  }, { liquid: 0, invested: 0, debts: 0 });

  const accountsBalance = accountTotals.liquid;

  let dailyIncome = 0, dailyExpense = 0, dailyInvestment = 0;
  (dailyTransactions || []).forEach((t: any) => {
    const amt = convertToDOP(t.amount, t.currency);
    if (t.type === 'income') dailyIncome += amt;
    else if (t.type === 'investment') dailyInvestment += amt;
    else dailyExpense += amt;
  });
  const dailyNet = dailyIncome - dailyExpense - dailyInvestment;

  // Si existen cuentas registradas, su saldo es la verdad canónica (incluso si es 0 o negativo).
  // Solo recurrir a dailyNet si no existen cuentas configuradas.
  const hasDeclaredAccounts = (data?.accounts || []).length > 0;
  const liquidAssets = hasDeclaredAccounts ? accountsBalance : dailyNet;

  const investmentsValue = (data?.investments || []).reduce((sum: number, inv: any) => sum + convertToDOP(inv.currentValue ?? inv.amount ?? 0, inv.currency), 0);
  // Las cuentas de inversión son la fuente canónica del libro mayor.
  // Evitar sumar dailyInvestment cuando ya existe una cuenta de inversión o saldo declarado.
  const investedAssets = accountTotals.invested > 0 
    ? accountTotals.invested 
    : (investmentsValue > 0 ? investmentsValue : dailyInvestment);

  const materialAssets = (data?.assets || []).reduce((sum: number, a: any) => sum + (a.value || 0), 0);
  const declaredDebts = (data?.debts || []).reduce((sum: number, d: any) => sum + convertToDOP(Number(d.amount) || 0, d.currency), 0);
  const debts = accountTotals.debts + declaredDebts;

  const netWorth = liquidAssets + investedAssets + materialAssets - debts;

  return { accountsBalance, dailyNet, dailyInvestment, liquidAssets, investedAssets, materialAssets, debts, netWorth };
};
