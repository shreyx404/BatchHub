import { supabase, isSupabaseConfigured } from './supabase.js';
import { DEMO_POSTS, DEMO_SUBJECTS, DEMO_NOTES, DEMO_SETTINGS } from './demoData.js';
import { DEFAULT_COLLEGE_MATERIAL_URL, SETTING_KEYS } from './constants.js';
import {
  CACHE_TTL,
  getCacheEntry,
  getCachedValue,
  setCacheValue,
  deleteCacheKey,
  invalidateCachePrefix,
  dedupeInFlight,
  seedPostsCache,
  setCachedPost,
  getCachedPost,
  applyPostCreatedToCaches,
  applyPostUpdatedToCaches,
  applyPostDeletedToCaches,
  applyPostsBulkUpdatedToCaches,
  applyPostsBulkDeletedToCaches,
  applySubjectCreatedToCaches,
  applySubjectUpdatedToCaches,
  applySubjectDeletedToCaches,
  applyNoteCreatedToCaches,
  applyNoteUpdatedToCaches,
  applyNoteDeletedToCaches,
  notifyCache,
} from './cache.js';

function getSessionAdminToken() {
  try {
    return typeof sessionStorage !== 'undefined'
      ? sessionStorage.getItem('batchhub_admin_token')
      : null;
  } catch {
    return null;
  }
}

async function adminRequest(action, payload) {
  const token = getSessionAdminToken();
  const response = await fetch('/api/admin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { 'Authorization': `Bearer ${token}` }),
    },
    body: JSON.stringify({ action, payload }),
  });

  if (!response.ok) {
    if (response.status === 401) {
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem('batchhub_admin_token');
        }
      } catch {}
    }
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Admin request failed');
  }

  const { data } = await response.json();
  return data;
}

/* ============================================================
   Posts API
   ============================================================ */

export const AUTO_ARCHIVE_CUTOFF_MS = 24 * 60 * 60 * 1000; // 24 hours
let lastAutoArchiveAt = 0;

function getPostsCacheKey({ type, subjectId, search, status = 'published' } = {}) {
  return `posts:${status}:${type || ''}:${subjectId || ''}:${(search || '').trim().toLowerCase()}`;
}

function processPostsList(posts, { type, subjectId, search, status = 'published' } = {}) {
  const now = new Date();
  const archiveCutoff = new Date(now.getTime() - AUTO_ARCHIVE_CUTOFF_MS);
  const searchQuery = search ? search.trim().toLowerCase() : '';

  let filtered = [];
  for (const post of posts) {
    if (type && post.type !== type) continue;
    if (subjectId && post.subject_id !== subjectId) continue;
    if (searchQuery) {
      const titleMatch = post.title?.toLowerCase().includes(searchQuery);
      const contentMatch = post.content?.toLowerCase().includes(searchQuery);
      if (!titleMatch && !contentMatch) continue;
    }

    const isExpired = post.due_date && new Date(post.due_date) < archiveCutoff;
    const isScheduledFuture = post.publish_at && new Date(post.publish_at) > now;
    if (status === 'published') {
      if (post.status !== 'published' || isExpired || isScheduledFuture) continue;
    } else if (status === 'archived') {
      if (post.status === 'archived') {
        filtered.push(post);
        continue;
      } else if (post.status === 'published' && isExpired) {
        filtered.push({ ...post, status: 'archived' });
        continue;
      }
      continue;
    } else if (status && post.status !== status) {
      continue;
    }

    filtered.push(post);
  }

  // Dynamic unpinning
  filtered = filtered.map((post) => {
    if (post.is_pinned) {
      if (post.pinned_until) {
        if (new Date(post.pinned_until) < now) {
          return { ...post, is_pinned: false };
        }
      } else if (post.due_date && new Date(post.due_date) < now) {
        return { ...post, is_pinned: false };
      }
    }
    return post;
  });

  // Sort: pinned first, then due_date ascending (nulls last), then created_at ascending
  filtered.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return b.is_pinned ? 1 : -1;
    if (a.due_date && b.due_date) {
      const diff = new Date(a.due_date) - new Date(b.due_date);
      if (diff !== 0) return diff;
      return new Date(a.created_at) - new Date(b.created_at);
    }
    if (a.due_date && !b.due_date) return -1;
    if (!a.due_date && b.due_date) return 1;
    return new Date(a.created_at) - new Date(b.created_at);
  });

  return filtered;
}

