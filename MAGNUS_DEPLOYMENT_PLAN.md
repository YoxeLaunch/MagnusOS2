# MAGNUS CAPITAL — Plan de Despliegue a Producción (Phase VI)
## Transición Segura de `feat/strategic-budget-2027` → `main` en Providence

> **ADVERTENCIA OPERATIVA:** Este plan **NO ha sido ejecutado**. Ningún cambio se ha fusionado en `main` ni desplegado sobre `magnus_os2_app` o `magnus_postgres`. Su ejecución requiere autorización expresa del responsable del sistema.

---

## 1. Estado Actual de Ramas y Repositorio

| Componente | Ubicación / Contenedor | Referencia Git / Estado | Detalle |
| :--- | :--- | :--- | :--- |
| **Repositorio Producción (`main`)** | `/home/osvaldo/providence/core/magnus-os2` | `22e0bf5` (**dirty: 3 archivos locales**) | `docker-compose.yml`, `server/services/energy/energyService.js`, `server/services/energy/micmFuelProvider.js` |
| **Worktree Desarrollo / Certificación** | `/home/osvaldo/auditorias/MAGNUS_STRATEGIC_BUDGET_2027/worktree-strategic-budget` | `feat/strategic-budget-2027` (`dc1f56d` + reportes Fase VI) | 100% limpio y aislado; sin tocar producción |
| **Contenedor App Producción** | `magnus_os2_app` | `Up (healthy)` en `:4000` | `64.85 MiB / 2 GiB` RAM, `0.03%` CPU |
| **Contenedor PostgreSQL Producción** | `magnus_postgres` | `Up (healthy)` en `5432/tcp` interno | `35.54 MiB / 1 GiB` RAM, `0.00%` CPU |

### Análisis de los 3 Cambios Locales Pendientes en `main`

Se inspeccionó en modo solo lectura el diff pendiente en `/home/osvaldo/providence/core/magnus-os2`:
1. `docker-compose.yml` (+19/- líneas): ajuste de `healthcheck` (`interval`, `start_period`, prueba con `node -e fetch(...)`).
2. `server/services/energy/energyService.js` (+27/- líneas): prioridad a `changeDop` de MICM y mes dinámico en lugar de `"Oct"` hardcodeado.
3. `server/services/energy/micmFuelProvider.js` (+117/-46 líneas): mejoras al parser de PDF semanal MICM para números concatenados y notas de subsidio.

**Verificación de solapamiento:** **0 archivos en común** entre estos 3 archivos y `feat/strategic-budget-2027`. La fusión es **100% libre de conflictos**.

---

## 2. Secuencia de Despliegue Paso a Paso

### Fase A — Resguardo de Cambios Pendientes en `main` (Pre-Merge)
Preservar los 3 ajustes locales de energía/Docker en un commit atómico independiente antes del merge (recomendado frente a `git stash` para evitar pérdidas accidentales):

```bash
cd /home/osvaldo/providence/core/magnus-os2
git status --short
git diff --stat

# Opción recomendada: confirmar primero el mantenimiento local de MICM/Docker
git add docker-compose.yml server/services/energy/energyService.js server/services/energy/micmFuelProvider.js
git commit -m "chore(energy,docker): persist local MICM fuel parser fixes and container healthcheck tuning"
```

### Fase B — Respaldo Completo y Verificable de `magnus_postgres`
Nunca ejecutar una migración en producción sin respaldo verificable con checksum y prueba de lectura:

```bash
export BACKUP_DIR="/home/osvaldo/backups/magnus_pre_budget_018_$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

# 1. Dump lógico completo en formato custom (comprimido y verificable) + SQL plano
docker exec magnus_postgres pg_dump -U "${POSTGRES_USER:-magnus}" -d "${POSTGRES_DB:-magnus}" -Fc > "$BACKUP_DIR/magnus_prod_pre_018.dump"
docker exec magnus_postgres pg_dump -U "${POSTGRES_USER:-magnus}" -d "${POSTGRES_DB:-magnus}" --schema-only > "$BACKUP_DIR/magnus_prod_pre_018_schema.sql"

# 2. Checksum SHA-256
sha256sum "$BACKUP_DIR/magnus_prod_pre_018.dump" > "$BACKUP_DIR/magnus_prod_pre_018.dump.sha256"
sha256sum -c "$BACKUP_DIR/magnus_prod_pre_018.dump.sha256"

# 3. Verificación estructural del dump (listado de catálogo sin tocar producción)
docker exec -i magnus_postgres pg_restore --list < "$BACKUP_DIR/magnus_prod_pre_018.dump" | head -n 40
```

> **Checklist de puerta de control:** Continuar únicamente si `magnus_prod_pre_018.dump` tiene tamaño > 0, `sha256sum -c` devuelve `OK` y `pg_restore --list` lista correctamente `accounts`, `ledger_transactions`, `transaction_lines` y `schema_migrations`.

### Fase C — Fusión Controlada (`--no-ff`) y Validación Pre-Build
```bash
cd /home/osvaldo/providence/core/magnus-os2
git merge --no-ff feat/strategic-budget-2027 -m "merge: integrate Strategic Budget & Capital Management 2027 (Phase VI certified)"

# Verificar compilación y pruebas locales antes de reconstruir el contenedor
npm ci --no-audit --no-fund
npx tsc --noEmit
npm test
npm run test:ui -- --runInBand
```

