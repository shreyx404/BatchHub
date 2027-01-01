/* ============================================================
   Client-Side Stale-While-Revalidate Cache & Deduplication
   Eliminates redundant network requests across route transitions,
   filter changes, and mutations while keeping views in sync.
   ============================================================ */

const store = new Map();       // key -> { data, timestamp }
const inFlight = new Map();    // key -> Promise
const postById = new Map();    // id -> { data, timestamp }
const listeners = new Map();   // domain -> Set<Function>

export const CACHE_TTL = {
  POSTS: 30 * 1000,       // 30s fresh window for feed & calendar
  POST_DETAIL: 60 * 1000, // 60s fresh window for individual post detail
  SUBJECTS: 5 * 60 * 1000,// 5m fresh window for subjects
  NOTES: 60 * 1000,       // 60s fresh window for notes
  SETTINGS: 5 * 60 * 1000,// 5m fresh window for app settings
};

export function isFreshEntry(entry, ttlMs) {
  if (!entry) return false;
  return Date.now() - entry.timestamp < ttlMs;
}

export function getCacheEntry(key) {
  return store.get(key) || null;
}

export function getCachedValue(key, ttlMs) {
  const entry = store.get(key);
  if (!entry) return null;
  return {
    data: entry.data,
    timestamp: entry.timestamp,
    fresh: Date.now() - entry.timestamp < ttlMs,
  };
}

export function setCacheValue(key, data) {
  store.set(key, { data, timestamp: Date.now() });
}

export function deleteCacheKey(key) {
  store.delete(key);
}

export function invalidateCachePrefix(prefix) {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

export function dedupeInFlight(key, fetcher) {
  if (inFlight.has(key)) {
    return inFlight.get(key);
  }
  const promise = Promise.resolve()
    .then(fetcher)
    .finally(() => {
      inFlight.delete(key);
    });
  inFlight.set(key, promise);
  return promise;
}

/* ── Post-by-ID cache helpers ── */

export function seedPostsCache(posts) {
  if (!Array.isArray(posts)) return;
  const now = Date.now();
  for (const post of posts) {
    if (post && post.id) {
      postById.set(post.id, { data: post, timestamp: now });
    }
  }
}

export function setCachedPost(post) {
  if (post && post.id) {
    postById.set(post.id, { data: post, timestamp: Date.now() });
  }
}

export function getCachedPost(id, ttlMs = CACHE_TTL.POST_DETAIL) {
  if (!id) return null;
  const entry = postById.get(id);
  if (!entry) return null;
  return {
    data: entry.data,
    timestamp: entry.timestamp,
    fresh: Date.now() - entry.timestamp < ttlMs,
  };
}

export function removeCachedPost(id) {
  if (id) postById.delete(id);
}

/* ── Mutation cache patching helpers ── */

export function applyPostCreatedToCaches(newPost) {
  if (!newPost) return;
  setCachedPost(newPost);

  const adminEntry = store.get('posts:admin:all');
  if (adminEntry && Array.isArray(adminEntry.data)) {
    const next = [newPost, ...adminEntry.data.filter((p) => p.id !== newPost.id)];
    store.set('posts:admin:all', { data: next, timestamp: Date.now() });
  }

  invalidateCachePrefix('posts:published:');
  invalidateCachePrefix('posts:archived:');
  invalidateCachePrefix('calendar:');
  deleteCacheKey('deadlines:upcoming');
}

export function applyPostUpdatedToCaches(updatedPost) {
  if (!updatedPost) return;
  setCachedPost(updatedPost);

  const adminEntry = store.get('posts:admin:all');
  if (adminEntry && Array.isArray(adminEntry.data)) {
    const next = adminEntry.data.map((p) => (p.id === updatedPost.id ? updatedPost : p));
    store.set('posts:admin:all', { data: next, timestamp: Date.now() });
  }

  invalidateCachePrefix('posts:published:');
  invalidateCachePrefix('posts:archived:');
  invalidateCachePrefix('calendar:');
  deleteCacheKey('deadlines:upcoming');
}

export function applyPostDeletedToCaches(postId) {
  if (!postId) return;
  removeCachedPost(postId);

  for (const [key, entry] of store.entries()) {
    if (
      (key.startsWith('posts:') || key.startsWith('calendar:') || key === 'deadlines:upcoming') &&
      Array.isArray(entry.data)
    ) {
      store.set(key, {
        data: entry.data.filter((p) => p.id !== postId),
        timestamp: entry.timestamp,
      });
    }
  }
}

export function applyPostsBulkUpdatedToCaches(ids, updates) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const idSet = new Set(ids);

  const adminEntry = store.get('posts:admin:all');
  if (adminEntry && Array.isArray(adminEntry.data)) {
    const next = adminEntry.data.map((p) =>
      idSet.has(p.id) ? { ...p, ...updates, updated_at: new Date().toISOString() } : p
    );
    store.set('posts:admin:all', { data: next, timestamp: Date.now() });
  }

  for (const id of idSet) {
    const entry = postById.get(id);
    if (entry?.data) {
      postById.set(id, {
        data: { ...entry.data, ...updates, updated_at: new Date().toISOString() },
        timestamp: Date.now(),
      });
    }
  }

  invalidateCachePrefix('posts:published:');
  invalidateCachePrefix('posts:archived:');
  invalidateCachePrefix('calendar:');
  deleteCacheKey('deadlines:upcoming');
}

