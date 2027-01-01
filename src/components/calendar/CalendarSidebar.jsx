import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { format, formatDistanceToNow, differenceInHours, isPast, addDays } from 'date-fns';
import { CONTENT_TYPES } from '../../lib/constants';
import { CalendarClock, CalendarCheck, Clock, Edit3, ArrowRight, X } from 'lucide-react';

export default function CalendarSidebar({
  selectedDate,
  selectedPosts,
  allPosts = [],
  isAdmin = false,
  onSelectDate,
}) {
  // Parse selected date key safely without timezone offset issues
  const selectedDateObject = useMemo(() => {
    if (!selectedDate) return null;
    const parts = selectedDate.split('-').map(Number);
    if (parts.length === 3) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    return new Date(selectedDate);
  }, [selectedDate]);

  // Sort selected date posts by due time ascending (earliest first)
  const sortedSelectedPosts = useMemo(() => {
    if (!selectedPosts || selectedPosts.length === 0) return [];
    return [...selectedPosts].sort((a, b) => {
      const timeA = a.due_date ? new Date(a.due_date).getTime() : 0;
      const timeB = b.due_date ? new Date(b.due_date).getTime() : 0;
      return timeA - timeB;
    });
  }, [selectedPosts]);

  const selectedDateKey = selectedDate;

  // Upcoming in 7 days from today (excluding posts on the selected date to avoid duplication)
  const upcomingPosts = useMemo(() => {
    const now = new Date();
    const weekFromNow = addDays(now, 7);
    return allPosts
      .filter((p) => {
        if (!p.due_date || p.status === 'archived' || p.status === 'draft') return false;
        const d = new Date(p.due_date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return d > now && d <= weekFromNow && key !== selectedDateKey;
      })
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
  }, [allPosts, selectedDateKey]);

  return (
    <div id="calendar-inspector-target" className="flex flex-col gap-4 sm:gap-5 scroll-mt-20">
      {/* Selected Date Section: Deadlines Inspector OR Empty Date Indicator OR Default Prompt */}
      {selectedDateObject ? (
        sortedSelectedPosts.length > 0 ? (
          <div className="flex flex-col gap-3 animate-fade-in">
            {/* Section Header */}
            <div className="flex items-center justify-between px-1 pb-0.5">
              <div className="flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-wider text-[var(--color-text)] font-semibold">
                <CalendarClock size={13} className="text-[var(--color-text-muted)]" />
                <span>
                  {format(selectedDateObject, 'EEEE, MMMM d, yyyy')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-[var(--color-text-dim)]">
                  {sortedSelectedPosts.length} {sortedSelectedPosts.length === 1 ? 'Item' : 'Items'}
                </span>
                {onSelectDate && (
                  <button
                    onClick={() => onSelectDate(null)}
                    title="Clear selected date"
                    className="text-[var(--color-text-dim)] hover:text-[var(--color-text)] transition-colors p-1 min-h-[40px] min-w-[40px] flex items-center justify-center"
                    aria-label="Clear selected date"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* All Posts on this date rendered as highlighted cards */}
            <div className="flex flex-col gap-3.5">
              {sortedSelectedPosts.map((post) => (
                <InspectorCard key={post.id} post={post} isAdmin={isAdmin} />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 animate-fade-in">
            {/* Section Header with Date */}
            <div className="flex items-center justify-between px-1 pb-0.5">
              <div className="flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-wider text-[var(--color-text)] font-semibold">
                <CalendarClock size={13} className="text-[var(--color-text-muted)]" />
                <span>
                  {format(selectedDateObject, 'EEEE, MMMM d, yyyy')}
                </span>
              </div>
              {onSelectDate && (
                <button
                  onClick={() => onSelectDate(null)}
                  title="Clear selected date"
                  className="text-[var(--color-text-dim)] hover:text-[var(--color-text)] transition-colors p-1 min-h-[40px] min-w-[40px] flex items-center justify-center"
                  aria-label="Clear selected date"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Empty State for Selected Date */}
            <div className="bg-[var(--color-surface-2)] border border-[var(--color-border)] p-4 sm:p-5 text-center">
              <div className="flex flex-col items-center justify-center py-5 sm:py-6">
                <CalendarCheck size={26} className="text-[var(--color-text-muted)] mb-2.5" />
                <p className="text-[var(--text-sm)] font-semibold text-[var(--color-text)] font-display">
                  No Deadlines Scheduled
                </p>
                <p className="text-[10.5px] text-[var(--color-text-dim)] mt-1 font-mono tracking-wider max-w-[240px] leading-relaxed">
                  No assignments, practicals, or deliverables due on this date.
                </p>
                {onSelectDate && (
                  <button
                    onClick={() => onSelectDate(null)}
                    className="mt-3.5 px-4 py-2 min-h-[40px] text-[10px] font-mono border border-[var(--color-border)] bg-[var(--color-surface-3)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)] transition-colors"
                  >
                    Clear Selection
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="bg-[var(--color-surface-2)] border border-[var(--color-border)] p-4 sm:p-5">
          <div className="flex flex-col items-center justify-center py-5 sm:py-6 text-center">
            <CalendarClock size={26} className="text-[var(--color-text-dim)] mb-2.5" />
            <p className="text-[var(--text-sm)] font-medium text-[var(--color-text-muted)]">
              Select a date
            </p>
            <p className="text-[10px] text-[var(--color-text-dim)] mt-1 font-mono tracking-wider">
              Tap any date on the calendar grid to inspect its deliverables
            </p>
          </div>
        </div>
      )}

      {/* Upcoming Deadlines (Next 7 Days) */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-2)] flex items-center justify-between">
          <div className="flex items-center gap-2 text-[10.5px] font-mono font-bold uppercase tracking-wider text-[var(--color-text)]">
            <Clock size={13} className="text-[var(--color-text-muted)]" />
            <span>Upcoming (Next 7 Days)</span>
          </div>
          <span className="text-[10px] font-mono text-[var(--color-text-dim)] font-semibold">
            {upcomingPosts.length} {upcomingPosts.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="p-3 sm:p-4">
          {upcomingPosts.length > 0 ? (
            <div className="flex flex-col divide-y divide-[var(--color-border)]">
              {upcomingPosts.map((post) => (
                <QueueItem
                  key={post.id}
                  post={post}
                  isAdmin={isAdmin}
                  onSelectDate={onSelectDate}
                />
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-[var(--color-text-dim)] font-mono text-[11px]">
              No upcoming deadlines scheduled in the next 7 days.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function InspectorCard({ post, isAdmin }) {
  const dueDate = new Date(post.due_date);
  const now = new Date();
  const hoursLeft = differenceInHours(dueDate, now);
  const isArchived = post.status === 'archived';
  const isDraft = post.status === 'draft';
  const isOverdue = !isDraft && isPast(dueDate);
  const isFaded = isArchived || isOverdue;
  const isUrgent = !isFaded && !isDraft && hoursLeft < 24;
  const subjectName = post.subjects?.name || post.subjects?.code || '';
  const subjectCode = post.subjects?.code || '';
  const typeConfig = CONTENT_TYPES[post.type];
  const links = post.links || [];

  // Countdown text (avoid duplicating the ARCHIVED / DRAFT / PAST DUE badge on the left)
  let countdownText = '';
  if (isArchived || isDraft || isOverdue) {
    countdownText = '';
  } else if (hoursLeft < 1) {
    countdownText = 'Due soon';
  } else if (hoursLeft < 24) {
    countdownText = `⏳ In ${hoursLeft}h`;
  } else {
    countdownText = formatDistanceToNow(dueDate, { addSuffix: false }) + ' left';
  }

  // Content preview (cleaned Markdown without raw heading lines colliding)
  const cleanSnippet = post.content
    ? post.content
        .replace(/^#{1,6}\s+.*$/gm, '')
        .replace(/[*`_~>|\-]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 180)
    : '';

  return (
    <div
      className={`border p-4 sm:p-5 animate-fade-in transition-all ${
        isUrgent
          ? 'bg-[var(--color-surface)] dark:bg-[#140a0a] border-red-300 dark:border-[#7f1d1d] border-t-2 border-t-red-500 shadow-sm'
          : isFaded
            ? 'bg-[var(--color-surface-2)]/60 border border-[var(--color-border)] opacity-70 hover:opacity-100'
            : isDraft
              ? 'bg-[var(--color-surface)] dark:bg-[#14120a] border-amber-300 dark:border-[#453610] border-t-2 border-t-amber-500'
              : 'bg-[var(--color-surface)] border-[var(--color-border-light)]'
      }`}
    >
      {/* Top Meta Bar */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--color-border)] flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {isUrgent && (
            <span className="px-2 py-0.5 bg-red-600 text-white dark:bg-red-950 dark:border dark:border-red-700 dark:text-red-300 text-[9px] font-mono font-bold uppercase tracking-wider">
              URGENT
            </span>
          )}
          {isArchived && (
            <span className="px-2 py-0.5 bg-[var(--color-surface-3)] border border-[var(--color-border)] text-[var(--color-text-dim)] text-[9px] font-mono font-bold uppercase tracking-wider">
              ARCHIVED
            </span>
          )}
          {isDraft && (
            <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950 border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-[9px] font-mono font-bold uppercase tracking-wider">
              DRAFT
            </span>
          )}
          {!isArchived && !isDraft && isOverdue && (
            <span className="px-2 py-0.5 bg-red-100/60 dark:bg-[#1a0f0f] border border-red-200 dark:border-[#3b1a1a] text-red-600 dark:text-[#8e5252] text-[9px] font-mono font-bold uppercase tracking-wider">
              PAST DUE
            </span>
          )}
          <span
            className={`text-[10px] font-mono font-medium ${
              isFaded ? 'text-[var(--color-text-dim)]' : 'text-[var(--color-text-muted)]'
            }`}
          >
            {isArchived || isOverdue
              ? `Ended ${format(dueDate, 'h:mm a')}`
              : `Due at ${format(dueDate, 'h:mm a')}`}
          </span>
        </div>
        {countdownText && (
          <span
            className={`text-[10px] font-mono font-bold ${
              isUrgent
                ? 'text-red-500 dark:text-red-400'
                : 'text-[var(--color-text-muted)]'
            }`}
          >
            {countdownText}
          </span>
        )}
      </div>

      {/* Content */}
      <div className="mb-3.5">
        {(subjectCode || subjectName) && (
          <span
            className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${
              isFaded ? 'text-[var(--color-text-dim)]' : 'text-[var(--color-text-dim)]'
            }`}
          >
            {subjectCode}{subjectName && subjectCode ? ' · ' : ''}{subjectName}
          </span>
        )}
        <h3
          className={`text-base sm:text-lg font-display font-semibold leading-snug tracking-[-0.01em] ${
            isFaded ? 'text-[var(--color-text)] opacity-85' : 'text-[var(--color-text)]'
          }`}
        >
          {post.title}
        </h3>
        {cleanSnippet && (
          <p
            className={`text-[var(--text-xs)] mt-2 leading-relaxed line-clamp-3 ${
              isFaded ? 'text-[var(--color-text-dim)]' : 'text-[var(--color-text-muted)]'
            }`}
          >
            {cleanSnippet}
          </p>
        )}
      </div>

      {/* Resource links (capped at 3 inline so View Details stays above the fold) */}
      {links.length > 0 && (
        <div className="flex flex-col gap-2 pt-3 border-t border-[var(--color-border)]">
          <div className="text-[9px] font-mono text-[var(--color-text-dim)] uppercase tracking-wider">
            Attached Links ({links.length})
          </div>
          {links.slice(0, 3).map((link, i) => (
            <a
              key={i}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center justify-between p-2.5 sm:p-3 min-h-[42px] sm:min-h-[38px] border transition-colors active:bg-[var(--color-surface-3)] ${
                isFaded
                  ? 'bg-[var(--color-surface-2)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
                  : 'bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-text)] hover:bg-[var(--color-surface-2)] text-[var(--text-xs)] text-[var(--color-text)]'
              }`}
            >
              <div className="flex items-center gap-2 truncate">
                <span className="text-[10px] font-mono text-[var(--color-text-dim)]">↗</span>
                <span className="truncate font-medium">{link.label}</span>
              </div>
            </a>
          ))}
          {links.length > 3 && (
            <Link
              to={`/post/${post.id}`}
              className="text-[10px] font-mono text-[var(--color-amber)] hover:underline pt-0.5"
            >
              +{links.length - 3} more link{links.length - 3 === 1 ? '' : 's'} — open full post
            </Link>
          )}
        </div>
      )}

      {/* Footer & Actions */}
      <div className="mt-4 pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2 flex-wrap">
        <span
          className={`text-[10px] font-mono uppercase tracking-wider ${
            isFaded ? 'text-[var(--color-text-dim)]' : 'text-[var(--color-text-dim)]'
          }`}
        >
          {typeConfig?.label || post.type}
        </span>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              to={`/admin/edit/${post.id}`}
              className={`px-3 py-2 min-h-[40px] sm:min-h-[34px] flex items-center gap-1.5 text-[var(--text-xs)] font-mono font-semibold border transition-colors active:scale-[0.98] ${
                isFaded
                  ? 'bg-[var(--color-surface-2)] border-[var(--color-border)] text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
                  : 'bg-[var(--color-surface-3)] border border-[var(--color-border-light)] hover:border-[var(--color-text)] text-[var(--color-text)] hover:text-[var(--color-text)]'
              }`}
            >
              <Edit3 size={12} />
              <span>Edit Post</span>
            </Link>
          )}

          <Link
            to={`/post/${post.id}`}
            className={`px-4 py-2 min-h-[40px] sm:min-h-[34px] flex items-center justify-center font-semibold text-[var(--text-xs)] transition-colors active:scale-[0.98] ${
              isFaded
                ? 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] border border-[var(--color-border)]'
                : 'btn-primary hover:opacity-90'
            }`}
          >
            <span>View Details</span>
            <ArrowRight size={13} className="ml-1" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function QueueItem({ post, isAdmin, isPastOrArchived = false, onSelectDate }) {
  const dueDate = new Date(post.due_date);
  const isArchived = post.status === 'archived';
  const isDraft = post.status === 'draft';
  const isOverdue = !isDraft && isPast(dueDate);
  const isFaded = isArchived || isOverdue;
  const subjectCode = post.subjects?.code || post.subjects?.name || '';
  const typeConfig = CONTENT_TYPES[post.type];
  const dateKey = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}`;

  const handleClick = () => {
    if (onSelectDate) {
      onSelectDate(dateKey);
    }
  };

  return (
    <div
      onClick={handleClick}
      className={`py-3 first:pt-1 last:pb-1 block transition-colors cursor-pointer group px-1 ${
        isFaded ? 'opacity-55 hover:opacity-100 hover:bg-[var(--color-surface-2)]/30' : 'hover:bg-[var(--color-surface-2)]/40'
      }`}
    >
      <div className="flex items-center justify-between text-[9px] font-mono mb-1 gap-1">
        <div className="flex items-center gap-1.5 truncate">
          {isArchived ? (
            <span className="px-1.5 py-0.2 bg-[var(--color-surface-3)] border border-[var(--color-border)] text-[var(--color-text-dim)] font-bold uppercase">
              ARCHIVED
            </span>
          ) : isDraft ? (
            <span className="px-1.5 py-0.2 bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-bold uppercase">
              DRAFT
            </span>
          ) : isOverdue ? (
            <span className="px-1.5 py-0.2 bg-red-100/60 dark:bg-[#1a0f0f] border border-red-200 dark:border-[#3b1a1a] text-red-600 dark:text-[#8e5252] font-bold uppercase">
              PAST DUE
            </span>
          ) : null}

          <span
            className={`font-medium truncate ${
              isFaded ? 'text-[var(--color-text-dim)]' : 'text-[var(--color-text-muted)]'
            }`}
          >
            {subjectCode}{subjectCode && ' · '}{typeConfig?.label || post.type}
          </span>
        </div>

        <span
          className={`shrink-0 transition-colors ${
            isFaded ? 'text-[var(--color-text-dim)] group-hover:text-[var(--color-text-muted)]' : 'text-[var(--color-text-dim)] group-hover:text-[var(--color-text)]'
          }`}
        >
          {format(dueDate, 'MMM d, h:mm a')}
        </span>
      </div>

      <p
        className={`text-[var(--text-xs)] truncate transition-colors font-display ${
          isFaded ? 'text-[var(--color-text-dim)] font-normal group-hover:text-[var(--color-text)]' : 'text-[var(--color-text)] font-medium'
        }`}
      >
        {post.title}
      </p>

      <div className="mt-1 flex items-center justify-between text-[9px] font-mono text-[var(--color-text-dim)]">
        <span>
          {isPastOrArchived || isOverdue
            ? `${formatDistanceToNow(dueDate, { addSuffix: true })}`
            : `${formatDistanceToNow(dueDate, { addSuffix: true })}`}
        </span>

        {isAdmin && (
          <Link
            to={`/admin/edit/${post.id}`}
            onClick={(e) => e.stopPropagation()}
            className="hover:text-[var(--color-text)] underline underline-offset-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Edit3 size={10} />
            <span>Edit</span>
          </Link>
        )}
      </div>
    </div>
  );
}
