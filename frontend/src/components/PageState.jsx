import { AlertCircle, RefreshCw } from 'lucide-react';

export function PageLoading({ cards = 4 }) {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading workspace data">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: cards }).map((_, idx) => (
          <div key={idx} className="h-28 bg-white border border-slate-200 rounded-xl" />
        ))}
      </div>
      <div className="h-80 bg-white border border-slate-200 rounded-xl" />
    </div>
  );
}

export function PageError({ message, onRetry }) {
  return (
    <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-red-900">Unable to load data</h3>
          <p className="text-xs text-red-700 mt-0.5 break-words">
            {message || 'An unexpected error occurred while loading this view.'}
          </p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap self-start sm:self-auto shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
