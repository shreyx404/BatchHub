import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

// ── Constants ──────────────────────────────────────────────────
const MAX_ATTEMPTS_PER_IP = 10;
const MAX_ATTEMPTS_PER_FINGERPRINT = 10;
const GLOBAL_MAX_ATTEMPTS_PER_DAY = 30;
const WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

// ── In-memory rate limiter (per-IP, survives within serverless warm instances) ──
const failedAttempts = new Map();

function isIpRateLimited(ip) {
  const entry = failedAttempts.get(ip);
  if (!entry) return false;
  if (Date.now() - entry.firstAttempt > WINDOW_MS) {
    failedAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS_PER_IP;
}

function recordIpFailedAttempt(ip) {
  const entry = failedAttempts.get(ip);
  if (!entry || Date.now() - entry.firstAttempt > WINDOW_MS) {
    failedAttempts.set(ip, { count: 1, firstAttempt: Date.now() });
  } else {
    entry.count++;
  }
}

function clearIpFailedAttempts(ip) {
  failedAttempts.delete(ip);
}

// ── In-memory rate limiter (per-fingerprint) ───────────────────
const fingerprintAttempts = new Map();

function isFingerprintRateLimited(fp) {
  if (!fp) return false;
  const entry = fingerprintAttempts.get(fp);
  if (!entry) return false;
  if (Date.now() - entry.firstAttempt > WINDOW_MS) {
    fingerprintAttempts.delete(fp);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS_PER_FINGERPRINT;
}

function recordFingerprintFailedAttempt(fp) {
  if (!fp) return;
  const entry = fingerprintAttempts.get(fp);
  if (!entry || Date.now() - entry.firstAttempt > WINDOW_MS) {
    fingerprintAttempts.set(fp, { count: 1, firstAttempt: Date.now() });
  } else {
    entry.count++;
  }
}

function clearFingerprintFailedAttempts(fp) {
  if (fp) fingerprintAttempts.delete(fp);
}

// ── Cloudflare Turnstile verification ──────────────────────────
async function verifyTurnstileToken(token, ip) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true; // Skip if not configured (dev/demo mode)
  if (!token) return false; // Token required when secret is configured

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret,
        response: token,
        remoteip: ip,
      }),
    });
    const data = await response.json();
    return data.success === true;
  } catch {
    // If Cloudflare is unreachable, fail open to avoid locking out admins
    console.error('Turnstile verification failed — network error');
    return true;
  }
}

// ── Reusable Supabase client (reused across warm serverless invocations) ──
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

// ── Warm verified-IP cache (skips redundant rate-limit DB reads on authenticated CRUD) ──
const VERIFIED_IP_TTL_MS = 60 * 1000; // 60 seconds
const verifiedSessionIps = new Map();

function isVerifiedIpWarm(ip) {
  if (!ip || ip === 'unknown') return false;
  const expiresAt = verifiedSessionIps.get(ip);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    verifiedSessionIps.delete(ip);
    return false;
  }
  return true;
}

function markVerifiedIpWarm(ip) {
  if (!ip || ip === 'unknown') return;
  verifiedSessionIps.set(ip, Date.now() + VERIFIED_IP_TTL_MS);
}

function clearVerifiedIp(ip) {
  if (ip) verifiedSessionIps.delete(ip);
}

// ── Global & Persistent rate limiters via Supabase (single combined query) ──
async function checkPersistentRateLimits(supabase, ip) {
  if (!supabase) return { ipLimited: false, globalLimited: false, ipFailedCount: 0 };
  try {
    const cutoff = new Date(Date.now() - WINDOW_MS).toISOString();
    const { data, error } = await supabase
      .from('admin_login_attempts')
      .select('ip')
      .eq('success', false)
      .gte('attempted_at', cutoff)
      .limit(GLOBAL_MAX_ATTEMPTS_PER_DAY);

    if (error) {
      console.error('Persistent rate limit check error:', error);
      return { ipLimited: false, globalLimited: false, ipFailedCount: 0 }; // Fail open
    }

    const rows = data || [];
    const ipFailedCount = ip && ip !== 'unknown'
      ? rows.reduce((acc, row) => (row.ip === ip ? acc + 1 : acc), 0)
      : 0;

    return {
      ipLimited: ipFailedCount >= MAX_ATTEMPTS_PER_IP,
      globalLimited: rows.length >= GLOBAL_MAX_ATTEMPTS_PER_DAY,
      ipFailedCount,
    };
  } catch {
    return { ipLimited: false, globalLimited: false, ipFailedCount: 0 }; // Fail open
  }
}

