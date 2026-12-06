/**
 * ============================================================================
 * MAGNUS INTELLIGENCE 2027 — PRELIMINARY FINANCIAL BASELINE & ECONOMIC SEEDING
 * ============================================================================
 * CRITICAL GUARANTEES:
 * - All blueprints are initialized as DRAFT alternatives, NEVER auto-approved.
 * - Incentives (RD$4,051.40) and family/carpooling contributions (RD$4,416.67)
 *   are H1 2026 historical references and marked NON-GUARANTEED for 2027.
 * - Emergency reserve target (RD$110,000) and target labor income (RD$32,000)
 *   are editable goals, NEVER fabricated cash or guaranteed income.
 * - Economic scenarios (Favorable/Base/Adverso/Severo) and reference params
 *   (Toyota Corolla 2019, 31.1 MPG, US$92.12, MPI 4.34% provisional) are
 *   editable PLANNING HYPOTHESES, NEVER observed 2027 actuals.
 * - Zero fake balances or transactions are created.
 * ============================================================================
 */

export const EVIDENCE_REFERENCE_DATE = '2026-12-06';

export const DATA_CLASSIFICATIONS = Object.freeze({
    OBSERVED: 'observado',
    HISTORICAL: 'historico',
    PROVISIONAL: 'provisional',
    ESTIMATED: 'estimado',
    PROJECTED: 'proyectado',
    PENDING_RECONCILIATION: 'pendiente_conciliacion'
});

export const TARGET_LABOR_INCOME_2027 = Object.freeze({
    id: 'obj-target-labor-income',
    title: 'Ingreso laboral objetivo 2027',
    targetAmount: 32000,
    targetAmountMinor: '3200000',
    currentNetReference: 28215.70,
    monthlyGap: 3784.30,
    currency: 'DOP',
    status: 'pending',
    evidence: {
        source: 'MAGNUS Intelligence 2027 — Objetivo de Crecimiento Salarial',
        referenceDate: EVIDENCE_REFERENCE_DATE,
        dataNature: 'meta_editable',
        certaintyLevel: 'medium',
        validationStatus: 'pendiente_confirmacion',
        classification: DATA_CLASSIFICATIONS.PROJECTED,
        editable: true
    }
});

export const ECONOMIC_HYPOTHESES_2027 = Object.freeze({
    vehicle: {
        model: 'Toyota Corolla 2019',
        referenceMpg: 31.1,
        estimatedMonthlyKm: 1000,
        estimatedMonthlyGallons: 19.98,
        source: 'MAGNUS Intelligence 2027 — Perfil Vehicular de Referencia',
        referenceDate: EVIDENCE_REFERENCE_DATE,
        dataNature: 'parametro_tecnico',
        certaintyLevel: 'high',
        validationStatus: 'referencia_editable',
        classification: DATA_CLASSIFICATIONS.ESTIMATED,
        editable: true
    },
    subscriptions: {
        digitalSubscriptionsUsd: 92.12,
        telephonyDop: 1000,
        source: 'MAGNUS Intelligence 2027 — Suscripciones y Telefonía',
        referenceDate: EVIDENCE_REFERENCE_DATE,
        dataNature: 'compromiso_recurrente_fx',
        certaintyLevel: 'high',
        validationStatus: 'referencia_editable',
        classification: DATA_CLASSIFICATIONS.ESTIMATED,
        editable: true
    },
    mpi2026Provisional: {
        valuePct: 4.34,
        label: 'Inflación personal estimada 2026 (Provisional)',
        source: 'MAGNUS Intelligence 2027 — Canasta MPI 2026 (diciembre pendiente)',
        referenceDate: EVIDENCE_REFERENCE_DATE,
        dataNature: 'indice_provisional',
        certaintyLevel: 'medium',
        validationStatus: 'pendiente_conciliacion',
        classification: DATA_CLASSIFICATIONS.PROVISIONAL,
        editable: true
    }
});

