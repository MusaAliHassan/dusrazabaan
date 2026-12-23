import { BookOpen, Dumbbell, List, User } from 'lucide-react';

export type TabId = 'path' | 'practice' | 'phrasebook' | 'profile';

interface BottomNavProps {
  active: TabId;
  onSelect: (tab: TabId) => void;
  dueCount: number;
}

const ITEMS: Array<{ id: TabId; label: string; Icon: typeof List }> = [
  { id: 'path', label: 'Course', Icon: List },
  { id: 'practice', label: 'Review', Icon: Dumbbell },
  { id: 'phrasebook', label: 'Index', Icon: BookOpen },
  { id: 'profile', label: 'Settings', Icon: User },
];

export function BottomNav({ active, onSelect, dueCount }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-[var(--dz-surface)]/95 backdrop-blur-sm border-t border-[var(--dz-border)] pb-safe">
      <div className="max-w-xl mx-auto grid grid-cols-4 px-2 py-1">
        {ITEMS.map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 transition ${
                isActive
                  ? 'text-[var(--dz-primary)]'
                  : 'text-[var(--dz-muted)] hover:text-[var(--dz-text)]'
              }`}
            >
              <div className="relative">
                <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.2 : 1.7} />
                {id === 'practice' && dueCount > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-[var(--dz-accent)] text-white text-[9px] font-bold flex items-center justify-center">
                    {dueCount > 9 ? '9+' : dueCount}
                  </span>
                )}
              </div>
              <span className={`text-[10px] ${isActive ? 'font-bold' : 'font-medium'}`}>
                {label}
              </span>
              {isActive && (
                <span className="w-5 h-[2px] rounded-full bg-[var(--dz-primary)] mt-0.5" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