async function logLoginAttempt(supabase, { ip, fingerprint, success }) {
  try {
    await supabase.from('admin_login_attempts').insert({
      ip: ip || 'unknown',
      fingerprint: fingerprint || null,
      success,
    });
  } catch (err) {
    console.error('Failed to log login attempt:', err);
  }
}

async function cleanupOldAttempts(supabase) {
  try {
    const cutoff = new Date(Date.now() - WINDOW_MS * 7).toISOString(); // Clean up entries older than 7 days
    await supabase
      .from('admin_login_attempts')
      .delete()
      .lt('attempted_at', cutoff);
  } catch {
    // Non-critical — cleanup failure is acceptable
  }
}

// ── Timing-safe string comparison ──────────────────────────────
function timingSafeCompare(a, b) {
  if (!a || !b) return false;
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// ── Payload validators (whitelist allowed fields) ──────────────
const POST_FIELDS = ['title', 'content', 'type', 'subject_id', 'is_pinned', 'pinned_until', 'status', 'publish_at', 'due_date', 'created_at', 'tags', 'links'];
const SUBJECT_FIELDS = ['name', 'code', 'color', 'semester'];
const NOTE_FIELDS = ['title', 'subtitle', 'subject_id', 'url', 'tags', 'sort_order'];
const ALLOWED_SETTING_KEYS = ['college_material_url', 'active_semester'];

function pick(obj, fields) {
  if (!obj || typeof obj !== 'object') return {};
  const result = {};
  for (const key of fields) {
    if (key in obj) result[key] = obj[key];
  }
  return result;
}


// ── CORS helper ────────────────────────────────────────────────
function setCorsHeaders(req, res) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN;
  const origin = allowedOrigin || req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
}

