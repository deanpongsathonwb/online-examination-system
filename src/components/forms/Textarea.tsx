import { forwardRef, useEffect, useRef, type TextareaHTMLAttributes } from 'react';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  autoResize?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ autoResize = true, className = '', onChange, value, ...rest }, ref) => {
    const innerRef = useRef<HTMLTextAreaElement | null>(null);
    const rafRef = useRef<number | null>(null);

    const scheduleResize = () => {
      if (!autoResize) return;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(() => {
        const el = innerRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
      });
    };

    useEffect(() => {
      scheduleResize();
      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
        }
      };
    }, [value]);

    return (
      <textarea
        {...rest}
        ref={(node) => {
          innerRef.current = node;
          if (typeof ref === 'function') {
            ref(node);
          } else if (ref) {
            ref.current = node;
          }
        }}
        value={value}
        autoComplete="off"
        onChange={(e) => {
          scheduleResize();
          onChange?.(e);
        }}
        className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 leading-relaxed focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none ${className}`}
      />
    );
  },
);

Textarea.displayName = 'Textarea';
