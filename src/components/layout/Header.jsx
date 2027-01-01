import { Link, useLocation } from 'react-router-dom';
import { Settings, CalendarClock, Archive, FolderOpen, BookMarked } from 'lucide-react';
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


  return (
    <header className="sticky top-0 z-50 glass-strong border-b border-[var(--color-border)] pt-safe">
      <div className="mx-auto max-w-6xl px-2.5 sm:px-4 h-14 flex items-center justify-between gap-1.5 sm:gap-3">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 group min-h-[38px] sm:min-h-[40px]">
          <div className="w-6 h-6 sm:w-8 sm:h-8 bg-white flex items-center justify-center overflow-hidden transition-transform group-hover:scale-105 border border-[var(--color-border)]">
            <img
              src="/batchhub-icon.png"
              alt={APP_NAME}
              width="32"
              height="32"
              decoding="async"
              className="w-full h-full object-contain p-0.5"
            />
          </div>
          <span className="font-display text-[15px] sm:text-lg font-medium tracking-[-0.01em] text-[var(--color-text)] leading-none">
            {APP_NAME}
          </span>
        </Link>

        {/* Right actions: Calendar | Archive | Notes | Material | Notifications | Theme | Gear */}
        <div className="flex items-center gap-0 sm:gap-1.5 shrink-0">
          {!isAdmin && (
            <>
              {/* Calendar Button */}
              <Link
                to="/calendar"
                className={`p-1.5 sm:p-2 min-h-[36px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors ${
                  isCalendar
                    ? 'text-[var(--color-text)] bg-[var(--color-surface-2)] border border-[var(--color-border-light)]'
                    : 'text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]'
                }`}
                aria-label="Academic Calendar"
                title="Academic Calendar"
              >
                <CalendarClock size={16} className="sm:w-[18px] sm:h-[18px]" />
              </Link>

              {/* Archive Button */}
              <Link
                to="/archive"
                className={`p-1.5 sm:p-2 min-h-[36px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors ${
                  isArchive
                    ? 'text-[var(--color-text)] bg-[var(--color-surface-2)] border border-[var(--color-border-light)]'
                    : 'text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]'
                }`}
                aria-label="Archive"
                title="Archive"
              >
                <Archive size={16} className="sm:w-[18px] sm:h-[18px]" />
              </Link>

              {/* Notes Button */}
              <Link
                to="/notes"
                className={`p-1.5 sm:p-2 min-h-[36px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors ${
                  isNotes
                    ? 'text-[var(--color-text)] bg-[var(--color-surface-2)] border border-[var(--color-border-light)]'
                    : 'text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]'
                }`}
                aria-label="Study Notes"
                title="Study Notes"
              >
                <BookMarked size={16} className="sm:w-[18px] sm:h-[18px]" />
              </Link>

              {/* College Study Material Drive Link (between Notes & Notifications) */}
              <a
                href={materialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 sm:p-2 min-h-[36px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors text-[var(--color-text-dim)] hover:text-[var(--color-text)]"
                aria-label="College Study Material & Resources"
                title="College Study Material (Google Drive)"
              >
                <FolderOpen size={16} className="sm:w-[18px] sm:h-[18px]" />
              </a>

              {/* Notifications Toggle */}
              <NotificationToggle />

              {/* Theme Toggle */}
              <ThemeToggle />

              {/* Admin Settings Button */}
              <Link
                to="/admin"
                className="p-1.5 sm:p-2 min-h-[36px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]"
                aria-label="Admin Settings"
                title="Admin Settings"
              >
                <Settings size={16} className="sm:w-[18px] sm:h-[18px]" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
