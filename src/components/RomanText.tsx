import type { ScriptMode } from '../types';

interface RomanTextProps {
  marked: string;
  plain: string;
  mode: ScriptMode;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  secondaryClassName?: string;
  inline?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<RomanTextProps['size']>, { primary: string; secondary: string }> = {
  xs: { primary: 'text-xs font-bold', secondary: 'text-[10px] font-medium' },
  sm: { primary: 'text-sm font-bold', secondary: 'text-xs font-medium' },
  md: { primary: 'text-base font-bold', secondary: 'text-xs font-medium' },
  lg: { primary: 'text-lg font-extrabold leading-snug', secondary: 'text-sm font-semibold' },
  xl: { primary: 'text-xl font-extrabold leading-snug', secondary: 'text-sm font-semibold' },
  '2xl': { primary: 'text-2xl font-extrabold leading-tight', secondary: 'text-base font-semibold' },
};

export function RomanText({
  marked,
  plain,
  mode,
  size = 'md',
  className = '',
  secondaryClassName = '',
  inline = false,
}: RomanTextProps) {
  const s = SIZE_CLASSES[size];
  const identical = marked.trim() === plain.trim();

  if (mode === 'marked') {
    return <span className={`${s.primary} ${className}`}>{marked}</span>;
  }
  if (mode === 'plain') {
    return <span className={`${s.primary} ${className}`}>{plain}</span>;
  }

  if (identical) {
    return <span className={`${s.primary} ${className}`}>{plain}</span>;
  }

  if (inline) {
    return (
      <span className={`inline-flex flex-wrap items-baseline gap-x-1.5 ${className}`}>
        <span className={s.primary}>{marked}</span>
        <span className={`${s.secondary} text-[var(--dz-muted)] ${secondaryClassName}`}>({plain})</span>
      </span>
    );
  }

  return (
    <span className={`flex flex-col ${className}`}>
      <span className={s.primary}>{marked}</span>
      <span className={`${s.secondary} text-[var(--dz-muted)] mt-0.5 ${secondaryClassName}`}>{plain}</span>
    </span>
  );
}