export function peekPosts(filters = {}) {
  if (!isSupabaseConfigured()) return null;
  const key = getPostsCacheKey(filters);
  const exact = getCacheEntry(key);
  if (exact) return exact.data;

  const { type, subjectId, search, status = 'published' } = filters;
  if (type || subjectId || search) {
    const baseKey = getPostsCacheKey({ status });
    const baseEntry = getCacheEntry(baseKey);
    if (baseEntry && Array.isArray(baseEntry.data)) {
      return processPostsList(baseEntry.data, filters);
    }
  }
  return null;
}

/**
 * Fetch published/archived posts with optional filtering.
 */
export async function fetchPosts({ type, subjectId, search, status = 'published', forceRefresh = false } = {}) {
  const now = new Date();
  const archiveCutoff = new Date(now.getTime() - AUTO_ARCHIVE_CUTOFF_MS);

  if (!isSupabaseConfigured()) {
    return filterDemoPosts({ type, subjectId, search, status, archiveCutoff });
  }

  const cacheKey = getPostsCacheKey({ type, subjectId, search, status });

  if (!forceRefresh) {
    const cached = getCachedValue(cacheKey, CACHE_TTL.POSTS);
    if (cached?.fresh) {
      return cached.data;
    }

    // If unfiltered feed is already cached & fresh, filter client-side with zero network latency
    if (type || subjectId || search) {
      const baseKey = getPostsCacheKey({ status });
      const baseCached = getCachedValue(baseKey, CACHE_TTL.POSTS);
      if (baseCached?.fresh && Array.isArray(baseCached.data)) {
        const derived = processPostsList(baseCached.data, { type, subjectId, search, status });
        setCacheValue(cacheKey, derived);
        return derived;
      }
    }
  }

  return dedupeInFlight(cacheKey, async () => {
    let query = supabase
      .from('posts')
      .select('*, subjects(*)');

    if (status === 'archived') {
      // Query both published and archived so recently expired posts (> 24h past due)
      // are included even before the background database update finishes.
      query = query.in('status', ['published', 'archived']);
    } else {
      query = query.eq('status', status);
    }

    query = query
      .order('is_pinned', { ascending: false })
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });

    if (type) query = query.eq('type', type);
    if (subjectId) query = query.eq('subject_id', subjectId);
    if (search) {
      // Escape PostgREST/SQL wildcard characters to prevent filter manipulation
      const escaped = search.replace(/[%_\\]/g, '\\$&');
      query = query.or(`title.ilike.%${escaped}%,content.ilike.%${escaped}%`);
    }

    const { data, error } = await query;
    if (error) throw error;

    // 1. Dynamic filtering & status mapping based on 24h expiration rule
    let processedData = [];
    let foundExpiredPublished = false;

    for (const post of data || []) {
      const isExpired = post.due_date && new Date(post.due_date) < archiveCutoff;
      const isScheduledFuture = post.publish_at && new Date(post.publish_at) > now;

      if (status === 'published') {
        if (isScheduledFuture) continue;
        if (isExpired) {
          foundExpiredPublished = true;
          continue;
        }
        processedData.push(post);
      } else if (status === 'archived') {
        if (post.status === 'archived') {
          processedData.push(post);
        } else if (post.status === 'published' && isExpired) {
          foundExpiredPublished = true;
          processedData.push({ ...post, status: 'archived' });
        }
      } else {
        processedData.push(post);
      }
    }

    if (foundExpiredPublished) {
      autoArchiveExpiredPosts().catch(() => {});
    }

    // 2. Dynamic unpinning
    processedData = processedData.map((post) => {
      if (post.is_pinned) {
        if (post.pinned_until) {
          if (new Date(post.pinned_until) < now) {
            return { ...post, is_pinned: false };
          }
        } else if (post.due_date && new Date(post.due_date) < now) {
          return { ...post, is_pinned: false };
        }
      }
      return post;
    });

    // 3. Client-side sort: Pinned first, then due_date ascending (nulls last), then created_at ascending
    processedData.sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return b.is_pinned ? 1 : -1;
      if (a.due_date && b.due_date) {
        const diff = new Date(a.due_date) - new Date(b.due_date);
        if (diff !== 0) return diff;
        return new Date(a.created_at) - new Date(b.created_at);
      }
      if (a.due_date && !b.due_date) return -1;
      if (!a.due_date && b.due_date) return 1;
      return new Date(a.created_at) - new Date(b.created_at);
    });

    setCacheValue(cacheKey, processedData);
    seedPostsCache(processedData);
    return processedData;
  });
}

