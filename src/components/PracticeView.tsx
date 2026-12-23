import { Heart, RefreshCw, Home, BookOpen, Feather, Sparkles } from 'lucide-react';
import type { CurriculumData, UserProgress } from '../types';

interface PracticeViewProps {
  curriculum: CurriculumData;
  progress: UserProgress;
  dueSentenceIds: string[];
  onStartPractice: (label: string, sentenceIds: string[], restoreHeart: boolean) => void;
}

export function PracticeView({
  curriculum,
  progress,
  dueSentenceIds,
  onStartPractice,
}: PracticeViewProps) {
  const all = Object.values(curriculum.sentences);
  const homeIds = all.filter((s) => ['ahval', 'home', 'food', 'parenting', 'family', 'life'].includes(s.domain)).map((s) => s.id);
  const majalisIds = all.filter((s) => ['majalis', 'masaib'].includes(s.domain)).map((s) => s.id);
  const poetryIds = all.filter((s) => s.domain === 'poetry').map((s) => s.id);
  const grammarIds = all.filter((s) => s.domain === 'grammar' || s.grammarTags.includes('izafat') || s.grammarTags.includes('ne-past')).map((s) => s.id);

  const reviewIds = dueSentenceIds.length > 0 ? dueSentenceIds : all.map((s) => s.id);

  return (
    <div className="max-w-xl mx-auto px-3.5 pb-28 pt-4 space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold">Practice & Review</h1>
        <p className="text-xs text-[var(--dz-muted)] mt-0.5">
          Revisit weak sentences, rebuild hearts, or focus on a listening context.
        </p>
      </div>

      {/* Restore Heart Card */}
      {progress.hearts < progress.maxHearts && (
        <div className="rounded-2xl bg-gradient-to-r from-rose-600 to-pink-600 text-white p-4 flex items-center justify-between gap-3 shadow-md">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Heart className="w-6 h-6 fill-white" />
            </div>
            <div>
              <p className="font-extrabold text-sm">Restore a Heart ({progress.hearts}/{progress.maxHearts})</p>
              <p className="text-xs text-white/85 mt-0.5">Short mixed review — no heart loss inside practice!</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onStartPractice('Restore a Heart', reviewIds, true)}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-white text-rose-700 text-xs font-extrabold active:scale-95 transition"
          >
            Start
          </button>
        </div>
      )}

      {/* Spaced Repetition Review */}
      <button
        type="button"
        onClick={() => onStartPractice('Spaced Review', reviewIds, false)}
        className="dz-card w-full p-4 text-left flex items-center gap-4 hover:border-[var(--dz-primary)] active:scale-[0.99] transition"
      >
        <div className="w-12 h-12 rounded-2xl bg-teal-100 dark:bg-teal-950/70 text-[var(--dz-primary)] flex items-center justify-center shrink-0">
          <RefreshCw className="w-6 h-6" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <p className="font-extrabold text-base">Due for Review</p>
            {dueSentenceIds.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold">
                {dueSentenceIds.length} due
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--dz-muted)] mt-0.5">
            {dueSentenceIds.length > 0
              ? 'Refresh sentences your memory is about to forget.'
              : 'All caught up! Tap anytime for a surprise mixed drill.'}
          </p>
        </div>
      </button>

      {/* Focused Context Decks */}
      <div className="pt-2 space-y-2.5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--dz-muted)]">Focus Decks</p>

        <DeckCard
          icon={<Home className="w-5 h-5" />}
          iconBg="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
          title="Household & Kids Urdu"
          subtitle={`${homeIds.length} everyday speaking & parenting sentences`}
          onClick={() => onStartPractice('Household & Kids', homeIds, false)}
        />
        <DeckCard
          icon={<Sparkles className="w-5 h-5" />}
          iconBg="bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300"
          title="Grammar in Context"
          subtitle={`${grammarIds.length} sentences highlighting ne, izāfat, āp/tum & blanks`}
          onClick={() => onStartPractice('Grammar in Context', grammarIds, false)}
        />
        <DeckCard
          icon={<BookOpen className="w-5 h-5" />}
          iconBg="bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
          title="Majālis & Maṣā'ib Listening"
          subtitle={`${majalisIds.length} formal sermons, mourning & Karbala phrases`}
          onClick={() => onStartPractice('Majālis & Maṣā\'ib', majalisIds, false)}
        />
        <DeckCard
          icon={<Feather className="w-5 h-5" />}
          iconBg="bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
          title="Poetry & Sha'irī"
          subtitle={`${poetryIds.length} classic imagery lines & poetic izāfats`}
          onClick={() => onStartPractice('Poetry & Sha\'irī', poetryIds, false)}
        />
      </div>
    </div>
  );
}

function DeckCard({
  icon,
  iconBg,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="dz-card w-full p-4 text-left flex items-center gap-3.5 hover:border-[var(--dz-primary)] active:scale-[0.99] transition"
    >
      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${iconBg}`}>{icon}</div>
      <div>
        <p className="font-extrabold text-sm">{title}</p>
        <p className="text-xs text-[var(--dz-muted)] mt-0.5">{subtitle}</p>
      </div>
    </button>
  );
}
