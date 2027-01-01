import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Link as LinkIcon, ArrowUpRight, Pin } from 'lucide-react';
import { formatDistanceToNow, format, isPast, differenceInHours } from 'date-fns';
import Badge from '../ui/Badge';

let postPagePrefetched = false;
function prefetchPostPage() {
  if (postPagePrefetched) return;
  postPagePrefetched = true;
  import('../../pages/PostPage').catch(() => {
    postPagePrefetched = false;
  });
}

function PostCard({ post }) {
  const hasDueDate = !!post.due_date;
  const linkCount = post.links?.length || 0;

  const subjectColor = post.subjects?.color || null;
  const hoverBorderColor = subjectColor || 'var(--color-amber)';
  const hoverGlowColor = subjectColor ? `${subjectColor}55` : 'var(--color-amber-glow)';
  const hoverTintColor = subjectColor ? `${subjectColor}08` : 'rgba(212, 165, 116, 0.04)';

  const { isOverdue, isUrgent, dueText, relativeDueText } = useMemo(() => {
    if (!hasDueDate) {
      return { isOverdue: false, isUrgent: false, dueText: '', relativeDueText: '' };
    }
    const d = new Date(post.due_date);
    const overdue = isPast(d);
    const urgent = !overdue && differenceInHours(d, new Date()) < 48;
    const formatted = format(d, 'dd MMM · h:mm a');
    return {
      isOverdue: overdue,
      isUrgent: urgent,
      dueText: overdue ? `Overdue: ${formatted}` : `Due: ${formatted}`,
      relativeDueText: `(${formatDistanceToNow(d, { addSuffix: true })})`,
    };
  }, [hasDueDate, post.due_date]);

  const createdLabel = useMemo(() => {
    if (hasDueDate || !post.created_at) return '';
    return format(new Date(post.created_at), 'dd MMM yyyy');
  }, [hasDueDate, post.created_at]);

  const cleanPreview = useMemo(() => {
    if (!post.content) return '';
    const cleaned = post.content
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!\[.*?\]\(.*?\)/g, '')
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/^[#>*_\-+]+\s+/gm, '')
      .replace(/^\d+\.\s+/gm, '')
      .replace(/[*_~`#|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length <= 160) return cleaned;
    const sliced = cleaned.substring(0, 160);
    const lastSpace = sliced.lastIndexOf(' ');
    return `${(lastSpace > 100 ? sliced.substring(0, lastSpace) : sliced).trimEnd()}…`;
  }, [post.content]);

  return (
    <Link
      to={`/post/${post.id}`}
      onMouseEnter={prefetchPostPage}
      onFocus={prefetchPostPage}
      className="group block relative pl-5 sm:pl-7 py-5 sm:py-7 border-l border-[var(--color-border)] transition-transform duration-200 hover:-translate-y-0.5 hover:translate-x-0.5 active:bg-[var(--color-surface-3)]"
      style={{
        '--hover-border-color': hoverBorderColor,
        '--hover-glow-color': hoverGlowColor,
        '--hover-tint-color': hoverTintColor,
      }}
    >
      {/* Pure CSS hover tint overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{
          backgroundImage: 'linear-gradient(90deg, var(--hover-tint-color), transparent 70%)',
        }}
      />

      {/* Ledger Node Marker */}
      <div
        className={`absolute left-[-4px] top-[26px] sm:top-[34px] w-[7px] h-[7px] transition-colors duration-200 group-hover:bg-[var(--hover-border-color)] ${
          isUrgent ? 'bg-[var(--color-amber)]' : 'bg-[var(--color-border-light)]'
        }`}
        style={{
          clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
          ...(isUrgent ? { animation: 'diamond-pulse 2s ease-in-out infinite' } : {}),
        }}
      />
      {/* Ledger glowing line overlay */}
      <div
        className="absolute left-[-1px] top-0 bottom-0 w-[1px] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        style={{
          backgroundColor: hoverBorderColor,
          boxShadow: subjectColor ? `0 0 8px ${subjectColor}` : '0 0 8px var(--color-amber-glow)',
        }}
      />

      <div className="relative flex flex-col gap-3 sm:gap-4">
        {/* Badges row */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <Badge type={post.type} />
          {post.subjects && <Badge subject={post.subjects} />}
          {post.is_pinned && (
            <span className="flex items-center gap-1 text-[9.5px] sm:text-[10px] font-medium tracking-[0.08em] uppercase text-[var(--color-amber)]">
              <Pin size={10} className="rotate-45" />
              Pinned
            </span>
          )}
        </div>

        {/* Title — Playfair Display, generous size, tight leading */}
        <h3 className="font-display font-medium text-[1.35rem] xs:text-[1.5rem] sm:text-[2rem] text-[var(--color-text)] transition-colors duration-300 leading-[1.12] tracking-[-0.015em] group-hover:text-[var(--hover-border-color)]">
          {post.title}
        </h3>

        {/* Content preview — Inter light, relaxed reading */}
        {cleanPreview && (
          <p className="text-[var(--text-sm)] font-light text-[var(--color-text-muted)] line-clamp-2 leading-[1.7] tracking-[0.005em]">
            {cleanPreview}
          </p>
        )}

        {/* Meta row */}
        <div className="flex items-center justify-between mt-1.5 pt-3.5 border-t border-[var(--color-border)] border-dashed">
          <div className="flex items-center gap-3 sm:gap-4 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.06em] text-[var(--color-text-dim)] flex-wrap">
            {/* Due date & Time */}
            {hasDueDate && (
              <span
                className={`flex items-center gap-1.5 ${
                  isOverdue || isUrgent
                    ? 'text-[var(--color-amber)] font-semibold'
                    : 'text-[var(--color-text-muted)]'
                }`}
              >
                <Clock size={11} />
                {dueText}
                <span className="hidden sm:inline text-[var(--color-text-dim)]">
                  {relativeDueText}
                </span>
              </span>
            )}

            {/* Created date */}
            {createdLabel && (
              <span className="flex items-center gap-1.5 text-[var(--color-text-dim)]">
                {createdLabel}
              </span>
            )}

            {/* Links count */}
            {linkCount > 0 && (
              <span className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
                <LinkIcon size={11} />
                {linkCount} Link{linkCount > 1 ? 's' : ''}
              </span>
            )}
          </div>

          <ArrowUpRight
            size={14}
            className="text-[var(--color-border-light)] group-hover:text-[var(--hover-border-color)] transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0"
          />
        </div>
      </div>
    </Link>
  );
}

export default memo(PostCard);