export const ECONOMIC_SCENARIOS_2027 = [
    {
        code: 'scenario_favorable_2027',
        name: 'Escenario Favorable 2027 (Hipótesis)',
        scenarioType: 'favorable',
        assumptionsJson: {
            isPlanningHypothesis: true,
            nationalInflationPct: 4.0,
            personalInflationMpiPct: 3.5,
            gasolinePriceDopPerGallon: 315,
            usdDopRate: 61.50,
            // Compatible stress-engine deltas relative to Base hypothesis
            inflationShockPct: -0.5,
            fxShockPct: -3.15,
            fuelShockPct: -4.55,
            incomeDeltaPct: 0,
            incentiveDropPct: 0,
            evidence: {
                source: 'MAGNUS Intelligence 2027 — Matriz Económica',
                referenceDate: EVIDENCE_REFERENCE_DATE,
                dataNature: 'hipotesis_economica',
                certaintyLevel: 'medium',
                validationStatus: 'hipotesis_editable',
                classification: DATA_CLASSIFICATIONS.PROJECTED,
                editable: true
            }
        },
        notes: 'Hipótesis editable Favorable 2027: Inflación 4.0%, MPI 3.5%, Gasolina RD$315/gal, USD/DOP 61.50. No sustituye observaciones reales.'
    },
    {
        code: 'scenario_base_2027',
        name: 'Escenario Base 2027 (Hipótesis)',
        scenarioType: 'base',
        assumptionsJson: {
            isPlanningHypothesis: true,
            nationalInflationPct: 4.5,
            personalInflationMpiPct: 5.2,
            gasolinePriceDopPerGallon: 330,
            usdDopRate: 63.50,
            inflationShockPct: 0,
            fxShockPct: 0,
            fuelShockPct: 0,
            incomeDeltaPct: 0,
            incentiveDropPct: 0,
            evidence: {
                source: 'MAGNUS Intelligence 2027 — Matriz Económica',
                referenceDate: EVIDENCE_REFERENCE_DATE,
                dataNature: 'hipotesis_economica',
                certaintyLevel: 'medium',
                validationStatus: 'hipotesis_editable',
                classification: DATA_CLASSIFICATIONS.PROJECTED,
                editable: true
            }
        },
        notes: 'Hipótesis editable Base 2027: Inflación 4.5%, MPI 5.2%, Gasolina RD$330/gal, USD/DOP 63.50. No constituye dato observado de 2027.'
    },
    {
        code: 'scenario_adverse_2027',
        name: 'Escenario Adverso 2027 (Hipótesis)',
        scenarioType: 'adverse',
        assumptionsJson: {
            isPlanningHypothesis: true,
            nationalInflationPct: 6.5,
            personalInflationMpiPct: 8.5,
            gasolinePriceDopPerGallon: 365,
            usdDopRate: 68.00,
            inflationShockPct: 3.3,
            fxShockPct: 7.09,
            fuelShockPct: 10.61,
            incomeDeltaPct: 0,
            incentiveDropPct: 50,
            evidence: {
                source: 'MAGNUS Intelligence 2027 — Matriz Económica',
                referenceDate: EVIDENCE_REFERENCE_DATE,
                dataNature: 'hipotesis_estres',
                certaintyLevel: 'low',
                validationStatus: 'hipotesis_editable',
                classification: DATA_CLASSIFICATIONS.PROJECTED,
                editable: true
            }
        },
        notes: 'Hipótesis editable Adverso 2027: Inflación 6.5%, MPI 8.5%, Gasolina RD$365/gal, USD/DOP 68.00.'
    },
    {
        code: 'scenario_severe_2027',
        name: 'Escenario Severo 2027 (Hipótesis)',
        scenarioType: 'severe_stress',
        assumptionsJson: {
            isPlanningHypothesis: true,
            nationalInflationPct: 8.0,
            personalInflationMpiPct: 11.0,
            gasolinePriceDopPerGallon: 385,
            usdDopRate: 72.00,
            inflationShockPct: 5.8,
            fxShockPct: 13.39,
            fuelShockPct: 16.67,
            incomeDeltaPct: 0,
            incentiveDropPct: 100,
            evidence: {
                source: 'MAGNUS Intelligence 2027 — Matriz Económica',
                referenceDate: EVIDENCE_REFERENCE_DATE,
                dataNature: 'hipotesis_estres_severo',
                certaintyLevel: 'low',
                validationStatus: 'hipotesis_editable',
                classification: DATA_CLASSIFICATIONS.PROJECTED,
                editable: true
            }
        },
        notes: 'Hipótesis editable Severo 2027: Inflación 8.0%, MPI 11.0%, Gasolina RD$385/gal, USD/DOP 72.00.'
    }
];

