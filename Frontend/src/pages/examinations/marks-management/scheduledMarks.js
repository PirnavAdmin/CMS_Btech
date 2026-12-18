export function scheduledMarks(rows, { subjectId, sectionId }) {
  if (!subjectId) return null
  const candidates = rows.filter(row => String(row.subjectId) === String(subjectId) &&
    Number(row.statusValue ?? 1) === 1 && row.status !== 'Inactive')
  const specific = candidates.filter(row => row.sectionId && String(row.sectionId) === String(sectionId))
  const matches = specific.length ? specific : candidates.filter(row => !row.sectionId)
  if (matches.length !== 1) return null
  const [row] = matches
  const maximumMarks = Number(row.maximumMarks ?? row.maxMarks)
  const passingMarks = Number(row.passingMarks)
  if (!Number.isFinite(maximumMarks) || maximumMarks <= 0 ||
      !String(row.passingMarks ?? '').trim() || !Number.isFinite(passingMarks) ||
      passingMarks < 0 || passingMarks > maximumMarks) return null
  return { maximumMarks, passingMarks }
}
