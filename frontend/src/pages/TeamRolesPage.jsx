import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Edit2, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { useInventory } from "../context/InventoryContext";
import { Modal } from "../components/Modal";
import { PageError, PageLoading } from "../components/PageState";
import { deleteTeamMember, saveTeamMember } from "../lib/firestoreService";
const memberFormSchema = z.object({
  name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email is required").max(180),
  role: z.enum(["owner", "manager", "staff", "viewer"]),
  department: z.string().trim().max(80),
  status: z.enum(["active", "invited", "suspended"])
});
function TeamRolesPage() {
  const { user, profile, teamMembers, roleMatrix, loadingData, errorMessage, refreshData } = useInventory();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pageError, setPageError] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(memberFormSchema),
    defaultValues: {
      name: "",
      email: "",
      role: "staff",
      department: "Warehouse Operations",
      status: "active"
    }
  });
  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    reset({
      name: "",
      email: "",
      role: "staff",
      department: "Warehouse Operations",
      status: "invited"
    });
    setModalOpen(true);
  };
  const openEdit = (member) => {
    setEditing(member);
    setFormError(null);
    reset({
      name: member.name,
      email: member.email,
      role: member.role,
      department: member.department,
      status: member.status
    });
    setModalOpen(true);
  };
  const onSubmit = async (values) => {
    if (!user) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await saveTeamMember(user.uid, values, editing?.id);
      setModalOpen(false);
      await refreshData();
    } catch (err) {
      const msg = err?.response?.data?.error || (err instanceof Error ? err.message : "Failed to save team member.");
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };
  const handleDelete = async (member) => {
    if (!user) return;
    setSubmitting(true);
    setPageError(null);
    try {
      await deleteTeamMember(user.uid, member);
      await refreshData();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to remove team member.");
    } finally {
      setSubmitting(false);
    }
  };
  if (loadingData && !profile) {
    return <PageLoading cards={2} />;
  }
  if (errorMessage && !profile) {
    return <PageError message={errorMessage} onRetry={() => refreshData()} />;
  }
  return <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Team & Role Management</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Assign role-based permissions across warehouse staff, purchasing managers, and analysts.
          </p>
        </div>

        <button
    type="button"
    onClick={openCreate}
    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg self-start sm:self-auto whitespace-nowrap"
  >
          <Plus className="w-4 h-4" />
          Add Team Member
        </button>
      </div>

      {pageError && <PageError message={pageError} />}
      {
    /* Team Directory Table */
  }
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-700" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Workspace Directory ({teamMembers.length + 1})
            </h3>
          </div>
          <span className="text-xs text-slate-500">Enforced via Express RBAC middleware</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Member</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {
    /* Primary Workspace Owner Row */
  }
              <tr className="bg-slate-50/40">
                <td className="py-3 px-5">
                  <p className="font-medium text-slate-900">
                    {profile?.displayName || user?.displayName} (You)
                  </p>
                  <p className="text-xs text-slate-500">{profile?.email || user?.email}</p>
                </td>
                <td className="py-3 px-4 text-slate-700">Executive / Primary</td>
                <td className="py-3 px-4 text-xs font-semibold text-slate-900 capitalize">
                  {profile?.role ?? "owner"}
                </td>
                <td className="py-3 px-4 text-xs font-semibold text-emerald-700">Active</td>
                <td className="py-3 px-5 text-right text-xs text-slate-400">Primary Owner</td>
              </tr>

              {teamMembers.map((member) => <tr key={member.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-5">
                    <p className="font-medium text-slate-900">{member.name}</p>
                    <p className="text-xs text-slate-500">{member.email}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{member.department || "Operations"}</td>
                  <td className="py-3 px-4 text-xs font-semibold text-slate-900 capitalize">
                    {member.role}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold capitalize">
                    <span
    className={member.status === "active" ? "text-emerald-700" : member.status === "invited" ? "text-amber-700" : "text-red-700"}
  >
                      {member.status}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
    type="button"
    onClick={() => openEdit(member)}
    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
    title="Edit member"
  >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
    type="button"
    onClick={() => handleDelete(member)}
    disabled={submitting}
    className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md"
    title="Remove member"
  >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>)}
            </tbody>
          </table>
        </div>
      </div>

      {
    /* Role Permission Matrix from Express /api/team/roles */
  }
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-slate-700" />
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Role-Based Authorization Matrix
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {roleMatrix.map((spec) => <div key={spec.role} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
              <p className="font-display text-sm font-semibold text-slate-900">{spec.label}</p>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{spec.description}</p>
              <ul className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-700">
                {spec.permissions.map((perm) => <li key={perm} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{perm}</span>
                  </li>)}
              </ul>
            </div>)}
        </div>
      </div>

      <Modal
    open={modalOpen}
    onClose={() => setModalOpen(false)}
    title={editing ? `Edit ${editing.name}` : "Add Team Member"}
    subtitle="Validated via Express RBAC API and recorded in the workspace audit log."
  >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {formError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
    {...register("name")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
  />
              {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
    type="email"
    {...register("email")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
  />
              {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <select
    {...register("role")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
  >
                <option value="owner">Owner</option>
                <option value="manager">Manager</option>
                <option value="staff">Staff</option>
                <option value="viewer">Viewer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
    {...register("status")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
  >
                <option value="active">Active</option>
                <option value="invited">Invited</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
    {...register("department")}
    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
  />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
    type="button"
    onClick={() => setModalOpen(false)}
    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
  >
              Cancel
            </button>
            <button
    type="submit"
    disabled={submitting}
    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-60"
  >
              {submitting ? "Saving..." : editing ? "Update Member" : "Add Member"}
            </button>
          </div>
        </form>
      </Modal>
    </div>;
}
export {
  TeamRolesPage
};
