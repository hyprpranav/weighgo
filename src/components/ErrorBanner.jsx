import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';

export default function ErrorBanner({ error, onRetry, onDismiss }) {
  if (!error) return null;

  return (
    <div
      role="alert"
      className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-950"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-red-950">{error.title}</h2>
              {error.code ? (
                <span className="rounded bg-red-100 px-2 py-0.5 font-mono text-xs font-medium text-red-800">
                  {error.code}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm font-medium text-red-900">{error.message}</p>
            {error.rawError ? (
              <p className="mt-1 font-mono text-xs text-red-800">Detail: {error.rawError}</p>
            ) : null}
            {Array.isArray(error.steps) && error.steps.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-900">
                {error.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            ) : null}
            {onRetry ? (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-red-700 bg-white px-3 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry Connection
                </button>
              </div>
            ) : null}
          </div>
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error message"
            className="rounded p-1 text-red-800 hover:bg-red-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