export const REFERENCE_INCOMES_2027 = [
    {
        conceptId: 'payroll-primary',
        name: 'Nómina neta habitual',
        category: 'Salario',
        incomeClass: 'fixed_salary',
        recurrenceType: 'recurring',
        certaintyLevel: 'guaranteed',
        includeInConservative: true,
        includeInExpected: true,
        includeInFavorable: true,
        expectedWeightPct: 100,
        currency: 'DOP',
        // Exact RD statutory deductions (AFP 2.87% = 860.66, SFS 3.04% = 911.64) => Net = RD$28,215.70 exact!
        grossAmountMinor: '2998800',
        afpMinor: '86066',
        sfsMinor: '91164',
        isrMinor: '0',
        otherDeductionsMinor: '0',
        netAmountMinor: '2821570',
        frequency: 'Mensual',
        applicableMonthsJson: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        notes: '[Histórico | Fuente: MAGNUS Intelligence 2027 | Ref: 2026-12-06 | Validado] Referencia salarial base: Bruto RD$29,988.00 − AFP RD$860.66 − SFS RD$911.64 = Neto RD$28,215.70/mes (RD$338,588.40/año).'
    },
    {
        conceptId: 'incentives-variable',
        name: 'Incentivos laborales (Ref. Histórica)',
        category: 'Bonos',
        incomeClass: 'incentive',
        recurrenceType: 'variable',
        certaintyLevel: 'medium',
        includeInConservative: false,
        includeInExpected: true,
        includeInFavorable: true,
        expectedWeightPct: 60,
        currency: 'DOP',
        grossAmountMinor: '405140',
        afpMinor: '0',
        sfsMinor: '0',
        isrMinor: '0',
        otherDeductionsMinor: '0',
        netAmountMinor: '405140',
        frequency: 'Mensual',
        applicableMonthsJson: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        notes: '[Histórico | NO garantizado | Fuente: MAGNUS Intelligence 2027 | Ref: H1 2026] Promedio histórico RD$4,051.40/mes; excluido del escenario conservador y ponderado al 60% en esperado.'
    },
    {
        conceptId: 'family-carpooling',
        name: 'Aportes familiares y carpooling (Ref. Histórica)',
        category: 'Otros Ingresos',
        incomeClass: 'carpooling',
        recurrenceType: 'variable',
        certaintyLevel: 'low',
        includeInConservative: false,
        includeInExpected: true,
        includeInFavorable: true,
        expectedWeightPct: 50,
        currency: 'DOP',
        grossAmountMinor: '441667',
        afpMinor: '0',
        sfsMinor: '0',
        isrMinor: '0',
        otherDeductionsMinor: '0',
        netAmountMinor: '441667',
        frequency: 'Mensual',
        applicableMonthsJson: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        notes: '[Histórico | NO garantizado | Fuente: MAGNUS Intelligence 2027 | Ref: H1 2026] Promedio histórico RD$4,416.67/mes; excluido del escenario conservador.'
    },
    {
        conceptId: 'regalia-pascual',
        name: 'Regalía Pascual (Pendiente de confirmación)',
        category: 'Bonos',
        incomeClass: 'christmas_bonus',
        recurrenceType: 'extraordinary',
        certaintyLevel: 'speculative',
        includeInConservative: false,
        includeInExpected: false,
        includeInFavorable: true,
        expectedWeightPct: 0,
        currency: 'DOP',
        grossAmountMinor: '0',
        afpMinor: '0',
        sfsMinor: '0',
        isrMinor: '0',
        otherDeductionsMinor: '0',
        netAmountMinor: '0',
        frequency: 'Anual',
        applicableMonthsJson: [12],
        notes: '[Pendiente de conciliación | Extraordinario | Fuente: MAGNUS Intelligence 2027] Importe pendiente de confirmación; asignar según política especial de capitalización en diciembre.'
    },
    {
        conceptId: 'bonificaciones-extraordinarias',
        name: 'Bonificaciones extraordinarias (Pendiente de confirmación)',
        category: 'Bonos',
        incomeClass: 'bonus',
        recurrenceType: 'extraordinary',
        certaintyLevel: 'speculative',
        includeInConservative: false,
        includeInExpected: false,
        includeInFavorable: true,
        expectedWeightPct: 0,
        currency: 'DOP',
        grossAmountMinor: '0',
        afpMinor: '0',
        sfsMinor: '0',
        isrMinor: '0',
        otherDeductionsMinor: '0',
        netAmountMinor: '0',
        frequency: 'Anual',
        applicableMonthsJson: [4, 12],
        notes: '[Pendiente de conciliación | Extraordinario | NO garantizado | Fuente: MAGNUS Intelligence 2027] Importe pendiente de confirmación anual.'
    }
];

