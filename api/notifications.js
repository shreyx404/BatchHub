import { createClient } from '@supabase/supabase-js';

const VALID_HOURS_BEFORE = [6, 12, 24, 48];
const VALID_ACTIONS = ['subscribe', 'unsubscribe', 'updatePreferences'];

let cachedSupabase = { url: null, key: null, client: null };

function getSupabaseClient() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (cachedSupabase.client && cachedSupabase.url === url && cachedSupabase.key === key) {
    return cachedSupabase.client;
  }
  cachedSupabase = { url, key, client: createClient(url, key) };
  return cachedSupabase.client;
}

function isValidPushEndpoint(endpoint) {
  if (!endpoint || typeof endpoint !== 'string') return false;
  try {
    const parsed = new URL(endpoint.trim());
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function sanitizePreferences(prefs = {}) {
  const result = {};
  if (typeof prefs.notify_new_posts === 'boolean') {
    result.notify_new_posts = prefs.notify_new_posts;
  }
  if (typeof prefs.notify_deadlines === 'boolean') {
    result.notify_deadlines = prefs.notify_deadlines;
  }
  if (prefs.deadline_hours_before !== undefined) {
    const hours = Number(prefs.deadline_hours_before);
    if (VALID_HOURS_BEFORE.includes(hours)) {
      result.deadline_hours_before = hours;
    }
  }
  return result;
}

/**
 * Public serverless API for Web Push subscription management.
 * - GET: returns public VAPID key configuration status
 * - POST: subscribe / updatePreferences / unsubscribe a push endpoint
 */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || null;
  const supabase = getSupabaseClient();

  if (req.method === 'GET') {
    return res.status(200).json({
      configured: Boolean(vapidPublicKey && supabase),
      vapidPublicKey: vapidPublicKey || null,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { action, subscription, endpoint, preferences } = req.body || {};

  if (!action || !VALID_ACTIONS.includes(action)) {
    return res.status(400).json({ error: 'Missing or invalid action.' });
  }

  if (!supabase) {
    return res.status(503).json({
      error: 'Push subscription storage is not configured on the server.',
    });
  }

  try {
    if (action === 'subscribe') {
      const subEndpoint = subscription?.endpoint?.trim();
      const p256dh = subscription?.keys?.p256dh;
      const auth = subscription?.keys?.auth;

      if (!isValidPushEndpoint(subEndpoint)) {
        return res.status(400).json({ error: 'Invalid push subscription endpoint. Must be an https:// URL.' });
      }
      if (!p256dh || typeof p256dh !== 'string' || !auth || typeof auth !== 'string') {
        return res.status(400).json({ error: 'Missing push subscription encryption keys.' });
      }

      const safePrefs = sanitizePreferences(preferences);
      const record = {
        endpoint: subEndpoint,
        p256dh: p256dh.trim(),
        auth: auth.trim(),
        notify_new_posts: safePrefs.notify_new_posts ?? true,
        notify_deadlines: safePrefs.notify_deadlines ?? true,
        deadline_hours_before: safePrefs.deadline_hours_before ?? 24,
      };

      const { error } = await supabase
        .from('push_subscriptions')
        .upsert(record, { onConflict: 'endpoint' });

      if (error) throw error;
      return res.status(200).json({ data: { subscribed: true } });
    }

    if (action === 'updatePreferences') {
      const subEndpoint = typeof endpoint === 'string' ? endpoint.trim() : '';
      if (!isValidPushEndpoint(subEndpoint)) {
        return res.status(400).json({ error: 'Invalid push subscription endpoint.' });
      }

      const safePrefs = sanitizePreferences(preferences);
      if (Object.keys(safePrefs).length === 0) {
        return res.status(400).json({ error: 'No valid preference fields provided.' });
      }

      const { error } = await supabase
        .from('push_subscriptions')
        .update(safePrefs)
        .eq('endpoint', subEndpoint);

      if (error) throw error;
      return res.status(200).json({ data: { updated: true } });
    }

    if (action === 'unsubscribe') {
      const subEndpoint = typeof endpoint === 'string' ? endpoint.trim() : '';
      if (!isValidPushEndpoint(subEndpoint)) {
        return res.status(400).json({ error: 'Invalid push subscription endpoint.' });
      }

      const { error } = await supabase
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', subEndpoint);

      if (error) throw error;
      return res.status(200).json({ data: { unsubscribed: true } });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (err) {
    console.error('[notifications API] Error:', err);
    return res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
}
