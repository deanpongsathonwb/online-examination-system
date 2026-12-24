import { useState } from 'react';
import { AppIcon } from '../../components/common/AppIcon';
import { SimpleBarChart, SimpleDonutChart } from '../../components/common/SimpleCharts';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Select } from '../../components/forms/Select';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import { formatDurationSeconds, formatThaiDateTime } from '../../utils/date';
import { exportToCsv, printHtmlReport } from '../../utils/export';
import { formatPercent } from '../../utils/format';

export default function TeacherReportsPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const currentUser = useAppStore((s) => s.users.find((u) => u.id === currentUserId));
  const allExams = useAppStore((s) => s.exams);
  const courses = useAppStore((s) => s.courses);
  const users = useAppStore((s) => s.users);
  const submissions = useAppStore((s) => s.submissions);
  const systemOwner = useAppStore((s) => s.settings.systemOwner);
  const pushToast = useUiStore((s) => s.pushToast);

  const visibleExams =
    currentUser?.role === 'admin'
      ? allExams
      : allExams.filter((e) => e.teacherId === currentUserId);

  const [selectedCourseId, setSelectedCourseId] = useState('all');
  const [selectedExamId, setSelectedExamId] = useState('all');
  const [isExporting, setIsExporting] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  const filteredExams = visibleExams.filter(
    (e) => selectedCourseId === 'all' || e.courseId === selectedCourseId,
  );
  const targetExamIds = new Set(
    selectedExamId === 'all' ? filteredExams.map((e) => e.id) : [selectedExamId],
  );

  const gradedSubs = submissions.filter(
    (s) => targetExamIds.has(s.examId) && s.status === 'graded' && s.percentage !== null,
  );

  const passedCount = gradedSubs.filter((s) => s.passed === true).length;
  const failedCount = gradedSubs.filter((s) => s.passed === false).length;
  const percentages = gradedSubs.map((s) => s.percentage ?? 0);
  const avg = percentages.length
    ? percentages.reduce((a, b) => a + b, 0) / percentages.length
    : null;
  const maxPct = percentages.length ? Math.max(...percentages) : null;
  const minPct = percentages.length ? Math.min(...percentages) : null;
  const passRate = gradedSubs.length > 0 ? (passedCount / gradedSubs.length) * 100 : null;

  const distribution = [
    { label: '0 - 49%', value: percentages.filter((p) => p < 50).length, colorClass: 'bg-rose-500' },
    {
      label: '50 - 69%',
      value: percentages.filter((p) => p >= 50 && p < 70).length,
      colorClass: 'bg-amber-500',
    },
    {
      label: '70 - 84%',
      value: percentages.filter((p) => p >= 70 && p < 85).length,
      colorClass: 'bg-blue-500',
    },
    {
      label: '85 - 100%',
      value: percentages.filter((p) => p >= 85).length,
      colorClass: 'bg-emerald-500',
    },
  ];

  const handleExportCsv = () => {
    if (gradedSubs.length === 0) {
      pushToast('warning', UI.common.noData);
      return;
    }
    const headers = [
      UI.teacher.grading.examineeName,
      UI.teacher.table.examTitle,
      UI.student.resultDetail.scoreLabel,
      UI.student.resultDetail.percentageLabel,
      UI.common.status,
      UI.student.resultDetail.timeUsedLabel,
    ];
    const rows = gradedSubs.map((sub) => {
      const st = users.find((u) => u.id === sub.studentId);
      const ex = allExams.find((e) => e.id === sub.examId);
      return [
        st?.fullName ?? '',
        ex?.title ?? '',
        `${sub.totalScore ?? 0}/${sub.maxScore}`,
        formatPercent(sub.percentage),
        sub.passed ? UI.student.resultDetail.passLabel : UI.student.resultDetail.failLabel,
        formatDurationSeconds(sub.durationSeconds),
      ];
    });
    setIsExporting(true);
    try {
      const ok = exportToCsv('exam-report.csv', headers, rows);
      if (ok) {
        pushToast('success', UI.common.exportSuccess);
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    if (gradedSubs.length === 0) {
      pushToast('warning', UI.common.noData);
      return;
    }
    setIsPrinting(true);
    try {
      const rowsHtml = gradedSubs
        .map((sub) => {
          const st = users.find((u) => u.id === sub.studentId);
          const ex = allExams.find((e) => e.id === sub.examId);
          return `<tr>
            <td>${st?.fullName ?? ''}</td>
            <td>${ex?.title ?? ''}</td>
            <td class="num">${sub.totalScore ?? 0}/${sub.maxScore}</td>
            <td class="num">${formatPercent(sub.percentage)}</td>
            <td>${sub.passed ? UI.student.resultDetail.passLabel : UI.student.resultDetail.failLabel}</td>
          </tr>`;
        })
        .join('');
      const ok = printHtmlReport({
        title: UI.teacher.reports.title,
        systemName: UI.system.name,
        systemOwner,
        generatedAtLabel: UI.common.reportGeneratedAt,
        generatedAtValue: formatThaiDateTime(new Date().toISOString()),
        preparedByLabel: UI.common.reportPreparedBy,
        preparedByValue: currentUser?.fullName ?? UI.common.dash,
        orientation: 'landscape',
        bodyHtml: `<h1>${UI.teacher.reports.title}</h1>
         <div class="summary-grid">
           <div class="summary-card"><div class="summary-label">${UI.teacher.reports.examineeCount}</div><div class="summary-value">${gradedSubs.length}</div></div>
           <div class="summary-card"><div class="summary-label">${UI.teacher.reports.averageScore}</div><div class="summary-value">${formatPercent(avg)}</div></div>
           <div class="summary-card"><div class="summary-label">${UI.teacher.reports.highestScore}</div><div class="summary-value">${formatPercent(maxPct)}</div></div>
           <div class="summary-card"><div class="summary-label">${UI.teacher.reports.passRate}</div><div class="summary-value">${formatPercent(passRate)}</div></div>
         </div>
         <table>
           <thead><tr><th>${UI.teacher.grading.examineeName}</th><th>${UI.teacher.table.examTitle}</th><th>${UI.student.resultDetail.scoreLabel}</th><th>${UI.student.resultDetail.percentageLabel}</th><th>${UI.common.status}</th></tr></thead>
           <tbody>${rowsHtml}</tbody>
         </table>`,
      });
      if (!ok) {
        pushToast('warning', UI.common.popupBlocked);
      }
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filters & Export */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto lg:flex lg:items-center">
          <div className="w-full lg:w-64">
            <Select
              searchable
              placeholderIsOption
              value={selectedCourseId}
              onChange={(val) => {
                setSelectedCourseId(val);
                setSelectedExamId('all');
              }}
              options={[
                { value: 'all', label: `${UI.teacher.reports.filterCourse}: ${UI.common.all}` },
                ...courses.map((c) => ({ value: c.id, label: `${c.code} ${c.name}` })),
              ]}
            />
          </div>

          <div className="w-full lg:w-72">
            <Select
              searchable
              placeholderIsOption
              value={selectedExamId}
              onChange={setSelectedExamId}
              options={[
                { value: 'all', label: `${UI.teacher.reports.filterExam}: ${UI.common.all}` },
                ...filteredExams.map((e) => ({ value: e.id, label: e.title })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full lg:w-auto">
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            isLoading={isExporting}
            loadingText={UI.common.exportingCsv}
            onClick={handleExportCsv}
          >
            <AppIcon name="download" className="w-4 h-4" />
            <span>{UI.common.exportCsv}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            isLoading={isPrinting}
            loadingText={UI.common.preparingReport}
            onClick={handlePrint}
          >
            <AppIcon name="fileText" className="w-4 h-4" />
            <span>{UI.common.printReport}</span>
          </Button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={UI.teacher.reports.examineeCount}
          value={gradedSubs.length}
          icon="users"
          tone="blue"
        />
        <StatCard
          label={UI.teacher.reports.averageScore}
          value={formatPercent(avg)}
          icon="trendingUp"
          tone="emerald"
        />
        <StatCard
          label={UI.teacher.reports.highestScore}
          value={formatPercent(maxPct)}
          icon="award"
          tone="amber"
        />
        <StatCard
          label={UI.teacher.reports.lowestScore}
          value={formatPercent(minPct)}
          icon="barChart"
          tone="rose"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h3 className="text-base font-bold text-slate-900 mb-4">
            {UI.teacher.reports.scoreDistributionTitle}
          </h3>
          <SimpleBarChart items={distribution} unit={UI.common.peopleUnit} />
        </Card>

        <Card>
          <h3 className="text-base font-bold text-slate-900 mb-4">
            {UI.teacher.reports.passFailRatioTitle}
          </h3>
          <SimpleDonutChart
            centerLabel={UI.teacher.reports.passRate}
            centerValue={formatPercent(passRate)}
            slices={[
              { label: UI.teacher.reports.passedCount, value: passedCount, color: '#10b981' },
              { label: UI.teacher.reports.failedCount, value: failedCount, color: '#f43f5e' },
            ]}
          />
        </Card>
      </div>

      {/* Student Performance Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900">
            {UI.teacher.reports.studentPerformanceTitle}
          </h3>
        </div>
        {gradedSubs.length === 0 ? (
          <div className="p-6">
            <EmptyState icon="barChart" title={UI.common.noData} />
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-200">
              {gradedSubs.slice(0, 30).map((sub) => {
                const st = users.find((u) => u.id === sub.studentId);
                const ex = allExams.find((e) => e.id === sub.examId);
                return (
                  <div key={sub.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 leading-snug">{st?.fullName}</span>
                      <Badge variant={sub.passed ? 'success' : 'danger'}>
                        {sub.passed
                          ? UI.student.resultDetail.passLabel
                          : UI.student.resultDetail.failLabel}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600 leading-snug">{ex?.title}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                      <span>{sub.totalScore}/{sub.maxScore} ({formatPercent(sub.percentage)})</span>
                      <span>{formatDurationSeconds(sub.durationSeconds)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-hidden">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[24%] xl:w-[22%]" />
                  <col className="w-[34%] xl:w-[29%]" />
                  <col className="w-[14%] xl:w-[12%]" />
                  <col className="w-[14%] xl:w-[12%]" />
                  <col className="hidden xl:table-column xl:w-[13%]" />
                  <col className="w-[14%] xl:w-[12%]" />
                </colgroup>
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">{UI.teacher.grading.examineeName}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{UI.teacher.table.examTitle}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{UI.student.resultDetail.scoreLabel}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{UI.student.resultDetail.percentageLabel}</th>
                    <th className="px-4 py-3 whitespace-nowrap hidden xl:table-cell">{UI.student.resultDetail.timeUsedLabel}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{UI.common.status}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {gradedSubs.slice(0, 30).map((sub) => {
                    const st = users.find((u) => u.id === sub.studentId);
                    const ex = allExams.find((e) => e.id === sub.examId);
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900 leading-snug">{st?.fullName}</td>
                        <td className="px-4 py-3 text-slate-600 leading-snug">{ex?.title}</td>
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                          {sub.totalScore}/{sub.maxScore}
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums whitespace-nowrap">
                          {formatPercent(sub.percentage)}
                        </td>
                        <td className="px-4 py-3 text-slate-500 tabular-nums whitespace-nowrap hidden xl:table-cell">
                          {formatDurationSeconds(sub.durationSeconds)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={sub.passed ? 'success' : 'danger'}>
                            {sub.passed
                              ? UI.student.resultDetail.passLabel
                              : UI.student.resultDetail.failLabel}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