export const DEFAULT_FUNDS_2027 = [
    {
        name: 'Reserva de Emergencia',
        fundType: 'emergency_reserve',
        categoryCode: 'emergency_reserve',
        purpose: 'Protección financiera ante imprevistos o interrupción de ingresos (meta provisional configurable RD$110,000).',
        plannedMonthlyContributionMinor: '0',
        targetAmountMinor: '11000000',
        priority: 1,
        rolloverPolicy: 'carry_full',
        notes: '[Provisional | Saldo inicial pendiente de conciliación 2026] Sin saldos ficticios; requiere respaldo real en cuentas líquidas.'
    },
    {
        name: 'Fondo de Equipos y Tecnología',
        fundType: 'sinking_fund',
        categoryCode: 'tech_equipment',
        purpose: 'Reposición y actualización de equipos tecnológicos sin desestabilizar el flujo mensual.',
        plannedMonthlyContributionMinor: '150000',
        targetAmountMinor: '3600000',
        priority: 3,
        rolloverPolicy: 'carry_full',
        notes: '[Proyectado | Aporte mensual por escenario: Original RD$1,500 · Conservador RD$1,000 · Estratégico RD$1,500]'
    },
    {
        name: 'Fondo de Mantenimiento Vehicular',
        fundType: 'sinking_fund',
        categoryCode: 'vehicle_maintenance',
        purpose: 'Mantenimiento preventivo, neumáticos, frenos y servicios periódicos (Toyota Corolla 2019).',
        plannedMonthlyContributionMinor: '125000',
        targetAmountMinor: '3000000',
        priority: 2,
        rolloverPolicy: 'carry_full',
        notes: '[Proyectado | Aporte mensual por escenario: Original RD$1,250 · Conservador RD$1,250 · Estratégico RD$1,500]'
    },
    {
        name: 'Fondo de Reparaciones Extraordinarias',
        fundType: 'contingency_reserve',
        categoryCode: 'extraordinary_repairs',
        purpose: 'Contingencia para reparaciones mayores de vehículo, hogar o equipos fuera del mantenimiento rutinario.',
        plannedMonthlyContributionMinor: '0',
        targetAmountMinor: '2500000',
        priority: 3,
        rolloverPolicy: 'carry_full',
        notes: '[Provisional | Pendiente de asignación mensual] Configurable desde Plan Gastos o Asignación de Capital.'
    },
    {
        name: 'Fondo de Seguro y Trámites',
        fundType: 'sinking_fund',
        categoryCode: 'insurance_admin',
        purpose: 'Póliza de seguro vehicular, marbete, impuestos y trámites anuales.',
        plannedMonthlyContributionMinor: '100000',
        targetAmountMinor: '3000000',
        priority: 2,
        rolloverPolicy: 'carry_full',
        notes: '[Proyectado | Aporte mensual por escenario: Original RD$1,000 · Conservador RD$2,500 · Estratégico RD$2,500]'
    },
    {
        name: 'Fondo de Salud',
        fundType: 'sinking_fund',
        categoryCode: 'health',
        purpose: 'Consultas, medicamentos, análisis y copagos médicos.',
        plannedMonthlyContributionMinor: '100000',
        targetAmountMinor: '2400000',
        priority: 2,
        rolloverPolicy: 'carry_full',
        notes: '[Proyectado | Aporte mensual por escenario: Original RD$1,000 · Conservador RD$1,000 · Estratégico RD$1,000]'
    },
    {
        name: 'Fondo de Formación Profesional',
        fundType: 'sinking_fund',
        categoryCode: 'professional_training',
        purpose: 'Cursos, certificaciones, libros y desarrollo profesional continuo.',
        plannedMonthlyContributionMinor: '50000',
        targetAmountMinor: '1200000',
        priority: 4,
        rolloverPolicy: 'carry_full',
        notes: '[Proyectado | Aporte mensual por escenario: Original RD$0 · Conservador RD$500 · Estratégico RD$1,000]'
    },
    {
        name: 'Fondo de Regalos y Ocio',
        fundType: 'sinking_fund',
        categoryCode: 'gifts_leisure',
        purpose: 'Regalos, celebraciones y ocio planificado sin recurrir a deuda.',
        plannedMonthlyContributionMinor: '75000',
        targetAmountMinor: '1200000',
        priority: 5,
        rolloverPolicy: 'carry_capped',
        notes: '[Proyectado | Aporte mensual por escenario: Original RD$750 · Conservador RD$500 · Estratégico RD$750]'
    },
    {
        name: 'Fondo de Ahorro Estratégico',
        fundType: 'strategic_savings',
        categoryCode: 'strategic_savings',
        purpose: 'Acumulación de liquidez para metas patrimoniales de mediano plazo (editable y pendiente de asignación).',
        plannedMonthlyContributionMinor: '0',
        targetAmountMinor: '0',
        priority: 4,
        rolloverPolicy: 'carry_full',
        notes: '[Pendiente de conciliación | Meta editable] Sin aportes reales automáticos ni saldos ficticios.'
    },
    {
        name: 'Fondo de Inversiones Futuras',
        fundType: 'investment_allocation',
        categoryCode: 'future_investments',
        purpose: 'Capital reservado para colocación futura en certificados, bonos o activos productivos (pendiente de asignación).',
        plannedMonthlyContributionMinor: '0',
        targetAmountMinor: '0',
        priority: 5,
        rolloverPolicy: 'carry_full',
        notes: '[Pendiente de conciliación | Meta editable] Sin aportes reales automáticos ni saldos ficticios.'
    }
];

