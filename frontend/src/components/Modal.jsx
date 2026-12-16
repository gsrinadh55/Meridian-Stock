import { useEffect } from "react";
import { X } from "lucide-react";
function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = "max-w-xl"
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);
  if (!open) return null;
  return <div
    className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/50 overflow-y-auto"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-title"
  >
      <div
    className={`w-full ${maxWidthClass} bg-white border border-slate-200 rounded-xl shadow-xl my-auto overflow-hidden`}
  >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="modal-title" className="font-display text-base font-semibold text-slate-900">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
    type="button"
    onClick={onClose}
    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors shrink-0"
    aria-label="Close modal"
  >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>;
}
export {
  Modal
};
