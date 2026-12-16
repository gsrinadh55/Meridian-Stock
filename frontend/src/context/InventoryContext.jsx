import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "../lib/firebase";
import { fetchAnalyticsOverview, fetchRoleMatrixApi } from "../lib/apiClient";
import {
  ensureUserProfile,
  fetchWorkspaceCollections,
  seedSampleWorkspace
} from "../lib/firestoreService";
const InventoryContext = createContext(null);
const CURRENCY_LOCALE = {
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
  INR: "en-IN",
  CAD: "en-CA",
  AUD: "en-AU"
};
function InventoryProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [sales, setSales] = useState([]);
  const [salesReturns, setSalesReturns] = useState([]);
  const [movements, setMovements] = useState([]);
  const [forecastSnapshots, setForecastSnapshots] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [roleMatrix, setRoleMatrix] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsRange, setAnalyticsRange] = useState(30);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const computeServerAnalytics = useCallback(
    async (nextProducts, nextSales, nextReturns, nextPurchases, nextSuppliers, days) => {
      try {
        const overview = await fetchAnalyticsOverview({
          products: nextProducts,
          sales: nextSales,
          salesReturns: nextReturns,
          purchases: nextPurchases,
          suppliers: nextSuppliers,
          daysRange: days
        });
        setAnalytics(overview);
      } catch (err) {
        console.error("Analytics fetch failed:", err);
      }
    },
    []
  );
  const refreshData = useCallback(async () => {
    const activeUser = auth.currentUser;
    if (!activeUser) return;
    setLoadingData(true);
    setErrorMessage(null);
    try {
      const [userProfile, cols, rolesRes] = await Promise.all([
        ensureUserProfile(activeUser),
        fetchWorkspaceCollections(activeUser.uid),
        fetchRoleMatrixApi().catch(() => null)
      ]);
      setProfile(userProfile);
      setCategories(cols.categories);
      setSuppliers(cols.suppliers);
      setProducts(cols.products);
      setPurchases(cols.purchases);
      setSales(cols.sales);
      setSalesReturns(cols.salesReturns);
      setMovements(cols.movements);
      setForecastSnapshots(cols.forecasts);
      setTeamMembers(cols.teamMembers);
      setAuditLogs(cols.auditLogs);
      if (rolesRes) setRoleMatrix(rolesRes.roles);
      await computeServerAnalytics(
        cols.products,
        cols.sales,
        cols.salesReturns,
        cols.purchases,
        cols.suppliers,
        analyticsRange
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to load workspace data.");
    } finally {
      setLoadingData(false);
    }
  }, [analyticsRange, computeServerAnalytics]);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setProfile(null);
        setCategories([]);
        setSuppliers([]);
        setProducts([]);
        setPurchases([]);
        setSales([]);
        setSalesReturns([]);
        setMovements([]);
        setForecastSnapshots([]);
        setTeamMembers([]);
        setAuditLogs([]);
        setRoleMatrix([]);
        setAnalytics(null);
      }
    });
    return unsub;
  }, []);
  useEffect(() => {
    if (authReady && user) {
      refreshData();
    }
  }, [authReady, user, refreshData]);
  const loginWithGoogle = useCallback(async () => {
    setErrorMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Google sign-in failed.");
    }
  }, []);
  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);
  const loadSampleData = useCallback(async () => {
    if (!user) return;
    setSeeding(true);
    setErrorMessage(null);
    try {
      await seedSampleWorkspace(user.uid);
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to load sample dataset.");
    } finally {
      setSeeding(false);
    }
  }, [user, refreshData]);
  const formatMoney = useCallback(
    (value2) => {
      const currency = profile?.currency ?? "USD";
      return new Intl.NumberFormat(CURRENCY_LOCALE[currency] ?? "en-US", {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(Number.isFinite(value2) ? value2 : 0);
    },
    [profile?.currency]
  );
  const value = useMemo(
    () => ({
      user,
      authReady,
      profile,
      categories,
      suppliers,
      products,
      purchases,
      sales,
      salesReturns,
      movements,
      forecastSnapshots,
      teamMembers,
      auditLogs,
      roleMatrix,
      analytics,
      loadingData,
      seeding,
      analyticsRange,
      setAnalyticsRange,
      errorMessage,
      clearError: () => setErrorMessage(null),
      loginWithGoogle,
      logout,
      refreshData,
      loadSampleData,
      formatMoney
    }),
    [
      user,
      authReady,
      profile,
      categories,
      suppliers,
      products,
      purchases,
      sales,
      salesReturns,
      movements,
      forecastSnapshots,
      teamMembers,
      auditLogs,
      roleMatrix,
      analytics,
      loadingData,
      seeding,
      analyticsRange,
      errorMessage,
      loginWithGoogle,
      logout,
      refreshData,
      loadSampleData,
      formatMoney
    ]
  );
  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
}
function useInventory() {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error("useInventory must be used within InventoryProvider");
  return ctx;
}
export {
  InventoryProvider,
  useInventory
};
