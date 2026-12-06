import { Router } from 'express';
import * as ctrl from '../controllers/strategicBudgetController.js';

const router = Router();

// Fiscal Years Engine
router.get('/fiscal-years', ctrl.listFiscalYears);
router.post('/fiscal-years', ctrl.createFiscalYear);
router.get('/fiscal-years/preview-2027', ctrl.preview2027Initialization);
router.post('/fiscal-years/initialize-2027', ctrl.initialize2027Blueprint);
router.get('/fiscal-years/compare', ctrl.compareFiscalYears);
router.get('/historical-baseline', ctrl.getHistoricalBaseline);
router.patch('/fiscal-years/:fyId', ctrl.updateFiscalYear);
router.post('/fiscal-years/:fyId/close-rollover', ctrl.closeAndRolloverFiscalYear);

// Consolidated Executive Overview, Execution & Forecast
router.get('/fiscal-years/:fyId/overview', ctrl.getExecutiveOverview);

// Budgets & Versions
router.post('/fiscal-years/:fyId/budgets', ctrl.createBudget);
router.post('/budgets/:budgetId/approve', ctrl.approveBudget);
router.post('/budgets/:budgetId/revisions', ctrl.createBudgetRevision);

// Budget Income Items
router.post('/budgets/:budgetId/incomes', ctrl.createIncomeItem);
router.put('/budgets/:budgetId/incomes/:itemId', ctrl.updateIncomeItem);
router.delete('/budgets/:budgetId/incomes/:itemId', ctrl.deleteIncomeItem);

// Budget Expense Items
router.post('/budgets/:budgetId/expenses', ctrl.createExpenseItem);
router.put('/budgets/:budgetId/expenses/:itemId', ctrl.updateExpenseItem);
router.delete('/budgets/:budgetId/expenses/:itemId', ctrl.deleteExpenseItem);

// Sinking Funds & Reserves
router.get('/fiscal-years/:fyId/funds', ctrl.listFunds);
router.post('/fiscal-years/:fyId/funds', ctrl.createFund);
router.post('/funds/:fundId/movements', ctrl.recordFundMovement);

// Capital Allocation Engine Rules & Preview
router.post('/fiscal-years/:fyId/allocation-rules', ctrl.createAllocationRule);
router.put('/fiscal-years/:fyId/allocation-rules/:ruleId', ctrl.updateAllocationRule);
router.delete('/fiscal-years/:fyId/allocation-rules/:ruleId', ctrl.deleteAllocationRule);
router.post('/fiscal-years/:fyId/allocation-preview', ctrl.previewAllocation);

// Ledger Control Links & Classification Rules
router.post('/fiscal-years/:fyId/transaction-links', ctrl.linkTransaction);
router.post('/fiscal-years/:fyId/classification-rules', ctrl.createClassificationRule);

// Planning Calendar Events
router.post('/fiscal-years/:fyId/calendar-events', ctrl.createCalendarEvent);
router.delete('/fiscal-years/:fyId/calendar-events/:eventId', ctrl.deleteCalendarEvent);

// Economic Intelligence: MPI & Stress Testing & Parametric Calculator
router.post('/fiscal-years/:fyId/mpi-items', ctrl.upsertMpiItem);
router.delete('/fiscal-years/:fyId/mpi-items/:itemId', ctrl.deleteMpiItem);
router.post('/fiscal-years/:fyId/stress-test', ctrl.runStressTest);
router.put('/fiscal-years/:fyId/scenarios/:scenarioId', ctrl.updateEconomicScenario);
router.post('/parametric-preview', ctrl.calculateParametricPreview);

// Alerts & Audit Log
router.get('/alerts/active', ctrl.getActiveGlobalAlerts);
router.get('/fiscal-years/:fyId/alerts', ctrl.listAlerts);
router.patch('/alerts/:alertId/acknowledge', ctrl.acknowledgeAlert);
router.put('/fiscal-years/:fyId/alert-thresholds', ctrl.updateAlertThresholds);
router.get('/fiscal-years/:fyId/audit-logs', ctrl.listAuditLogs);

export default router;
