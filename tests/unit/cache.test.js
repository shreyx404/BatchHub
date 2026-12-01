import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  CACHE_TTL,
  getCachedValue,
  setCacheValue,
  invalidateCachePrefix,
  dedupeInFlight,
  seedPostsCache,
  getCachedPost,
  applyPostCreatedToCaches,
  applyPostUpdatedToCaches,
  applyPostDeletedToCaches,
  applySubjectCreatedToCaches,
  applySubjectUpdatedToCaches,
  applySubjectDeletedToCaches,
  applyNoteCreatedToCaches,
  applyNoteUpdatedToCaches,
  applyNoteDeletedToCaches,
  subscribeCache,
  notifyCache,
} from '../../src/lib/cache.js';

describe('Client SWR Cache & Deduplication Layer', () => {
  beforeEach(() => {
    invalidateCachePrefix('');
  });

  it('should deduplicate concurrent in-flight requests with the same key', async () => {
    let calls = 0;
    const fetcher = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, count: calls };
    };

    const [a, b, c] = await Promise.all([
      dedupeInFlight('test:dedupe', fetcher),
      dedupeInFlight('test:dedupe', fetcher),
      dedupeInFlight('test:dedupe', fetcher),
    ]);

    assert.equal(calls, 1);
    assert.deepEqual(a, { ok: true, count: 1 });
    assert.strictEqual(a, b);
    assert.strictEqual(b, c);

    // Subsequent call after completion should execute again
    const d = await dedupeInFlight('test:dedupe', fetcher);
    assert.equal(calls, 2);
    assert.equal(d.count, 2);
  });

  it('should track freshness using CACHE_TTL', () => {
    setCacheValue('subjects:all', [{ id: 's1', name: 'Math' }]);
    const freshCheck = getCachedValue('subjects:all', CACHE_TTL.SUBJECTS);
    assert.equal(freshCheck.fresh, true);
    assert.equal(freshCheck.data.length, 1);

    const staleCheck = getCachedValue('subjects:all', 0);
    assert.equal(staleCheck.fresh, false);
  });

  it('should patch post caches on create, update, and delete', () => {
    const p1 = { id: 'p1', title: 'First', status: 'published' };
    const p2 = { id: 'p2', title: 'Second', status: 'draft' };
    setCacheValue('posts:admin:all', [p1]);
    setCacheValue('posts:published:::', [p1]);
    setCacheValue('calendar:2026-11:all:0', [p1]);
    setCacheValue('deadlines:upcoming', [p1]);
    seedPostsCache([p1]);

    // Create
    applyPostCreatedToCaches(p2);
    assert.equal(getCachedValue('posts:admin:all', CACHE_TTL.POSTS).data[0].id, 'p2');
    assert.equal(getCachedPost('p2').data.title, 'Second');
    assert.equal(getCachedValue('posts:published:::', CACHE_TTL.POSTS), null);
    assert.equal(getCachedValue('calendar:2026-11:all:0', CACHE_TTL.POSTS), null);
    assert.equal(getCachedValue('deadlines:upcoming', CACHE_TTL.POSTS), null);

    // Update
    applyPostUpdatedToCaches({ ...p1, title: 'Updated First' });
    assert.equal(getCachedPost('p1').data.title, 'Updated First');
    assert.equal(
      getCachedValue('posts:admin:all', CACHE_TTL.POSTS).data.find((p) => p.id === 'p1').title,
      'Updated First'
    );

    // Delete
    setCacheValue('posts:published:::', [p1]);
    applyPostDeletedToCaches('p1');
    assert.equal(getCachedPost('p1'), null);
    assert.equal(
      getCachedValue('posts:admin:all', CACHE_TTL.POSTS).data.some((p) => p.id === 'p1'),
      false
    );
    assert.equal(
      getCachedValue('posts:published:::', CACHE_TTL.POSTS).data.some((p) => p.id === 'p1'),
      false
    );
  });

  it('should patch subject and note caches cleanly on mutations', () => {
    setCacheValue('subjects:all', [{ id: 's1', name: 'Beta' }]);
    applySubjectCreatedToCaches({ id: 's2', name: 'Alpha' });
    let subjects = getCachedValue('subjects:all', CACHE_TTL.SUBJECTS).data;
    assert.deepEqual(subjects.map((s) => s.name), ['Alpha', 'Beta']);

    applySubjectUpdatedToCaches({ id: 's1', name: 'Zeta' });
    subjects = getCachedValue('subjects:all', CACHE_TTL.SUBJECTS).data;
    assert.deepEqual(subjects.map((s) => s.name), ['Alpha', 'Zeta']);

    applySubjectDeletedToCaches('s2');
    subjects = getCachedValue('subjects:all', CACHE_TTL.SUBJECTS).data;
    assert.deepEqual(subjects.map((s) => s.id), ['s1']);

    setCacheValue('notes:admin:all', [{ id: 'n1', title: 'Note 1' }]);
    setCacheValue('notes:public::', [{ id: 'n1', title: 'Note 1' }]);
    applyNoteCreatedToCaches({ id: 'n2', title: 'Note 2' });
    assert.equal(getCachedValue('notes:admin:all', CACHE_TTL.NOTES).data.length, 2);
    assert.equal(getCachedValue('notes:public::', CACHE_TTL.NOTES), null);

    applyNoteUpdatedToCaches({ id: 'n1', title: 'Note 1 Edited' });
    assert.equal(
      getCachedValue('notes:admin:all', CACHE_TTL.NOTES).data.find((n) => n.id === 'n1').title,
      'Note 1 Edited'
    );

    applyNoteDeletedToCaches('n1');
    assert.equal(getCachedValue('notes:admin:all', CACHE_TTL.NOTES).data.length, 1);
  });

  it('should support domain subscriptions and clean unsubscribe', () => {
    let hits = 0;
    const unsubscribe = subscribeCache('posts', () => {
      hits++;
    });

    notifyCache('posts');
    notifyCache('subjects');
    assert.equal(hits, 1);

    unsubscribe();
    notifyCache('posts');
    assert.equal(hits, 1);
  });
});
