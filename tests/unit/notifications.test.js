import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  urlBase64ToUint8Array,
  getApproachingDeadlines,
  formatDeadlineReminder,
  formatNewPostNotification,
  loadNotificationPrefs,
  saveNotificationPrefs,
} from '../../src/lib/notifications.js';
import { DEFAULT_NOTIFICATION_PREFS } from '../../src/lib/constants.js';
import notificationsHandler from '../../api/notifications.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function createMockRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;
  return {
    headers,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    setHeader(k, v) {
      headers[k] = v;
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      body = data;
      return this;
    },
    end() {
      return this;
    },
  };
}

describe('Push Notifications Utilities & API', () => {
  describe('urlBase64ToUint8Array', () => {
    it('should convert a URL-safe base64 string to Uint8Array', () => {
      const result = urlBase64ToUint8Array('AQIDBA');
      assert.deepEqual(Array.from(result), [1, 2, 3, 4]);
    });

    it('should return an empty Uint8Array for empty input', () => {
      assert.equal(urlBase64ToUint8Array('').length, 0);
      assert.equal(urlBase64ToUint8Array(null).length, 0);
    });
  });

  describe('getApproachingDeadlines', () => {
    const nowMs = Date.parse('2027-01-10T12:00:00.000Z');
    const posts = [
      { id: 'soon-1', title: 'Due in 3h', status: 'published', due_date: '2027-01-10T15:00:00.000Z' },
      { id: 'soon-2', title: 'Due in 20h', status: 'published', due_date: '2027-01-11T08:00:00.000Z' },
      { id: 'later', title: 'Due in 36h', status: 'published', due_date: '2027-01-12T00:00:00.000Z' },
      { id: 'past', title: 'Already past', status: 'published', due_date: '2027-01-10T10:00:00.000Z' },
      { id: 'draft', title: 'Draft post', status: 'draft', due_date: '2027-01-10T14:00:00.000Z' },
      { id: 'notified', title: 'Already notified', status: 'published', due_date: '2027-01-10T13:00:00.000Z' },
    ];

    it('should return only published unnotified posts due within the window sorted ascending', () => {
      const result = getApproachingDeadlines(posts, 24, ['notified'], nowMs);
      assert.deepEqual(
        result.map((p) => p.id),
        ['soon-1', 'soon-2']
      );
    });

    it('should expand results when hoursBefore window is larger', () => {
      const result = getApproachingDeadlines(posts, 48, ['notified'], nowMs);
      assert.deepEqual(
        result.map((p) => p.id),
        ['soon-1', 'soon-2', 'later']
      );
    });
  });

  describe('notification formatters', () => {
    const nowMs = Date.parse('2027-01-10T12:00:00.000Z');

    it('should format approaching deadline reminders with urgency flag', () => {
      const payload = formatDeadlineReminder(
        {
          id: 'p-1',
          title: 'OS Lab 4',
          due_date: '2027-01-10T14:00:00.000Z',
          subjects: { name: 'Operating Systems' },
        },
        nowMs
      );
      assert.equal(payload.title, 'Deadline: OS Lab 4');
      assert.equal(payload.body, 'Operating Systems — Due in 2h');
      assert.equal(payload.url, '/post/p-1');
      assert.equal(payload.requireInteraction, true);
    });

    it('should format new post notifications cleanly', () => {
      const payload = formatNewPostNotification({
        id: 'p-2',
        title: 'Midterm Syllabus',
        type: 'notice',
        subjects: { code: 'CS301' },
      });
      assert.equal(payload.title, 'New on BatchHub: Midterm Syllabus');
      assert.equal(payload.body, 'Notice · CS301');
      assert.equal(payload.url, '/post/p-2');
    });
  });

  describe('notification preference persistence', () => {
    it('should return defaults when empty or invalid JSON', () => {
      const storage = createMemoryStorage();
      assert.deepEqual(loadNotificationPrefs(storage), DEFAULT_NOTIFICATION_PREFS);
      storage.setItem('batchhub_notification_prefs', '{broken');
      assert.deepEqual(loadNotificationPrefs(storage), DEFAULT_NOTIFICATION_PREFS);
    });

    it('should save and reload valid preferences and coerce invalid hours', () => {
      const storage = createMemoryStorage();
      saveNotificationPrefs(
        { enabled: true, newPosts: false, deadlines: true, deadlineHoursBefore: 12 },
        storage
      );
      assert.deepEqual(loadNotificationPrefs(storage), {
        enabled: true,
        newPosts: false,
        deadlines: true,
        deadlineHoursBefore: 12,
      });

      saveNotificationPrefs(
        { enabled: true, newPosts: true, deadlines: true, deadlineHoursBefore: 999 },
        storage
      );
      assert.equal(loadNotificationPrefs(storage).deadlineHoursBefore, 24);
    });
  });

  describe('/api/notifications serverless handler', () => {
    it('should respond to OPTIONS preflight with 204', async () => {
      const res = createMockRes();
      await notificationsHandler({ method: 'OPTIONS' }, res);
      assert.equal(res.statusCode, 204);
    });

    it('should reject unsupported methods with 405', async () => {
      const res = createMockRes();
      await notificationsHandler({ method: 'DELETE' }, res);
      assert.equal(res.statusCode, 405);
    });

    it('should return public VAPID status on GET', async () => {
      const prev = process.env.VAPID_PUBLIC_KEY;
      delete process.env.VAPID_PUBLIC_KEY;
      delete process.env.VITE_VAPID_PUBLIC_KEY;
      const res = createMockRes();
      await notificationsHandler({ method: 'GET' }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.configured, false);
      assert.equal(res.body.vapidPublicKey, null);
      if (prev) process.env.VAPID_PUBLIC_KEY = prev;
    });

    it('should reject unknown POST actions with 400', async () => {
      const res = createMockRes();
      await notificationsHandler({ method: 'POST', body: { action: 'dropTable' } }, res);
      assert.equal(res.statusCode, 400);
    });

    it('should return 503 when Supabase is not configured on valid POST actions', async () => {
      const prevUrl = process.env.VITE_SUPABASE_URL;
      const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      delete process.env.VITE_SUPABASE_URL;
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      const res = createMockRes();
      await notificationsHandler(
        {
          method: 'POST',
          body: {
            action: 'subscribe',
            subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'k1', auth: 'k2' } },
          },
        },
        res
      );
      assert.equal(res.statusCode, 503);
      if (prevUrl) process.env.VITE_SUPABASE_URL = prevUrl;
      if (prevKey) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    });
  });
});
