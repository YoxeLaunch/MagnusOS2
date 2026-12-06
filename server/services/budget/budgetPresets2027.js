/**
 * ============================================================================
 * MAGNUS INTELLIGENCE 2027 — REFERENCE DRAFT BLUEPRINTS (Section 20)
 * ============================================================================
 * IMPORTANT:
 * - All blueprints are initialized as DRAFT alternatives, NEVER auto-approved.
 * - Incentives (RD$4,051.40) and family/carpooling contributions (RD$4,416.67)
 *   are H1 2026 historical references and marked non-guaranteed for 2027.
 * - Emergency reserve target (RD$100,000–120,000) is a configurable goal,
 *   NOT an assumed starting balance.
 * ============================================================================
 */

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
        notes: 'Referencia base MAGNUS Intelligence 2027 (RD$28,215.70 neto mensual = RD$338,588.40 anual).'
    },
    {
        conceptId: 'incentives-variable',
        name: 'Incentivos laborales (Ref. H1 2026)',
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
        notes: 'Promedio histórico H1 2026; NO garantizado para 2027. Ponderado al 60% en escenario esperado.'
    },
    {
        conceptId: 'family-carpooling',
        name: 'Aportes familiares / Carpooling (Ref. H1 2026)',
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
        notes: 'Referencia histórica H1 2026; NO garantizado para 2027.'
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
        notes: 'Importe pendiente de confirmación; asignar según política especial de capitalización en diciembre.'
    }
];

export const DEFAULT_FUNDS_2027 = [
    {
        name: 'Reserva de Emergencia',
        fundType: 'emergency_reserve',
        categoryCode: 'emergency_reserve',
        purpose: 'Protección financiera ante imprevistos o interrupción de ingresos (meta configurable RD$100,000–120,000).',
        plannedMonthlyContributionMinor: '0',
        targetAmountMinor: '11000000',
        priority: 1,
        rolloverPolicy: 'carry_full'
    },
    {
        name: 'Fondo de Equipos y Tecnología',
        fundType: 'sinking_fund',
        categoryCode: 'tech_equipment',
        purpose: 'Reposición y actualización de equipos tecnológicos sin desestabilizar el flujo mensual.',
        plannedMonthlyContributionMinor: '150000',
        targetAmountMinor: '3600000',
        priority: 3,
        rolloverPolicy: 'carry_full'
    },
    {
        name: 'Fondo de Mantenimiento Vehicular',
        fundType: 'sinking_fund',
        categoryCode: 'vehicle_maintenance',
        purpose: 'Mantenimiento preventivo, neumáticos, frenos y servicios periódicos del vehículo.',
        plannedMonthlyContributionMinor: '125000',
        targetAmountMinor: '3000000',
        priority: 2,
        rolloverPolicy: 'carry_full'
    },
    {
        name: 'Fondo de Salud',
        fundType: 'sinking_fund',
        categoryCode: 'health',
        purpose: 'Consultas, medicamentos, análisis y copagos médicos.',
        plannedMonthlyContributionMinor: '100000',
        targetAmountMinor: '2400000',
        priority: 2,
        rolloverPolicy: 'carry_full'
    },
    {
        name: 'Fondo de Seguro y Trámites',
        fundType: 'sinking_fund',
        categoryCode: 'insurance_admin',
        purpose: 'Póliza de seguro vehicular, marbete, impuestos y trámites anuales.',
        plannedMonthlyContributionMinor: '100000',
        targetAmountMinor: '3000000',
        priority: 2,
        rolloverPolicy: 'carry_full'
    },
    {
        name: 'Fondo de Regalos y Ocio',
        fundType: 'sinking_fund',
        categoryCode: 'gifts_leisure',
        purpose: 'Regalos, celebraciones y ocio planificado sin recurrir a deuda.',
        plannedMonthlyContributionMinor: '75000',
        targetAmountMinor: '1200000',
        priority: 5,
        rolloverPolicy: 'carry_capped'
    },
    {
        name: 'Fondo de Formación Profesional',
        fundType: 'sinking_fund',
        categoryCode: 'professional_training',
        purpose: 'Cursos, certificaciones, libros y desarrollo profesional continuo.',
        plannedMonthlyContributionMinor: '50000',
        targetAmountMinor: '1200000',
        priority: 4,
        rolloverPolicy: 'carry_full'
    }
];

