import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { UI } from '../../constants';
import { AppIcon } from '../common/AppIcon';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  placeholderIsOption?: boolean;
  searchable?: boolean;
  fitWidth?: boolean;
  noTruncate?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

export function Select({
  value,
  onChange,
  options,
  placeholder = UI.common.selectPlaceholder,
  placeholderIsOption = false,
  searchable = false,
  fitWidth = false,
  noTruncate = false,
  disabled = false,
  'aria-label': ariaLabel,
  className = '',
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const visibleOptions = useMemo(() => {
    const base = placeholderIsOption ? options : options.filter((o) => o.value !== '');
    if (!searchable || !query.trim()) return base;
    const q = query.trim().toLowerCase();
    return base.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, placeholderIsOption, searchable, query]);

  const selectedOption = options.find((o) => o.value === value);
  const displayLabel = selectedOption ? selectedOption.label : placeholder;
  const isPlaceholder = !selectedOption || (!placeholderIsOption && value === '');

  const measurePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const modalContainer = triggerRef.current.closest('[role="dialog"] > div');
    const modalRect = modalContainer?.getBoundingClientRect();

    const minLeft = modalRect ? modalRect.left + 12 : 8;
    const maxRight = modalRect ? modalRect.right - 12 : window.innerWidth - 8;
    const maxAvailWidth = Math.max(140, maxRight - minLeft);

    const desiredWidth = fitWidth ? Math.max(rect.width, 160) : Math.max(rect.width, 180);
    const width = Math.min(desiredWidth, maxAvailWidth);
    const left = Math.max(minLeft, Math.min(rect.left, maxRight - width));

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const flipUp = spaceBelow < 200 && spaceAbove > spaceBelow;

    if (flipUp) {
      setCoords({
        left,
        width,
        bottom: window.innerHeight - rect.top + 4,
        maxHeight: Math.min(260, Math.max(120, spaceAbove)),
      });
    } else {
      setCoords({
        left,
        width,
        top: rect.bottom + 4,
        maxHeight: Math.min(260, Math.max(120, spaceBelow)),
      });
    }
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    measurePosition();
  }, [open, fitWidth]);

  useEffect(() => {
    if (!open) return undefined;

    const handleScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) {
        return;
      }
      setOpen(false);
    };
    const handleResize = () => measurePosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e: globalThis.KeyboardEvent) => {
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

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const idx = Math.max(0, visibleOptions.findIndex((o) => o.value === value));
        setActiveIndex(idx);
      } else if (e.key === 'ArrowDown') {
        setActiveIndex((prev) => Math.min(visibleOptions.length - 1, prev + 1));
      } else if (e.key === 'ArrowUp') {
        setActiveIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Enter' || e.key === ' ') {
        const chosen = visibleOptions[activeIndex];
        if (chosen) {
          onChange(chosen.value);
          setOpen(false);
          setQuery('');
        }
      }
    }
  };

  return (
    <div className={`${fitWidth ? 'inline-block w-auto' : 'w-full'} ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
          setQuery('');
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`flex items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white pl-3 pr-3.5 text-left text-sm transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100 disabled:text-slate-400 ${
          fitWidth ? 'w-auto min-h-9 py-1.5' : 'w-full min-h-[40px] sm:min-h-[38px] py-2'
        }`}
      >
        <span
          className={`${noTruncate ? 'whitespace-nowrap' : 'truncate'} ${
            isPlaceholder ? 'text-slate-400' : 'text-slate-900'
          }`}
        >
          {displayLabel}
        </span>
        <AppIcon
          name="chevronDown"
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        coords !== null &&
        createPortal(
          <div
            ref={menuRef}
            data-portal-dropdown="true"
            role="listbox"
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
              maxHeight: coords.maxHeight,
              zIndex: 70,
            }}
            className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg overflow-y-auto overscroll-contain"
          >
            {searchable && (
              <div className="p-1 pb-2 sticky top-0 bg-white">
                <input
                  type="text"
                  autoComplete="off"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder={UI.common.searchOptionPlaceholder}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            {visibleOptions.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-500 text-center">
                {UI.common.noSearchResults}
              </div>
            ) : (
              visibleOptions.map((opt, idx) => {
                const selected = opt.value === value;
                const focused = idx === activeIndex;
                return (
                  <button
                    key={opt.value || '__empty__'}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                      setQuery('');
                      triggerRef.current?.focus();
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                      selected
                        ? 'bg-blue-50 text-blue-700 font-medium'
                        : focused
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="leading-snug">{opt.label}</span>
                    {selected && <AppIcon name="check" className="w-4 h-4 shrink-0 text-blue-600" />}
                  </button>
                );
              })
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