export const SCENARIO_FUND_PLANS_2027 = Object.freeze({
    original_2027: {
        tech_equipment: 1500,
        vehicle_maintenance: 1250,
        extraordinary_repairs: 0,
        health: 1000,
        insurance_admin: 1000,
        gifts_leisure: 750,
        professional_training: 0,
        emergency_reserve: 0,
        strategic_savings: 0,
        future_investments: 0
    },
    conservative_corrected_2027: {
        tech_equipment: 1000,
        vehicle_maintenance: 1250,
        extraordinary_repairs: 0,
        health: 1000,
        insurance_admin: 2500,
        gifts_leisure: 500,
        professional_training: 500,
        emergency_reserve: 0,
        strategic_savings: 0,
        future_investments: 0
    },
    strategic_expanded_2027: {
        tech_equipment: 1500,
        vehicle_maintenance: 1500,
        extraordinary_repairs: 0,
        health: 1000,
        insurance_admin: 2500,
        gifts_leisure: 750,
        professional_training: 1000,
        emergency_reserve: 0,
        strategic_savings: 0,
        future_investments: 0
    }
});

const FUEL_PARAM_BASE = {
    vehicleModel: 'Toyota Corolla 2019',
    referenceMpg: 31.1,
    monthlyKm: 1000,
    classification: DATA_CLASSIFICATIONS.ESTIMATED,
    referenceDate: EVIDENCE_REFERENCE_DATE,
    validationStatus: 'hipotesis_editable'
};

