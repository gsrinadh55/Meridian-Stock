import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { fetchAnalyticsOverview, fetchRoleMatrixApi } from '../lib/apiClient';
import {
  ensureUserProfile,
  fetchWorkspaceCollections,
  seedSampleWorkspace,
} from '../lib/firestoreService';
import {
  DEMO_UID,
  demoSwitchRole,
  getOrInitDemoWorkspace,
  isDemoSessionActive,
  resetDemoWorkspace,
  setDemoSessionActive,
} from '../lib/demoWorkspace';
import { computeAnalyticsOverview } from '../../../shared/analyticsService.js';

const InventoryContext = createContext(null);

const CURRENCY_LOCALE = {
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
  INR: 'en-IN',
  CAD: 'en-CA',
  AUD: 'en-AU',
};

const CURRENCY_SYMBOLS = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  INR: '₹',
  CAD: 'CA$',
  AUD: 'A$',
};

function makeDemoUserObj(role = 'owner') {
  return {
    uid: DEMO_UID,
    displayName: 'Bang Operations Lead',
    email: 'demo@bangsupply.example',
    emailVerified: true,
    isDemo: true,
    role,
  };
}

function InventoryProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isDemo, setIsDemo] = useState(false);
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

  const clearWorkspaceState = useCallback(() => {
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
  }, []);

  const computeServerAnalytics = useCallback(
    async (nextProducts, nextSales, nextReturns, nextPurchases, nextSuppliers, days) => {
      // Immediately compute deterministic baseline so Overview, Reports, and Suppliers never flash zeros
      const localBaseline = computeAnalyticsOverview(
        nextProducts,
        nextSales,
        nextReturns,
        nextPurchases,
        nextSuppliers,
        days,
      );
      setAnalytics(localBaseline);
      try {
        const overview = await fetchAnalyticsOverview({
          products: nextProducts,
          sales: nextSales,
          salesReturns: nextReturns,
          purchases: nextPurchases,
          suppliers: nextSuppliers,
          daysRange: days,
        });
        setAnalytics(overview);
      } catch (err) {
        console.warn('Analytics sync used local computation:', err);
      }
    },
    [],
  );

  const refreshData = useCallback(
    async (overrideUser = null) => {
      const activeUser = overrideUser ?? user ?? auth.currentUser;
      if (!activeUser) return;
      setLoadingData(true);
      setErrorMessage(null);
      try {
        const [userProfile, cols, rolesRes] = await Promise.all([
          ensureUserProfile(activeUser),
          fetchWorkspaceCollections(activeUser.uid),
          fetchRoleMatrixApi().catch(() => null),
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
          analyticsRange,
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load workspace data.');
      } finally {
        setLoadingData(false);
      }
    },
    [user, analyticsRange, computeServerAnalytics],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setDemoSessionActive(false);
        setIsDemo(false);
        setUser(fbUser);
        setAuthReady(true);
      } else if (isDemoSessionActive()) {
        const demo = getOrInitDemoWorkspace();
        setIsDemo(true);
        setUser(makeDemoUserObj(demo.profile?.role || 'owner'));
        setAuthReady(true);
      } else {
        setIsDemo(false);
        setUser(null);
        setAuthReady(true);
        clearWorkspaceState();
      }
    });
    return unsub;
  }, [clearWorkspaceState]);

  useEffect(() => {
    if (authReady && user) {
      refreshData(user);
    }
  }, [authReady, user, refreshData]);

  const loginWithGoogle = useCallback(async () => {
    setErrorMessage(null);
    try {
      setDemoSessionActive(false);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  }, []);

  const enterDemoMode = useCallback(
    async (role = 'owner') => {
      setErrorMessage(null);
      setDemoSessionActive(true);
      getOrInitDemoWorkspace(role);
      const demoUser = makeDemoUserObj(role);
      setIsDemo(true);
      setUser(demoUser);
      setAuthReady(true);
      await refreshData(demoUser);
    },
    [refreshData],
  );

  const resetDemoData = useCallback(async () => {
    if (!isDemo) return;
    setSeeding(true);
    setErrorMessage(null);
    try {
      const role = profile?.role || 'owner';
      resetDemoWorkspace(role);
      await refreshData(makeDemoUserObj(role));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reset demo workspace.');
    } finally {
      setSeeding(false);
    }
  }, [isDemo, profile?.role, refreshData]);

  const switchDemoRole = useCallback(
    async (nextRole) => {
      if (!isDemo) return;
      demoSwitchRole(nextRole);
      const demoUser = makeDemoUserObj(nextRole);
      setUser(demoUser);
      await refreshData(demoUser);
    },
    [isDemo, refreshData],
  );

  const logout = useCallback(async () => {
    setErrorMessage(null);
    if (isDemo) {
      setDemoSessionActive(false);
      setIsDemo(false);
      setUser(null);
      clearWorkspaceState();
      return;
    }
    await signOut(auth);
  }, [isDemo, clearWorkspaceState]);

  const loadSampleData = useCallback(async () => {
    if (!user) return;
    setSeeding(true);
    setErrorMessage(null);
    try {
      await seedSampleWorkspace(user.uid);
      await refreshData(user);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load sample dataset.');
    } finally {
      setSeeding(false);
    }
  }, [user, refreshData]);

  const currencyCode = profile?.currency ?? 'USD';
  const currencySymbol = CURRENCY_SYMBOLS[currencyCode] ?? '$';

  const formatMoney = useCallback(
    (value2) => {
      return new Intl.NumberFormat(CURRENCY_LOCALE[currencyCode] ?? 'en-US', {
        style: 'currency',
        currency: currencyCode,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number.isFinite(Number(value2)) ? Number(value2) : 0);
    },
    [currencyCode],
  );

  const value = useMemo(
    () => ({
      user,
      isDemo,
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
      enterDemoMode,
      resetDemoData,
      switchDemoRole,
      logout,
      refreshData,
      loadSampleData,
      formatMoney,
      currencySymbol,
    }),
    [
      user,
      isDemo,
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
      enterDemoMode,
      resetDemoData,
      switchDemoRole,
      logout,
      refreshData,
      loadSampleData,
      formatMoney,
      currencySymbol,
    ],
  );

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
}

function useInventory() {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error('useInventory must be used within InventoryProvider');
  return ctx;
}

export { InventoryProvider, useInventory };
