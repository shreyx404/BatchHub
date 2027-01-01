import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Settings, CalendarClock, Archive, FolderOpen, BookMarked, Menu, X, ArrowUpRight } from 'lucide-react';
import ThemeToggle from '../ui/ThemeToggle';
import NotificationToggle from '../ui/NotificationToggle';
import { APP_NAME } from '../../lib/constants';
import { useCollegeMaterial } from '../../hooks/useCollegeMaterial';

export default function Header() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');
  const isCalendar = location.pathname === '/calendar';
  const isArchive = location.pathname === '/archive';
  const isNotes = location.pathname === '/notes';
  const { materialUrl } = useCollegeMaterial();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const menuButtonRef = useRef(null);

  // Close mobile menu on route change
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  // Close mobile menu on outside click or Escape key
  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        menuButtonRef.current &&
        !menuButtonRef.current.contains(e.target)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-50 glass-strong border-b border-[var(--color-border)] pt-safe">
      <div className="mx-auto max-w-6xl px-3 sm:px-4 h-14 flex items-center justify-between gap-2 sm:gap-3">
        {/* Logo */}
        <Link
          to="/"
          className="flex items-center gap-2 sm:gap-2.5 shrink-0 group min-h-[40px]"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-white flex items-center justify-center overflow-hidden transition-transform group-hover:scale-105 border border-[var(--color-border)]">
            <img
              src="/batchhub-icon.png"
              alt=""
              width="32"
              height="32"
              decoding="async"
              className="w-full h-full object-contain p-0.5"
            />
          </div>
          <span className="font-display text-[17px] sm:text-lg font-medium tracking-[-0.01em] text-[var(--color-text)] leading-none">
            {APP_NAME}
          </span>
        </Link>

        {/* Desktop actions (sm+): Calendar | Archive | Notes | Material | Notifications | Theme | Gear */}
        {!isAdmin && (
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <Link
              to="/calendar"
              className={`p-2 min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors ${
                isCalendar
                  ? 'text-[var(--color-text)] bg-[var(--color-surface-2)] border border-[var(--color-border-light)]'
                  : 'text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]'
              }`}
              aria-label="Academic Calendar"
              title="Academic Calendar"
              aria-current={isCalendar ? 'page' : undefined}
            >
              <CalendarClock size={18} />
            </Link>

            <Link
              to="/archive"
              className={`p-2 min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors ${
                isArchive
                  ? 'text-[var(--color-text)] bg-[var(--color-surface-2)] border border-[var(--color-border-light)]'
                  : 'text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]'
              }`}
              aria-label="Archive"
              title="Archive"
              aria-current={isArchive ? 'page' : undefined}
            >
              <Archive size={18} />
            </Link>

            <Link
              to="/notes"
              className={`p-2 min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors ${
                isNotes
                  ? 'text-[var(--color-text)] bg-[var(--color-surface-2)] border border-[var(--color-border-light)]'
                  : 'text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]'
              }`}
              aria-label="Study Notes"
              title="Study Notes"
              aria-current={isNotes ? 'page' : undefined}
            >
              <BookMarked size={18} />
            </Link>

            <a
              href={materialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors text-[var(--color-text-dim)] hover:text-[var(--color-text)]"
              aria-label="College Study Material & Resources"
              title="College Study Material (Google Drive)"
            >
              <FolderOpen size={18} />
            </a>

            <NotificationToggle />
            <ThemeToggle />

            <Link
              to="/admin"
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]"
              aria-label="Admin Settings"
              title="Admin Settings"
            >
              <Settings size={18} />
            </Link>
          </div>
        )}

        {/* Mobile actions (< sm): Notifications | Theme | Menu (all >= 40x40px) */}
        {!isAdmin && (
          <div className="relative flex sm:hidden items-center gap-1 shrink-0">
            <NotificationToggle className="!min-h-[40px] !min-w-[40px] !p-2" />
            <ThemeToggle />
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`min-h-[40px] min-w-[40px] p-2 flex items-center justify-center border transition-colors ${
                menuOpen
                  ? 'border-[var(--color-text-dim)] bg-[var(--color-surface-2)] text-[var(--color-text)]'
                  : 'border-transparent hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] text-[var(--color-text)]'
              }`}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-popup"
            >
              {menuOpen ? <X size={18} /> : <Menu size={19} />}
            </button>

            {/* Compact floating navigation popup anchored under the menu trigger */}
            {menuOpen && (
              <nav
                id="mobile-nav-popup"
                ref={menuRef}
                aria-label="Mobile navigation"
                className="absolute right-0 top-[calc(100%+14px)] z-50 w-44 bg-[var(--color-surface)] dark:bg-[var(--color-surface-2)] border border-[var(--color-border)] dark:border-[var(--color-border-light)] shadow-[var(--shadow-popover)] py-1 animate-fade-in"
              >
                <Link
                  to="/calendar"
                  onClick={() => setMenuOpen(false)}
                  aria-current={isCalendar ? 'page' : undefined}
                  className={`min-h-[40px] px-3 flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.06em] transition-colors ${
                    isCalendar
                      ? 'text-[var(--color-amber)] bg-[var(--color-amber-dim)] font-semibold'
                      : 'text-[var(--color-text)] hover:bg-[var(--color-surface-2)] dark:hover:bg-[var(--color-surface-3)] active:bg-[var(--color-surface-3)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <CalendarClock size={14} aria-hidden="true" className={isCalendar ? 'text-[var(--color-amber)]' : 'text-[var(--color-text-muted)]'} />
                    <span>Calendar</span>
                  </span>
                  {isCalendar && (
                    <span aria-hidden="true" className="w-3 flex items-center justify-center shrink-0">
                      <span className="w-1.5 h-1.5 rotate-45 bg-[var(--color-amber)]" />
                    </span>
                  )}
                </Link>

                <Link
                  to="/archive"
                  onClick={() => setMenuOpen(false)}
                  aria-current={isArchive ? 'page' : undefined}
                  className={`min-h-[40px] px-3 flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.06em] transition-colors ${
                    isArchive
                      ? 'text-[var(--color-amber)] bg-[var(--color-amber-dim)] font-semibold'
                      : 'text-[var(--color-text)] hover:bg-[var(--color-surface-2)] dark:hover:bg-[var(--color-surface-3)] active:bg-[var(--color-surface-3)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Archive size={14} aria-hidden="true" className={isArchive ? 'text-[var(--color-amber)]' : 'text-[var(--color-text-muted)]'} />
                    <span>Archive</span>
                  </span>
                  {isArchive && (
                    <span aria-hidden="true" className="w-3 flex items-center justify-center shrink-0">
                      <span className="w-1.5 h-1.5 rotate-45 bg-[var(--color-amber)]" />
                    </span>
                  )}
                </Link>

                <Link
                  to="/notes"
                  onClick={() => setMenuOpen(false)}
                  aria-current={isNotes ? 'page' : undefined}
                  className={`min-h-[40px] px-3 flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.06em] transition-colors ${
                    isNotes
                      ? 'text-[var(--color-amber)] bg-[var(--color-amber-dim)] font-semibold'
                      : 'text-[var(--color-text)] hover:bg-[var(--color-surface-2)] dark:hover:bg-[var(--color-surface-3)] active:bg-[var(--color-surface-3)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <BookMarked size={14} aria-hidden="true" className={isNotes ? 'text-[var(--color-amber)]' : 'text-[var(--color-text-muted)]'} />
                    <span>Notes</span>
                  </span>
                  {isNotes && (
                    <span aria-hidden="true" className="w-3 flex items-center justify-center shrink-0">
                      <span className="w-1.5 h-1.5 rotate-45 bg-[var(--color-amber)]" />
                    </span>
                  )}
                </Link>

                <a
                  href={materialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpen(false)}
                  aria-label="College Study Material"
                  className="min-h-[40px] px-3 flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.06em] text-[var(--color-text)] hover:bg-[var(--color-surface-2)] dark:hover:bg-[var(--color-surface-3)] active:bg-[var(--color-surface-3)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <FolderOpen size={14} aria-hidden="true" className="text-[var(--color-text-muted)]" />
                    <span>Materials</span>
                  </span>
                  <ArrowUpRight size={12} aria-hidden="true" className="text-[var(--color-text-muted)] shrink-0" />
                </a>

                <div className="my-1 border-t border-[var(--color-border)]" />

                <Link
                  to="/admin"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Admin Settings"
                  className="min-h-[40px] px-3 flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.06em] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] dark:hover:bg-[var(--color-surface-3)] active:bg-[var(--color-surface-3)] transition-colors"
                >
                  <Settings size={14} aria-hidden="true" />
                  <span>Admin</span>
                </Link>
              </nav>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