// ── Main handler ───────────────────────────────────────────────
export default async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown';
  const { fingerprint, turnstileToken, action, payload } = req.body || {};

  // ── Layer 1: Per-IP rate limit (in-memory) ──
  if (isIpRateLimited(clientIp)) {
    res.setHeader('Retry-After', '86400');
    return res.status(429).json({ error: 'Too many failed attempts (10/10). Account locked for 24 hours. Please try again later.' });
  }

  // ── Layer 2: Per-device fingerprint rate limit (in-memory) ──
  if (isFingerprintRateLimited(fingerprint)) {
    res.setHeader('Retry-After', '86400');
    return res.status(429).json({ error: 'This device has been locked out due to too many failed attempts. Please try again in 24 hours.' });
  }

  // ── Layer 3: Cloudflare Turnstile CAPTCHA verification (on login / ping) ──
  if (action === '__ping' || turnstileToken) {
    const turnstileValid = await verifyTurnstileToken(turnstileToken, clientIp);
    if (!turnstileValid) {
      return res.status(403).json({ error: 'Bot verification failed. Please refresh the page and try again.' });
    }
  }

  // ── Layer 4: Verify Authorization ──
  const authHeader = req.headers.authorization;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminPassword) {
    console.error('ADMIN_PASSWORD environment variable is not set.');
    return res.status(500).json({ error: 'Admin authentication is not configured on the server.' });
  }

  // Reuse cached Supabase client across warm serverless invocations
  const supabase = getSupabaseClient();
  const isPasswordValid = Boolean(authHeader && timingSafeCompare(authHeader, `Bearer ${adminPassword}`));

  // Skip persistent DB rate-limit read only on already-verified warm sessions for CRUD actions
  // (Always check on __ping logins, on cold starts, and on invalid passwords)
  let ipFailedCountFromDb = 0;
  const shouldCheckPersistentLimits =
    supabase && (!isPasswordValid || action === '__ping' || !isVerifiedIpWarm(clientIp));

  if (shouldCheckPersistentLimits) {
    const { ipLimited, globalLimited, ipFailedCount } = await checkPersistentRateLimits(supabase, clientIp);
    ipFailedCountFromDb = ipFailedCount;

    if (ipLimited) {
      clearVerifiedIp(clientIp);
      res.setHeader('Retry-After', '86400');
      return res.status(429).json({ error: 'Too many failed attempts (10/10). Account locked for 24 hours. Please try again later.' });
    }

    // ── Layer 5: Global site-wide rate limit (Supabase persistent) ──
    if (globalLimited) {
      clearVerifiedIp(clientIp);
      res.setHeader('Retry-After', '86400');
      return res.status(429).json({
        error: `Admin login is temporarily disabled due to excessive failed attempts across the site (${GLOBAL_MAX_ATTEMPTS_PER_DAY}/day limit reached). Please try again later.`
      });
    }
  }

  if (!isPasswordValid) {
    clearVerifiedIp(clientIp);
    // Record failure across all tracking layers
    recordIpFailedAttempt(clientIp);
    recordFingerprintFailedAttempt(fingerprint);

    // Log to Supabase for persistent tracking
    if (supabase) {
      await logLoginAttempt(supabase, { ip: clientIp, fingerprint, success: false });
    }

    const failedCount = Math.max(
      failedAttempts.get(clientIp)?.count || 1,
      supabase && clientIp !== 'unknown' ? ipFailedCountFromDb + 1 : 0
    );

    const remaining = Math.max(0, MAX_ATTEMPTS_PER_IP - failedCount);
    return res.status(401).json({
      error: remaining > 0
        ? `Unauthorized. Invalid admin password. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        : 'Too many failed attempts (10/10). Account locked for 24 hours.'
    });
  }

  // ── Auth successful ──
  clearIpFailedAttempts(clientIp);
  clearFingerprintFailedAttempts(fingerprint);
  markVerifiedIpWarm(clientIp);

  // Only log login attempts & trigger cleanup during actual login (__ping), not on every CRUD call
  if (action === '__ping') {
    if (supabase) {
      await logLoginAttempt(supabase, { ip: clientIp, fingerprint, success: true });
      cleanupOldAttempts(supabase); // Fire-and-forget cleanup
    }
    return res.status(200).json({ data: { authenticated: true } });
  }

  // ── Process the action with validated payloads ──
  if (!action || typeof action !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid action.' });
  }

  const VALID_ACTIONS = [
    'getAllPosts',
    'getPost',
    'createPost',
    'updatePost',
    'deletePost',
    'bulkUpdatePosts',
    'bulkDeletePosts',
    'createSubject',
    'updateSubject',
    'deleteSubject',
    'getAllNotes',
    'createNote',
    'updateNote',
    'deleteNote',
    'getCalendarDeadlines',
    'autoArchiveExpired',
    'getSetting',
    'updateSetting',
  ];

  if (!VALID_ACTIONS.includes(action)) {
    return res.status(400).json({ error: 'Unknown action.' });
  }

  // Early validation of action payloads
  if (action === 'getSetting') {
    const key = payload?.key;
    if (!key || !ALLOWED_SETTING_KEYS.includes(key)) {
      return res.status(400).json({ error: 'Invalid or disallowed setting key.' });
    }
  }

  if (action === 'updateSetting') {
    const { key, value } = payload || {};
    if (!key || !ALLOWED_SETTING_KEYS.includes(key)) {
      return res.status(400).json({ error: 'Invalid or disallowed setting key.' });
    }
    if (typeof value !== 'string') {
      return res.status(400).json({ error: 'Setting value must be a string.' });
    }
    const trimmed = value.trim();
    if (key === 'college_material_url') {
      if (!/^https?:\/\//i.test(trimmed)) {
        return res.status(400).json({ error: 'URL must begin with http:// or https://' });
      }
    }
    if (key === 'active_semester' && trimmed !== '') {
      const num = Number(trimmed);
      if (!Number.isInteger(num) || num < 1 || num > 12) {
        return res.status(400).json({ error: 'Semester must be empty or a whole number between 1 and 12.' });
      }
    }
  }

  if (!supabase) {
    return res.status(500).json({ error: 'Server missing Supabase keys.' });
  }

  try {
    let result;
    switch (action) {
      case 'getAllPosts': {
        result = await supabase
          .from('posts')
          .select('*, subjects(*)')
          .order('created_at', { ascending: false });

        if (!result.error && Array.isArray(result.data)) {
          const nowMs = Date.now();
          const cutoffMs = nowMs - 24 * 60 * 60 * 1000;
          const expiredIds = [];
          const publishDueIds = [];
          for (let i = 0; i < result.data.length; i++) {
            const post = result.data[i];
            if (post.status === 'draft' && post.publish_at && new Date(post.publish_at).getTime() <= nowMs) {
              publishDueIds.push(post.id);
              result.data[i] = { ...post, status: 'published', publish_at: null };
            } else if (post.status === 'published' && post.due_date && new Date(post.due_date).getTime() < cutoffMs) {
              expiredIds.push(post.id);
              result.data[i] = { ...post, status: 'archived' };
            }
          }
          if (publishDueIds.length > 0) {
            try {
              await supabase
                .from('posts')
                .update({ status: 'published', publish_at: null })
                .in('id', publishDueIds);
            } catch (err) {
              console.error('[getAllPosts] Scheduled publish check error:', err);
            }
          }
          if (expiredIds.length > 0) {
            try {
              await supabase
                .from('posts')
                .update({ status: 'archived' })
                .in('id', expiredIds);
            } catch (err) {
              console.error('[getAllPosts] Auto-archive check error:', err);
            }
          }
        }
        break;
      }
      case 'getPost': {
        if (!payload?.id) return res.status(400).json({ error: 'Missing post ID.' });
        result = await supabase
          .from('posts')
          .select('*, subjects(*)')
          .eq('id', payload.id)
          .single();
        break;
      }
      case 'createPost':
        result = await supabase.from('posts').insert(pick(payload, POST_FIELDS)).select('*, subjects(*)').single();
        break;
      case 'updatePost': {
        if (!payload?.id) return res.status(400).json({ error: 'Missing post ID.' });
        const updates = pick(payload.updates, POST_FIELDS);
        result = await supabase.from('posts').update(updates).eq('id', payload.id).select('*, subjects(*)').single();
        break;
      }
      case 'deletePost':
        if (!payload?.id) return res.status(400).json({ error: 'Missing post ID.' });
        result = await supabase.from('posts').delete().eq('id', payload.id);
        break;
      case 'bulkUpdatePosts': {
        const ids = Array.isArray(payload?.ids) ? payload.ids.filter(Boolean) : [];
        if (ids.length === 0) return res.status(400).json({ error: 'No post IDs provided.' });
        const updates = pick(payload.updates, POST_FIELDS);
        if (Object.keys(updates).length === 0) {
          return res.status(400).json({ error: 'No valid update fields provided.' });
        }
        result = await supabase.from('posts').update(updates).in('id', ids).select('*, subjects(*)');
        break;
      }
      case 'bulkDeletePosts': {
        const ids = Array.isArray(payload?.ids) ? payload.ids.filter(Boolean) : [];
        if (ids.length === 0) return res.status(400).json({ error: 'No post IDs provided.' });
        result = await supabase.from('posts').delete().in('id', ids);
        break;
      }
      case 'createSubject': {
        const subjectData = pick(payload, SUBJECT_FIELDS);
        if (subjectData.semester === '' || subjectData.semester === undefined) {
          subjectData.semester = null;
        } else if (subjectData.semester !== null) {
          const num = Number(subjectData.semester);
          subjectData.semester = Number.isInteger(num) && num >= 1 && num <= 12 ? num : null;
        }
        result = await supabase.from('subjects').insert(subjectData).select().single();
        break;
      }
      case 'updateSubject': {
        if (!payload?.id) return res.status(400).json({ error: 'Missing subject ID.' });
        const updates = pick(payload.updates, SUBJECT_FIELDS);
        if ('semester' in updates) {
          if (updates.semester === '' || updates.semester === null || updates.semester === undefined) {
            updates.semester = null;
          } else {
            const num = Number(updates.semester);
            updates.semester = Number.isInteger(num) && num >= 1 && num <= 12 ? num : null;
          }
        }
        result = await supabase.from('subjects').update(updates).eq('id', payload.id).select().single();
        break;
      }
      case 'deleteSubject':
        if (!payload?.id) return res.status(400).json({ error: 'Missing subject ID.' });
        result = await supabase.from('subjects').delete().eq('id', payload.id);
        break;
      case 'getAllNotes':
        result = await supabase
          .from('notes')
          .select('*, subjects(*)')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false });
        break;
      case 'createNote': {
        if (!payload?.title || !payload?.url) return res.status(400).json({ error: 'Title and URL are required.' });
        const trimmedUrl = String(payload.url).trim();
        if (!/^https?:\/\//i.test(trimmedUrl)) {
          return res.status(400).json({ error: 'Note URL must begin with http:// or https://' });
        }
        const noteData = pick({ ...payload, url: trimmedUrl }, NOTE_FIELDS);
        result = await supabase.from('notes').insert(noteData).select('*, subjects(*)').single();
        break;
      }
      case 'updateNote': {
        if (!payload?.id) return res.status(400).json({ error: 'Missing note ID.' });
        const updates = pick(payload.updates, NOTE_FIELDS);
        if (updates.url) {
          const trimmed = String(updates.url).trim();
          if (!/^https?:\/\//i.test(trimmed)) {
            return res.status(400).json({ error: 'Note URL must begin with http:// or https://' });
          }
          updates.url = trimmed;
        }
        result = await supabase.from('notes').update(updates).eq('id', payload.id).select('*, subjects(*)').single();
        break;
      }
      case 'deleteNote':
        if (!payload?.id) return res.status(400).json({ error: 'Missing note ID.' });
        result = await supabase.from('notes').delete().eq('id', payload.id);
        break;
      case 'getCalendarDeadlines': {
        let query = supabase
          .from('posts')
          .select('*, subjects(*)')
          .not('due_date', 'is', null);

        if (payload?.status && payload.status !== 'all') {
          query = query.eq('status', payload.status);
        } else if (payload?.includeDrafts) {
          query = query.in('status', ['published', 'archived', 'draft']);
        } else {
          query = query.in('status', ['published', 'archived']);
        }

        if (payload?.start) query = query.gte('due_date', payload.start);
        if (payload?.end) query = query.lte('due_date', payload.end);
        result = await query.order('due_date', { ascending: true });
        break;
      }
      case 'autoArchiveExpired': {
        // Archive all published posts whose due_date is more than 24 hours in the past
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        result = await supabase
          .from('posts')
          .update({ status: 'archived' })
          .eq('status', 'published')
          .not('due_date', 'is', null)
          .lt('due_date', cutoff)
          .select('id, title');
        break;
      }
      case 'getSetting': {
        const key = payload?.key;
        if (!key || !ALLOWED_SETTING_KEYS.includes(key)) {
          return res.status(400).json({ error: 'Invalid or disallowed setting key.' });
        }
        result = await supabase
          .from('app_settings')
          .select('*')
          .eq('key', key)
          .maybeSingle();
        break;
      }
      case 'updateSetting': {
        const { key, value } = payload || {};
        if (!key || !ALLOWED_SETTING_KEYS.includes(key)) {
          return res.status(400).json({ error: 'Invalid or disallowed setting key.' });
        }
        if (typeof value !== 'string') {
          return res.status(400).json({ error: 'Setting value must be a string.' });
        }
        const trimmed = value.trim();
        if (key === 'college_material_url') {
          if (!/^https?:\/\//i.test(trimmed)) {
            return res.status(400).json({ error: 'URL must begin with http:// or https://' });
          }
        }
        if (key === 'active_semester' && trimmed !== '') {
          const num = Number(trimmed);
          if (!Number.isInteger(num) || num < 1 || num > 12) {
            return res.status(400).json({ error: 'Semester must be empty or a whole number between 1 and 12.' });
          }
        }
        result = await supabase
          .from('app_settings')
          .upsert({ key, value: trimmed, updated_at: new Date().toISOString() }, { onConflict: 'key' })
          .select()
          .single();
        break;
      }
      default:
        return res.status(400).json({ error: 'Unknown action.' });
    }


    if (result.error) {
      throw result.error;
    }

    return res.status(200).json({ data: result.data });
  } catch (error) {
    console.error('Admin API Error:', error);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}

