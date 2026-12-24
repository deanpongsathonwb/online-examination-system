interface BarItem {
  label: string;
  value: number;
  colorClass?: string;
}

interface BarChartProps {
  items: BarItem[];
  unit?: string;
}

export function SimpleBarChart({ items, unit = '' }: BarChartProps) {
  const max = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = Math.round((item.value / max) * 100);
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>{item.label}</span>
              <span className="tabular-nums text-slate-900">
                {item.value}
                {unit ? ` ${unit}` : ''}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${item.colorClass ?? 'bg-blue-600'}`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface SimpleDonutChartProps {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string | number;
}

export function SimpleDonutChart({ slices, centerLabel, centerValue }: SimpleDonutChartProps) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  let accumulatedOffset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="18"
          />
          {total > 0 &&
            slices.map((slice) => {
              const dashLength = (slice.value / total) * circumference;
              const dashArray = `${dashLength} ${circumference - dashLength}`;
              const dashOffset = -accumulatedOffset;
              accumulatedOffset += dashLength;
              return (
                <circle
                  key={slice.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth="18"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-lg font-bold text-slate-900 tabular-nums">{centerValue}</span>
          <span className="text-[11px] text-slate-500">{centerLabel}</span>
        </div>
      </div>

      <div className="flex-1 space-y-2 w-full">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <div key={slice.label} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="text-slate-700">{slice.label}</span>
              </div>
              <span className="font-semibold text-slate-900 tabular-nums">
                {slice.value} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
