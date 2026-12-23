import { Compass, Dumbbell, BookMarked, User } from 'lucide-react';

export type TabId = 'path' | 'practice' | 'phrasebook' | 'profile';

interface BottomNavProps {
  active: TabId;
  onSelect: (tab: TabId) => void;
  dueCount: number;
}

const ITEMS: Array<{ id: TabId; label: string; Icon: typeof Compass }> = [
  { id: 'path', label: 'Path', Icon: Compass },
  { id: 'practice', label: 'Practice', Icon: Dumbbell },
  { id: 'phrasebook', label: 'Phrasebook', Icon: BookMarked },
  { id: 'profile', label: 'Profile', Icon: User },
];

export function BottomNav({ active, onSelect, dueCount }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-[var(--dz-surface)]/95 backdrop-blur-md border-t-2 border-[var(--dz-border)] pb-safe">
      <div className="max-w-xl mx-auto grid grid-cols-4 px-2 py-1.5">
        {ITEMS.map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
                isActive
                  ? 'text-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60'
                  : 'text-[var(--dz-muted)] hover:text-[var(--dz-text)]'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.6 : 2} />
                {id === 'practice' && dueCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                    {dueCount > 9 ? '9+' : dueCount}
                  </span>
                )}
              </div>
              <span className={`text-[10px] font-extrabold tracking-wide ${isActive ? '' : 'opacity-80'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
