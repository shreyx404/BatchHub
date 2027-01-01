import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSemester,
  formatSemesterBadge,
  formatSubjectOptionLabel,
  isSubjectVisibleInSemester,
  getSubjectSemesters,
  groupSubjectsBySemester,
  getSemesterImpact,
} from '../../src/lib/semesters.js';

describe('Semester Utilities', () => {
  const sampleSubjects = [
    { id: 's1', name: 'BIoT', code: 'CB2005', semester: 3 },
    { id: 's2', name: 'DCN', code: 'CB2004', semester: 3 },
    { id: 's3', name: 'AI', code: 'CB3001', semester: 4 },
    { id: 's4', name: 'Open Elective', code: 'OE101', semester: null },
  ];

  const samplePosts = [
    { id: 'p1', status: 'published', subject_id: 's1', subjects: sampleSubjects[0] },
    { id: 'p2', status: 'published', subject_id: 's3', subjects: sampleSubjects[2] },
    { id: 'p3', status: 'published', subject_id: null, subjects: null },
    { id: 'p4', status: 'archived', subject_id: 's1', subjects: sampleSubjects[0] },
  ];

  it('normalizeSemester parses valid integers 1–12 and rejects invalid values', () => {
    assert.equal(normalizeSemester(3), 3);
    assert.equal(normalizeSemester('4'), 4);
    assert.equal(normalizeSemester(''), null);
    assert.equal(normalizeSemester(null), null);
    assert.equal(normalizeSemester(0), null);
    assert.equal(normalizeSemester(13), null);
    assert.equal(normalizeSemester(2.5), null);
    assert.equal(normalizeSemester('abc'), null);
  });

  it('formats semester badges and subject option labels cleanly', () => {
    assert.equal(formatSemesterBadge(3), 'Sem 3');
    assert.equal(formatSemesterBadge(null), null);
    assert.equal(formatSubjectOptionLabel(sampleSubjects[0]), 'CB2005 — BIoT');
    assert.equal(formatSubjectOptionLabel({ name: 'Seminar' }), 'Seminar');
  });

  it('isSubjectVisibleInSemester matches HomePage visibility rules', () => {
    assert.equal(isSubjectVisibleInSemester(sampleSubjects[0], null), true);
    assert.equal(isSubjectVisibleInSemester(sampleSubjects[0], 3), true);
    assert.equal(isSubjectVisibleInSemester(sampleSubjects[0], 4), false);
    assert.equal(isSubjectVisibleInSemester(sampleSubjects[3], 4), true); // unassigned always visible
  });

  it('getSubjectSemesters returns unique descending semesters', () => {
    assert.deepEqual(getSubjectSemesters(sampleSubjects), [4, 3]);
  });

  it('groupSubjectsBySemester orders active first, remaining descending, unassigned last', () => {
    const groups = groupSubjectsBySemester(sampleSubjects, 3);
    assert.deepEqual(groups.map((g) => g.key), ['sem-3', 'sem-4', 'unassigned']);
    assert.equal(groups[0].isActive, true);
    assert.equal(groups[0].label, 'Semester 3 (Active)');
    assert.deepEqual(groups[0].subjects.map((s) => s.name), ['BIoT', 'DCN']);
    assert.equal(groups[2].label, 'Unassigned (All Semesters)');
  });

  it('getSemesterImpact reports visible, hidden, and other-semester post counts accurately', () => {
    const impact4 = getSemesterImpact(4, sampleSubjects, samplePosts);
    assert.equal(impact4.matchingSubjects.length, 1);
    assert.equal(impact4.unassignedSubjects.length, 1);
    assert.equal(impact4.visibleSubjects.length, 2); // s3 + s4
    assert.equal(impact4.hiddenSubjects.length, 2); // s1 + s2
    assert.equal(impact4.activePostsTotal, 3);
    assert.equal(impact4.activePostsMatching, 2); // p2 (s3) + p3 (null)
    assert.equal(impact4.activePostsOtherSemester, 1); // p1 (s1)

    const impact5 = getSemesterImpact(5, [sampleSubjects[0], sampleSubjects[1]], samplePosts);
    assert.equal(impact5.visibleSubjects.length, 0);
    assert.equal(impact5.hiddenSubjects.length, 2);
  });
});
