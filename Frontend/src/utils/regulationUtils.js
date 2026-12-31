export function extractStartYear(value) {
  const match = String(value || '').match(/\b(20\d{2})\b/)
  return match ? Number(match[1]) : null
}

export function matchRegulationForBatch(regulations = [], batchOrYear = '') {
  const list = Array.isArray(regulations) ? regulations : []
  if (!list.length) return null
  const active = list.filter((item) => String(item?.status || 'Active').toLowerCase() === 'active')
  const pool = active.length ? active : list

  const year = extractStartYear(batchOrYear)
  if (year) {
    const matched = [...pool]
      .filter((item) => {
        const from = Number(item.effectiveFromYear || 0)
        const to = item.effectiveToYear == null || item.effectiveToYear === '' ? null : Number(item.effectiveToYear)
        return from > 0 && from <= year && (to === null || year <= to)
      })
      .sort((a, b) => (Number(b.effectiveFromYear) - Number(a.effectiveFromYear)) || (Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault))))
    if (matched[0]) return matched[0]
  }

  return pool.find((item) => item?.isDefault) || pool[0] || null
}
