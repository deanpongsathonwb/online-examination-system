import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UI } from '../../constants';
import { AppIcon } from '../common/AppIcon';
import { Select, type SelectOption } from './Select';

interface DateTimePickerProps {
  value: string; // YYYY-MM-DDTHH:mm (Asia/Bangkok local)
  onChange: (value: string) => void;
  dateLabel?: string;
  timeLabel?: string;
}

interface PopoverCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

const TIME_SLOTS: SelectOption[] = Array.from({ length: 48 }, (_, i) => {
  const hrs = String(Math.floor(i / 2)).padStart(2, '0');
  const mins = i % 2 === 0 ? '00' : '30';
  const label = `${hrs}:${mins}`;
  return { value: label, label };
});

export function DateTimePicker({ value, onChange }: DateTimePickerProps) {
  const [datePart, timePart] = useMemo(() => {
    const [d = '', t = ''] = value.split('T');
    return [d, t.slice(0, 5)];
  }, [value]);

  const parsedDate = useMemo(() => {
    if (!datePart) {
      const now = new Date();
      return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
    }
    const [y, m, d] = datePart.split('-').map(Number);
    return {
      year: y || new Date().getFullYear(),
      month: (m ? m - 1 : new Date().getMonth()),
      day: d || 1,
    };
  }, [datePart]);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsedDate.year);
  const [viewMonth, setViewMonth] = useState(parsedDate.month);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const monthOptions: SelectOption[] = useMemo(
    () => UI.common.months.map((label, idx) => ({ value: String(idx), label })),
    [],
  );

  const yearOptions: SelectOption[] = useMemo(() => {
    const curr = new Date().getFullYear();
    return Array.from({ length: 11 }, (_, i) => {
      const gYear = curr - 2 + i;
      return { value: String(gYear), label: `${gYear + 543}` };
    });
  }, []);

  // Fixed 6-week / 42-cell calendar grid
  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    while (cells.length < 42) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const measurePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const modalContainer = triggerRef.current.closest('[role="dialog"] > div');
    const modalRect = modalContainer?.getBoundingClientRect();

    const minLeft = modalRect ? modalRect.left + 12 : 8;
    const maxRight = modalRect ? modalRect.right - 12 : window.innerWidth - 8;
    const width = Math.min(312, Math.max(240, maxRight - minLeft));
    const centeredLeft = rect.left + (rect.width - width) / 2;
    const left = Math.max(minLeft, Math.min(centeredLeft, maxRight - width));

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const flipUp = spaceBelow < 320 && spaceAbove > spaceBelow;

    if (flipUp) {
      setCoords({
        left,
        width,
        bottom: window.innerHeight - rect.top + 4,
        maxHeight: Math.min(360, Math.max(200, spaceAbove)),
      });
    } else {
      setCoords({
        left,
        width,
        top: rect.bottom + 4,
        maxHeight: Math.min(360, Math.max(200, spaceBelow)),
      });
    }
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    setViewYear(parsedDate.year);
    setViewMonth(parsedDate.month);
    measurePosition();
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (
        popoverRef.current?.contains(target) ||
        target?.closest('[data-portal-dropdown="true"]')
      ) {
        return;
      }
      setOpen(false);
    };
    const handleResize = () => measurePosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target) ||
        target?.closest('[data-portal-dropdown="true"]')
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const formattedDateDisplay = datePart
    ? `${parsedDate.day} ${UI.common.months[parsedDate.month]} ${parsedDate.year + 543}`
    : UI.common.datePlaceholder;

  const handleSelectDay = (day: number) => {
    const yyyy = String(viewYear).padStart(4, '0');
    const mm = String(viewMonth + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const nextTime = timePart || '09:00';
    onChange(`${yyyy}-${mm}-${dd}T${nextTime}`);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {/* Date Picker Trigger */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[40px] sm:min-h-[38px] flex items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white pl-3 pr-3.5 py-2 text-left text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
      >
        <span className={`truncate ${datePart ? 'text-slate-900' : 'text-slate-400'}`}>
          {formattedDateDisplay}
        </span>
        <AppIcon name="calendar" className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {/* 24-hour Time Picker */}
      <Select
        value={timePart}
        onChange={(nextTime) => {
          const fallbackDate =
            datePart ||
            `${parsedDate.year}-${String(parsedDate.month + 1).padStart(2, '0')}-${String(
              parsedDate.day,
            ).padStart(2, '0')}`;
          onChange(`${fallbackDate}T${nextTime}`);
        }}
        options={TIME_SLOTS}
        placeholder={UI.common.timePlaceholder}
        placeholderIsOption={false}
      />

      {open &&
        coords !== null &&
        createPortal(
          <div
            ref={popoverRef}
            data-portal-dropdown="true"
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
              maxHeight: coords.maxHeight,
              zIndex: 60,
            }}
            className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between gap-1.5 mb-2">
              <Select
                fitWidth
                noTruncate
                value={String(viewMonth)}
                onChange={(m) => setViewMonth(Number(m))}
                options={monthOptions}
              />
              <Select
                fitWidth
                noTruncate
                value={String(viewYear)}
                onChange={(y) => setViewYear(Number(y))}
                options={yearOptions}
              />
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 mb-1">
              {UI.common.weekdaysShort.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {calendarCells.map((day, idx) => {
                if (day === null) {
                  return <div key={`empty-${idx}`} className="h-7" />;
                }
                const isSelected =
                  Boolean(datePart) &&
                  parsedDate.year === viewYear &&
                  parsedDate.month === viewMonth &&
                  parsedDate.day === day;
                return (
                  <button
                    key={`day-${day}`}
                    type="button"
                    onClick={() => handleSelectDay(day)}
                    className={`h-7 rounded-lg font-medium transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
