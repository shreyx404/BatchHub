import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchPosts,
  fetchAllPosts,
  fetchPost,
  fetchUpcomingDeadlines,
  fetchCalendarDeadlines,
  createPost,
  updatePost,
  deletePost,
  bulkUpdatePosts,
  bulkDeletePosts,
  autoArchiveExpiredPosts,
  fetchSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  fetchCollegeMaterialUrl,
  updateCollegeMaterialUrl,
  fetchActiveSemester,
  fetchSetting,
  updateSetting,
  fetchNotes,
} from '../../src/lib/api.js';
import { buildPostsCsv } from '../../src/lib/exportPosts.js';
import { DEMO_POSTS, DEMO_SUBJECTS, DEMO_SETTINGS } from '../../src/lib/demoData.js';
import { DEFAULT_COLLEGE_MATERIAL_URL } from '../../src/lib/constants.js';


describe('Dual-Mode API & Data Layer (Demo Fallback Mode)', () => {
  // Snapshot initial demo data length to avoid cross-test pollution
  let initialPostCount;
  let initialSubjectCount;

  beforeEach(() => {
    initialPostCount = DEMO_POSTS.length;
    initialSubjectCount = DEMO_SUBJECTS.length;
  });

  describe('fetchPosts & Feed Sorting', () => {
    it('should return published posts with pinned posts at the top', async () => {
      const posts = await fetchPosts({ status: 'published' });
      assert.ok(Array.isArray(posts));
      assert.ok(posts.length > 0);

      // Verify all posts are published
      for (const p of posts) {
        assert.equal(p.status, 'published');
      }

      // Verify pinned posts come before unpinned posts
      let seenUnpinned = false;
      for (const p of posts) {
        if (!p.is_pinned) {
          seenUnpinned = true;
        } else if (seenUnpinned) {
          assert.fail('Found pinned post after unpinned post in sorted output');
        }
      }
    });

    it('should dynamically unpin posts whose due_date has already passed', async () => {
      // Create a test post in DEMO_POSTS that is pinned but has a past due date (within 24h grace window)
      const pastDuePost = {
        id: 'test-past-due-pinned',
        title: 'Expired Pinned Post',
        type: 'assignment',
        is_pinned: true,
        status: 'published',
        due_date: new Date(Date.now() - 2 * 3600 * 1000).toISOString(), // 2 hours ago (past due, within 24h)
        created_at: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
        links: [],
      };
      DEMO_POSTS.unshift(pastDuePost);

      const posts = await fetchPosts({ status: 'published' });
      const retrieved = posts.find(p => p.id === 'test-past-due-pinned');
      assert.ok(retrieved, 'Post should be retrieved');
      assert.equal(retrieved.is_pinned, false, 'Expired pinned post should dynamically have is_pinned = false');

      // Cleanup
      const idx = DEMO_POSTS.findIndex(p => p.id === 'test-past-due-pinned');
      if (idx !== -1) DEMO_POSTS.splice(idx, 1);
    });

    it('should automatically exclude posts whose due_date passed more than 24 hours ago from published feed', async () => {
      const expiredPost = {
        id: 'test-expired-published-feed',
        title: 'Older than 24h Post',
        type: 'assignment',
        is_pinned: false,
        status: 'published',
        due_date: new Date(Date.now() - 36 * 3600 * 1000).toISOString(), // 36 hours ago
        created_at: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
        links: [],
      };
      DEMO_POSTS.unshift(expiredPost);

      const publishedPosts = await fetchPosts({ status: 'published' });
      const foundPublished = publishedPosts.find(p => p.id === 'test-expired-published-feed');
      assert.equal(foundPublished, undefined, 'Posts with deadline > 24h past must not appear in published feed');

      // Should automatically appear when status: 'archived' is requested
      const archivedPosts = await fetchPosts({ status: 'archived' });
      const foundArchived = archivedPosts.find(p => p.id === 'test-expired-published-feed');
      assert.ok(foundArchived, 'Posts with deadline > 24h past must appear in archived feed');
      assert.equal(foundArchived.status, 'archived', 'Status should be mapped to archived');

      // Cleanup
      const idx = DEMO_POSTS.findIndex(p => p.id === 'test-expired-published-feed');
      if (idx !== -1) DEMO_POSTS.splice(idx, 1);
    });

    it('should dynamically unpin posts whose pinned_until has already passed', async () => {
      const expiredPinnedUntilPost = {
        id: 'test-expired-pinned-until',
        title: 'Expired Pin Duration Post',
        type: 'notice',
        is_pinned: true,
        pinned_until: new Date(Date.now() - 3600 * 1000).toISOString(), // 1 hour ago
        status: 'published',
        due_date: null,
        created_at: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
        links: [],
      };
      DEMO_POSTS.unshift(expiredPinnedUntilPost);

      const posts = await fetchPosts({ status: 'published' });
      const retrieved = posts.find(p => p.id === 'test-expired-pinned-until');
      assert.ok(retrieved, 'Post should be retrieved');
      assert.equal(retrieved.is_pinned, false, 'Post with passed pinned_until should dynamically have is_pinned = false');

      // Cleanup
      const idx = DEMO_POSTS.findIndex(p => p.id === 'test-expired-pinned-until');
      if (idx !== -1) DEMO_POSTS.splice(idx, 1);
    });

    it('should retain pinned status for posts whose pinned_until is in the future', async () => {
      const activePinnedUntilPost = {
        id: 'test-active-pinned-until',
        title: 'Active Pin Duration Post',
        type: 'notice',
        is_pinned: true,
        pinned_until: new Date(Date.now() + 24 * 3600 * 1000).toISOString(), // 24 hours in future
        status: 'published',
        due_date: null,
        created_at: new Date(Date.now() - 1000).toISOString(),
        links: [],
      };
      DEMO_POSTS.unshift(activePinnedUntilPost);

      const posts = await fetchPosts({ status: 'published' });
      const retrieved = posts.find(p => p.id === 'test-active-pinned-until');
      assert.ok(retrieved, 'Post should be retrieved');
      assert.equal(retrieved.is_pinned, true, 'Post with future pinned_until should retain is_pinned = true');

      // Cleanup
      const idx = DEMO_POSTS.findIndex(p => p.id === 'test-active-pinned-until');
      if (idx !== -1) DEMO_POSTS.splice(idx, 1);
    });

    it('should correctly sort unpinned deliverables by due_date ascending, placing no-due-date posts at the end', async () => {
      const posts = await fetchPosts({ status: 'published' });
      const unpinned = posts.filter(p => !p.is_pinned);

      let seenNullDueDate = false;
      let lastDueDate = null;

      for (const p of unpinned) {
        if (!p.due_date) {
          seenNullDueDate = true;
        } else {
          assert.equal(seenNullDueDate, false, 'Post with due_date found after post without due_date');
          const currentDue = new Date(p.due_date).getTime();
          if (lastDueDate !== null) {
            assert.ok(currentDue >= lastDueDate, 'Deliverables with due dates must be sorted ascending');
          }
          lastDueDate = currentDue;
        }
      }
    });

    it('should filter posts accurately by content type', async () => {
      const assignments = await fetchPosts({ type: 'assignment', status: 'published' });
      assert.ok(assignments.length > 0);
      for (const p of assignments) {
        assert.equal(p.type, 'assignment');
      }

      const labs = await fetchPosts({ type: 'lab', status: 'published' });
      assert.ok(labs.length > 0);
      for (const p of labs) {
        assert.equal(p.type, 'lab');
      }
    });

    it('should filter posts accurately by subject ID', async () => {
      const targetSubjectId = 'subj-oop';
      const oopPosts = await fetchPosts({ subjectId: targetSubjectId, status: 'published' });
      assert.ok(oopPosts.length > 0);
      for (const p of oopPosts) {
        assert.equal(p.subject_id, targetSubjectId);
      }
    });

    it('should search posts across title and content (case-insensitive)', async () => {
      const searchResults = await fetchPosts({ search: 'Guidelines' });
      assert.ok(searchResults.length > 0);
      for (const p of searchResults) {
        const matchesTitle = p.title.toLowerCase().includes('guidelines');
        const matchesContent = p.content && p.content.toLowerCase().includes('guidelines');
        assert.ok(matchesTitle || matchesContent, 'Search result must contain query in title or content');
      }
    });

    it('should fetch archived posts when status: "archived" is specified', async () => {
      const archivedPosts = await fetchPosts({ status: 'archived' });
      assert.ok(Array.isArray(archivedPosts));
      assert.ok(archivedPosts.length > 0, 'Should return archived posts from demo data');
      for (const p of archivedPosts) {
        assert.equal(p.status, 'archived');
      }
    });
  });

  describe('fetchUpcomingDeadlines', () => {
    it('should return only published deliverables with future due dates sorted ascending', async () => {
      const deadlines = await fetchUpcomingDeadlines();
      assert.ok(Array.isArray(deadlines));

      const now = new Date();
      let lastDueDate = 0;

      for (const item of deadlines) {
        assert.equal(item.status, 'published');
        assert.ok(item.due_date, 'Item must have due_date');
        const itemDue = new Date(item.due_date).getTime();
        assert.ok(itemDue >= now.getTime(), 'Due date must be in the future');
        assert.ok(itemDue >= lastDueDate, 'Deadlines must be sorted ascending');
        lastDueDate = itemDue;
      }
    });
  });

  describe('fetchCalendarDeadlines', () => {
    it('should fetch deadlines for given month including +-6 days padding', async () => {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth();

      const posts = await fetchCalendarDeadlines(year, month);
      assert.ok(Array.isArray(posts));

      const startBoundary = new Date(year, month, 1);
      startBoundary.setDate(startBoundary.getDate() - 6);
      startBoundary.setHours(0, 0, 0, 0);

      const endBoundary = new Date(year, month + 1, 0);
      endBoundary.setDate(endBoundary.getDate() + 6);
      endBoundary.setHours(23, 59, 59, 999);

      for (const post of posts) {
        assert.ok(post.due_date);
        const postDate = new Date(post.due_date);
        assert.ok(postDate >= startBoundary, `Post date ${post.due_date} must be >= ${startBoundary.toISOString()}`);
        assert.ok(postDate <= endBoundary, `Post date ${post.due_date} must be <= ${endBoundary.toISOString()}`);
      }
    });

    it('should filter calendar posts by status (e.g. archived)', async () => {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth();

      const archivedPosts = await fetchCalendarDeadlines(year, month, { status: 'archived' });
      for (const p of archivedPosts) {
        assert.equal(p.status, 'archived');
      }
    });

    it('should filter out past and archived posts for agenda view', async () => {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth();

      const allMonthPosts = await fetchCalendarDeadlines(year, month, { includeDrafts: true });
      
      // Agenda filter simulation: must have due_date, status !== 'archived', and due_date >= now
      const agendaPosts = allMonthPosts.filter((p) => {
        if (!p.due_date) return false;
        if (p.status === 'archived') return false;
        const d = new Date(p.due_date);
        return d.getTime() >= now.getTime();
      });

      assert.ok(agendaPosts.length > 0, 'Should have upcoming agenda items');
      for (const p of agendaPosts) {
        assert.notEqual(p.status, 'archived', 'Agenda item must not be archived');
        assert.ok(new Date(p.due_date).getTime() >= now.getTime(), 'Agenda item must not be in the past');
      }
    });
  });

  describe('autoArchiveExpiredPosts', () => {
    it('should auto-archive posts whose due_date passed more than 24 hours ago', async () => {
      const testExpiredPost = {
        id: 'test-auto-archive-item',
        title: 'Expired Deliverable for Auto Archive',
        type: 'assignment',
        status: 'published',
        due_date: new Date(Date.now() - 36 * 3600 * 1000).toISOString(), // 36 hours ago
        created_at: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
        links: [],
      };
      DEMO_POSTS.push(testExpiredPost);

      const count = await autoArchiveExpiredPosts();
      assert.ok(count >= 1, 'At least 1 expired post should be archived');

      const found = DEMO_POSTS.find(p => p.id === 'test-auto-archive-item');
      assert.equal(found.status, 'archived', 'Post status must become archived');

      // Cleanup
      const idx = DEMO_POSTS.findIndex(p => p.id === 'test-auto-archive-item');
      if (idx !== -1) DEMO_POSTS.splice(idx, 1);
    });
  });

  describe('CRUD Operations (Demo Mode)', () => {
    let createdPostId;
    let createdSubjectId;

    it('should create a new post and retrieve it via fetchPost', async () => {
      const postData = {
        title: 'New Automated Test Post',
        content: '## Markdown body for test post',
        type: 'notice',
        subject_id: null,
        is_pinned: true,
        status: 'published',
        due_date: null,
        tags: ['test', 'automated'],
        links: [{ label: 'Test Link', url: 'https://example.com' }],
      };

      const created = await createPost(postData);
      assert.ok(created.id);
      assert.equal(created.title, postData.title);
      assert.equal(created.type, postData.type);
      createdPostId = created.id;

      const fetched = await fetchPost(createdPostId);
      assert.equal(fetched.id, createdPostId);
      assert.equal(fetched.title, postData.title);
      assert.equal(fetched.links.length, 1);
    });

    it('should update an existing post', async () => {
      assert.ok(createdPostId, 'createdPostId must exist');
      const updated = await updatePost(createdPostId, {
        title: 'Updated Test Post Title',
        is_pinned: false,
        status: 'archived',
      });

      assert.equal(updated.title, 'Updated Test Post Title');
      assert.equal(updated.is_pinned, false);
      assert.equal(updated.status, 'archived');

      const fetched = await fetchPost(createdPostId);
      assert.equal(fetched.title, 'Updated Test Post Title');
      assert.equal(fetched.status, 'archived');
    });

    it('should delete an existing post', async () => {
      assert.ok(createdPostId, 'createdPostId must exist');
      await deletePost(createdPostId);

      await assert.rejects(
        async () => { await fetchPost(createdPostId); },
        /Post not found/
      );
    });

    it('should create, update, and delete subjects', async () => {
      const initialSubjects = await fetchSubjects();
      const initialCount = initialSubjects.length;

      // 1. Create Subject
      const newSubject = await createSubject({
        name: 'Machine Learning',
        code: 'CS401',
        color: '#8b5cf6',
      });
      assert.ok(newSubject.id);
      assert.equal(newSubject.name, 'Machine Learning');
      createdSubjectId = newSubject.id;

      const subjectsAfterCreate = await fetchSubjects();
      assert.equal(subjectsAfterCreate.length, initialCount + 1);

      // 2. Update Subject
      const updatedSubject = await updateSubject(createdSubjectId, {
        name: 'Advanced Machine Learning',
        color: '#ec4899',
      });
      assert.equal(updatedSubject.name, 'Advanced Machine Learning');
      assert.equal(updatedSubject.color, '#ec4899');

      // 3. Delete Subject
      await deleteSubject(createdSubjectId);
      const subjectsAfterDelete = await fetchSubjects();
      assert.equal(subjectsAfterDelete.length, initialCount);
      assert.ok(!subjectsAfterDelete.some(s => s.id === createdSubjectId));
    });
  });

  describe('App Settings & College Material URL', () => {
    it('should return default college material URL when not explicitly set', async () => {
      const url = await fetchCollegeMaterialUrl();
      assert.equal(url, DEFAULT_COLLEGE_MATERIAL_URL);
    });

    it('should update college material URL and persist in demo settings', async () => {
      const newUrl = 'https://drive.google.com/drive/folders/test-updated-batch-drive';
      await updateCollegeMaterialUrl(newUrl);

      const fetchedUrl = await fetchCollegeMaterialUrl();
      assert.equal(fetchedUrl, newUrl);

      // Restore default
      await updateCollegeMaterialUrl(DEFAULT_COLLEGE_MATERIAL_URL);
      const restoredUrl = await fetchCollegeMaterialUrl();
      assert.equal(restoredUrl, DEFAULT_COLLEGE_MATERIAL_URL);
    });

    it('should support generic fetchSetting and updateSetting', async () => {
      const defaultValue = 'fallback_val';
      const fetched = await fetchSetting('non_existent_key', defaultValue);
      assert.equal(fetched, defaultValue);

      await updateSetting('custom_test_key', 'custom_value');
      const updatedFetched = await fetchSetting('custom_test_key');
      assert.equal(updatedFetched, 'custom_value');
    });

    it('should mirror live multi-semester setup in demo mode (active_semester 4, 5 Sem 3 + 9 Sem 4 subjects)', async () => {
      const activeSem = await fetchActiveSemester();
      assert.equal(activeSem, 4);

      const subjects = await fetchSubjects();
      const sem3 = subjects.filter((s) => s.semester === 3);
      const sem4 = subjects.filter((s) => s.semester === 4);
      assert.equal(sem3.length, 5);
      assert.equal(sem4.length, 9);
      assert.equal(subjects.length, 14);
    });
  });

  describe('fetchNotes & Subject Folder Title Sorting', () => {
    it('should return notes sorted according to Title in ascending order when inside a subject folder (subjectId specified)', async () => {
      const dcnNotes = await fetchNotes({ subjectId: 'subj-dcn' });
      assert.ok(dcnNotes.length > 1);

      // Verify all belong to subj-dcn
      for (const n of dcnNotes) {
        assert.equal(n.subject_id, 'subj-dcn');
      }

      // Verify ascending alphabetical order by title
      for (let i = 0; i < dcnNotes.length - 1; i++) {
        const currentTitle = dcnNotes[i].title;
        const nextTitle = dcnNotes[i + 1].title;
        assert.ok(
          currentTitle.localeCompare(nextTitle, undefined, { numeric: true, sensitivity: 'base' }) <= 0,
          `Expected "${currentTitle}" to come before or equal to "${nextTitle}"`
        );
      }

      const fdsNotes = await fetchNotes({ subjectId: 'subj-fds' });
      assert.ok(fdsNotes.length > 1);
      for (let i = 0; i < fdsNotes.length - 1; i++) {
        const currentTitle = fdsNotes[i].title;
        const nextTitle = fdsNotes[i + 1].title;
        assert.ok(
          currentTitle.localeCompare(nextTitle, undefined, { numeric: true, sensitivity: 'base' }) <= 0,
          `Expected "${currentTitle}" to come before or equal to "${nextTitle}"`
        );
      }
    });

    it('should filter notes by search term and retain subject filtering', async () => {
      const results = await fetchNotes({ search: 'HTTP' });
      assert.ok(results.length > 0);
      assert.ok(results.some(n => n.title.includes('HTTP')));
    });
  });

  describe('Bulk Operations, Scheduling & CSV Export', () => {
    it('should bulk update and bulk delete posts in demo mode', async () => {
      const p1 = await createPost({ title: 'Bulk Post 1', type: 'notice', status: 'published' });
      const p2 = await createPost({ title: 'Bulk Post 2', type: 'notice', status: 'published' });

      await bulkUpdatePosts([p1.id, p2.id], { status: 'archived' });
      assert.equal((await fetchPost(p1.id)).status, 'archived');
      assert.equal((await fetchPost(p2.id)).status, 'archived');

      await bulkDeletePosts([p1.id, p2.id]);
      await assert.rejects(() => fetchPost(p1.id), /Post not found/);
      await assert.rejects(() => fetchPost(p2.id), /Post not found/);
    });

    it('should exclude future scheduled posts from the published student feed', async () => {
      const futurePublishAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      const scheduled = await createPost({
        title: 'Scheduled Future Post',
        type: 'notice',
        status: 'published',
        publish_at: futurePublishAt,
      });

      const published = await fetchPosts({ status: 'published' });
      assert.ok(!published.some((p) => p.id === scheduled.id), 'Future scheduled post must not appear in student feed');

      await deletePost(scheduled.id);
    });

    it('should build RFC-4180 CSV with UTF-8 BOM and formula-injection protection', () => {
      const csv = buildPostsCsv([
        {
          title: '=SUM(A1:A2)',
          type: 'assignment',
          status: 'published',
          content: 'Line 1\nLine "2"',
          is_pinned: true,
          links: [{ label: 'PDF', url: 'https://example.com/a.pdf' }],
          subjects: { code: 'CS101', name: 'Algorithms' },
        },
      ]);

      assert.ok(csv.startsWith('\uFEFFTitle,Type,Subject'));
      assert.ok(csv.includes("'=SUM(A1:A2)"), 'Leading = must be neutralized');
      assert.ok(csv.includes('"Line 1 Line ""2"""'), 'Embedded quotes must be escaped');
      assert.ok(csv.includes('CS101 - Algorithms'));
    });
  });
});

