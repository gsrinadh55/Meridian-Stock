import axios from 'axios';
import dayjs from 'dayjs';
import { auth } from './firebase';
import { isDemoSessionActive } from './demoWorkspace';
import { computeAnalyticsOverview } from '../../../shared/analyticsService.js';
import {
  forecastPortfolio,
  forecastSingleProduct,
  summarizePortfolioForecast,
} from '../../../shared/forecastingEngine.js';
import { buildCsvDocument } from '../../../shared/csv.js';
import { ROLE_PERMISSION_MATRIX } from '../../../shared/roles.js';
import {
  computeValidatedAdjustment,
  computeValidatedPurchase,
  computeValidatedReturn,
  computeValidatedSale,
} from '../../../shared/transactionService.js';

const apiClient = axios.create({
  baseURL: '/api',
  timeout: 2e4,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(async (config) => {
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function shouldUseLocalEngine() {
  return !auth.currentUser && isDemoSessionActive();
}

async function fetchAnalyticsOverview(payload) {
  if (shouldUseLocalEngine()) {
    return computeAnalyticsOverview(
      payload.products,
      payload.sales,
      payload.salesReturns,
      payload.purchases,
      payload.suppliers,
      payload.daysRange,
    );
  }
  try {
    const { data } = await apiClient.post('/analytics/overview', payload);
    return data;
  } catch (err) {
    console.warn('Server analytics unavailable, using shared engine fallback:', err?.message);
    return computeAnalyticsOverview(
      payload.products,
      payload.sales,
      payload.salesReturns,
      payload.purchases,
      payload.suppliers,
      payload.daysRange,
    );
  }
}

async function fetchProductForecast(payload) {
  if (shouldUseLocalEngine()) {
    return forecastSingleProduct(payload.product, payload.sales, {
      method: payload.method,
      horizonDays: payload.horizonDays,
      historyDays: payload.historyDays,
      alpha: payload.alpha,
      windowSize: payload.windowSize,
    });
  }
  try {
    const { data } = await apiClient.post('/forecast/product', payload);
    return data;
  } catch (err) {
    console.warn('Server product forecast unavailable, using shared engine fallback:', err?.message);
    return forecastSingleProduct(payload.product, payload.sales, {
      method: payload.method,
      horizonDays: payload.horizonDays,
      historyDays: payload.historyDays,
      alpha: payload.alpha,
      windowSize: payload.windowSize,
    });
  }
}

async function fetchPortfolioForecast(payload) {
  if (shouldUseLocalEngine()) {
    const forecasts = forecastPortfolio(payload.products, payload.sales, {
      method: payload.method,
      horizonDays: payload.horizonDays,
      historyDays: payload.historyDays,
      alpha: payload.alpha,
      windowSize: payload.windowSize,
    });
    return {
      summary: summarizePortfolioForecast(forecasts),
      forecasts,
    };
  }
  try {
    const { data } = await apiClient.post('/forecast/portfolio', payload);
    return data;
  } catch (err) {
    console.warn('Server portfolio forecast unavailable, using shared engine fallback:', err?.message);
    const forecasts = forecastPortfolio(payload.products, payload.sales, {
      method: payload.method,
      horizonDays: payload.horizonDays,
      historyDays: payload.historyDays,
      alpha: payload.alpha,
      windowSize: payload.windowSize,
    });
    return {
      summary: summarizePortfolioForecast(forecasts),
      forecasts,
    };
  }
}

async function validateSaleApi(payload) {
  if (shouldUseLocalEngine()) {
    return computeValidatedSale(payload);
  }
  const { data } = await apiClient.post('/transactions/validate-sale', payload);
  return data;
}

async function validateReturnApi(payload) {
  if (shouldUseLocalEngine()) {
    return computeValidatedReturn(payload);
  }
  const { data } = await apiClient.post('/transactions/validate-return', payload);
  return data;
}

async function validatePurchaseApi(payload) {
  if (shouldUseLocalEngine()) {
    return computeValidatedPurchase(payload);
  }
  const { data } = await apiClient.post('/transactions/validate-purchase', payload);
  return data;
}

async function validateAdjustmentApi(payload) {
  if (shouldUseLocalEngine()) {
    return computeValidatedAdjustment(payload);
  }
  const { data } = await apiClient.post('/transactions/validate-adjustment', payload);
  return data;
}

async function validateCategoryApi(payload) {
  if (shouldUseLocalEngine()) {
    return {
      name: (payload.name ?? '').trim(),
      code: (payload.code ?? '').trim(),
      description: (payload.description ?? '').trim(),
      targetMarginPct: Number(payload.targetMarginPct) || 0,
    };
  }
  const { data } = await apiClient.post('/categories/validate', payload);
  return data;
}

async function fetchRoleMatrixApi() {
  if (shouldUseLocalEngine()) {
    return { currentUserRole: 'owner', roles: ROLE_PERMISSION_MATRIX };
  }
  try {
    const { data } = await apiClient.get('/team/roles');
    return data;
  } catch {
    return { currentUserRole: 'owner', roles: ROLE_PERMISSION_MATRIX };
  }
}

async function validateTeamMemberApi(payload) {
  if (shouldUseLocalEngine()) {
    return {
      ...payload,
      email: (payload.email ?? '').trim().toLowerCase(),
    };
  }
  const { data } = await apiClient.post('/team/validate-member', payload);
  return data;
}

async function exportCsvApi(payload) {
  if (shouldUseLocalEngine()) {
    const csv = buildCsvDocument(payload.headers, payload.rows);
    const filename = `meridian-${payload.reportType}-${dayjs().format('YYYY-MM-DD')}.csv`;
    return { filename, csv };
  }
  try {
    const { data } = await apiClient.post('/reports/export-csv', payload);
    return data;
  } catch (err) {
    console.warn('Server CSV export unavailable, generating locally:', err?.message);
    const csv = buildCsvDocument(payload.headers, payload.rows);
    const filename = `meridian-${payload.reportType}-${dayjs().format('YYYY-MM-DD')}.csv`;
    return { filename, csv };
  }
}

export {
  apiClient,
  exportCsvApi,
  fetchAnalyticsOverview,
  fetchPortfolioForecast,
  fetchProductForecast,
  fetchRoleMatrixApi,
  validateAdjustmentApi,
  validateCategoryApi,
  validatePurchaseApi,
  validateReturnApi,
  validateSaleApi,
  validateTeamMemberApi,
};
