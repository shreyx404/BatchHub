import { useMemo } from 'react';
import {
  format,
  differenceInHours,
  isPast,
  isToday,
  isTomorrow,
  formatDistanceToNow,
} from 'date-fns';
import { Link } from 'react-router-dom';
import { CONTENT_TYPES } from '../../lib/constants';
import { CalendarClock, CalendarX, ExternalLink, ArrowRight } from 'lucide-react';

export default function CalendarAgendaView({
  posts,
  selectedSubject,
  onSubjectChange,
  isAdmin = false,
  includePast = false,
}) {
  // Sort and group posts with due_date by day (YYYY-MM-DD).
  // When browsing a past month (includePast=true), display archived & past deadlines as well.
  const groupedByDate = useMemo(() => {
    const validPosts = posts
      .filter((p) => {
        if (!p.due_date) return false;
        if (includePast) return true;
        if (p.status === 'archived') return false;
        const d = new Date(p.due_date);
        if (isPast(d)) return false;
        return true;
      })
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date));

    const groups = {};
    for (const post of validPosts) {
      const d = new Date(post.due_date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!groups[key]) {
        groups[key] = {
          date: d,
          dateKey: key,
          posts: [],
        };
      }
      groups[key].posts.push(post);
    }

    return Object.values(groups);
  }, [posts]);

  if (groupedByDate.length === 0) {
    return (
      <div className="border border-[var(--color-border)] bg-[var(--color-surface)] p-8 sm:p-12 text-center flex flex-col items-center justify-center animate-fade-in">
        <CalendarX size={36} className="text-[var(--color-text-dim)] mb-3" />
        <h3 className="font-display text-lg sm:text-xl font-semibold text-[var(--color-text)] mb-1">
          No Upcoming Deadlines
        </h3>
        <p className="text-[var(--text-xs)] text-[var(--color-text-muted)] max-w-sm mb-4 leading-relaxed">
          {selectedSubject
            ? 'There are no upcoming deadlines found for this subject filter.'
            : 'There are no upcoming deadlines scheduled for this period.'}
        </p>
        {selectedSubject && (
          <button
            onClick={() => onSubjectChange(null)}
            className="badge-inverse px-3.5 py-2 min-h-[38px] text-[var(--text-xs)] font-mono font-semibold hover:opacity-90 transition-opacity"
          >
            Clear Subject Filter
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pr-0 lg:pr-2 focus:outline-none lg:overflow-y-auto lg:overscroll-y-contain lg:max-h-[calc(100dvh-200px)]">
      {groupedByDate.map((group) => {
        const todayGroup = isToday(group.date);
        const tomorrowGroup = isTomorrow(group.date);

        return (
          <div key={group.dateKey} className="space-y-2.5">
            {/* Date Group Header */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)] sticky top-0 bg-[var(--color-bg)]/95 backdrop-blur-md z-10 py-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] sm:text-[var(--text-xs)] font-mono font-bold uppercase tracking-wider text-[var(--color-text)]">
                  {format(group.date, 'EEEE, MMMM d, yyyy')}
                </span>
                {todayGroup && (
                  <span className="badge-inverse px-2 py-0.5 text-[9px] font-mono font-bold uppercase inline-block">
                    TODAY
                  </span>
                )}
                {tomorrowGroup && (
                  <span className="px-2 py-0.5 text-[9px] font-mono font-medium bg-[var(--color-surface-3)] text-[var(--color-text)] border border-[var(--color-border)] uppercase">
                    TOMORROW
                  </span>
                )}
              </div>
              <span className="text-[10px] font-mono text-[var(--color-text-dim)]">
                {group.posts.length} {group.posts.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {/* List of Deadlines for this date */}
            <div className="flex flex-col gap-3">
              {group.posts.map((post) => (
                <AgendaPostCard key={post.id} post={post} isAdmin={isAdmin} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AgendaPostCard({ post, isAdmin }) {
  const dueDate = new Date(post.due_date);
  const now = new Date();
  const hoursLeft = differenceInHours(dueDate, now);
  const isDraft = post.status === 'draft';
  const isArchived = post.status === 'archived';
  const isOverdue = !isDraft && isPast(dueDate);
  const isFaded = isArchived || isOverdue;
  const isUrgent = !isFaded && !isDraft && hoursLeft < 24;
  const subjectName = post.subjects?.name || '';
  const subjectLabel = subjectName || post.subjects?.code || '';
  const typeConfig = CONTENT_TYPES[post.type];
  const links = post.links || [];

  // Countdown text & badge style
  let countdownText = '';
  if (isArchived) {
    countdownText = 'ARCHIVED';
  } else if (isDraft) {
    countdownText = 'DRAFT';
  } else if (isOverdue) {
    countdownText = 'PAST DUE';
  } else if (hoursLeft < 1) {
    countdownText = 'Due soon';
  } else if (hoursLeft < 24) {
    countdownText = `⏳ In ${hoursLeft}h`;
  } else {
    countdownText = `${formatDistanceToNow(dueDate, { addSuffix: false })} left`;
  }

  // Clean Markdown content snippet
  const cleanContent = post.content
    ? post.content.replace(/[#*`_~>|\-]/g, '').replace(/\s+/g, ' ').trim().substring(0, 180)
    : '';

  return (
    <div
      className={`border p-4 sm:p-5 transition-all ${
        isUrgent
          ? 'bg-[var(--color-surface)] dark:bg-[#140a0a] border-red-300 dark:border-[#7f1d1d] border-l-2 border-l-red-500 shadow-sm'
          : isFaded
            ? 'bg-[var(--color-surface-2)]/70 border border-[var(--color-border)] opacity-80 hover:opacity-100'
            : isDraft
              ? 'bg-[var(--color-surface)] dark:bg-[#14120a] border-amber-300 dark:border-[#453610] border-l-2 border-l-amber-500'
              : 'bg-[var(--color-surface)] border border-[var(--color-border)]'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        {/* Main Column */}
        <div className="flex-1 min-w-0 space-y-2">
          {/* Metadata Row */}
          <div className="flex flex-wrap items-center gap-2">
            {subjectLabel && (
              <span className="px-2 py-0.5 border text-[10px] font-mono uppercase tracking-wider bg-[var(--color-surface-3)] border-[var(--color-border)] text-[var(--color-text)] font-semibold">
                {subjectLabel}
              </span>
            )}
            <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-dim)]">
              {typeConfig?.label || post.type}
            </span>
            <span className="text-[10px] font-mono text-[var(--color-border-light)]">·</span>
            <span className="text-[10px] font-mono text-[var(--color-text-muted)]">
              {format(dueDate, 'h:mm a')}
            </span>

            {/* Countdown / Status Badge */}
            <span
              className={`px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider ml-auto lg:ml-0 ${
                isUrgent
                  ? 'bg-red-100 dark:bg-red-950 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                  : isDraft
                    ? 'bg-amber-100 dark:bg-amber-950 border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                    : 'bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-muted)]'
              }`}
            >
              {countdownText}
            </span>
          </div>

          {/* Title */}
          <h3 className="font-display text-base sm:text-lg leading-snug text-[var(--color-text)] font-semibold">
            {post.title}
          </h3>

          {/* Content snippet */}
          {cleanContent && (
            <p className="text-[var(--text-xs)] leading-relaxed line-clamp-2 text-[var(--color-text-muted)]">
              {cleanContent}
            </p>
          )}

          {/* Attached links */}
          {links.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {links.map((link, idx) => (
                <a
                  key={idx}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] border text-[11px] transition-colors bg-[var(--color-surface-2)] border-[var(--color-border)] hover:border-[var(--color-border-light)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] active:bg-[var(--color-surface-3)]"
                >
                  <span className="text-[9px] font-mono text-[var(--color-text-dim)]">↗</span>
                  <span className="truncate max-w-[220px]">{link.label}</span>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="shrink-0 flex items-center gap-2 lg:self-center pt-3 lg:pt-0 border-t lg:border-t-0 border-[var(--color-border)] w-full lg:w-auto justify-end">
          {isAdmin && (
            <Link
              to={`/admin/edit/${post.id}`}
              className="px-3 py-2 min-h-[42px] sm:min-h-[38px] flex items-center justify-center gap-1 text-[var(--text-xs)] font-mono font-semibold border transition-colors bg-[var(--color-surface-3)] border-[var(--color-border-light)] hover:border-[var(--color-text)] text-[var(--color-text)] hover:text-[var(--color-text)] active:scale-[0.98]"
            >
              <span>Edit</span>
            </Link>
          )}
          <Link
            to={`/post/${post.id}`}
            className="btn-primary px-4 py-2 min-h-[42px] sm:min-h-[38px] flex items-center justify-center gap-1.5 text-[var(--text-xs)] font-semibold transition-opacity hover:opacity-90 active:scale-[0.98] w-full sm:w-auto"
          >
            <span>View Details</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </div>
  );
}
