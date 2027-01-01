/* ============================================================
   Semester Utilities — Shared across Admin & Student flows
   Pure functions (no React/browser globals) for easy testing.
   ============================================================ */

export function normalizeSemester(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num >= 1 && num <= 12 ? num : null;
}

export function formatSemesterBadge(semester) {
  const num = normalizeSemester(semester);
  return num ? `Sem ${num}` : null;
}

export function formatSubjectOptionLabel(subject) {
  if (!subject) return '';
  return subject.code ? `${subject.code} — ${subject.name}` : subject.name;
}

/**
 * Matches HomePage visibility rules:
 * - When activeSemester is null, all subjects are visible.
 * - Subjects with no semester assigned remain visible in every semester.
 * - Otherwise, only subjects whose semester equals activeSemester are visible.
 */
export function isSubjectVisibleInSemester(subject, activeSemester) {
  const active = normalizeSemester(activeSemester);
  if (!active) return true;
  const subjSem = normalizeSemester(subject?.semester);
  return subjSem === null || subjSem === active;
}

/**
 * Returns distinct integer semesters present on subjects, sorted descending (newest first).
 */
export function getSubjectSemesters(subjects = []) {
  const sems = new Set();
  for (const s of subjects || []) {
    const sem = normalizeSemester(s?.semester);
    if (sem !== null) sems.add(sem);
  }
  return Array.from(sems).sort((a, b) => b - a);
}

/**
 * Groups subjects for <optgroup> selectors and grouped admin lists.
 * Order:
 *  1. Active semester (if set and non-empty)
 *  2. Other semesters descending
 *  3. Unassigned (if non-empty)
 */
export function groupSubjectsBySemester(subjects = [], activeSemester = null) {
  const active = normalizeSemester(activeSemester);
  const buckets = new Map();
  const unassigned = [];

  for (const subject of subjects || []) {
    const sem = normalizeSemester(subject?.semester);
    if (sem === null) {
      unassigned.push(subject);
    } else {
      if (!buckets.has(sem)) buckets.set(sem, []);
      buckets.get(sem).push(subject);
    }
  }

  const byName = (a, b) => (a.name || '').localeCompare(b.name || '');
  const sortedSems = Array.from(buckets.keys()).sort((a, b) => {
    if (active !== null) {
      if (a === active) return -1;
      if (b === active) return 1;
    }
    return b - a;
  });

  const groups = sortedSems.map((sem) => ({
    key: `sem-${sem}`,
    semester: sem,
    isActive: active !== null && sem === active,
    label: active !== null && sem === active ? `Semester ${sem} (Active)` : `Semester ${sem}`,
    subjects: [...buckets.get(sem)].sort(byName),
  }));

  if (unassigned.length > 0) {
    groups.push({
      key: 'unassigned',
      semester: null,
      isActive: false,
      label: 'Unassigned (All Semesters)',
      subjects: [...unassigned].sort(byName),
    });
  }

  return groups;
}

/**
 * Computes the student-facing impact of selecting a candidate activeSemester.
 */
export function getSemesterImpact(candidateSemester, subjects = [], posts = []) {
  const sem = normalizeSemester(candidateSemester);
  const allSubjects = subjects || [];
  const allPosts = posts || [];

  const subjectById = new Map(allSubjects.map((s) => [s.id, s]));

  const matchingSubjects = sem === null
    ? allSubjects
    : allSubjects.filter((s) => normalizeSemester(s?.semester) === sem);

  const unassignedSubjects = allSubjects.filter((s) => normalizeSemester(s?.semester) === null);

  const visibleSubjects = sem === null
    ? allSubjects
    : allSubjects.filter((s) => isSubjectVisibleInSemester(s, sem));

  const hiddenSubjects = sem === null
    ? []
    : allSubjects.filter((s) => !isSubjectVisibleInSemester(s, sem));

  const activePosts = allPosts.filter((p) => p.status === 'published');
  let activePostsMatching = 0;
  let activePostsOtherSemester = 0;
  let activePostsUnassigned = 0;

  for (const post of activePosts) {
    if (!post.subject_id) {
      activePostsUnassigned++;
      activePostsMatching++;
      continue;
    }
    const subj = post.subjects || subjectById.get(post.subject_id);
    if (!subj || normalizeSemester(subj.semester) === null) {
      activePostsUnassigned++;
      activePostsMatching++;
    } else if (sem === null || normalizeSemester(subj.semester) === sem) {
      activePostsMatching++;
    } else {
      activePostsOtherSemester++;
    }
  }

  return {
    semester: sem,
    totalSubjects: allSubjects.length,
    matchingSubjects,
    unassignedSubjects,
    visibleSubjects,
    hiddenSubjects,
    activePostsTotal: activePosts.length,
    activePostsMatching,
    activePostsUnassigned,
    activePostsOtherSemester,
  };
}
