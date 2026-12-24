import { UI } from '../../constants';

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = UI.common.loadingRoute }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={message}
      className="space-y-6 py-4 px-1 animate-pulse"
    >
      <span className="sr-only">{message}</span>
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-lg bg-slate-200/80" />
        <div className="h-4 w-72 max-w-full rounded-md bg-slate-200/60" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3"
          >
            <div className="h-4 w-24 rounded bg-slate-200/70" />
            <div className="h-8 w-16 rounded-lg bg-slate-200/90" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 space-y-4">
        <div className="h-5 w-40 rounded bg-slate-200/80" />
        <div className="space-y-2.5">
          <div className="h-4 w-full rounded bg-slate-200/60" />
          <div className="h-4 w-5/6 rounded bg-slate-200/60" />
          <div className="h-4 w-2/3 rounded bg-slate-200/60" />
        </div>
      </div>
    </div>
  );
}