/**
 * Auto-archive published posts whose due_date passed more than 24 hours ago.
 * Runs silently — errors are logged but never thrown to avoid blocking the UI.
 */
export async function autoArchiveExpiredPosts() {
  if (!isSupabaseConfigured()) {
    const cutoff = Date.now() - AUTO_ARCHIVE_CUTOFF_MS;
    let count = 0;
    for (const post of DEMO_POSTS) {
      if (
        post.status === 'published' &&
        post.due_date &&
        new Date(post.due_date).getTime() < cutoff
      ) {
        post.status = 'archived';
        post.updated_at = new Date().toISOString();
        count++;
      }
    }
    return count;
  }

  // Throttle repeated background auto-archive calls within 30s
  const nowMs = Date.now();
  if (nowMs - lastAutoArchiveAt < 30 * 1000) {
    return 0;
  }
  lastAutoArchiveAt = nowMs;

  return dedupeInFlight('autoArchiveExpired', async () => {
    const token = getSessionAdminToken();
    let count = 0;
    let handledByAdmin = false;
    if (token) {
      try {
        const archived = await adminRequest('autoArchiveExpired');
        count = archived?.length || 0;
        handledByAdmin = true;
      } catch (err) {
        console.error('Admin auto-archive check failed (non-fatal):', err);
      }
    }

    if (!handledByAdmin) {
      try {
        const res = await fetch('/api/calendar?autoArchive=1');
        if (res.ok) {
          const json = await res.json();
          count = json.archived || 0;
        }
      } catch (err) {
        console.error('Opportunistic auto-archive check failed (non-fatal):', err);
      }
    }

    if (count > 0) {
      invalidateCachePrefix('posts:archived:');
      invalidateCachePrefix('calendar:');
    }

    return count;
  });
}

export function peekAllPosts() {
  if (!isSupabaseConfigured()) return null;
  return getCacheEntry('posts:admin:all')?.data || null;
}

/**
 * Fetch all posts (any status: published, draft, archived) for admin.
 */
export async function fetchAllPosts({ forceRefresh = false } = {}) {
  if (!isSupabaseConfigured()) {
    await autoArchiveExpiredPosts();
    return DEMO_POSTS;
  }

  const cacheKey = 'posts:admin:all';
  if (!forceRefresh) {
    const cached = getCachedValue(cacheKey, CACHE_TTL.POSTS);
    if (cached?.fresh) {
      return cached.data;
    }
  }

  return dedupeInFlight(cacheKey, async () => {
    // getAllPosts on the server already auto-archives expired posts if any exist
    const data = await adminRequest('getAllPosts');
    const posts = data || [];
    setCacheValue(cacheKey, posts);
    seedPostsCache(posts);
    return posts;
  });
}

export function peekPost(id) {
  if (!isSupabaseConfigured()) return null;
  return getCachedPost(id)?.data || null;
}

/**
 * Fetch a single post by ID.
 */
export async function fetchPost(id, { forceRefresh = false } = {}) {
  if (!isSupabaseConfigured()) {
    const post = DEMO_POSTS.find((p) => p.id === id);
    if (!post) throw new Error('Post not found');
    return post;
  }

  if (!forceRefresh) {
    const cached = getCachedPost(id, CACHE_TTL.POST_DETAIL);
    if (cached?.fresh) {
      return cached.data;
    }
  }

  return dedupeInFlight(`post:${id}`, async () => {
    // Try direct public Supabase query first (fastest single-hop, works for published & archived)
    const { data, error } = await supabase
      .from('posts')
      .select('*, subjects(*)')
      .eq('id', id)
      .maybeSingle();

    if (data) {
      setCachedPost(data);
      return data;
    }

    // Fall back to /api/admin only if not found publicly (e.g. draft post) and admin token exists
    const token = getSessionAdminToken();
    if (token) {
      try {
        const adminPost = await adminRequest('getPost', { id });
        if (adminPost) {
          setCachedPost(adminPost);
          return adminPost;
        }
      } catch {
        // Fall through to throw below
      }
    }

    if (error) throw error;
    throw new Error('Post not found');
  });
}

