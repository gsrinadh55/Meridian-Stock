import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { RotateCcw, Save } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { PageError, PageLoading } from '../components/PageState';
import { updateUserSettings } from '../lib/firestoreService';

const settingsSchema = z.object({
  displayName: z.string().trim().min(2, 'Display name is required').max(120),
  businessName: z.string().trim().min(2, 'Business name is required').max(140),
  currency: z.enum(['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD']),
});

function SettingsPage() {
  const {
    user,
    isDemo,
    profile,
    loadingData,
    seeding,
    errorMessage,
    resetDemoData,
    switchDemoRole,
    refreshData,
  } = useInventory();
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      displayName: profile?.displayName || '',
      businessName: profile?.businessName || '',
      currency: profile?.currency || 'USD',
    },
  });

  useEffect(() => {
    if (profile) {
      reset({
        displayName: profile.displayName,
        businessName: profile.businessName,
        currency: profile.currency,
      });
    }
  }, [profile, reset]);

  const onSubmit = async (values) => {
    if (!user) return;
    setSaving(true);
    setSavedNotice(false);
    setSaveError(null);
    try {
      await updateUserSettings(user.uid, {
        displayName: values.displayName,
        businessName: values.businessName,
        currency: values.currency,
      });
      await refreshData();
      setSavedNotice(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save workspace settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loadingData && !profile) {
    return <PageLoading cards={2} />;
  }

  if (errorMessage && !profile) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">Workspace Settings</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          {isDemo
            ? 'Configure your demo organization details, reporting currency, and reset demo data.'
            : 'Configure your organization details and reporting currency.'}
        </p>
      </div>

      {saveError && <PageError message={saveError} />}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
          <input
            {...register('businessName')}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
          />
          {errors.businessName && (
            <p className="text-xs text-red-600 mt-1">{errors.businessName.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Operator Display Name
            </label>
            <input
              {...register('displayName')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
            />
            {errors.displayName && (
              <p className="text-xs text-red-600 mt-1">{errors.displayName.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reporting Currency
            </label>
            <select
              {...register('currency')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="USD">USD ($) — US Dollar</option>
              <option value="EUR">EUR (€) — Euro</option>
              <option value="GBP">GBP (£) — British Pound</option>
              <option value="INR">INR (₹) — Indian Rupee</option>
              <option value="CAD">CAD ($) — Canadian Dollar</option>
              <option value="AUD">AUD ($) — Australian Dollar</option>
            </select>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
          <span className="text-xs text-slate-500">
            Account: {user?.email} · Role: {profile?.role ?? 'owner'}
          </span>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        {savedNotice && (
          <p className="text-xs font-medium text-emerald-700">Workspace settings saved.</p>
        )}
      </form>

      {isDemo && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Demo Workspace Controls (Bang Supply Co.)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Restore the original Bang Supply Co. dataset (8 SKUs, 3 suppliers, reconciled 40-day sales and stock ledger) without affecting any real account.
              </p>
            </div>
            <button
              type="button"
              onClick={resetDemoData}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {seeding ? 'Resetting...' : 'Reset Demo Data'}
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-600">Preview Demo Role:</span>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {['owner', 'manager', 'staff'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => switchDemoRole(r)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    profile?.role === r
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { SettingsPage };
