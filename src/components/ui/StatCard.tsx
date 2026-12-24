import type { IconId } from '../../constants/icons';
import { AppIcon } from '../common/AppIcon';
import { Card } from './Card';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: IconId;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate';
}

const TONE_MAP = {
  blue: 'bg-blue-50 text-blue-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
  slate: 'bg-slate-100 text-slate-600',
};

export function StatCard({ label, value, icon, tone = 'blue' }: StatCardProps) {
  return (
    <Card className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
      </div>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${TONE_MAP[tone]}`}>
        <AppIcon name={icon} className="w-5 h-5" />
      </div>
    </Card>
  );
}