export function peekUpcomingDeadlines() {
  if (!isSupabaseConfigured()) return null;

  const baseEntry = getCacheEntry(getPostsCacheKey({ status: 'published' }));
  if (baseEntry && Array.isArray(baseEntry.data)) {
    const nowMs = Date.now();
    return baseEntry.data
      .filter((p) => p.status === 'published' && p.due_date && new Date(p.due_date).getTime() >= nowMs)
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date))
      .slice(0, 10);
  }

  return getCacheEntry('deadlines:upcoming')?.data || null;
}

/**
 * Fetch upcoming deadlines (posts with due_date in the future).
 */
export async function fetchUpcomingDeadlines({ forceRefresh = false } = {}) {
  if (!isSupabaseConfigured()) {
    const now = new Date().toISOString();
    return DEMO_POSTS
      .filter((p) => p.due_date && p.due_date > now && p.status === 'published')
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
  }

  if (!forceRefresh) {
    const baseCached = getCachedValue(getPostsCacheKey({ status: 'published' }), CACHE_TTL.POSTS);
    if (baseCached?.fresh && Array.isArray(baseCached.data)) {
      const nowMs = Date.now();
      return baseCached.data
        .filter((p) => p.status === 'published' && p.due_date && new Date(p.due_date).getTime() >= nowMs)
        .sort((a, b) => new Date(a.due_date) - new Date(b.due_date))
        .slice(0, 10);
    }

    const cached = getCachedValue('deadlines:upcoming', CACHE_TTL.POSTS);
    if (cached?.fresh) {
      return cached.data;
    }
  }

  return dedupeInFlight('deadlines:upcoming', async () => {
    const { data, error } = await supabase
      .from('posts')
      .select('id, title, type, status, due_date, subject_id, subjects(id, name, code, color)')
      .eq('status', 'published')
      .not('due_date', 'is', null)
      .gte('due_date', new Date().toISOString())
      .order('due_date', { ascending: true })
      .limit(10);

    if (error) throw error;
    const result = data || [];
    setCacheValue('deadlines:upcoming', result);
    return result;
  });
}

function getCalendarCacheKey(year, month, options = {}) {
  const { includeDrafts = false, status = null } = options;
  return `calendar:${year}-${month}:${status || 'all'}:${includeDrafts ? '1' : '0'}`;
}

export function peekCalendarDeadlines(year, month, options = {}) {
  if (!isSupabaseConfigured()) return null;
  return getCacheEntry(getCalendarCacheKey(year, month, options))?.data || null;
}

/**
 * Fetch posts with due_date in a given month (±6 days for calendar grid padding).
 * Supports options: { includeDrafts, status }
 */
