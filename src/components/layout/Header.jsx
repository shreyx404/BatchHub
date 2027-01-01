import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Settings, CalendarClock, Archive, FolderOpen, BookMarked, Menu, X } from 'lucide-react';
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

  // Close mobile menu on route change
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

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
              alt={APP_NAME}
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
          <div className="flex sm:hidden items-center gap-1 shrink-0">
            <NotificationToggle className="!min-h-[40px] !min-w-[40px] !p-2" />
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="min-h-[40px] min-w-[40px] p-2 flex items-center justify-center border border-transparent hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] text-[var(--color-text)] transition-colors"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        )}
      </div>

      {/* Mobile Dropdown Navigation Drawer */}
      {!isAdmin && menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden border-t border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 flex flex-col divide-y divide-[var(--color-border)] animate-fade-in"
        >
          <Link
            to="/calendar"
            aria-current={isCalendar ? 'page' : undefined}
            className={`min-h-[46px] px-2 flex items-center gap-3 text-[var(--text-sm)] transition-colors ${
              isCalendar
                ? 'text-[var(--color-amber)] font-semibold'
                : 'text-[var(--color-text)] hover:text-[var(--color-amber)]'
            }`}
          >
            <CalendarClock size={18} />
            <span>Academic Calendar</span>
          </Link>
          <Link
            to="/archive"
            aria-current={isArchive ? 'page' : undefined}
            className={`min-h-[46px] px-2 flex items-center gap-3 text-[var(--text-sm)] transition-colors ${
              isArchive
                ? 'text-[var(--color-amber)] font-semibold'
                : 'text-[var(--color-text)] hover:text-[var(--color-amber)]'
            }`}
          >
            <Archive size={18} />
            <span>Archive</span>
          </Link>
          <Link
            to="/notes"
            aria-current={isNotes ? 'page' : undefined}
            className={`min-h-[46px] px-2 flex items-center gap-3 text-[var(--text-sm)] transition-colors ${
              isNotes
                ? 'text-[var(--color-amber)] font-semibold'
                : 'text-[var(--color-text)] hover:text-[var(--color-amber)]'
            }`}
          >
            <BookMarked size={18} />
            <span>Study Notes</span>
          </Link>
          <a
            href={materialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] px-2 flex items-center gap-3 text-[var(--text-sm)] text-[var(--color-text)] hover:text-[var(--color-amber)] transition-colors"
          >
            <FolderOpen size={18} />
            <span>College Study Material</span>
          </a>
          <Link
            to="/admin"
            className="min-h-[46px] px-2 flex items-center gap-3 text-[var(--text-sm)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
          >
            <Settings size={18} />
            <span>Admin Settings</span>
          </Link>
        </nav>
      )}
    </header>
  );
}
