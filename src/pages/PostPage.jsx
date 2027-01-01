import { useEffect } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft, CalendarClock, ExternalLink,
  Share2, FileQuestion
} from 'lucide-react';
import { format, formatDistanceToNow, isPast, differenceInHours } from 'date-fns';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';
import { usePost } from '../hooks/usePost';
import Badge from '../components/ui/Badge';
import ThemeToggle from '../components/ui/ThemeToggle';
import { LoadingSpinner } from '../components/ui/LoadingState';
import ErrorState from '../components/ui/ErrorState';
import Footer from '../components/layout/Footer';
import { APP_NAME } from '../lib/constants';

function getSafeUrl(url) {
  if (!url || typeof url !== 'string') return '#';
  const trimmed = url.trim();
  if (/^\/(?!\/)/.test(trimmed)) {
    return trimmed;
  }
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) {
    return trimmed;
  }
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return '#';
}

function getInternalPostPath(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (/^\/post\/[^/?#]+/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (
      typeof window !== 'undefined' &&
      parsed.origin === window.location.origin &&
      /^\/post\/[^/?#]+/.test(parsed.pathname)
    ) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    return null;
  }
  return null;
}

export default function PostPage() {
  const { id } = useParams();
  const location = useLocation();
  const { post, loading, error, notFound } = usePost(id);

  const isFromArchive = Boolean(location.state?.from === 'archive' || post?.status === 'archived');
  const backTo = isFromArchive ? '/archive' : '/';
  const backLabel = isFromArchive ? 'Back to Archive' : `Back to ${APP_NAME}`;

  useEffect(() => {
    if (post?.title) {
      document.title = `${post.title} — ${APP_NAME}`;
    } else if (notFound) {
      document.title = `Post Not Found — ${APP_NAME}`;
    }
  }, [post?.title, notFound]);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--color-bg)]">
        <LoadingSpinner size={32} />
      </div>
    );
  }

  if (notFound || (!error && !post)) {
    return (
      <div className="min-h-dvh flex flex-col bg-[var(--color-bg)]">
        <NavBar backTo={backTo} backLabel={`Back to ${APP_NAME}`} />
        <main className="flex-1 flex flex-col items-center justify-center px-4 py-16 text-center animate-fade-in">
          <div className="w-14 h-14 bg-[var(--color-surface-2)] border border-[var(--color-border)] flex items-center justify-center mb-4">
            <FileQuestion size={26} className="text-[var(--color-text-dim)]" />
          </div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--color-text-dim)] mb-2">
            404 · Not Found
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[var(--color-text)] mb-2">
            Post not found
          </h1>
          <p className="text-[var(--text-sm)] text-[var(--color-text-muted)] max-w-sm mb-6 leading-relaxed">
            This post may have been removed or the link may be incorrect.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/"
              className="btn-primary px-5 py-2.5 min-h-[42px] inline-flex items-center gap-2 text-[var(--text-sm)] font-semibold"
            >
              <ArrowLeft size={15} />
              Go to Feed
            </Link>
            <Link
              to="/archive"
              className="px-5 py-2.5 min-h-[42px] inline-flex items-center gap-2 text-[var(--text-sm)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)] transition-colors"
            >
              Browse Archive
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-dvh flex flex-col bg-[var(--color-bg)]">
        <NavBar backTo={backTo} backLabel={backLabel} />
        <ErrorState
          message={error}
          onRetry={() => window.location.reload()}
        />
        <Footer />
      </div>
    );
  }

  const hasDueDate = !!post.due_date;
  const dueDate = hasDueDate ? new Date(post.due_date) : null;
  const isArchived = post.status === 'archived';
  const isOverdue = dueDate && isPast(dueDate);
  const isUrgent = dueDate && !isOverdue && !isArchived && differenceInHours(dueDate, new Date()) < 48;
  const hasLinks = post.links && post.links.length > 0;
  const subjectColor = post.subjects?.color || null;

  const handleShare = async () => {
    const url = window.location.href;
    const shareHeader = `*${post.title}*\n\n_${APP_NAME} :_`;
    const fullText = `${shareHeader}\n${url}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: post.title,
          text: shareHeader,
          url,
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          try {
            await navigator.clipboard.writeText(fullText);
            toast.success('Copied to clipboard!');
          } catch {
            toast.error('Failed to copy to clipboard');
          }
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(fullText);
        toast.success('Copied to clipboard!');
      } catch {
        toast.error('Failed to copy to clipboard');
      }
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg)]">
      <NavBar backTo={backTo} backLabel={backLabel} />

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-6 animate-fade-in-up">
        {/* Type / Subject accent bar */}
        <div
          className="h-0.5 w-16 mb-6"
          style={{ backgroundColor: subjectColor || 'var(--color-border-light)' }}
        />

        {/* Badges */}
        <div className="flex items-center gap-2 flex-wrap mb-4">
          <Badge type={post.type} />
          {post.subjects && <Badge subject={post.subjects} />}
          {isArchived && (
            <span className="px-2 py-0.5 bg-[var(--color-surface-2)] border border-[var(--color-border-light)] text-[var(--color-text-muted)] text-[10px] font-mono font-semibold uppercase tracking-[0.08em]">
              Archived
            </span>
          )}
        </div>

        {/* Title (single h1 per page) */}
        <h1 className="text-[1.65rem] xs:text-[2rem] sm:text-[2.75rem] font-display font-semibold text-[var(--color-text)] tracking-[-0.02em] leading-[1.15] mb-4 sm:mb-5">
          {post.title}
        </h1>

        {/* Meta (Due Date) */}
        {hasDueDate && (
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[var(--text-xs)] sm:text-[var(--text-sm)] text-[var(--color-text-muted)] mb-5 sm:mb-6 pb-5 sm:pb-6 border-b border-[var(--color-border)]">
            <span
              className={`flex items-center gap-1.5 font-medium tracking-[0.005em] ${
                isArchived
                  ? 'text-[var(--color-text-muted)]'
                  : isOverdue
                  ? 'text-red-400'
                  : isUrgent
                  ? 'text-amber-400'
                  : 'text-[var(--color-text-muted)]'
              }`}
            >
              <CalendarClock size={14} />
              {isArchived ? 'Ended' : isOverdue ? 'Overdue' : 'Due'} {format(dueDate, 'dd-MM-yyyy · h:mm a')}
              <span className="text-xs opacity-75 hidden xs:inline">
                ({formatDistanceToNow(dueDate, { addSuffix: true })})
              </span>
            </span>
          </div>
        )}

        {/* Content */}
        {post.content && (
          <div className="prose mb-8 overflow-x-auto text-[var(--text-sm)] sm:text-[var(--text-base)]">
            <ReactMarkdown
              disallowedElements={['script', 'iframe', 'object', 'embed']}
              unwrapDisallowed
              components={{
                h1: ({ node, ...props }) => <h2 {...props} />,
              }}
              urlTransform={(url) => {
                if (!url) return '';
                if (/^(https?:\/\/|mailto:)/i.test(url)) return url;
                if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/i.test(url)) return `https://${url}`;
                return '';
              }}
            >
              {post.content}
            </ReactMarkdown>
          </div>
        )}

        {/* Tags */}
        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 sm:gap-2 mb-6">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="px-2.5 py-1 text-[10px] font-medium tracking-[0.02em] bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-muted)]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Resource Links / Attachments */}
        {hasLinks && (
          <div className="mb-6">
            <h2 className="text-[10px] font-sans font-medium text-[var(--color-text)] mb-3 flex items-center gap-1.5 tracking-[0.08em] uppercase">
              <ExternalLink size={14} />
              Resource Links &amp; Attachments
            </h2>
            <div className="space-y-2">
              {post.links.map((link, i) => {
                const safeHref = getSafeUrl(link.url);
                const internalPath = getInternalPostPath(safeHref);
                const linkClasses =
                  'flex items-center gap-3 px-3.5 sm:px-4 py-3 sm:py-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-border-light)] text-[var(--text-xs)] sm:text-[var(--text-sm)] text-[var(--color-accent-hover)] font-medium transition-all duration-300 group tracking-[0.005em] min-h-[44px]';

                if (internalPath) {
                  return (
                    <Link key={i} to={internalPath} className={linkClasses}>
                      <ArrowLeft size={15} className="shrink-0 rotate-180 text-[var(--color-text-dim)] group-hover:text-[var(--color-accent-hover)] transition-colors" />
                      <span className="truncate flex-1 font-mono">{link.label || link.url}</span>
                      <ArrowLeft size={13} className="ml-auto rotate-180 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </Link>
                  );
                }

                return (
                  <a
                    key={i}
                    href={safeHref}
                    target={safeHref.startsWith('#') ? undefined : '_blank'}
                    rel={safeHref.startsWith('#') ? undefined : 'noopener noreferrer'}
                    className={linkClasses}
                  >
                    <ExternalLink size={15} className="shrink-0 text-[var(--color-text-dim)] group-hover:text-[var(--color-accent-hover)] transition-colors" />
                    <span className="truncate flex-1 font-mono">{link.label || link.url}</span>
                    <ArrowLeft size={13} className="ml-auto rotate-180 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {/* Share */}
        <div className="pt-6 border-t border-[var(--color-border)]">
          <button
            onClick={handleShare}
            className="btn-primary w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 active:scale-[0.99] text-[var(--text-sm)] font-semibold transition-all min-h-[44px]"
          >
            <Share2 size={16} />
            Share Post
          </button>
        </div>
      </main>

      <Footer />
    </div>
  );
}

/* ── Sub-components ── */

function NavBar({ backTo = '/', backLabel = `Back to ${APP_NAME}` }) {
  return (
    <nav className="sticky top-0 z-50 glass-strong border-b border-[var(--color-border)] pt-safe">
      <div className="mx-auto max-w-3xl px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
        <Link
          to={backTo}
          className="flex items-center gap-2 text-[var(--text-sm)] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors duration-300 tracking-[0.005em] min-h-[44px]"
        >
          <ArrowLeft size={16} />
          <span>{backLabel}</span>
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link
            to="/calendar"
            className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-text-dim)] hover:text-[var(--color-text)] transition-colors"
            title="Academic Calendar"
            aria-label="Academic Calendar"
          >
            <CalendarClock size={18} />
          </Link>
        </div>
      </div>
    </nav>
  );
}