export async function fetchCalendarDeadlines(year, month, options = {}) {
  const { includeDrafts = false, status = null, forceRefresh = false } = options;

  // Build date range: start of month minus 6 days, end of month plus 6 days
  const start = new Date(year, month, 1);
  start.setDate(start.getDate() - 6);
  const end = new Date(year, month + 1, 0);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  const startIso = start.toISOString();
  const endIso = end.toISOString();

  if (!isSupabaseConfigured()) {
    return DEMO_POSTS
      .filter((p) => {
        if (!p.due_date) return false;
        if (status && status !== 'all') {
          if (p.status !== status) return false;
        } else if (!includeDrafts && p.status === 'draft') {
          return false;
        }
        const d = new Date(p.due_date);
        return d >= start && d <= end;
      })
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
  }

  const cacheKey = getCalendarCacheKey(year, month, { includeDrafts, status });
  if (!forceRefresh) {
    const cached = getCachedValue(cacheKey, CACHE_TTL.POSTS);
    if (cached?.fresh) {
      return cached.data;
    }
  }

  return dedupeInFlight(cacheKey, async () => {
    // 1. Only route via /api/admin when admin drafts are requested
    const token = getSessionAdminToken();
    if (token && (includeDrafts || status === 'draft')) {
      try {
        const data = await adminRequest('getCalendarDeadlines', {
          start: startIso,
          end: endIso,
          includeDrafts: Boolean(includeDrafts),
          status: status && status !== 'all' ? status : undefined,
        });
        const posts = data || [];
        setCacheValue(cacheKey, posts);
        seedPostsCache(posts);
        return posts;
      } catch {
        // Fallback to public fetch if admin request fails
      }
    }

    // 2. Public /api/calendar endpoint (uses service role to ensure all archived deliverables are retrieved)
    try {
      const statusParam = status && status !== 'all' ? `&status=${encodeURIComponent(status)}` : '';
      const res = await fetch(`/api/calendar?start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}${statusParam}`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data)) {
          setCacheValue(cacheKey, json.data);
          seedPostsCache(json.data);
          return json.data;
        }
      }
    } catch {
      // Fallback to direct client query if serverless endpoint is not reachable
    }

    // 3. Fallback: Direct Supabase client query with anon key
    let query = supabase
      .from('posts')
      .select('*, subjects(*)')
      .not('due_date', 'is', null)
      .gte('due_date', startIso)
      .lte('due_date', endIso);

    if (status && status !== 'all') {
      query = query.eq('status', status);
    } else {
      query = query.in('status', ['published', 'archived']);
    }

    const { data, error } = await query.order('due_date', { ascending: true });
    if (error) throw error;

    const archiveCutoff = new Date(Date.now() - AUTO_ARCHIVE_CUTOFF_MS);
    const mapped = (data || []).map((post) => {
      if (post.status === 'published' && post.due_date && new Date(post.due_date) < archiveCutoff) {
        return { ...post, status: 'archived' };
      }
      return post;
    });

    setCacheValue(cacheKey, mapped);
    seedPostsCache(mapped);
    return mapped;
  });
}

/**
 * Create a new post.
 */
