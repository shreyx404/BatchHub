import { useState } from 'react';
import { Bell, BellOff, BellRing, Send, AlertCircle, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from './Modal';
import { useNotifications } from '../../hooks/useNotifications';
import { DEADLINE_REMINDER_OPTIONS } from '../../lib/constants';

export default function NotificationToggle({ className = '' }) {
  const [open, setOpen] = useState(false);
  const {
    supported,
    permission,
    prefs,
    pushActive,
    busy,
    isActive,
    enableNotifications,
    disableNotifications,
    updatePrefs,
    sendTestNotification,
  } = useNotifications();

  const handleToggleEnabled = async () => {
    if (isActive) {
      await disableNotifications();
      toast.success('Notifications turned off');
      return;
    }

    const res = await enableNotifications();
    if (res.ok) {
      toast.success(
        res.pushActive
          ? 'Push notifications enabled for this device!'
          : 'Live browser alerts enabled!'
      );
    } else if (res.reason === 'denied') {
      toast.error('Notifications are blocked in your browser settings.');
    } else if (res.reason === 'unsupported') {
      toast.error('Your browser does not support notifications.');
    }
  };

  const handleTest = async () => {
    if (!supported) {
      toast.error('Your browser does not support notifications.');
      return;
    }
    if (permission === 'denied') {
      toast.error('Notifications are blocked. Allow them in browser settings.');
      return;
    }
    if (permission !== 'granted') {
      toast('Enable notifications first to send a test alert.', { icon: '🔔' });
      return;
    }
    const ok = await sendTestNotification();
    if (ok) {
      toast.success('Test notification sent!');
    } else {
      toast.error('Could not send test notification.');
    }
  };

  const Icon = !supported || permission === 'denied'
    ? BellOff
    : isActive
    ? BellRing
    : Bell;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`p-1.5 sm:p-2 min-h-[36px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors relative group ${
          isActive
            ? 'text-[var(--color-text)]'
            : 'text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)]'
        } ${className}`}
        aria-label="Notification preferences"
        title={isActive ? 'Notifications active' : 'Notification preferences'}
      >
        <Icon size={16} className="sm:w-[18px] sm:h-[18px]" />
        {isActive && (
          <span
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-[var(--color-amber)]"
            aria-hidden="true"
          />
        )}
      </button>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Notifications"
        maxWidth="max-w-md"
      >
        <div className="space-y-5">
          {/* Status Banner */}
          <div className="p-3 border border-[var(--color-border)] bg-[var(--color-surface-2)]/60 flex items-start gap-3">
            <div className="mt-0.5 shrink-0">
              {!supported ? (
                <AlertCircle size={16} className="text-[var(--color-text-dim)]" />
              ) : permission === 'denied' ? (
                <AlertCircle size={16} className="text-red-400" />
              ) : isActive ? (
                <Check size={16} className="text-[var(--color-amber)]" />
              ) : (
                <Bell size={16} className="text-[var(--color-text-muted)]" />
              )}
            </div>
            <div className="text-[var(--text-xs)] text-[var(--color-text-muted)] leading-relaxed">
              {!supported ? (
                <p>This browser does not support desktop or push notifications.</p>
              ) : permission === 'denied' ? (
                <p>
                  Notifications are <strong className="text-[var(--color-text)]">blocked</strong>.
                  Update your browser site permissions to allow notifications for BatchHub.
                </p>
              ) : isActive ? (
                <p>
                  <strong className="text-[var(--color-text)]">
                    {pushActive ? 'Web Push active' : 'Live alerts active'}
                  </strong>
                  {' — '}
                  {pushActive
                    ? 'you will receive alerts even when this tab is closed.'
                    : 'you will receive alerts for new posts and upcoming deadlines while BatchHub is open.'}
                </p>
              ) : (
                <p>
                  Get instant alerts when new posts are published or when deadlines are approaching.
                </p>
              )}
            </div>
          </div>

          {/* Primary Enable/Disable Action */}
          <div className="flex items-center justify-between gap-3 py-1 border-b border-[var(--color-border)] pb-4">
            <div>
              <p className="text-[var(--text-sm)] font-medium text-[var(--color-text)]">
                Alerts on this device
              </p>
              <p className="text-[11px] text-[var(--color-text-dim)] mt-0.5">
                Stored locally in your browser
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleEnabled}
              disabled={!supported || busy}
              className={`px-4 py-2 min-h-[40px] text-[var(--text-xs)] font-medium uppercase tracking-[0.06em] border transition-colors ${
                !supported || busy
                  ? 'border-[var(--color-border)] text-[var(--color-text-dim)] cursor-not-allowed opacity-50'
                  : isActive
                  ? 'border-[var(--color-border-light)] bg-[var(--color-surface-2)] text-[var(--color-text)] hover:bg-[var(--color-surface-3)]'
                  : 'btn-primary border-[var(--color-text)]'
              }`}
            >
              {busy ? 'Working...' : isActive ? 'Disable' : 'Enable'}
            </button>
          </div>

          {/* Granular Preferences */}
          <div className={`space-y-4 ${!isActive ? 'opacity-60' : ''}`}>
            <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
              <div>
                <p className="text-[var(--text-xs)] sm:text-[var(--text-sm)] font-medium text-[var(--color-text)]">
                  New posts &amp; notices
                </p>
                <p className="text-[11px] text-[var(--color-text-dim)]">
                  Alert when new assignments, labs, or notices appear
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.newPosts}
                onChange={(e) => updatePrefs({ newPosts: e.target.checked })}
                className="w-4 h-4 accent-[var(--color-amber)] shrink-0 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
              <div>
                <p className="text-[var(--text-xs)] sm:text-[var(--text-sm)] font-medium text-[var(--color-text)]">
                  Approaching deadlines
                </p>
                <p className="text-[11px] text-[var(--color-text-dim)]">
                  Remind before a published deadline is due
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.deadlines}
                onChange={(e) => updatePrefs({ deadlines: e.target.checked })}
                className="w-4 h-4 accent-[var(--color-amber)] shrink-0 cursor-pointer"
              />
            </label>

            {prefs.deadlines && (
              <div className="space-y-1.5 pt-1">
                <label
                  htmlFor="deadline-lead-time"
                  className="block text-[10px] uppercase tracking-[0.08em] font-medium text-[var(--color-text-dim)]"
                >
                  Reminder lead time
                </label>
                <select
                  id="deadline-lead-time"
                  value={prefs.deadlineHoursBefore}
                  onChange={(e) =>
                    updatePrefs({ deadlineHoursBefore: Number(e.target.value) })
                  }
                  className="input-field w-full h-10 text-[var(--text-xs)] sm:text-[var(--text-sm)]"
                >
                  {DEADLINE_REMINDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Test Notification Action */}
          <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleTest}
              disabled={!supported || permission === 'denied' || !isActive}
              title={!isActive ? 'Enable notifications first to send a test alert' : 'Send a test notification'}
              className={`inline-flex items-center gap-2 px-3 py-2 min-h-[40px] text-[var(--text-xs)] border transition-colors ${
                !supported || permission === 'denied' || !isActive
                  ? 'border-[var(--color-border)] text-[var(--color-text-dim)] cursor-not-allowed opacity-50'
                  : 'border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-2)]'
              }`}
            >
              <Send size={13} />
              Send Test Alert
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-3 py-2 min-h-[40px] text-[var(--text-xs)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