const SUBS_PARAM_BASE = {
    digitalSubscriptionsUsd: 92.12,
    telephonyDop: 1000,
    classification: DATA_CLASSIFICATIONS.ESTIMATED,
    referenceDate: EVIDENCE_REFERENCE_DATE,
    validationStatus: 'hipotesis_editable'
};

export const BUDGET_DRAFTS_2027 = [
    {
        code: 'original_2027',
        name: 'Borrador Original 2027 (RD$20,500/mes)',
        budgetType: 'draft',
        notes: 'Configuración base MAGNUS Intelligence 2027: Operativo RD$14,500 + Fondos RD$5,500 + Margen RD$500 = RD$20,500/mes. Capital libre proyectado: RD$7,715.70/mes (RD$92,588.40/año). Borrador no aprobado.',
        expenses: [
            { name: 'Gasolina', category: 'Transporte', subcategory: 'Combustible', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '550000', budgetingMethod: 'fixed', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Estimado)', parametricConfigJson: FUEL_PARAM_BASE },
            { name: 'Telefonía y suscripciones', category: 'Servicios', subcategory: 'Suscripciones', mcamBucket: 'operating', expenseNature: 'fx_commitment', isSurvivalEssential: true, priority: 2, amountMinor: '550000', budgetingMethod: 'fixed', subscriptionReference: 'US$92.12 digitales + RD$1,000 telefonía', evidenceSource: 'MAGNUS Intelligence 2027 (Estimado)', parametricConfigJson: SUBS_PARAM_BASE },
            { name: 'Hogar y cotidianos', category: 'Vivienda', subcategory: 'Hogar', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '350000', budgetingMethod: 'fixed', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Equipos', category: 'Tecnología', subcategory: 'Equipos', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '150000', fundCode: 'tech_equipment', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Mantenimiento vehicular', category: 'Transporte', subcategory: 'Mantenimiento', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 2, amountMinor: '125000', fundCode: 'vehicle_maintenance', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Salud', category: 'Salud', subcategory: 'Fondo Médico', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '100000', fundCode: 'health', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Seguro y trámites', category: 'Seguros', subcategory: 'Vehículo y Marbete', mcamBucket: 'fund_contribution', expenseNature: 'seasonal', isSurvivalEssential: true, priority: 2, amountMinor: '100000', fundCode: 'insurance_admin', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Regalos y ocio', category: 'Entretenimiento', subcategory: 'Regalos y Ocio', mcamBucket: 'fund_contribution', expenseNature: 'discretionary', isSurvivalEssential: false, priority: 6, amountMinor: '75000', fundCode: 'gifts_leisure', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Formación profesional', category: 'Educación', subcategory: 'Formación Profesional', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '0', fundCode: 'professional_training', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado — RD$0 en Original)' },
            { name: 'Margen operativo', category: 'Otros Gastos', subcategory: 'Colchón Operativo', mcamBucket: 'operating_margin', expenseNature: 'operating', isSurvivalEssential: true, priority: 3, amountMinor: '50000', budgetingMethod: 'fixed', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' }
        ]
    },
    {
        code: 'conservative_corrected_2027',
        name: 'Escenario Conservador Corregido 2027 (RD$20,750/mes)',
        budgetType: 'alternative',
        notes: 'Ajusta combustible (RD$6,000) y seguro/trámites (RD$2,500), optimiza suscripciones (RD$4,000) e incorpora formación profesional (RD$500). Total compromisos: RD$20,750/mes. Borrador no aprobado.',
        expenses: [
            { name: 'Gasolina', category: 'Transporte', subcategory: 'Combustible', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '600000', budgetingMethod: 'fixed', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Estimado)', parametricConfigJson: FUEL_PARAM_BASE },
            { name: 'Telefonía y suscripciones', category: 'Servicios', subcategory: 'Suscripciones', mcamBucket: 'operating', expenseNature: 'fx_commitment', isSurvivalEssential: true, priority: 2, amountMinor: '400000', budgetingMethod: 'fixed', subscriptionReference: 'US$92.12 optimizado + RD$1,000 telefonía', evidenceSource: 'MAGNUS Intelligence 2027 (Estimado)', parametricConfigJson: SUBS_PARAM_BASE },
            { name: 'Hogar y cotidianos', category: 'Vivienda', subcategory: 'Hogar', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '350000', budgetingMethod: 'fixed', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Equipos', category: 'Tecnología', subcategory: 'Equipos', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '100000', fundCode: 'tech_equipment', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Mantenimiento vehicular', category: 'Transporte', subcategory: 'Mantenimiento', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 2, amountMinor: '125000', fundCode: 'vehicle_maintenance', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Salud', category: 'Salud', subcategory: 'Fondo Médico', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '100000', fundCode: 'health', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Seguro y trámites', category: 'Seguros', subcategory: 'Vehículo y Marbete', mcamBucket: 'fund_contribution', expenseNature: 'seasonal', isSurvivalEssential: true, priority: 2, amountMinor: '250000', fundCode: 'insurance_admin', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Regalos y ocio', category: 'Entretenimiento', subcategory: 'Regalos y Ocio', mcamBucket: 'fund_contribution', expenseNature: 'discretionary', isSurvivalEssential: false, priority: 6, amountMinor: '50000', fundCode: 'gifts_leisure', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Formación profesional', category: 'Educación', subcategory: 'Formación Profesional', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '50000', fundCode: 'professional_training', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Margen operativo', category: 'Otros Gastos', subcategory: 'Colchón Operativo', mcamBucket: 'operating_margin', expenseNature: 'operating', isSurvivalEssential: true, priority: 3, amountMinor: '50000', budgetingMethod: 'fixed', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' }
        ]
    },
    {
        code: 'strategic_expanded_2027',
        name: 'Escenario Estratégico Ampliado 2027 (RD$22,900/mes)',
        budgetType: 'alternative',
        notes: 'Mayor holgura en combustible (RD$6,350), suscripciones (RD$4,300), mantenimiento (RD$1,500) y formación profesional (RD$1,000). Total compromisos: RD$22,900/mes. Borrador no aprobado.',
        expenses: [
            { name: 'Gasolina', category: 'Transporte', subcategory: 'Combustible', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '635000', budgetingMethod: 'fixed', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Estimado)', parametricConfigJson: FUEL_PARAM_BASE },
            { name: 'Telefonía y suscripciones', category: 'Servicios', subcategory: 'Suscripciones', mcamBucket: 'operating', expenseNature: 'fx_commitment', isSurvivalEssential: true, priority: 2, amountMinor: '430000', budgetingMethod: 'fixed', subscriptionReference: 'US$92.12 + RD$1,000 telefonía', evidenceSource: 'MAGNUS Intelligence 2027 (Estimado)', parametricConfigJson: SUBS_PARAM_BASE },
            { name: 'Hogar y cotidianos', category: 'Vivienda', subcategory: 'Hogar', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '350000', budgetingMethod: 'fixed', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Equipos', category: 'Tecnología', subcategory: 'Equipos', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '150000', fundCode: 'tech_equipment', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Mantenimiento vehicular', category: 'Transporte', subcategory: 'Mantenimiento', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 2, amountMinor: '150000', fundCode: 'vehicle_maintenance', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Salud', category: 'Salud', subcategory: 'Fondo Médico', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '100000', fundCode: 'health', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Seguro y trámites', category: 'Seguros', subcategory: 'Vehículo y Marbete', mcamBucket: 'fund_contribution', expenseNature: 'seasonal', isSurvivalEssential: true, priority: 2, amountMinor: '250000', fundCode: 'insurance_admin', assetReference: 'Toyota Corolla 2019', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Regalos y ocio', category: 'Entretenimiento', subcategory: 'Regalos y Ocio', mcamBucket: 'fund_contribution', expenseNature: 'discretionary', isSurvivalEssential: false, priority: 6, amountMinor: '75000', fundCode: 'gifts_leisure', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Formación profesional', category: 'Educación', subcategory: 'Formación Profesional', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 3, amountMinor: '100000', fundCode: 'professional_training', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' },
            { name: 'Margen operativo', category: 'Otros Gastos', subcategory: 'Colchón Operativo', mcamBucket: 'operating_margin', expenseNature: 'operating', isSurvivalEssential: true, priority: 3, amountMinor: '50000', budgetingMethod: 'fixed', evidenceSource: 'MAGNUS Intelligence 2027 (Proyectado)' }
        ]
    }
];

export const PENDING_RECONCILIATION_ITEMS_2027 = [
    { key: 'december_2026_close', label: 'Conciliación definitiva de diciembre 2026 (período incompleto)', classification: DATA_CLASSIFICATIONS.PENDING_RECONCILIATION },
    { key: 'opening_balance_2027', label: 'Saldo inicial de apertura FY 2027 (provisional hasta cierre 2026)', classification: DATA_CLASSIFICATIONS.PROVISIONAL },
    { key: 'regalia_pascual_2027', label: 'Regalía pascual 2027 (importe pendiente de confirmación)', classification: DATA_CLASSIFICATIONS.PENDING_RECONCILIATION },
    { key: 'bonificaciones_2027', label: 'Bonificaciones extraordinarias 2027 (pendientes de confirmación)', classification: DATA_CLASSIFICATIONS.PENDING_RECONCILIATION },
    { key: 'mpi_2026_provisional', label: 'Inflación personal estimada 2026 (4.34% provisional)', classification: DATA_CLASSIFICATIONS.PROVISIONAL },
    { key: 'savings_investment_targets', label: 'Metas de Ahorro Estratégico e Inversiones Futuras (pendientes de asignación)', classification: DATA_CLASSIFICATIONS.PENDING_RECONCILIATION }
];

export const DEFAULT_CALENDAR_TEMPLATES = (year) => [
    ...Array.from({ length: 12 }, (_, idx) => ({
        title: `Nómina Mensual (${String(idx + 1).padStart(2, '0')}/${year})`,
        eventType: 'payroll',
        eventDate: `${year}-${String(idx + 1).padStart(2, '0')}-25`,
        amountMinor: '2821570',
        recurrence: 'monthly',
        notes: 'Evento de planificación. No genera asiento real automático en Ledger.'
    })),
    ...Array.from({ length: 12 }, (_, idx) => ({
        title: `Cierre y Conciliación Mensual (${String(idx + 1).padStart(2, '0')}/${year})`,
        eventType: 'monthly_close',
        eventDate: `${year}-${String(idx + 1).padStart(2, '0')}-${new Date(year, idx + 1, 0).getDate()}`,
        amountMinor: '0',
        recurrence: 'monthly',
        notes: 'Revisar desviaciones Budget vs. Actual y movimientos sin clasificar.'
    })),
    {
        title: `Revisión Presupuestaria Trimestral Q1 (${year})`,
        eventType: 'budget_review',
        eventDate: `${year}-03-31`,
        amountMinor: '0',
        recurrence: 'quarterly'
    },
    {
        title: `Mantenimiento Vehicular Semestral (${year})`,
        eventType: 'vehicle_maintenance',
        eventDate: `${year}-06-15`,
        amountMinor: '750000',
        recurrence: 'semiannual'
    },
    {
        title: `Renovación Seguro Vehicular (${year})`,
        eventType: 'insurance',
        eventDate: `${year}-09-15`,
        amountMinor: '1800000',
        recurrence: 'annual'
    },
    {
        title: `Impuesto de Circulación / Marbete (${year})`,
        eventType: 'marbete_tax',
        eventDate: `${year}-11-15`,
        amountMinor: '300000',
        recurrence: 'annual'
    },
    {
        title: `Regalía Pascual y Política de Capitalización (${year})`,
        eventType: 'christmas_bonus',
        eventDate: `${year}-12-15`,
        amountMinor: '0',
        recurrence: 'annual',
        notes: 'Pendiente de confirmación.'
    },
    {
        title: `Cierre Anual y Traslado de Fondos FY ${year}`,
        eventType: 'annual_close',
        eventDate: `${year}-12-31`,
        amountMinor: '0',
        recurrence: 'annual',
        notes: 'Conciliar diciembre antes de confirmar saldos de apertura del año siguiente.'
    }
];
