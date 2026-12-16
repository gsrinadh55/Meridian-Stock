import axios from "axios";
import { auth } from "./firebase";
const apiClient = axios.create({
  baseURL: "/api",
  timeout: 2e4,
  headers: {
    "Content-Type": "application/json"
  }
});
apiClient.interceptors.request.use(async (config) => {
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
async function fetchAnalyticsOverview(payload) {
  const { data } = await apiClient.post("/analytics/overview", payload);
  return data;
}
async function fetchProductForecast(payload) {
  const { data } = await apiClient.post("/forecast/product", payload);
  return data;
}
async function fetchPortfolioForecast(payload) {
  const { data } = await apiClient.post("/forecast/portfolio", payload);
  return data;
}
async function validateSaleApi(payload) {
  const { data } = await apiClient.post("/transactions/validate-sale", payload);
  return data;
}
async function validateReturnApi(payload) {
  const { data } = await apiClient.post("/transactions/validate-return", payload);
  return data;
}
async function validatePurchaseApi(payload) {
  const { data } = await apiClient.post("/transactions/validate-purchase", payload);
  return data;
}
async function validateAdjustmentApi(payload) {
  const { data } = await apiClient.post("/transactions/validate-adjustment", payload);
  return data;
}
async function validateCategoryApi(payload) {
  const { data } = await apiClient.post("/categories/validate", payload);
  return data;
}
async function fetchRoleMatrixApi() {
  const { data } = await apiClient.get("/team/roles");
  return data;
}
async function validateTeamMemberApi(payload) {
  const { data } = await apiClient.post("/team/validate-member", payload);
  return data;
}
async function exportCsvApi(payload) {
  const { data } = await apiClient.post("/reports/export-csv", payload);
  return data;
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
  validateTeamMemberApi
};
