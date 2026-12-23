import type { ScriptMode } from '../types';

interface RomanTextProps {
  marked: string;
  plain: string;
  mode: ScriptMode;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  secondaryClassName?: string;
  inline?: boolean;
  serif?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<RomanTextProps['size']>, { primary: string; secondary: string }> = {
  xs: { primary: 'text-xs font-semibold', secondary: 'text-[10px] font-normal' },
  sm: { primary: 'text-sm font-semibold', secondary: 'text-xs font-normal' },
  md: { primary: 'text-base font-semibold', secondary: 'text-xs font-normal' },
  lg: { primary: 'text-lg font-semibold leading-snug', secondary: 'text-sm font-normal' },
  xl: { primary: 'text-xl font-semibold leading-snug', secondary: 'text-sm font-normal' },
  '2xl': { primary: 'text-2xl font-semibold leading-tight', secondary: 'text-[15px] font-normal' },
};

export function RomanText({
  marked,
  plain,
  mode,
  size = 'md',
  className = '',
  secondaryClassName = '',
  inline = false,
  serif = true,
}: RomanTextProps) {
  const s = SIZE_CLASSES[size];
  const fontCls = serif ? 'font-serif-urdu' : '';
  const identical = marked.trim() === plain.trim();

  if (mode === 'marked') {
    return <span className={`${fontCls} ${s.primary} ${className}`}>{marked}</span>;
  }
  if (mode === 'plain') {
    return <span className={`${fontCls} ${s.primary} ${className}`}>{plain}</span>;
  }
  if (identical) {
    return <span className={`${fontCls} ${s.primary} ${className}`}>{plain}</span>;
  }

  if (inline) {
    return (
      <span className={`inline-flex flex-wrap items-baseline gap-x-1.5 ${className}`}>
        <span className={`${fontCls} ${s.primary}`}>{marked}</span>
        <span className={`${s.secondary} text-[var(--dz-muted)] ${secondaryClassName}`}>({plain})</span>
      </span>
    );
  }

  return (
    <span className={`flex flex-col ${className}`}>
      <span className={`${fontCls} ${s.primary}`}>{marked}</span>
      <span className={`${s.secondary} text-[var(--dz-muted)] mt-0.5 ${secondaryClassName}`}>{plain}</span>
    </span>
  );
}