export async function createPost(postData) {
  if (!isSupabaseConfigured()) {
    const newPost = {
      id: `demo-${Date.now()}`,
      ...postData,
      created_at: postData.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    DEMO_POSTS.unshift(newPost);
    notifyCache('posts');
    return newPost;
  }

  const created = await adminRequest('createPost', postData);
  applyPostCreatedToCaches(created);
  notifyCache('posts');
  return created;
}

/**
 * Update a post.
 */
export async function updatePost(id, updates) {
  if (!isSupabaseConfigured()) {
    const idx = DEMO_POSTS.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Post not found');
    DEMO_POSTS[idx] = { ...DEMO_POSTS[idx], ...updates, updated_at: new Date().toISOString() };
    notifyCache('posts');
    return DEMO_POSTS[idx];
  }

  const updated = await adminRequest('updatePost', { id, updates });
  applyPostUpdatedToCaches(updated);
  notifyCache('posts');
  return updated;
}

/**
 * Delete a post.
 */
export async function deletePost(id) {
  if (!isSupabaseConfigured()) {
    const idx = DEMO_POSTS.findIndex((p) => p.id === id);
    if (idx !== -1) DEMO_POSTS.splice(idx, 1);
    notifyCache('posts');
    return;
  }

  await adminRequest('deletePost', { id });
  applyPostDeletedToCaches(id);
  notifyCache('posts');
}

/**
 * Bulk update multiple posts (e.g. archive/publish selected).
 */
export async function bulkUpdatePosts(ids, updates) {
  if (!Array.isArray(ids) || ids.length === 0) return [];

  if (!isSupabaseConfigured()) {
    const idSet = new Set(ids);
    const updated = [];
    for (let i = 0; i < DEMO_POSTS.length; i++) {
      if (idSet.has(DEMO_POSTS[i].id)) {
        DEMO_POSTS[i] = { ...DEMO_POSTS[i], ...updates, updated_at: new Date().toISOString() };
        updated.push(DEMO_POSTS[i]);
      }
    }
    notifyCache('posts');
    return updated;
  }

  const result = await adminRequest('bulkUpdatePosts', { ids, updates });
  applyPostsBulkUpdatedToCaches(ids, updates);
  notifyCache('posts');
  return result || [];
}

/**
 * Bulk delete multiple posts.
 */
export async function bulkDeletePosts(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return;

  if (!isSupabaseConfigured()) {
    const idSet = new Set(ids);
    for (let i = DEMO_POSTS.length - 1; i >= 0; i--) {
      if (idSet.has(DEMO_POSTS[i].id)) {
        DEMO_POSTS.splice(i, 1);
      }
    }
    notifyCache('posts');
    return;
  }

  await adminRequest('bulkDeletePosts', { ids });
  applyPostsBulkDeletedToCaches(ids);
  notifyCache('posts');
}

/* ============================================================
   Subjects API
   ============================================================ */

export function peekSubjects() {
  if (!isSupabaseConfigured()) return null;
  return getCacheEntry('subjects:all')?.data || null;
}

export async function fetchSubjects({ forceRefresh = false } = {}) {
  if (!isSupabaseConfigured()) {
    return [...DEMO_SUBJECTS];
  }

  const cacheKey = 'subjects:all';
  if (!forceRefresh) {
    const cached = getCachedValue(cacheKey, CACHE_TTL.SUBJECTS);
    if (cached?.fresh) {
      return cached.data;
    }
  }

  return dedupeInFlight(cacheKey, async () => {
    const { data, error } = await supabase
      .from('subjects')
      .select('*')
      .order('name');

    if (error) throw error;
    const subjects = data || [];
    setCacheValue(cacheKey, subjects);
    return subjects;
  });
}

export async function createSubject(subjectData) {
  if (!isSupabaseConfigured()) {
    const newSubject = { id: `demo-subj-${Date.now()}`, ...subjectData, created_at: new Date().toISOString() };
    DEMO_SUBJECTS.push(newSubject);
    notifyCache('subjects');
    return newSubject;
  }

  const created = await adminRequest('createSubject', subjectData);
  applySubjectCreatedToCaches(created);
  notifyCache('subjects');
  return created;
}

export async function updateSubject(id, updates) {
  if (!isSupabaseConfigured()) {
    const idx = DEMO_SUBJECTS.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Subject not found');
    DEMO_SUBJECTS[idx] = { ...DEMO_SUBJECTS[idx], ...updates };
    notifyCache('subjects');
    return DEMO_SUBJECTS[idx];
  }

  const updated = await adminRequest('updateSubject', { id, updates });
  applySubjectUpdatedToCaches(updated);
  notifyCache('subjects');
  notifyCache('posts');
  notifyCache('notes');
  return updated;
}

export async function deleteSubject(id) {
  if (!isSupabaseConfigured()) {
    const idx = DEMO_SUBJECTS.findIndex((s) => s.id === id);
    if (idx !== -1) DEMO_SUBJECTS.splice(idx, 1);
    notifyCache('subjects');
    return;
  }

  await adminRequest('deleteSubject', { id });
  applySubjectDeletedToCaches(id);
  notifyCache('subjects');
  notifyCache('posts');
  notifyCache('notes');
}

/* ============================================================
   App Settings API
   ============================================================ */

export async function fetchSetting(key, defaultValue = null, { forceRefresh = false } = {}) {
  if (!isSupabaseConfigured()) {
    return DEMO_SETTINGS[key] ?? defaultValue;
  }

  const cacheKey = `settings:${key}`;
  if (!forceRefresh) {
    const cached = getCachedValue(cacheKey, CACHE_TTL.SETTINGS);
    if (cached?.fresh) {
      return cached.data ?? defaultValue;
    }
  }

  return dedupeInFlight(cacheKey, async () => {
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle();

      if (error) throw error;
      const value = data?.value ?? defaultValue;
      setCacheValue(cacheKey, value);
      return value;
    } catch (err) {
      console.error(`Failed to fetch setting "${key}":`, err);
      return defaultValue;
    }
  });
}

export async function updateSetting(key, value) {
  if (!isSupabaseConfigured()) {
    DEMO_SETTINGS[key] = value;
    notifyCache('settings');
    return { key, value, updated_at: new Date().toISOString() };
  }

  const result = await adminRequest('updateSetting', { key, value });
  setCacheValue(`settings:${key}`, result?.value ?? value);
  notifyCache('settings');
  return result;
}