export const BUDGET_DRAFTS_2027 = [
    {
        code: 'original_2027',
        name: 'Borrador Original 2027 (RD$20,500/mes)',
        budgetType: 'draft',
        notes: 'Configuración base MAGNUS Intelligence 2027: Operativo RD$14,500 + Fondos RD$5,500 + Margen RD$500 = RD$20,500/mes. Capital libre proyectado: RD$7,715.70/mes (RD$92,588.40/año).',
        expenses: [
            { name: 'Gasolina', category: 'Transporte', subcategory: 'Combustible', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '550000', budgetingMethod: 'fixed' },
            { name: 'Telefonía y suscripciones', category: 'Servicios', subcategory: 'Suscripciones', mcamBucket: 'operating', expenseNature: 'fx_commitment', isSurvivalEssential: true, priority: 2, amountMinor: '550000', budgetingMethod: 'fixed' },
            { name: 'Hogar y gastos cotidianos', category: 'Vivienda', subcategory: 'Hogar', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '350000', budgetingMethod: 'fixed' },
            { name: 'Fondo de equipos', category: 'Tecnología', subcategory: 'Equipos', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '150000', fundCode: 'tech_equipment' },
            { name: 'Mantenimiento vehicular', category: 'Transporte', subcategory: 'Mantenimiento', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 2, amountMinor: '125000', fundCode: 'vehicle_maintenance' },
            { name: 'Salud', category: 'Salud', subcategory: 'Fondo Médico', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '100000', fundCode: 'health' },
            { name: 'Seguro y trámites', category: 'Seguros', subcategory: 'Vehículo y Marbete', mcamBucket: 'fund_contribution', expenseNature: 'seasonal', isSurvivalEssential: true, priority: 2, amountMinor: '100000', fundCode: 'insurance_admin' },
            { name: 'Regalos y ocio', category: 'Entretenimiento', subcategory: 'Regalos y Ocio', mcamBucket: 'fund_contribution', expenseNature: 'discretionary', isSurvivalEssential: false, priority: 6, amountMinor: '75000', fundCode: 'gifts_leisure' },
            { name: 'Margen operativo', category: 'Otros Gastos', subcategory: 'Colchón Operativo', mcamBucket: 'operating_margin', expenseNature: 'operating', isSurvivalEssential: true, priority: 3, amountMinor: '50000', budgetingMethod: 'fixed' }
        ]
    },
    {
        code: 'conservative_corrected_2027',
        name: 'Escenario Conservador Corregido 2027 (RD$20,750/mes)',
        budgetType: 'alternative',
        notes: 'Ajusta combustible (RD$6,000) y seguro/trámites (RD$2,500), optimiza suscripciones (RD$4,000) e incorpora formación (RD$500). Total compromisos: RD$20,750/mes.',
        expenses: [
            { name: 'Gasolina', category: 'Transporte', subcategory: 'Combustible', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '600000', budgetingMethod: 'fixed' },
            { name: 'Telefonía y suscripciones', category: 'Servicios', subcategory: 'Suscripciones', mcamBucket: 'operating', expenseNature: 'fx_commitment', isSurvivalEssential: true, priority: 2, amountMinor: '400000', budgetingMethod: 'fixed' },
            { name: 'Hogar', category: 'Vivienda', subcategory: 'Hogar', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '350000', budgetingMethod: 'fixed' },
            { name: 'Equipos', category: 'Tecnología', subcategory: 'Equipos', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '100000', fundCode: 'tech_equipment' },
            { name: 'Mantenimiento vehicular', category: 'Transporte', subcategory: 'Mantenimiento', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 2, amountMinor: '125000', fundCode: 'vehicle_maintenance' },
            { name: 'Salud', category: 'Salud', subcategory: 'Fondo Médico', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '100000', fundCode: 'health' },
            { name: 'Seguro y trámites', category: 'Seguros', subcategory: 'Vehículo y Marbete', mcamBucket: 'fund_contribution', expenseNature: 'seasonal', isSurvivalEssential: true, priority: 2, amountMinor: '250000', fundCode: 'insurance_admin' },
            { name: 'Regalos y ocio', category: 'Entretenimiento', subcategory: 'Regalos y Ocio', mcamBucket: 'fund_contribution', expenseNature: 'discretionary', isSurvivalEssential: false, priority: 6, amountMinor: '50000', fundCode: 'gifts_leisure' },
            { name: 'Formación', category: 'Educación', subcategory: 'Formación Profesional', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '50000', fundCode: 'professional_training' },
            { name: 'Margen operativo', category: 'Otros Gastos', subcategory: 'Colchón Operativo', mcamBucket: 'operating_margin', expenseNature: 'operating', isSurvivalEssential: true, priority: 3, amountMinor: '50000', budgetingMethod: 'fixed' }
        ]
    },
    {
        code: 'strategic_expanded_2027',
        name: 'Escenario Estratégico Ampliado 2027 (RD$22,900/mes)',
        budgetType: 'alternative',
        notes: 'Mayor holgura en combustible (RD$6,350), suscripciones (RD$4,300), mantenimiento (RD$1,500) y formación profesional (RD$1,000). Total compromisos: RD$22,900/mes.',
        expenses: [
            { name: 'Gasolina', category: 'Transporte', subcategory: 'Combustible', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '635000', budgetingMethod: 'fixed' },
            { name: 'Telefonía y suscripciones', category: 'Servicios', subcategory: 'Suscripciones', mcamBucket: 'operating', expenseNature: 'fx_commitment', isSurvivalEssential: true, priority: 2, amountMinor: '430000', budgetingMethod: 'fixed' },
            { name: 'Hogar', category: 'Vivienda', subcategory: 'Hogar', mcamBucket: 'operating', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '350000', budgetingMethod: 'fixed' },
            { name: 'Equipos', category: 'Tecnología', subcategory: 'Equipos', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 4, amountMinor: '150000', fundCode: 'tech_equipment' },
            { name: 'Mantenimiento vehicular', category: 'Transporte', subcategory: 'Mantenimiento', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 2, amountMinor: '150000', fundCode: 'vehicle_maintenance' },
            { name: 'Salud', category: 'Salud', subcategory: 'Fondo Médico', mcamBucket: 'fund_contribution', expenseNature: 'essential', isSurvivalEssential: true, priority: 1, amountMinor: '100000', fundCode: 'health' },
            { name: 'Seguro y trámites', category: 'Seguros', subcategory: 'Vehículo y Marbete', mcamBucket: 'fund_contribution', expenseNature: 'seasonal', isSurvivalEssential: true, priority: 2, amountMinor: '250000', fundCode: 'insurance_admin' },
            { name: 'Regalos y ocio', category: 'Entretenimiento', subcategory: 'Regalos y Ocio', mcamBucket: 'fund_contribution', expenseNature: 'discretionary', isSurvivalEssential: false, priority: 6, amountMinor: '75000', fundCode: 'gifts_leisure' },
            { name: 'Formación profesional', category: 'Educación', subcategory: 'Formación Profesional', mcamBucket: 'fund_contribution', expenseNature: 'recurring', isSurvivalEssential: false, priority: 3, amountMinor: '100000', fundCode: 'professional_training' },
            { name: 'Margen operativo', category: 'Otros Gastos', subcategory: 'Colchón Operativo', mcamBucket: 'operating_margin', expenseNature: 'operating', isSurvivalEssential: true, priority: 3, amountMinor: '50000', budgetingMethod: 'fixed' }
        ]
    }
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
