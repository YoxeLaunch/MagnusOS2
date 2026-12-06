# MAGNUS CAPITAL — Informe de Integridad Financiera (Phase VI)
## Certificación Comparativa BEFORE vs. AFTER sobre PostgreSQL 16

- **Rama auditada:** `feat/strategic-budget-2027` (commits `40faa6b` → `dc1f56d`)
- **Base de comparación:** `main` (`22e0bf5`) — `LedgerReadService` + `calculations.ts` legados
- **Motor validado:** PostgreSQL 16.13 aislado (`magnus_preprod_pg`, puerto loopback `127.0.0.1:5435`) con triggers reales de partida doble (`001_ledger_balance_constraint_trigger.sql`)
- **Prueba ejecutable de respaldo:** [`tests/integration/postgresStrategicBudgetCertification.test.js`](file:///home/osvaldo/auditorias/MAGNUS_STRATEGIC_BUDGET_2027/worktree-strategic-budget/tests/integration/postgresStrategicBudgetCertification.test.js) (`PG-02` & `PG-03`)

---

## 1. Metodología y Conjunto de Datos Canónico

Para certificar que el módulo **Presupuesto y Flujo (Strategic Budget Management)** preserva el 100% de la integridad contable histórica sin alterar ni duplicar asientos del Ledger, se ejecutó una comparación controlada **BEFORE (MAGNUS actual)** vs. **AFTER (MAGNUS evolución 2027)** sobre exactamente las mismas cuentas y asientos de doble partida en PostgreSQL 16:

- **Cuentas iniciales (`accounts`):**
  - `Banco Popular Corriente` (`checking`): `RD$120,000.00`
  - `Cuenta Ahorro Reserva` (`savings`): `RD$45,000.00`
  - `Certificado Financiero BHD` (`investment`): `RD$80,000.00`
  - `Tarjeta Visa` (`credit_card`, pasivo): `-RD$15,000.00`
- **Asientos reales de enero 2027 (`ledger_transactions` + `transaction_lines`, validados por trigger de balance cero):**
  1. `2027-01-25` — Ingreso Nómina (`income`): `+RD$28,215.70` → Corriente
  2. `2027-01-10` — Estación Texaco (`expense`, Transporte): `-RD$5,500.00` → Corriente
  3. `2027-01-12` — Supermercado Nacional (`expense`, Vivienda): `-RD$3,500.00` → Corriente
  4. `2027-01-26` — Traspaso Reserva (`transfer`): `-RD$6,000.00` Corriente / `+RD$6,000.00` Ahorro
  5. `2027-01-27` — Aporte Certificado (`investment`): `-RD$2,000.00` → Corriente
- **Referencia salarial configurada (vigencia 12 meses):**
  - Salario Bruto mensual: `RD$29,988.00` (`RD$359,856.00/año`)
  - Deducciones legales: AFP `RD$860.66/mes` (`RD$10,327.92/año`) + SFS `RD$911.64/mes` (`RD$10,939.68/año`) = `RD$1,772.30/mes` (`RD$21,267.60/año`)
  - Salario Neto exacto: `RD$28,215.70/mes` (`RD$338,588.40/año`)

> **Principio inviolable verificado:** Ningún asiento en `ledger_transactions`, `transaction_lines`, `accounts` ni `savings_goals` fue modificado, reescrito o eliminado para forzar conciliaciones. Todas las asignaciones presupuestarias residen en `budget_transaction_links` y `fund_movements` como capas de lectura y gobernanza no destructivas.

---

## 2. Tabla Comparativa BEFORE vs. AFTER

| Indicador Financiero | BEFORE (`main`) | AFTER (`feat/strategic-budget-2027`) | Diferencia | Fórmula y Fuente | Clasificación |
| :--- | ---: | ---: | ---: | :--- | :--- |
| **Total ingresos reales (Ledger)** | `RD$28,215.70` | `RD$28,215.70` | `RD$0.00` | Suma de líneas `type='income'` en `ledger_transactions` + `transaction_lines` (`LedgerReadService.getCashFlow` vs `StrategicBudgetService.getExecutiveOverview`) | **Paridad exacta (0% desviación)** |
| **Total gastos reales operativos (Ledger)** | `RD$9,000.00` | `RD$9,000.00` | `RD$0.00` | Suma de líneas `type='expense'` (`5,500 + 3,500`), excluyendo transferencias e inversiones | **Paridad exacta (0% desviación)** |
| **Transferencias internas** | Excluidas silenciosamente (`N/A` en tarjeta CashFlow) | `RD$6,000.00` (visibles y excluidas de ingreso/gasto) | `+RD$6,000.00` (visibilidad) | Suma de `type='transfer'` en `ledger_transactions`; impacto neto en ingreso y gasto económico = `RD$0.00` | **Diferencia de presentación** |
| **Ahorro económico real** | `RD$17,215.70` (`netCashFlow` restaba inversión de `2,000`) | `RD$19,215.70` (`Ingresos Reales - Gastos Operativos Reales`) | `+RD$2,000.00` | `28,215.70 - 9,000.00 = 19,215.70`. Las inversiones (`2,000`) son reasignación patrimonial, no gasto consumido | **Cambio metodológico justificado** |
| **Inversiones (salida externa)** | `RD$2,000.00` (`totalInvested`) | `RD$2,000.00` (preservado en `Flujo Real (Ledger)` y patrimonio) | `RD$0.00` | `LedgerReadService.getCashFlow().totalInvested` intacto; separado del gasto operativo MCAM | **Paridad exacta (0% desviación)** |
| **Saldos bancarios líquidos** | `RD$182,215.70` (`131,215.70 + 51,000.00`) | `RD$182,215.70` (`liquidityResilience.totalLiquid`) | `RD$0.00` | Suma `current_balance_minor` de `accounts` donde `type IN ('checking','savings','cash')` | **Paridad exacta (0% desviación)** |
| **Activos de inversión** | `RD$80,000.00` | `RD$80,000.00` | `RD$0.00` | `accounts.current_balance_minor` donde `type='investment'` (`LedgerReadService.getNetWorth`) | **Paridad exacta (0% desviación)** |
| **Pasivos totales** | `RD$15,000.00` | `RD$15,000.00` | `RD$0.00` | Valor absoluto de `accounts` con `type IN ('credit_card','loan')` (`LedgerReadService.getNetWorth`) | **Paridad exacta (0% desviación)** |
| **Patrimonio neto (`Net Worth`)** | `RD$247,215.70` | `RD$247,215.70` | `RD$0.00` | `Activos (262,215.70) - Pasivos (15,000.00)` leído sin alteración de `LedgerReadService.getNetWorth` | **Paridad exacta (0% desviación)** |
| **Deducciones salariales anuales (tarjeta UI)** | `RD$0.00` *(BUG)* | `RD$21,267.60` (`AFP 10,327.92 + SFS 10,939.68`) | `+RD$21,267.60` | `calculateDeductionsAnnualAmountV2` + `budgetMathService.projectIncomeItemAnnual` en centavos `BigInt` | **Corrección de error confirmado** |
| **Ingreso salarial neto anual proyectado** | `RD$317,320.80` *(BUG doble resta)* | `RD$338,588.40` (`28,215.70 × 12`) | `+RD$21,267.60` | `Bruto (359,856.00) - Deducciones (21,267.60) = 338,588.40`; corrige doble sustracción en `CashFlow.tsx` / `calculations.ts` | **Corrección de error confirmado** |
| **Burn Rate mensual base** | `RD$9,000.00` (solo gasto del ciclo actual sin separar provisiones) | `RD$14,500.00` (operativo presupuestado MCAM) / `RD$15,750.00` (Modo Supervivencia) | Metodológico | Operativo MCAM excluye aportes a fondos de provisión (`5,500/mes`) y margen (`500/mes`) para medir consumo estructural real | **Cambio metodológico justificado** |
| **Cobertura operativa y Runway** | Basado en burn del mes aislado (`PrintReport.tsx`) | `12.57 meses` / `377 días` (`182,215.70 / 14,500.00`) | Metodológico | `totalLiquid / monthlyOperatingExpenses` (o `/ survivalExpense` en Modo Supervivencia), con escalones 1/3/6/9/12 meses | **Cambio metodológico justificado** |
| **Fondos de provisión (Sinking Funds)** | No existía entidad dedicada (mezclado con gasto o `savings_goals`) | `financial_funds` + `fund_movements` con auditoría de respaldo (`backedFunds` vs `unbackedGap`) | Nuevo módulo | `opening_balance + Σ(entradas) - Σ(salidas)`, auditado contra `eligibleLiquidCash` sin duplicar saldos bancarios | **Cambio metodológico justificado** |
| **Reserva de emergencia** | Meta aislada en `savings_goals` | `emergency_reserve_target_minor` por ejercicio + fondos `emergency_reserve` + brecha explícita | Integración no destructiva | `reserveGap = max(0, target - emergencyReserve)` sin sobrescribir `savings_goals` | **Cambio metodológico justificado** |

---

## 3. Análisis Detallado de Cada Categoría de Diferencia

### 3.1 Correcciones de Errores Confirmados (2)
1. **Tarjeta de deducciones en `RD$0.00` (`CashFlow.tsx` + `calculations.ts`):**
   - *Causa raíz:* En `main`, `CashFlow.tsx` calculaba las deducciones llamando a `calculateAnnualAmount({ ...curr, amount: deductionAmount })`. Como `calculateAnnualAmount` restaba internamente `curr.deductions` de `curr.amount`, evaluaba `deductionAmount - deductionAmount = 0`.
   - *Solución certificada:* Introducción de `calculateGrossAnnualAmountV2` y `calculateDeductionsAnnualAmountV2` en `src/apps/finanza/utils/calculations.ts`, más aritmética exacta en centavos `BigInt` en `budgetMathService.js`. Validado en Jest (`CashFlow.test.tsx`) y PostgreSQL 16 (`PG-02`): `RD$21,267.60/año` exactos.
2. **Doble sustracción del salario neto anual:**
   - *Causa raíz:* `CashFlow.tsx` pasaba `{ ...curr, amount: netAmount }` a `calculateAnnualAmount`, que volvía a restar `curr.deductions`, subestimando el salario neto anual en `RD$21,267.60` (`RD$317,320.80` en lugar de `RD$338,588.40`).
   - *Solución certificada:* `calculateAnnualAmountV2` resta deducciones una sola vez sobre el salario bruto respetando fechas de vigencia `validFrom`/`validTo` sin solapamiento de versiones salariales.

### 3.2 Cambios Metodológicos Justificados (5)
1. **Ahorro económico real vs. flujo neto de caja:** Separación explícita entre gasto operativo consumido (`RD$9,000.00`) y colocación en inversión (`RD$2,000.00`). Las inversiones conservan patrimonio y no deben inflar el Burn Rate ni castigar la tasa de ahorro.
2. **Separación MCAM de 4 bloques:** Gastos Operativos (`RD$14,500/mes`), Aportes a Fondos de Provisión (`RD$5,500/mes`), Margen Operativo (`RD$500/mes`) y Capital Libre Proyectado (`RD$7,715.70/mes`), garantizando que `14,500 + 5,500 + 500 + 7,715.70 = RD$28,215.70` al centavo exacto.
3. **Burn Rate estructural y Runway multi-nivel (1/3/6/9/12 meses + Modo Supervivencia):** Mide la supervivencia real sobre liquidez elegible (`accounts` líquidas menos compromisos de fondos) frente al costo operativo mensual.
4. **Fondos de provisión con respaldo auditable (`backedFunds` / `unbackedGap`):** Los fondos nunca inventan dinero ni alteran saldos bancarios; cuando la suma de fondos asignados excede la liquidez real en bancos (probado en `PG-03` con `+RD$500,000` sobre `RD$182,215.70` líquidos), el motor emite alerta explícita `hasUnbackedFunds = true` y calcula el déficit exacto `unbackedGap`.
5. **Versionado salarial no solapado:** `validateIncomeVersionOverlaps()` bloquea automáticamente períodos incompatibles para un mismo `concept_id`, evitando duplicar salarios antiguos y nuevos.

### 3.3 Diferencias de Presentación (1)
- **Visibilidad de transferencias internas (`RD$6,000.00`):** Ahora se muestran explícitamente en la tarjeta de Control de Ejecución con la etiqueta *"Neutras para gasto e ingreso económico"*, eliminando la confusión del usuario al ver movimientos entre cuentas propias.

### 3.4 Regresiones Detectadas (0)
- **Ninguna.** Todos los indicadores canónicos de `LedgerReadService` (`totalIncome`, `totalExpense`, `totalInvested`, `assets`, `liabilities`, `netWorth`) mantuvieron paridad exacta al centavo (`0.00` de diferencia) antes y después de aplicar la migración `018` y operar todo el ciclo de FY 2027.

### 3.5 Problemas Pendientes de Investigación (0 críticos / 1 observación menor preexistente)
- **Observación preexistente fuera de alcance:** El archivo de pruebas unitarias heredado `src/apps/finanza/utils/__tests__/dataQuality.test.ts` (no incluido en el script `npm run test:ui` de `main`) contiene 2 aserciones previas sobre umbrales z-score en `detectOutliersZ` que ya fallaban antes de esta rama. No guarda relación con Presupuesto y Flujo y se documenta por transparencia.

---

## 4. Certificación de Precisión Monetaria y Escenarios de Fondos

- **Aritmética exacta:** Todas las columnas monetarias en las 16 tablas nuevas utilizan `BIGINT` en centavos (minor units) y aritmética `BigInt` en el servidor (`budgetMathService.js`), eliminando derivas de punto flotante IEEE-754.
- **Pruebas de bordes en fondos (`PG-03` y `PG-04` sobre PostgreSQL 16):**
  - Aportes presupuestados no ejecutados → saldo del fondo permanece `RD$0.00` hasta registrar movimiento real (no se fabrican saldos virtuales).
  - Transferencia entre fondos (`RD$1,500` Tecnología → Salud) → suma total de fondos constante (`RD$5,000`), transferencia al mismo fondo bloqueada (`400 Bad Request`).
  - Retiro superior al saldo (`RD$4,000 > RD$3,500`) → bloqueado con `409 Conflict`.
  - Retiro parcial (`RD$1,500` → `RD$2,000`) y retiro total (`RD$2,000` → `RD$0.00` exacto) → validados.
  - Concurrencia real (3 retiros paralelos de `RD$600` contra fondo de `RD$1,000`) → bloqueo `SELECT ... FOR UPDATE` en PostgreSQL 16 permitió exactamente **1 éxito (`201`)** y rechazó **2 (`409 Conflict`)**, impidiendo sobregiro por carrera.
  - Rollover anual FY 2027 → FY 2028 (`RD$501,500`) → saldo trasladado una sola vez (`openingBalanceMinor = '0'` + movimiento `rollover_in = 50150000`), cero duplicación.
  - Escenarios alternativos (`Borrador Original`, `Conservador Corregido`, `Estratégico Ampliado`) → aislados por `budget_id` e `is_official`; nunca se suman simultáneamente.
  - Saldos iniciales de 2027 → soportan bandera `opening_balance_provisional = TRUE` hasta completar la conciliación de diciembre 2026.

**Conclusión de Integridad Financiera:** **CERTIFICADA (0 regresiones contables, 2 errores legados corregidos, 100% paridad con Ledger PostgreSQL 16).**
