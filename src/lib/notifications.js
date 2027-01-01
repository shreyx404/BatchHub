import {
  DEFAULT_NOTIFICATION_PREFS,
  NOTIFICATION_PREFS_KEY,
  NOTIFICATION_SEEN_POSTS_KEY,
  NOTIFICATION_SEEN_DEADLINES_KEY,
  DEADLINE_REMINDER_OPTIONS,
} from './constants.js';

const VALID_HOURS = new Set(DEADLINE_REMINDER_OPTIONS.map((o) => o.value));
const MAX_TRACKED_IDS = 150;

/* ── Feature Detection ── */

export function isNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

/* ── Pure Helpers (unit-testable) ── */

export function urlBase64ToUint8Array(base64String) {
  if (!base64String || typeof base64String !== 'string') {
    return new Uint8Array(0);
  }
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getApproachingDeadlines(
  posts,
  hoursBefore = 24,
  notifiedIds = [],
  nowMs = Date.now()
) {
  if (!Array.isArray(posts) || posts.length === 0) return [];
  const windowMs = Math.max(1, Number(hoursBefore) || 24) * 60 * 60 * 1000;
  const seen = new Set(Array.isArray(notifiedIds) ? notifiedIds : []);

  return posts
    .filter((post) => {
      if (!post || !post.id || !post.due_date) return false;
      if (post.status && post.status !== 'published') return false;
      if (seen.has(post.id)) return false;
      const dueMs = new Date(post.due_date).getTime();
      if (Number.isNaN(dueMs)) return false;
      const diff = dueMs - nowMs;
      return diff > 0 && diff <= windowMs;
    })
    .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());
}

export function formatDeadlineReminder(post, nowMs = Date.now()) {
  const title = post?.title || 'Upcoming Deadline';
  const subjectName = post?.subjects?.name || post?.subjects?.code || '';
  const dueMs = post?.due_date ? new Date(post.due_date).getTime() : NaN;

  let timeLabel = 'Due soon';
  if (!Number.isNaN(dueMs)) {
    const diffMinutes = Math.max(1, Math.round((dueMs - nowMs) / (60 * 1000)));
    if (diffMinutes < 60) {
      timeLabel = `Due in ${diffMinutes}m`;
    } else {
      const diffHours = Math.round(diffMinutes / 60);
      if (diffHours < 48) {
        timeLabel = `Due in ${diffHours}h`;
      } else {
        const diffDays = Math.round(diffHours / 24);
        timeLabel = `Due in ${diffDays}d`;
      }
    }
  }

  return {
    title: `Deadline: ${title}`,
    body: subjectName ? `${subjectName} — ${timeLabel}` : timeLabel,
    url: post?.id ? `/post/${post.id}` : '/calendar',
    tag: post?.id ? `batchhub-deadline-${post.id}` : 'batchhub-deadline',
    requireInteraction: !Number.isNaN(dueMs) && dueMs - nowMs <= 6 * 60 * 60 * 1000,
  };
}

export function formatNewPostNotification(post) {
  const title = post?.title || 'New Post';
  const typeLabel = post?.type ? post.type.charAt(0).toUpperCase() + post.type.slice(1) : 'Update';
  const subjectName = post?.subjects?.name || post?.subjects?.code || '';
  const body = subjectName ? `${typeLabel} · ${subjectName}` : `New ${typeLabel.toLowerCase()} posted on BatchHub`;
  return {
    title: `New on BatchHub: ${title}`,
    body,
    url: post?.id ? `/post/${post.id}` : '/',
    tag: post?.id ? `batchhub-post-${post.id}` : 'batchhub-post',
  };
}

/* ── Storage Helpers ── */

function getStorage(storage) {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  return null;
}

