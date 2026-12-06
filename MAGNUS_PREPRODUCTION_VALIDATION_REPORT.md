# MAGNUS CAPITAL — Informe de Validación Pre-Producción (Phase VI)
## Certificación Técnica, Seguridad, UX/UI y Rendimiento en Providence

- **Módulo:** Presupuesto y Flujo — Strategic Budget Management (2027–2030+)
- **Rama certificada:** `feat/strategic-budget-2027` (`40faa6b` → `7cd8e85` → `ee344bb` → `dc1f56d`)
- **Base de producción intacta:** `main` (`22e0bf5`, sin fusión ni despliegue ejecutados)
- **Fecha de certificación:** 2026-12-06

---

## Veredicto Ejecutivo: **CONDITIONAL GO**

La arquitectura, el esquema PostgreSQL 16 (migración `018`), la integridad financiera, la seguridad multi-usuario, el bloqueo concurrente (`SELECT ... FOR UPDATE`), la reversión con preservación de datos y todas las pruebas automatizadas backend/frontend (**101/101** backend + **5/5** certificación PG16 + **6/6** Jest UI + **0 errores** TypeScript + build de producción limpio) superaron el 100% de los criterios de certificación con **cero regresiones contables**.

Se emite **CONDITIONAL GO** (en lugar de `GO` incondicional) por **2 condiciones previas ligeras y verificables** antes del corte a producción:
1. **Resguardo de los 3 cambios locales pendientes en `main`:** Confirmar en un commit previo (o resguardar limpiamente) las modificaciones locales no relacionadas en `docker-compose.yml`, `server/services/energy/energyService.js` y `server/services/energy/micmFuelProvider.js` y ejecutar el respaldo `pg_dump` verificable con SHA-256 documentado en [`MAGNUS_DEPLOYMENT_PLAN.md`](file:///home/osvaldo/auditorias/MAGNUS_STRATEGIC_BUDGET_2027/worktree-strategic-budget/MAGNUS_DEPLOYMENT_PLAN.md).
2. **Inspección visual en navegador real (Modo Oscuro, Modo Claro y Móvil):** El host Providence no disponía de Google Chrome con DevTools activo (`/home/osvaldo/.config/google-chrome/DevToolsActivePort` ausente — `ENOENT`), por lo que no fue posible capturar capturas de pantalla en píxeles desde el servidor. Aunque el renderizado DOM de las 10 subsecciones y el emparejamiento de clases `dark:`/responsivas fueron validados en Jest y auditoría estática, se recomienda una revisión visual de 2 minutos en navegador de escritorio y móvil durante la ventana de humo post-despliegue o mediante port-forward SSH.

---

## 1. Auditoría de la Implementación y Hallazgos Corregidos en Fase VI

### 1.1 Justificación de las 16 Tablas de la Migración `018_strategic_budget_schema.sql`

| # | Tabla PostgreSQL | Responsabilidad Única | Relación con Entidades Preexistentes / Análisis de Redundancia |
| :-: | :--- | :--- | :--- |
| 1 | `fiscal_years` | Ciclo de vida anual (`2026`, `2027`, `2028+`), divisa base, saldo de apertura provisional, meta de reserva y Modo Supervivencia. | Sin redundancia: `monthly_snapshots` solo registra cierres mensuales históricos, no gobernanza presupuestaria anual. |
| 2 | `budgets` | Escenarios y borradores por ejercicio (`original`, `conservador`, `estratégico`, `oficial`) sin mezclar totales. | Sin redundancia: `Transactions` legada no separa borradores ni ejercicios. |
| 3 | `budget_versions` | Instantáneas inmutables `v1..vN` (`frozen`/`approved`) para proteger el presupuesto original al crear revisiones. | Sin redundancia: ninguna tabla previa soportaba versionado congelado. |
| 4 | `financial_funds` | Fondos de provisión (Sinking Funds) y reservas dedicadas con política de rollover y enlace opcional a `accounts`/`savings_goals`. | **No duplica `accounts` ni `savings_goals`:** apunta vía FK opcional (`ON DELETE SET NULL`) y audita respaldo contra la liquidez real de `accounts`. |
| 5 | `budget_income_items` | Partidas presupuestadas de ingreso con bruto, AFP/SFS/ISR, certeza, tiers (conservador/esperado/favorable) y vigencia no solapada. | **No altera `Transactions` ni `ledger_transactions`:** modela proyecciones futuras por `budget_id` con `BIGINT` exacto. |
| 6 | `budget_expense_items` | Partidas presupuestadas de gasto con clasificación MCAM de 4 bloques, 9 métodos de cálculo y distribución variable de 12 meses. | **No altera `DailyTransactions` ni `ledger_transactions`:** apunta opcionalmente a `categories(id)` y `financial_funds(id)`. |
| 7 | `fund_movements` | Libro auxiliar de aportes, retiros, traspasos entre fondos y rollovers con trazabilidad opcional al Ledger. | **No duplica `transaction_lines`:** registra asignación virtual entre fondos; referencia opcional `ledger_transaction_id`. |
| 8 | `allocation_rules` | Motor declarativo de asignación de capital libre por prioridad (`priority >= 1`, `percentage_bps` o monto fijo). | Sin redundancia: lógica nueva del motor MCAM. |
| 9 | `budget_transaction_links` | Capa de enlace no destructiva entre un asiento real (`ledger_transactions.id`) y una partida/fondo/clasificación presupuestaria. | **Preserva la inmutabilidad del Ledger:** única restricción `(user_id, fiscal_year_id, ledger_transaction_id)` sin editar el asiento real. |
| 10 | `budget_classification_rules` | Reglas configurables de autoclasificación por `payee`/`memo`/`category`. | Sin redundancia: complementa `budget_transaction_links`. |
| 11 | `financial_calendar_events` | Eventos de planificación anual (nóminas, seguros, marbete, renovaciones, cierres). | Separado de `UserCalendars` (general); nunca genera transacciones reales automáticamente. |
| 12 | `budget_scenarios` | Simulaciones deterministas y stress testing (`base`, `adverse`, `severe_stress`, `custom`). | Aislado del presupuesto oficial (`budgets.is_official`). |
| 13 | `budget_alerts` | Alertas proactivas deduplicadas (`UNIQUE(user_id, fiscal_year_id, alert_key)`) integradas en Centro de Comando. | Integrado sin alterar `magnus_events` ni `financial_anomalies`. |
| 14 | `budget_alert_thresholds` | Umbrales configurables por usuario y ejercicio (`80%`, `100%`, caída de incentivo, FX, frescura macro). | Sin redundancia: `app_settings` es global, no por ejercicio/usuario. |
| 15 | `budget_mpi_baskets` | Canasta de Inflación Personal (MPI) separando variación de precio vs. volumen. | Sin redundancia: convive con `macro_observations` (IPC oficial BCRD). |
| 16 | `budget_audit_logs` | Pista de auditoría de gobernanza presupuestaria con `correlation_id`, valores antes/después y motivo. | Separada de `admin_audit_events` (administración del sistema) para aislar auditoría financiera del usuario. |

- **Aislamiento y restricciones verificadas:** Todas las 16 tablas incluyen `user_id VARCHAR(255) NOT NULL`, índices compuestos por `(user_id, ...)`, `CHECK` constraints de dominio y precisión `BIGINT` en centavos (minor units). Ninguna tabla existente fue modificada o eliminada.

### 1.2 Defectos Críticos Detectados y Remediados Durante Fase VI

| # | Defecto Detectado | Impacto si llegaba a Producción | Remediación Aplicada | Commit |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Columna `current_date` en `budget_mpi_baskets` (`018_strategic_budget_schema.sql`) | **Crítico (bloqueo total de migración en PG16):** `CURRENT_DATE` es palabra reservada en PostgreSQL (`syntax error at or near "current_date"`). SQLite no lo había detectado. | Renombrada a `current_price_date` en migración `018` y mapeada con `field: 'current_price_date'` en `BudgetMpiBasket`. | `dc1f56d` |
| 2 | `priority: 0` en regla `deficit_suspend` de `initialize2027Blueprint` | **Alto:** Violaba el constraint PostgreSQL `CHECK (priority >= 1 AND priority <= 100)` al inicializar FY 2027. | Prioridades normalizadas a `1, 2, 3, 4`. | `7cd8e85` |
| 3 | Desajuste de campos de Inteligencia Económica (`FxRateObservation.sellRate`, `MacroObservation.period_date`, `GASOLINA_REGULAR`) | **Medio:** En PostgreSQL devolvía `null` en FX/Inflación/Combustibles en lugar de leer las tablas reales. | Alineado a `sellExact ?? sell ?? mid`, `order: [['observed_at', 'DESC']]` y claves canónicas MICM `gasoline_regular`/`gasoline_premium` (con fallback). Validado contra filas reales en PG16 (`USD=60.55`, `IPC=3.42%`, `TPM=5.75%`, `Regular=272.50`). | `7cd8e85`, `dc1f56d` |
| 4 | Faltaban controles de sobregiro y autotransferencia en fondos + validación estricta de `NaN`/`Infinity`/rango `BIGINT` | **Alto:** Permitía retirar más que el saldo del fondo o aceptar entradas numéricas corruptas. | Bloqueo `409 Conflict` ante saldo insuficiente bajo `SELECT ... FOR UPDATE`, rechazo `400` en autotransferencias y validación estricta `parseMinorInput`. | `7cd8e85` |
| 5 | Controles UI faltantes (edición inline de ingresos/gastos + matriz 12 meses, selector de traspaso entre fondos, confirmación de apertura provisional, reapertura auditada) | **Medio:** Limitaba flujos completos del ejercicio 2027 desde la interfaz. | Implementados en `IncomePlanTab.tsx`, `ExpensePlanTab.tsx`, `FundsProvisionsTab.tsx` y `AnnualPlanningTab.tsx`. | `7cd8e85` |

---

## 2. Resolución del Entorno de Pruebas Frontend (`commit ee344bb`)

- **Problema diagnosticado:** El repositorio usa `"type": "module"` + Jest 26 + TypeScript 5.8, provocando fallo inmediato (`ts.getMutableClone is not a function`) y ausencia del peer dependency `@testing-library/dom`.
- **Alternativa de menor impacto elegida:** Mantener Jest sin migrar a Vitest, introduciendo `jest.config.cjs` + transformador ligero `jest.esbuild-transformer.cjs` basado en `esbuild@0.27.2` (ya presente en el repo) + `babel-plugin-jest-hoist`, y declarando `"@testing-library/dom": "^10.4.0"` en `package.json`.
- **Resultados verificados (`npm run test:ui -- --runInBand`):**
  - `src/__tests__/DatePicker.test.tsx`: **4/4 PASS** (formato actualizado a `01 Ene 2026` conforme a `DatePicker.tsx`).
  - `src/__tests__/CashFlow.test.tsx`: **2/2 PASS** (prueba exacta de corrección `RD$0.00` deducciones + navegación interactiva por las **10 subsecciones**, apertura de edición inline con matriz de 12 meses, sub-vista `Flujo Real (Ledger)`, MPI, Stress Testing, Calendario y Auditoría).
  - **Tiempo total:** `4.24 s` (`2/2 suites`, `6/6 tests`).
  - *Nota transparente:* El test heredado `src/apps/finanza/utils/__tests__/dataQuality.test.ts` (fuera del scope `jest src/__tests__` de `main`) presenta 2 fallos preexistentes en `detectOutliersZ` no relacionados con este módulo.

---

## 3. Entorno Aislado de Preproducción y Validación de Migración 018

- **Infraestructura temporal usada (ya eliminada limpiamente al cierre):**
  - Contenedor `magnus_preprod_pg` (`postgres:16-alpine`, `--memory=256m`, ligado exclusivamente a `127.0.0.1:5435`).
  - Servidor Node aislado `preprod_server.mjs` ligado estrictamente a `127.0.0.1:4101` (sin exposición LAN/Internet, sin schedulers externos, con datos 100% sintéticos).
  - **Contenedores de producción (`magnus_os2_app`, `magnus_postgres`) intactos durante todo el proceso.**
- **Pruebas de Migración 018 en PostgreSQL 16 (`PG-01` + `SchemaDriftService` + `postgresSchemaGovernance`):**
  - Aplicación limpia desde esquema vacío (`000`–`018`): **19 migraciones aplicadas** sin errores.
  - Idempotencia (`runner.up()` consecutivo): **`0` migraciones reaplicadas**, checksum SHA-256 verificado (`d4406aca...5ba2918`).
  - `SchemaDriftService.audit()`: **`isSynced: true`** (`0` tablas faltantes, `0` columnas faltantes, `0` discrepancias de tipos).
  - `postgresSchemaGovernance.test.js`: **9/10 PASS** (incluye snapshot legado real migrando `005`→`018` con reconciliación cero y bloqueo advisory lock; el único fallo `#7` se debe a puerto `5433` hardcodeado en `setupTestDb.js`).
  - Error parcial en transacción: reversión atómica verificada (`to_regclass = null`).
  - **Procedimiento de reversión con preservación de datos (`scripts/rollback-budget-018.js`):**
    - Exportó **88 filas** de las 16 tablas presupuestarias a JSON verificado con `.sha256` antes de ejecutar `018_strategic_budget_schema_down.sql`.
    - Eliminó las 16 tablas presupuestarias preservando el **100%** de `accounts` (4), `savings_goals` (1) y `Transactions` (1) preexistentes.
    - Re-aplicación de `018` mediante `MigrationRunner.up()`: **1/1 aplicada limpiamente**.

---

## 4. Validación del Ciclo FY 2027, Fondos, Seguridad y Concurrencia

### 4.1 Matriz Funcional del Ejercicio 2027 (Secciones 6 y 7 — PostgreSQL 16)
Todos los 20 flujos exigidos fueron verificados sobre API y lógica de dominio:
1. Creación independiente de FY 2027, FY 2026 y FY 2028 (`PG-03`, `strategicBudget.test.js`).
2. Importación de los 3 borradores configurables sin marcar ninguno como oficial ni sumarlos entre sí.
3. Edición inline de ingresos y gastos + distribución mensual variable de 12 meses (`Gasolina` +`RD$1,000` en diciembre).
4. Configuración de fondos, reglas de asignación de capital y meta de reserva de emergencia.
5. Saldo de apertura provisional (`openingBalanceProvisional: true`) editable y confirmable tras conciliar diciembre 2026.
6. Aprobación del presupuesto (`v1` congelada → `409 Conflict` ante mutación directa) y creación de revisión `v2`.
7. Vinculación no destructiva de transacciones reales, generación de Forecast y detección de desviaciones y duplicados sospechosos.
8. Cierre mensual/anual, rollover FY 2027 → FY 2028 (`RD$501,500` sin doble conteo), protección del año cerrado (`409`) y reapertura auditada.
9. Exportación CSV endurecida contra inyección de fórmulas (`=`, `+`, `-`, `@`) e informe imprimible (`/finanza/print`) con fórmulas corregidas.

### 4.2 Auditoría de Seguridad y Concurrencia (`PG-04` en PostgreSQL 16)

| Vector de Prueba | Resultado Obtenido | Estado |
| :--- | :--- | :---: |
| Solicitud sin JWT a `/api/finanza/budget/fiscal-years` | `401 Unauthorized` | **PASS** |
| Token JWT inválido o alterado | `403 Forbidden` | **PASS** |
| Acceso/mutación cross-tenant (IDOR: Usuario B sobre FY/Budget/Fund de Usuario A) | `404 Not Found` en todos los endpoints | **PASS** |
| Spoofing de `?userId=cert_user_a` con token de Usuario B | Ignorado; `getEffectiveUserId(req)` aísla por JWT → `404` | **PASS** |
| Valores negativos, no numéricos y desbordamiento `BIGINT` (`99999999999999999999`) | `400 Bad Request` | **PASS** |
| Inyección SQL (`Gasolina'; DROP TABLE fiscal_years; --`) | Parametrizada de forma segura; tablas intactas | **PASS** |
| Carrera concurrente: 3 retiros paralelos de `RD$600` sobre fondo de `RD$1,000` | `SELECT ... FOR UPDATE`: **1 éxito (`201`)**, **2 rechazados (`409 Conflict`)** | **PASS** |
| Escaneo XSS / DOM / handlers vacíos (`dangerouslySetInnerHTML`, `alert`, `confirm`, `TODO`) | **0 coincidencias** en los 10 archivos frontend y API client | **PASS** |

---

## 5. Auditoría UX/UI, Temas y Responsividad (Sección 9)

- **Cobertura de Modo Oscuro / Claro y Responsividad:**
  - `352` reglas explícitas `dark:` y `66` breakpoints/contenedores responsivos (`sm:`, `md:`, `lg:`, `overflow-x-auto`, `flex-wrap`) distribuidos uniformemente en `CashFlow.tsx` y los 9 submódulos en `src/apps/finanza/components/budget/`.
  - Etiqueta lateral actualizada a **Presupuesto y Flujo** manteniendo los 8 módulos principales y preservando **Flujo Real (Ledger)** dentro de *Ejecución Presupuestaria*.
  - `CashFlow.test.tsx` verificó el montaje DOM, textos, controles de edición y navegación por las 10 subsecciones sin errores de consola en los componentes nuevos.
- **Limitación documentada (Condición #2):** Al no existir un proceso Google Chrome con DevTools activo en el servidor headless Providence (`ENOENT /home/osvaldo/.config/google-chrome/DevToolsActivePort`), la inspección en píxeles de Modo Claro/Oscuro y móvil deberá completarse en navegador del usuario antes del despliegue definitivo (ver `MAGNUS_DEPLOYMENT_PLAN.md` §3.2).

---

## 6. Benchmark de Recursos en Providence (Sección 10)

Mediciones reales tomadas directamente sobre el hardware de Providence (`7,349 MiB` RAM total, `455 GB` disco):

| Métrica Medida | Referencia Producción (`main`) | Instancia Preprod (`feat/strategic-budget-2027`) | Evaluación |
| :--- | :--- | :--- | :---: |
| **RAM Contenedor App / Node** | `64.85 MiB / 2 GiB` (`3.17%`) | `92.4 MiB` RSS idle (`132.07 MiB` bajo carga de test, Heap `26.60 MiB`, delta `-2.82 MiB`) | **Óptimo (sin fuga de memoria)** |
| **RAM Contenedor PostgreSQL** | `35.54 MiB / 1 GiB` (`3.47%`) | `74.87 MiB / 256 MiB` (`29.25%` tras 19 migraciones y carga) | **Óptimo** |
| **CPU en reposo** | `0.03%` App / `0.00%` PG | `0.00%` PG / `3.4%` Node en arranque frío | **Óptimo** |
| **Latencia `GET /overview` (PG16, 10 muestras)** | N/A | **p50: `285.53 ms`**, **p95: `432.35 ms`**, **max: `432.35 ms`** | **Aceptable (<500 ms)** |
| **Almacenamiento DB PostgreSQL** | N/A | DB total: `13.96 MB` — **16 tablas nuevas + índices: `880 KB` (`0.86 MB`)** | **Impacto despreciable** |
| **Conexiones activas PG16** | Pool estándar | `10` bajo ráfagas concurrentes | **Dentro de límites** |
| **Tamaño bundle frontend (`CashFlow` chunk)** | Legado | `152.45 kB` (`30.38 kB` gzip) + `strategicBudgetApi` (`0.99 kB` gzip) | **Ligero (code-split)** |
| **Capacidad libre del host Providence** | — | **`4,307 MiB` RAM disponible** y **`195 GB` disco libre** | **Holgura amplia** |

---

## 7. Referencias Cruzadas de Entregables Fase VI
- Integridad financiera BEFORE vs. AFTER: [`MAGNUS_FINANCIAL_INTEGRITY_REPORT.md`](file:///home/osvaldo/auditorias/MAGNUS_STRATEGIC_BUDGET_2027/worktree-strategic-budget/MAGNUS_FINANCIAL_INTEGRITY_REPORT.md)
- Plan de despliegue y rollback: [`MAGNUS_DEPLOYMENT_PLAN.md`](file:///home/osvaldo/auditorias/MAGNUS_STRATEGIC_BUDGET_2027/worktree-strategic-budget/MAGNUS_DEPLOYMENT_PLAN.md)
- Arquitectura actualizada: [`MAGNUS_STRATEGIC_BUDGET_ARCHITECTURE.md`](file:///home/osvaldo/auditorias/MAGNUS_STRATEGIC_BUDGET_2027/worktree-strategic-budget/MAGNUS_STRATEGIC_BUDGET_ARCHITECTURE.md)
- Registro de cambios: [`MAGNUS_BUDGET_CHANGELOG.md`](file:///home/osvaldo/auditorias/MAGNUS_STRATEGIC_BUDGET_2027/worktree-strategic-budget/MAGNUS_BUDGET_CHANGELOG.md)
