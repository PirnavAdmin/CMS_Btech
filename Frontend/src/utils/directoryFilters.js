export function matchingRows(rows, filters, omittedFilter = '') {
  const predicates = Object.entries(filters)
    .filter(([name]) => name !== omittedFilter)
    .map(([, predicate]) => predicate)
  return rows.filter(row => predicates.every(predicate => predicate(row)))
}

export function filterValues(rows, filters, field, getValue = row => row[field], selected = '') {
  const values = matchingRows(rows, filters, field).map(getValue)
  return [...new Set([...values, selected].filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }))
}
