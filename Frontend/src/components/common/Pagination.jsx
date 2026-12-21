import './Pagination.css'

export const DEFAULT_PAGE_SIZE = 5

export default function Pagination({ page, currentPage, totalPages = 1, onPageChange, pageSize = DEFAULT_PAGE_SIZE, recordCount, recordLabel = 'records', firstRecord, lastRecord }) {
  const pages = Math.max(1, Number(totalPages) || 1)
  const current = Math.min(pages, Math.max(1, Number(page ?? currentPage) || 1))
  if (Number.isFinite(recordCount) && recordCount <= 0) return null

  const start = recordCount ? firstRecord ?? ((current - 1) * pageSize + 1) : 0
  const end = recordCount ? lastRecord ?? Math.min(current * pageSize, recordCount) : 0

  return <div className="portal-pagination">
    {Number.isFinite(recordCount) && <p className="portal-pagination__count">Showing {start}–{end} of {recordCount} {recordLabel}</p>}
    <nav className="portal-pagination__controls" aria-label={`Table pagination, page ${current} of ${pages}`}>
      <button type="button" className="portal-pagination__step" aria-label="Previous page" onClick={() => onPageChange?.(Math.max(1, current - 1))} disabled={current === 1}>&lt;</button>
      <span className="portal-pagination__current" aria-current="page">{current}</span>
      <button type="button" className="portal-pagination__step" aria-label="Next page" onClick={() => onPageChange?.(Math.min(pages, current + 1))} disabled={current === pages}>&gt;</button>
    </nav>
  </div>
}