export function loadNotificationPrefs(storage) {
  const store = getStorage(storage);
  if (!store) return { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const raw = store.getItem(NOTIFICATION_PREFS_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw);
    const hours = Number(parsed?.deadlineHoursBefore);
    return {
      enabled: Boolean(parsed?.enabled),
      newPosts: parsed?.newPosts !== undefined ? Boolean(parsed.newPosts) : true,
      deadlines: parsed?.deadlines !== undefined ? Boolean(parsed.deadlines) : true,
      deadlineHoursBefore: VALID_HOURS.has(hours) ? hours : DEFAULT_NOTIFICATION_PREFS.deadlineHoursBefore,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefs(prefs, storage) {
  const store = getStorage(storage);
  if (!store) return;
  try {
    store.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTrackedIds(key, storage) {
  const store = getStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTrackedIds(key, ids, storage) {
  const store = getStorage(storage);
  if (!store) return;
  try {
    const unique = Array.from(new Set(ids)).slice(-MAX_TRACKED_IDS);
    store.setItem(key, JSON.stringify(unique));
  } catch {
    // Ignore storage quota errors
  }
}

export function markPostNotified(postId, storage) {
  if (!postId) return;
  const existing = loadTrackedIds(NOTIFICATION_SEEN_POSTS_KEY, storage);
  if (!existing.includes(postId)) {
    saveTrackedIds(NOTIFICATION_SEEN_POSTS_KEY, [...existing, postId], storage);
  }
}

export function markDeadlineNotified(postId, storage) {
  if (!postId) return;
  const existing = loadTrackedIds(NOTIFICATION_SEEN_DEADLINES_KEY, storage);
  if (!existing.includes(postId)) {
    saveTrackedIds(NOTIFICATION_SEEN_DEADLINES_KEY, [...existing, postId], storage);
  }
}

/* ── Permission & Delivery ── */

export async function requestNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export async function showLocalNotification({ title, body, url = '/', tag = 'batchhub-update', requireInteraction = false }) {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/favicon.png',
    tag,
    renotify: true,
    requireInteraction,
    data: { url },
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall through to standard Notification constructor
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      if (url && url.startsWith('/')) {
        window.location.assign(url);
      }
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

/* ── Server Web Push Subscription Sync (optional VAPID mode) ── */

async function fetchPublicVapidKey() {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_VAPID_PUBLIC_KEY) {
    return import.meta.env.VITE_VAPID_PUBLIC_KEY;
  }
  try {
    const res = await fetch('/api/notifications');
    if (!res.ok) return null;
    const data = await res.json();
    return data?.vapidPublicKey || null;
  } catch {
    return null;
  }
}

export async function getExistingPushSubscription() {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToPush(prefs) {
  if (!isPushSupported()) {
    return { pushActive: false, subscription: null };
  }

  const vapidKey = await fetchPublicVapidKey();
  if (!vapidKey) {
    return { pushActive: false, subscription: null };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }

    const res = await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'subscribe',
        subscription: subscription.toJSON(),
        preferences: {
          notify_new_posts: prefs.newPosts,
          notify_deadlines: prefs.deadlines,
          deadline_hours_before: prefs.deadlineHoursBefore,
        },
      }),
    });

    if (!res.ok) {
      return { pushActive: false, subscription };
    }

    return { pushActive: true, subscription };
  } catch {
    return { pushActive: false, subscription: null };
  }
}

export async function syncPushPreferences(prefs) {
  const subscription = await getExistingPushSubscription();
  if (!subscription) return false;
  try {
    const res = await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'updatePreferences',
        endpoint: subscription.endpoint,
        preferences: {
          notify_new_posts: prefs.newPosts,
          notify_deadlines: prefs.deadlines,
          deadline_hours_before: prefs.deadlineHoursBefore,
        },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function unsubscribeFromPush() {
  const subscription = await getExistingPushSubscription();
  if (!subscription) return false;
  const endpoint = subscription.endpoint;

  try {
    await subscription.unsubscribe();
  } catch {
    // Ignore unsubscribe errors
  }

  try {
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'unsubscribe', endpoint }),
    });
  } catch {
    // Best-effort server cleanup
  }
  return true;
}
