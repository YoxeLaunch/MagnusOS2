#!/usr/bin/env node
/**
 * ============================================================================
 * MAGNUS CAPITAL // DATA-PRESERVING ROLLBACK FOR MIGRATION 018
 * ============================================================================
 * Exports ALL 16 strategic budget tables to a verified JSON backup archive
 * (with SHA-256 checksum & row counts) BEFORE executing the SQL down-migration.
 * Never alters or drops any pre-existing MAGNUS tables.
 *
 * Usage:
 *   node scripts/rollback-budget-018.js --confirm-rollback [--out /path/to/backup.json]
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sequelize } from '../server/config/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');
const DOWN_SQL_PATH = path.join(ROOT_DIR, 'server', 'migrations', 'rollbacks', '018_strategic_budget_schema_down.sql');

export const BUDGET_TABLES_018 = [
    'fiscal_years',
    'budgets',
    'budget_versions',
    'financial_funds',
    'budget_income_items',
    'budget_expense_items',
    'fund_movements',
    'allocation_rules',
    'budget_transaction_links',
    'budget_classification_rules',
    'financial_calendar_events',
    'budget_scenarios',
    'budget_alerts',
    'budget_alert_thresholds',
    'budget_mpi_baskets',
    'budget_audit_logs'
];

export async function runSafeRollback018({ db = sequelize, outPath = null, confirm = false } = {}) {
    if (!confirm) {
        throw new Error('Rollback aborted: pass --confirm-rollback (or confirm: true) to execute.');
    }

    const dialect = db.getDialect();
    if (dialect !== 'postgres') {
        throw new Error(`Safe rollback 018 requires PostgreSQL (detected: ${dialect}).`);
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = outPath
        ? path.resolve(outPath)
        : path.join(ROOT_DIR, 'server', 'data', 'backups', `budget_018_pre_rollback_${timestamp}.json`);

    fs.mkdirSync(path.dirname(backupFile), { recursive: true });

    // 1. Export every existing budget table BEFORE dropping anything
    const tablesData = {};
    const rowCounts = {};
    let totalRowsExported = 0;

    for (const table of BUDGET_TABLES_018) {
        const [[reg]] = await db.query('SELECT to_regclass($1) AS reg', { bind: [`public.${table}`] });
        if (!reg?.reg) {
            tablesData[table] = null;
            rowCounts[table] = 0;
            continue;
        }
        // Table name comes exclusively from hardcoded allow-list BUDGET_TABLES_018
        const [rows] = await db.query(`SELECT * FROM public."${table}"`);
        tablesData[table] = rows;
        rowCounts[table] = rows.length;
        totalRowsExported += rows.length;
    }

    const payload = {
        migration: '018_strategic_budget_schema.sql',
        exportedAt: new Date().toISOString(),
        totalRowsExported,
        rowCounts,
        tables: tablesData
    };

    const serialized = JSON.stringify(payload, (_, v) => (typeof v === 'bigint' ? v.toString() : v), 2);
    const sha256 = crypto.createHash('sha256').update(serialized).digest('hex');

    fs.writeFileSync(backupFile, serialized, 'utf8');
    fs.writeFileSync(`${backupFile}.sha256`, `${sha256}  ${path.basename(backupFile)}\n`, 'utf8');

    // Verify backup written and checksum matches before touching database
    const verifyContent = fs.readFileSync(backupFile, 'utf8');
    const verifyHash = crypto.createHash('sha256').update(verifyContent).digest('hex');
    if (verifyHash !== sha256) {
        throw new Error('Backup checksum verification failed; aborting rollback before DDL.');
    }

    // 2. Execute atomic down-migration SQL
    const downSql = fs.readFileSync(DOWN_SQL_PATH, 'utf8');
    const connection = await db.connectionManager.getConnection({ type: 'WRITE' });
    try {
        await connection.query(downSql);
    } finally {
        await db.connectionManager.releaseConnection(connection);
    }

    return {
        backupFile,
        sha256,
        totalRowsExported,
        rowCounts,
        rolledBackMigration: '018_strategic_budget_schema.sql'
    };
}

// CLI entrypoint
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
    const confirm = process.argv.includes('--confirm-rollback');
    const outIdx = process.argv.indexOf('--out');
    const outPath = outIdx !== -1 ? process.argv[outIdx + 1] : null;

    runSafeRollback018({ confirm, outPath })
        .then(res => {
            console.log(JSON.stringify({ status: 'ROLLBACK_COMPLETE', ...res }, null, 2));
            return sequelize.close();
        })
        .catch(async err => {
            console.error('[ROLLBACK_018_ERROR]', err.message);
            await sequelize.close().catch(() => {});
            process.exit(1);
        });
}
