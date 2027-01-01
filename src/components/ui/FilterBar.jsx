import { useState, useEffect, useRef } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { CONTENT_TYPES, CONTENT_TYPE_LIST } from '../../lib/constants';

export default function FilterBar({
  selectedType,
  onTypeChange,
  selectedSubject,
  onSubjectChange,
  subjects = [],
  hideTypeFilter = false,
  compact = true,
  onReset,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const activeCount = (selectedType && !hideTypeFilter ? 1 : 0) + (selectedSubject ? 1 : 0);

  // Close popover on outside click or Escape key (returning focus to trigger)
  useEffect(() => {
    if (!open || !compact) return;

    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, compact]);

  const handleClearAll = () => {
    if (onReset) {
      onReset();
    } else {
      if (!hideTypeFilter) onTypeChange(null);
      onSubjectChange(null);
    }
  };

  if (!compact) {
    return (
      <div className="flex flex-col gap-2">
        {!hideTypeFilter && (
          <div className="flex gap-1.5 overflow-x-auto sm:flex-wrap touch-scroll py-0.5 -mx-4 px-4 sm:mx-0 sm:px-0">
            <FilterChip
              label="All"
              active={!selectedType}
              onClick={() => onTypeChange(null)}
            />
            {CONTENT_TYPE_LIST.map(({ value, label, icon: Icon }) => (
              <FilterChip
                key={value}
                label={label}
                icon={Icon}
                active={selectedType === value}
                onClick={() => onTypeChange(selectedType === value ? null : value)}
              />
            ))}
          </div>
        )}
        {subjects.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto sm:flex-wrap touch-scroll py-0.5 -mx-4 px-4 sm:mx-0 sm:px-0">
            <FilterChip
              label="All Subjects"
              active={!selectedSubject}
              onClick={() => onSubjectChange(null)}
              small
            />
            {subjects.map((subject) => (
              <FilterChip
                key={subject.id}
                label={subject.code || subject.name}
                title={subject.name}
                active={selectedSubject === subject.id}
                onClick={() =>
                  onSubjectChange(selectedSubject === subject.id ? null : subject.id)
                }
                small
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls="home-filters-menu"
        className={`h-10 px-3 flex items-center gap-1.5 border text-[11px] font-mono uppercase tracking-[0.04em] transition-colors shrink-0 whitespace-nowrap active:scale-[0.98] ${
          open || activeCount > 0
            ? 'border-[var(--color-text-dim)] bg-[var(--color-surface-2)] text-[var(--color-text)]'
            : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:border-[var(--color-text-dim)] hover:text-[var(--color-text)]'
        }`}
      >
        <SlidersHorizontal size={13} aria-hidden="true" />
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center bg-[var(--color-amber)] text-[var(--color-bg)] text-[10px] font-semibold leading-none">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="home-filters-menu"
          role="region"
          aria-label="Filter updates"
          className="absolute right-0 top-[calc(100%+8px)] z-40 w-[min(calc(100vw-2rem),320px)] max-h-[70dvh] overflow-y-auto bg-[var(--color-surface)] dark:bg-[var(--color-surface-2)] border border-[var(--color-border)] dark:border-[var(--color-border-light)] shadow-[var(--shadow-popover)] p-3.5 space-y-3.5 animate-fade-in"
        >
          {/* Compact header */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
            <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
              Filters
            </span>
            <div className="flex items-center gap-2">
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-[10px] font-mono uppercase tracking-[0.06em] text-[var(--color-amber)] hover:underline underline-offset-4"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                aria-label="Close filters menu"
                className="w-7 h-7 flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] dark:hover:bg-[var(--color-surface-3)] transition-colors"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Type section */}
          {!hideTypeFilter && (
            <div className="space-y-1.5">
              <span className="block text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--color-text-dim)]">
                Type
              </span>
              <div className="flex flex-wrap gap-1.5">
                <MenuChip
                  label="All"
                  active={!selectedType}
                  onClick={() => onTypeChange(null)}
                />
                {CONTENT_TYPE_LIST.map(({ value, label, icon: Icon }) => (
                  <MenuChip
                    key={value}
                    label={label}
                    icon={Icon}
                    active={selectedType === value}
                    onClick={() => onTypeChange(selectedType === value ? null : value)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Subject section */}
          {subjects.length > 0 && (
            <div className="space-y-1.5 pt-2.5 border-t border-[var(--color-border)]">
              <span className="block text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--color-text-dim)]">
                Subject
              </span>
              <div className="flex flex-wrap gap-1.5">
                <MenuChip
                  label="All"
                  active={!selectedSubject}
                  onClick={() => onSubjectChange(null)}
                />
                {subjects.map((subject) => (
                  <MenuChip
                    key={subject.id}
                    label={subject.code || subject.name}
                    title={subject.name}
                    active={selectedSubject === subject.id}
                    onClick={() =>
                      onSubjectChange(selectedSubject === subject.id ? null : subject.id)
                    }
                    mono
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Quiet removable chip strip shown under the Home search bar
 * only when one or more filters are currently active.
 */
export function ActiveFilterChips({
  selectedType,
  onClearType,
  selectedSubject,
  onClearSubject,
  subjects = [],
  onClearAll,
}) {
  if (!selectedType && !selectedSubject) return null;

  const subjectObj = selectedSubject
    ? subjects.find((s) => s.id === selectedSubject)
    : null;
  const typeLabel = selectedType ? (CONTENT_TYPES[selectedType]?.label || selectedType) : null;
  const subjectLabel = subjectObj ? (subjectObj.code || subjectObj.name) : null;

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {typeLabel && (
        <button
          type="button"
          onClick={onClearType}
          aria-label={`Remove ${typeLabel} filter`}
          className="min-h-[32px] sm:min-h-[28px] px-2.5 inline-flex items-center gap-1.5 border border-[var(--color-text-dim)] bg-[var(--color-surface-2)] text-[10.5px] font-mono uppercase tracking-[0.04em] text-[var(--color-text)] hover:border-[var(--color-amber)] transition-colors"
        >
          <span>{typeLabel}</span>
          <X size={11} aria-hidden="true" className="text-[var(--color-text-muted)]" />
        </button>
      )}
      {subjectLabel && (
        <button
          type="button"
          onClick={onClearSubject}
          aria-label={`Remove ${subjectLabel} filter`}
          title={subjectObj?.name}
          className="min-h-[32px] sm:min-h-[28px] px-2.5 inline-flex items-center gap-1.5 border border-[var(--color-text-dim)] bg-[var(--color-surface-2)] text-[10.5px] font-mono uppercase tracking-[0.04em] text-[var(--color-text)] hover:border-[var(--color-amber)] transition-colors"
        >
          <span>{subjectLabel}</span>
          <X size={11} aria-hidden="true" className="text-[var(--color-text-muted)]" />
        </button>
      )}
      <button
        type="button"
        onClick={onClearAll}
        className="min-h-[32px] sm:min-h-[28px] px-2 text-[10.5px] font-mono uppercase tracking-[0.04em] text-[var(--color-text-muted)] hover:text-[var(--color-amber)] transition-colors underline underline-offset-4 decoration-[var(--color-border-light)] hover:decoration-[var(--color-amber)]"
      >
        Clear all
      </button>
    </div>
  );
}

function MenuChip({ label, icon: Icon, active, onClick, title, mono = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`min-h-[34px] sm:min-h-[30px] px-2.5 py-1 flex items-center gap-1.5 border transition-colors whitespace-nowrap active:scale-[0.98] ${
        mono ? 'font-mono text-[10.5px] tracking-[0.03em]' : 'text-[10.5px] uppercase tracking-[0.04em]'
      } ${
        active
          ? 'badge-inverse border-[var(--color-text)] font-semibold'
          : 'bg-transparent border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-border-light)] hover:text-[var(--color-text)]'
      }`}
    >
      {Icon && <Icon size={11} aria-hidden="true" className="shrink-0" />}
      <span>{label}</span>
    </button>
  );
}

function FilterChip({ label, icon: Icon, active, onClick, title, small = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`shrink-0 flex items-center gap-1.5 border transition-all duration-200 whitespace-nowrap active:scale-[0.98]
        ${small ? 'px-2.5 py-1 text-[10.5px] sm:text-[10px] tracking-[0.03em] font-mono min-h-[32px] sm:min-h-[30px]' : 'px-3 py-1.5 text-[11px] tracking-[0.02em] uppercase min-h-[36px] sm:min-h-[34px]'}
        ${
          active
            ? 'badge-inverse border border-[var(--color-text)] font-semibold'
            : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] font-normal hover:border-[var(--color-border-light)] hover:text-[var(--color-text)]'
        }`}
    >
      {Icon && <Icon size={12} aria-hidden="true" className="shrink-0" />}
      {label}
    </button>
  );
}
