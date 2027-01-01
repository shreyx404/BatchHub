import { groupSubjectsBySemester, formatSubjectOptionLabel } from '../../lib/semesters';

/**
 * Renders <option> elements grouped into <optgroup> sections by semester
 * (Active semester first, then remaining semesters descending, then Unassigned).
 */
export default function SubjectSelectOptions({ subjects = [], activeSemester = null }) {
  const groups = groupSubjectsBySemester(subjects, activeSemester);

  // If there is only a single unassigned group (no semester metadata yet), render flat options
  if (groups.length === 1 && groups[0].semester === null) {
    return (
      <>
        {groups[0].subjects.map((subject) => (
          <option key={subject.id} value={subject.id}>
            {formatSubjectOptionLabel(subject)}
          </option>
        ))}
      </>
    );
  }

  return (
    <>
      {groups.map((group) => (
        <optgroup key={group.key} label={group.label}>
          {group.subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {formatSubjectOptionLabel(subject)}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