### Fase D — Reconstrucción y Despliegue de Contenedor (`magnus_os2_app`)
La migración `018_strategic_budget_schema.sql` es **estrictamente aditiva** (solo `CREATE TABLE IF NOT EXISTS` y `CREATE INDEX IF NOT EXISTS` sobre 16 tablas nuevas; 0 `ALTER`/`DROP` sobre tablas existentes) y se aplica automáticamente en transacción atómica al arrancar `initDb()` vía `MigrationRunner`.

```bash
cd /home/osvaldo/providence/core/magnus-os2
docker compose build magnus-app
docker compose up -d magnus-app

# Observar logs de arranque y confirmación de migración 018
docker logs -f --tail 100 magnus_os2_app
# Esperado:
# [MIGRATION] Applying 018_strategic_budget_schema.sql...
# [MIGRATION] Successfully applied 018_strategic_budget_schema.sql
```

---

## 3. Verificación Post-Despliegue (Health Checks & Smoke Tests)

### 3.1 Salud del Contenedor y Base de Datos
```bash
# 1. Contenedores saludables
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# 2. Liveness & Readiness HTTP
curl -fsS http://127.0.0.1:4000/health/live
curl -fsS http://127.0.0.1:4000/health/ready

# 3. Auditoría de esquema y registro de migración 018 dentro del contenedor
docker exec magnus_os2_app node -e "import('./server/models/index.js').then(async ({sequelize, MigrationRunner, SchemaDriftService}) => { const r = await new MigrationRunner(sequelize).status(); const m18 = r.find(x => x.name === '018_strategic_budget_schema.sql'); const d = await new SchemaDriftService(sequelize).audit(); console.log(JSON.stringify({ m18, driftIsSynced: d.isSynced }, null, 2)); await sequelize.close(); })"
```

### 3.2 Pruebas de Humo Funcionales (Interfaz Web)
1. Iniciar sesión en MAGNUS (`http://localhost:4000` o dominio interno de Providence).
2. Confirmar que **Centro de Comando**, **Seguimiento Diario**, **Patrimonio Global**, **Radar de Mercados**, **Análisis Bancario**, **Planificación Patrimonial** y **Laboratorio Financiero** muestran los mismos saldos y métricas históricas previos al despliegue.
3. Verificar en el menú lateral el elemento renombrado **Presupuesto y Flujo** (`/finanza/flujo`).
4. Abrir **Presupuesto y Flujo** → **Ejecución Presupuestaria** → botón **Flujo Real (Ledger)** y comprobar que los movimientos reales históricos cargan sin alteraciones.
5. Hacer revisión visual rápida en **Modo Oscuro**, **Modo Claro** y ancho **Móvil** de las 10 subsecciones (ver condición de verificación visual en `MAGNUS_PREPRODUCTION_VALIDATION_REPORT.md`).
6. Cuando el usuario desee activar el ejercicio 2027, pulsar **Inicializar FY 2027** (los 3 borradores se crean en estado `draft` no aprobado y saldo inicial provisional hasta conciliar diciembre 2026).

---

## 4. Plan de Contingencia y Rollback Seguro (Con Preservación de Datos)

Si se detecta cualquier anomalía tras el despliegue, el sistema dispone de **dos niveles de reversión**:

### Nivel 1 — Rollback de Aplicación + Exportación Segura de Datos 018 (Sin Pérdida de Datos)
Este procedimiento preserva cualquier dato nuevo creado en las 16 tablas presupuestarias en un archivo JSON verificado con SHA-256 **antes** de eliminar dichas tablas, manteniendo intacto el 100% del Ledger y datos históricos de MAGNUS:

```bash
cd /home/osvaldo/providence/core/magnus-os2

# 1. Exportar las 16 tablas presupuestarias + SHA-256 y ejecutar down-migration 018
docker exec magnus_os2_app node scripts/rollback-budget-018.js --confirm-rollback \
  --out /app/server/data/backups/budget_018_rollback_$(date +%Y%m%d_%H%M%S).json

# 2. Revertir el commit de merge en main y reconstruir contenedor anterior
git revert -m 1 HEAD --no-edit
docker compose build magnus-app
docker compose up -d magnus-app
```

### Nivel 2 — Restauración Completa de Desastre (`pg_restore`)
Solo si hubiera corrupción externa al módulo presupuestario:

```bash
docker compose stop magnus-app
docker exec -i magnus_postgres pg_restore -U "${POSTGRES_USER:-magnus}" -d "${POSTGRES_DB:-magnus}" \
  --clean --if-exists < "$BACKUP_DIR/magnus_prod_pre_018.dump"
git checkout <commit_previo_a_merge>
docker compose build magnus-app && docker compose up -d magnus-app
```

---

## 5. Limpieza del Worktree Temporal (Post-Merge Exitoso)
Una vez certificado el despliegue estable en producción (tras 48–72 horas de operación normal):

```bash
cd /home/osvaldo/providence/core/magnus-os2
git worktree remove /home/osvaldo/auditorias/MAGNUS_STRATEGIC_BUDGET_2027/worktree-strategic-budget
```