export function applyPostsBulkDeletedToCaches(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const idSet = new Set(ids);
  for (const id of idSet) {
    removeCachedPost(id);
  }

  for (const [key, entry] of store.entries()) {
    if (
      (key.startsWith('posts:') || key.startsWith('calendar:') || key === 'deadlines:upcoming') &&
      Array.isArray(entry.data)
    ) {
      store.set(key, {
        data: entry.data.filter((p) => !idSet.has(p.id)),
        timestamp: entry.timestamp,
      });
    }
  }
}

export function applySubjectCreatedToCaches(newSubject) {
  if (!newSubject) return;
  const entry = store.get('subjects:all');
  if (entry && Array.isArray(entry.data)) {
    const next = [...entry.data, newSubject].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '')
    );
    store.set('subjects:all', { data: next, timestamp: Date.now() });
  }
}

export function applySubjectUpdatedToCaches(updatedSubject) {
  if (!updatedSubject) return;
  const entry = store.get('subjects:all');
  if (entry && Array.isArray(entry.data)) {
    const next = entry.data
      .map((s) => (s.id === updatedSubject.id ? updatedSubject : s))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    store.set('subjects:all', { data: next, timestamp: Date.now() });
  }
  // Embedded subject metadata inside posts/notes may have changed
  invalidateCachePrefix('posts:');
  invalidateCachePrefix('calendar:');
  invalidateCachePrefix('notes:');
  deleteCacheKey('deadlines:upcoming');
  postById.clear();
}

export function applySubjectDeletedToCaches(subjectId) {
  if (!subjectId) return;
  const entry = store.get('subjects:all');
  if (entry && Array.isArray(entry.data)) {
    store.set('subjects:all', {
      data: entry.data.filter((s) => s.id !== subjectId),
      timestamp: Date.now(),
    });
  }
  invalidateCachePrefix('posts:');
  invalidateCachePrefix('calendar:');
  invalidateCachePrefix('notes:');
  deleteCacheKey('deadlines:upcoming');
  postById.clear();
}

export function applyNoteCreatedToCaches(newNote) {
  if (!newNote) return;
  const adminEntry = store.get('notes:admin:all');
  if (adminEntry && Array.isArray(adminEntry.data)) {
    store.set('notes:admin:all', {
      data: [newNote, ...adminEntry.data.filter((n) => n.id !== newNote.id)],
      timestamp: Date.now(),
    });
  }
  invalidateCachePrefix('notes:public:');
}

export function applyNoteUpdatedToCaches(updatedNote) {
  if (!updatedNote) return;
  const adminEntry = store.get('notes:admin:all');
  if (adminEntry && Array.isArray(adminEntry.data)) {
    store.set('notes:admin:all', {
      data: adminEntry.data.map((n) => (n.id === updatedNote.id ? updatedNote : n)),
      timestamp: Date.now(),
    });
  }
  invalidateCachePrefix('notes:public:');
}

export function applyNoteDeletedToCaches(noteId) {
  if (!noteId) return;
  for (const [key, entry] of store.entries()) {
    if (key.startsWith('notes:') && Array.isArray(entry.data)) {
      store.set(key, {
        data: entry.data.filter((n) => n.id !== noteId),
        timestamp: entry.timestamp,
      });
    }
  }
}

/* ── Domain Pub/Sub ── */

export function subscribeCache(domain, callback) {
  if (!listeners.has(domain)) {
    listeners.set(domain, new Set());
  }
  const domainListeners = listeners.get(domain);
  domainListeners.add(callback);
  return () => {
    domainListeners.delete(callback);
  };
}

export function notifyCache(domain, payload) {
  const domainListeners = listeners.get(domain);
  if (!domainListeners) return;
  for (const cb of domainListeners) {
    try {
      cb(payload);
    } catch (err) {
      console.error(`Cache listener error (${domain}):`, err);
    }
  }
}
