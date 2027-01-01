import { ArrowUpDown, ChevronDown } from 'lucide-react';
import { ARCHIVE_SORT_OPTIONS } from '../../lib/constants';

export default function ArchiveSortBar({ sortBy, onSortChange }) {
  return (
    <div className="relative min-w-0">
      <ArrowUpDown
        size={13}
        aria-hidden="true"
        className="hidden sm:block absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
      />
      <select
        id="archive-sort"
        name="sort"
        value={sortBy}
        onChange={(e) => onSortChange(e.target.value)}
        aria-label="Sort archived posts"
        title="Sort archived posts"
        className="h-10 w-full sm:w-auto pl-2.5 sm:pl-8 pr-7 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-text-dim)] focus:border-[var(--color-text-dim)] text-[11px] font-mono uppercase tracking-[0.04em] text-[var(--color-text)] appearance-none cursor-pointer transition-colors"
      >
        {ARCHIVE_SORT_OPTIONS.map(({ value, label }) => (
          <option
            key={value}
            value={value}
            className="bg-[var(--color-surface-2)] text-[var(--color-text)]"
          >
            {label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={13}
        aria-hidden="true"
        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
      />
    </div>
  );
}
