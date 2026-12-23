import { ChevronRight } from 'lucide-react';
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
    <div className="max-w-xl mx-auto px-4 pb-28 pt-5 space-y-6">
      <div className="border-b border-[var(--dz-border)] pb-3">
        <h1 className="font-serif-urdu text-2xl font-bold">Review</h1>
        <p className="text-xs text-[var(--dz-muted)] mt-0.5">
          Revisit weak sentences, restore hearts, or drill a specific topic.
        </p>
      </div>

      {progress.hearts < progress.maxHearts && (
        <div className="dz-card border-[var(--dz-danger)]/40 bg-[var(--dz-danger-soft)]/60 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Restore a heart ({progress.hearts}/{progress.maxHearts})</p>
            <p className="text-xs text-[var(--dz-muted)] mt-0.5">No hearts are lost during review drills.</p>
          </div>
          <button
            type="button"
            onClick={() => onStartPractice('Restore a heart', reviewIds, true)}
            className="dz-btn dz-btn-primary px-3.5 py-2 text-xs shrink-0"
          >
            Start
          </button>
        </div>
      )}

      <div className="dz-card divide-y divide-[var(--dz-border)] overflow-hidden">
        <ReviewRow
          title="Spaced review"
          subtitle={dueSentenceIds.length > 0 ? `${dueSentenceIds.length} sentences due` : 'All caught up. Tap for a mixed set.'}
          onClick={() => onStartPractice('Spaced review', reviewIds, false)}
        />
        <ReviewRow
          title="Home and kids"
          subtitle={`${homeIds.length} daily speaking sentences`}
          onClick={() => onStartPractice('Home and kids', homeIds, false)}
        />
        <ReviewRow
          title="Grammar in context"
          subtitle={`${grammarIds.length} sentences with ne, izāfat, and āp/tum`}
          onClick={() => onStartPractice('Grammar in context', grammarIds, false)}
        />
        <ReviewRow
          title="Majālis and maṣā'ib"
          subtitle={`${majalisIds.length} sermon and mourning sentences`}
          onClick={() => onStartPractice('Majālis and maṣā\'ib', majalisIds, false)}
        />
        <ReviewRow
          title="Poetry"
          subtitle={`${poetryIds.length} couplet and imagery lines`}
          onClick={() => onStartPractice('Poetry', poetryIds, false)}
        />
      </div>
    </div>
  );
}

function ReviewRow({ title, subtitle, onClick }: { title: string; subtitle: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-[var(--dz-surface-alt)]/60 transition"
    >
      <div>
        <p className="font-serif-urdu text-base font-semibold">{title}</p>
        <p className="text-xs text-[var(--dz-muted)] mt-0.5">{subtitle}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-[var(--dz-muted)] shrink-0" />
    </button>
  );
}
