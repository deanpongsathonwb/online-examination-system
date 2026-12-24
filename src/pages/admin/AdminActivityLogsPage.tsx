import { useState } from 'react';
import { AppIcon } from '../../components/common/AppIcon';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { formatThaiDateTime } from '../../utils/date';

export default function AdminActivityLogsPage() {
  const logs = useAppStore((s) => s.activityLogs);
  const users = useAppStore((s) => s.users);
  const [search, setSearch] = useState('');

  const filtered = logs.filter((log) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const actor = users.find((u) => u.id === log.userId);
    return (
      log.action.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q) ||
      (actor?.fullName.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="space-y-6">
      <div className="relative max-w-md">
        <AppIcon
          name="search"
          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
        />
        <input
                autoComplete="off"
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={UI.common.searchPlaceholder}
          className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="activity" title={UI.common.noData} />
      ) : (
        <>
          <div className="md:hidden space-y-3">
            {filtered.slice(0, 60).map((log) => {
              const actor = users.find((u) => u.id === log.userId);
              return (
                <Card key={log.id} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="neutral">{log.action}</Badge>
                    <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatThaiDateTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 leading-snug">
                    {actor?.fullName ?? log.userId}
                  </p>
                  <p className="text-xs text-slate-600 leading-snug">{log.details}</p>
                </Card>
              );
            })}
          </div>

          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[24%]" />
                  <col className="w-[16%]" />
                  <col className="w-[38%]" />
                  <col className="w-[22%]" />
                </colgroup>
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.admin.activityLogs.actor}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.admin.activityLogs.action}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.admin.activityLogs.details}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.admin.activityLogs.timestamp}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.slice(0, 60).map((log) => {
                    const actor = users.find((u) => u.id === log.userId);
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900 leading-snug">
                          {actor?.fullName ?? log.userId}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="neutral">{log.action}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600 leading-snug">{log.details}</td>
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap tabular-nums">
                          {formatThaiDateTime(log.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
