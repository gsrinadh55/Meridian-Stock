import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Database, Save } from "lucide-react";
import { useInventory } from "../context/InventoryContext";
import { updateUserSettings } from "../lib/firestoreService";
const settingsSchema = z.object({
  displayName: z.string().trim().min(2, "Display name is required").max(120),
  businessName: z.string().trim().min(2, "Business name is required").max(140),
  currency: z.enum(["USD", "EUR", "GBP", "INR", "CAD", "AUD"])
});
function SettingsPage() {
  const { user, profile, products, seeding, loadSampleData, refreshData } = useInventory();
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      displayName: profile?.displayName || "",
      businessName: profile?.businessName || "",
      currency: profile?.currency || "USD"
    }
  });
  useEffect(() => {
    if (profile) {
      reset({
        displayName: profile.displayName,
        businessName: profile.businessName,
        currency: profile.currency
      });
    }
  }, [profile, reset]);
  const onSubmit = async (values) => {
    if (!user) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateUserSettings(user.uid, {
        displayName: values.displayName,
        businessName: values.businessName,
        currency: values.currency
      });
      await refreshData();
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };
  return <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">Workspace Settings</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure your organization details, reporting currency, and sample data tools.
        </p>
      </div>

      <form
    onSubmit={handleSubmit(onSubmit)}
    className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
  >
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
          <input
    {...register("businessName")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
  />
          {errors.businessName && <p className="text-xs text-red-600 mt-1">{errors.businessName.message}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Operator Display Name
            </label>
            <input
    {...register("displayName")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-500"
  />
            {errors.displayName && <p className="text-xs text-red-600 mt-1">{errors.displayName.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reporting Currency
            </label>
            <select
    {...register("currency")}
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

        <div className="pt-2 flex items-center justify-between border-t border-slate-100">
          <span className="text-xs text-slate-500">
            Account: {user?.email} · Role: {profile?.role ?? "owner"}
          </span>
          <button
    type="submit"
    disabled={saving}
    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-60"
  >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>

        {savedNotice && <p className="text-xs font-medium text-emerald-700">Workspace settings saved.</p>}
      </form>

      {products.length === 0 && <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Load Sample Warehouse Dataset
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Populate 3 suppliers, 8 SKUs, purchase orders, and 40 days of sales history to evaluate forecasting models.
            </p>
          </div>
          <button
    type="button"
    onClick={loadSampleData}
    disabled={seeding}
    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60"
  >
            <Database className="w-3.5 h-3.5" />
            {seeding ? "Loading..." : "Load Sample Data"}
          </button>
        </div>}
    </div>;
}
export {
  SettingsPage
};