export async function fetchCollegeMaterialUrl() {
  return await fetchSetting(SETTING_KEYS.COLLEGE_MATERIAL_URL, DEFAULT_COLLEGE_MATERIAL_URL);
}

export async function updateCollegeMaterialUrl(url) {
  return await updateSetting(SETTING_KEYS.COLLEGE_MATERIAL_URL, url);
}

export async function fetchActiveSemester() {
  const val = await fetchSetting(SETTING_KEYS.ACTIVE_SEMESTER, '');
  if (!val) return null;
  const num = Number(val);
  return Number.isInteger(num) && num >= 1 && num <= 12 ? num : null;
}

export async function updateActiveSemester(semester) {
  const value = semester === null || semester === undefined || semester === '' ? '' : String(semester);
  return await updateSetting(SETTING_KEYS.ACTIVE_SEMESTER, value);
}

/* ============================================================
   Notes API
   ============================================================ */

function getNotesCacheKey({ search, subjectId } = {}) {
  return `notes:public:${subjectId || ''}:${(search || '').trim().toLowerCase()}`;
}

function filterAndSortNotes(notes, { search, subjectId } = {}) {
  let filtered = [...notes];
  if (subjectId) {
    filtered = filtered.filter((n) => n.subject_id === subjectId);
  }
  if (search) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(
      (n) =>
        n.title?.toLowerCase().includes(q) ||
        (n.subtitle && n.subtitle.toLowerCase().includes(q)) ||
        (n.tags && n.tags.some((t) => t.toLowerCase().includes(q)))
    );
  }
  if (subjectId) {
    return filtered.sort((a, b) =>
      (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' })
    );
  }
  return filtered.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

export function peekNotes({ search, subjectId } = {}) {
  if (!isSupabaseConfigured()) return null;
  const key = getNotesCacheKey({ search, subjectId });
  const exact = getCacheEntry(key);
  if (exact) return exact.data;

  const baseEntry = getCacheEntry('notes:public::');
  if (baseEntry && Array.isArray(baseEntry.data)) {
    return filterAndSortNotes(baseEntry.data, { search, subjectId });
  }
  return null;
}

/**
 * Fetch all published notes (public).
 */
export async function fetchNotes({ search, subjectId, forceRefresh = false } = {}) {
  if (!isSupabaseConfigured()) {
    return filterAndSortNotes(DEMO_NOTES, { search, subjectId });
  }

  const cacheKey = getNotesCacheKey({ search, subjectId });
  if (!forceRefresh) {
    const cached = getCachedValue(cacheKey, CACHE_TTL.NOTES);
    if (cached?.fresh) {
      return cached.data;
    }

    // If all public notes are cached & fresh, filter/sort in memory with zero network round trip
    if (subjectId || search) {
      const baseCached = getCachedValue('notes:public::', CACHE_TTL.NOTES);
      if (baseCached?.fresh && Array.isArray(baseCached.data)) {
        const derived = filterAndSortNotes(baseCached.data, { search, subjectId });
        setCacheValue(cacheKey, derived);
        return derived;
      }
    }
  }

  return dedupeInFlight(cacheKey, async () => {
    let query = supabase
      .from('notes')
      .select('*, subjects(*)');

    if (subjectId) {
      query = query.eq('subject_id', subjectId).order('title', { ascending: true });
    } else {
      query = query.order('sort_order', { ascending: true }).order('created_at', { ascending: false });
    }

    if (search) {
      const escaped = search.replace(/[%_\\]/g, '\\$&');
      query = query.or(`title.ilike.%${escaped}%,subtitle.ilike.%${escaped}%`);
    }

    const { data, error } = await query;
    if (error) throw error;

    let result = data || [];
    if (subjectId) {
      result = [...result].sort((a, b) =>
        (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' })
      );
    }

    setCacheValue(cacheKey, result);
    return result;
  });
}

export function peekAllNotes() {
  if (!isSupabaseConfigured()) return null;
  return getCacheEntry('notes:admin:all')?.data || null;
}

/**
 * Fetch all notes for admin.
 */
export async function fetchAllNotes({ forceRefresh = false } = {}) {
  if (!isSupabaseConfigured()) {
    return [...DEMO_NOTES];
  }

  const cacheKey = 'notes:admin:all';
  if (!forceRefresh) {
    const cached = getCachedValue(cacheKey, CACHE_TTL.NOTES);
    if (cached?.fresh) {
      return cached.data;
    }
  }

  return dedupeInFlight(cacheKey, async () => {
    const data = await adminRequest('getAllNotes');
    const notes = data || [];
    setCacheValue(cacheKey, notes);
    return notes;
  });
}

/**
 * Create a new note.
 */
export async function createNote(noteData) {
  if (!isSupabaseConfigured()) {
    const newNote = {
      id: `demo-note-${Date.now()}`,
      ...noteData,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      subjects: DEMO_SUBJECTS.find((s) => s.id === noteData.subject_id) || null,
    };
    DEMO_NOTES.push(newNote);
    notifyCache('notes');
    return newNote;
  }

  const created = await adminRequest('createNote', noteData);
  applyNoteCreatedToCaches(created);
  notifyCache('notes');
  return created;
}

/**
 * Update a note.
 */
export async function updateNote(id, updates) {
  if (!isSupabaseConfigured()) {
    const idx = DEMO_NOTES.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('Note not found');
    DEMO_NOTES[idx] = {
      ...DEMO_NOTES[idx],
      ...updates,
      updated_at: new Date().toISOString(),
      subjects: updates.subject_id
        ? DEMO_SUBJECTS.find((s) => s.id === updates.subject_id) || null
        : DEMO_NOTES[idx].subjects,
    };
    notifyCache('notes');
    return DEMO_NOTES[idx];
  }

  const updated = await adminRequest('updateNote', { id, updates });
  applyNoteUpdatedToCaches(updated);
  notifyCache('notes');
  return updated;
}

/**
 * Delete a note.
 */
export async function deleteNote(id) {
  if (!isSupabaseConfigured()) {
    const idx = DEMO_NOTES.findIndex((n) => n.id === id);
    if (idx !== -1) DEMO_NOTES.splice(idx, 1);
    notifyCache('notes');
    return;
  }

  await adminRequest('deleteNote', { id });
  applyNoteDeletedToCaches(id);
  notifyCache('notes');
}

/* ============================================================
   Helpers
   ============================================================ */

function filterDemoPosts({ type, subjectId, search, status, archiveCutoff }) {
  const now = new Date();
  const cutoff = archiveCutoff || new Date(now.getTime() - AUTO_ARCHIVE_CUTOFF_MS);

  let filtered = [];
  for (const p of DEMO_POSTS) {
    const isExpired = p.due_date && new Date(p.due_date) < cutoff;
    const isScheduledFuture = p.publish_at && new Date(p.publish_at) > now;
    if (status === 'published') {
      if (p.status === 'published' && !isExpired && !isScheduledFuture) {
        filtered.push(p);
      }
    } else if (status === 'archived') {
      if (p.status === 'archived') {
        filtered.push(p);
      } else if (p.status === 'published' && isExpired) {
        filtered.push({ ...p, status: 'archived' });
      }
    } else if (status) {
      if (p.status === status) filtered.push(p);
    } else {
      filtered.push(p);
    }
  }

  if (type) filtered = filtered.filter((p) => p.type === type);
  if (subjectId) filtered = filtered.filter((p) => p.subject_id === subjectId);
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.content && p.content.toLowerCase().includes(q))
    );
  }
  filtered = filtered.map((post) => {
    if (post.is_pinned) {
      if (post.pinned_until) {
        if (new Date(post.pinned_until) < now) {
          return { ...post, is_pinned: false };
        }
      } else if (post.due_date && new Date(post.due_date) < now) {
        return { ...post, is_pinned: false };
      }
    }
    return post;
  });

  // Client-side sort: Pinned first, then by due_date ascending (nulls at the very end), then created_at ascending
  filtered.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return b.is_pinned ? 1 : -1;
    if (a.due_date && b.due_date) {
      const diff = new Date(a.due_date) - new Date(b.due_date);
      if (diff !== 0) return diff;
      return new Date(a.created_at) - new Date(b.created_at);
    }
    if (a.due_date && !b.due_date) return -1;
    if (!a.due_date && b.due_date) return 1;
    return new Date(a.created_at) - new Date(b.created_at);
  });
  return filtered;
}
