import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchPosts, fetchUpcomingDeadlines } from '../lib/api';
import { subscribeCache } from '../lib/cache';
import {
  NOTIFICATION_SEEN_POSTS_KEY,
  NOTIFICATION_SEEN_DEADLINES_KEY,
} from '../lib/constants';
import {
  isNotificationSupported,
  isPushSupported,
  getNotificationPermission,
  loadNotificationPrefs,
  saveNotificationPrefs,
  loadTrackedIds,
  saveTrackedIds,
  markPostNotified,
  markDeadlineNotified,
  requestNotificationPermission,
  showLocalNotification,
  getExistingPushSubscription,
  subscribeToPush,
  syncPushPreferences,
  unsubscribeFromPush,
  getApproachingDeadlines,
  formatDeadlineReminder,
  formatNewPostNotification,
} from '../lib/notifications';

const DEADLINE_CHECK_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

export function useNotifications() {
  const [supported] = useState(() => isNotificationSupported());
  const [pushSupported] = useState(() => isPushSupported());
  const [permission, setPermission] = useState(() => getNotificationPermission());
  const [prefs, setPrefs] = useState(() => loadNotificationPrefs());
  const [pushActive, setPushActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const permissionRef = useRef(permission);
  permissionRef.current = permission;

  // Detect existing Web Push subscription on mount
  useEffect(() => {
    if (!pushSupported) return undefined;
    let cancelled = false;
    getExistingPushSubscription().then((sub) => {
      if (!cancelled) setPushActive(Boolean(sub));
    });
    return () => {
      cancelled = true;
    };
  }, [pushSupported]);

  // Seed seen posts on first enable so old posts don't trigger a storm
  const seedSeenPosts = useCallback(async () => {
    try {
      const existing = loadTrackedIds(NOTIFICATION_SEEN_POSTS_KEY);
      if (existing.length > 0) return;
      const posts = await fetchPosts({});
      if (Array.isArray(posts) && posts.length > 0) {
        saveTrackedIds(
          NOTIFICATION_SEEN_POSTS_KEY,
          posts.map((p) => p.id).filter(Boolean)
        );
      }
    } catch {
      // Ignore seed failure
    }
  }, []);

  // Check for approaching deadlines and alert once per post
  const checkDeadlines = useCallback(async () => {
    const currentPrefs = prefsRef.current;
    if (!currentPrefs.enabled || !currentPrefs.deadlines) return;
    if (permissionRef.current !== 'granted') return;

    try {
      const upcoming = await fetchUpcomingDeadlines();
      const notified = loadTrackedIds(NOTIFICATION_SEEN_DEADLINES_KEY);
      const dueSoon = getApproachingDeadlines(
        upcoming,
        currentPrefs.deadlineHoursBefore,
        notified
      );

      for (const post of dueSoon) {
        const payload = formatDeadlineReminder(post);
        const sent = await showLocalNotification(payload);
        if (sent) {
          markDeadlineNotified(post.id);
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  // Check for newly published posts after realtime/cache updates
  const checkNewPosts = useCallback(async () => {
    const currentPrefs = prefsRef.current;
    if (!currentPrefs.enabled || !currentPrefs.newPosts) return;
    if (permissionRef.current !== 'granted') return;

    try {
      const seen = loadTrackedIds(NOTIFICATION_SEEN_POSTS_KEY);
      const posts = await fetchPosts({});
      if (!Array.isArray(posts) || posts.length === 0) return;

      // On first run, seed silently instead of flooding
      if (seen.length === 0) {
        saveTrackedIds(
          NOTIFICATION_SEEN_POSTS_KEY,
          posts.map((p) => p.id).filter(Boolean)
        );
        return;
      }

      const seenSet = new Set(seen);
      const freshPosts = posts.filter((p) => p?.id && !seenSet.has(p.id));
      for (const post of freshPosts.slice(0, 3)) {
        const sent = await showLocalNotification(formatNewPostNotification(post));
        if (sent) {
          markPostNotified(post.id);
        }
      }
      // Mark any overflow posts as seen so we never spam
      if (freshPosts.length > 3) {
        saveTrackedIds(
          NOTIFICATION_SEEN_POSTS_KEY,
          [...seen, ...freshPosts.map((p) => p.id)]
        );
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  // Subscribe to realtime/cache post updates + periodic deadline checks when enabled
  useEffect(() => {
    if (!prefs.enabled || permission !== 'granted') return undefined;

    checkDeadlines();
    const interval = setInterval(checkDeadlines, DEADLINE_CHECK_INTERVAL_MS);
    const unsubscribe = subscribeCache('posts', () => {
      checkNewPosts();
      checkDeadlines();
    });

    return () => {
      clearInterval(interval);
      unsubscribe();
    };
  }, [prefs.enabled, permission, checkDeadlines, checkNewPosts]);

  const enableNotifications = useCallback(async () => {
    if (!supported) return { ok: false, reason: 'unsupported' };
    setBusy(true);
    try {
      const result = await requestNotificationPermission();
      setPermission(result);
      if (result !== 'granted') {
        return { ok: false, reason: result };
      }

      const nextPrefs = { ...prefsRef.current, enabled: true };
      setPrefs(nextPrefs);
      saveNotificationPrefs(nextPrefs);
      await seedSeenPosts();

      const { pushActive: subscribed } = await subscribeToPush(nextPrefs);
      setPushActive(subscribed);

      // Run initial deadline check right away
      setTimeout(() => {
        checkDeadlines();
      }, 300);

      return { ok: true, pushActive: subscribed };
    } finally {
      setBusy(false);
    }
  }, [supported, seedSeenPosts, checkDeadlines]);

  const disableNotifications = useCallback(async () => {
    setBusy(true);
    try {
      const nextPrefs = { ...prefsRef.current, enabled: false };
      setPrefs(nextPrefs);
      saveNotificationPrefs(nextPrefs);
      await unsubscribeFromPush();
      setPushActive(false);
      return { ok: true };
    } finally {
      setBusy(false);
    }
  }, []);

  const updatePrefs = useCallback(
    async (partial) => {
      const nextPrefs = { ...prefsRef.current, ...partial };
      setPrefs(nextPrefs);
      saveNotificationPrefs(nextPrefs);
      if (pushActive) {
        await syncPushPreferences(nextPrefs);
      }
      if (partial.deadlineHoursBefore || partial.deadlines) {
        setTimeout(() => checkDeadlines(), 200);
      }
    },
    [pushActive, checkDeadlines]
  );

  const sendTestNotification = useCallback(async () => {
    if (!supported) return false;
    let perm = permissionRef.current;
    if (perm !== 'granted') {
      perm = await requestNotificationPermission();
      setPermission(perm);
      if (perm !== 'granted') return false;
    }
    return showLocalNotification({
      title: 'BatchHub Alerts Ready',
      body: 'You will be notified about new posts and approaching deadlines.',
      url: '/calendar',
      tag: 'batchhub-test',
    });
  }, [supported]);

  const isActive = supported && permission === 'granted' && prefs.enabled;

  return {
    supported,
    pushSupported,
    permission,
    prefs,
    pushActive,
    busy,
    isActive,
    enableNotifications,
    disableNotifications,
    updatePrefs,
    sendTestNotification,
  };
}
