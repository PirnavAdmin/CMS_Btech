import './Pagination.css'

export const DEFAULT_PAGE_SIZE = 5

export default function Pagination({ page, currentPage, totalPages = 1, onPageChange, pageSize = DEFAULT_PAGE_SIZE, recordCount, recordLabel = 'records', firstRecord, lastRecord, showWhenEmpty = false }) {
  const pages = Math.max(1, Number(totalPages) || 1)
  const current = Math.min(pages, Math.max(1, Number(page ?? currentPage) || 1))
  if (Number.isFinite(recordCount) && recordCount <= 0 && !showWhenEmpty) return null

  const tokens = pages <= 7
    ? Array.from({ length: pages }, (_, index) => index + 1)
    : [
        1,
        ...(current > 3 ? ['left-ellipsis'] : []),
        ...Array.from({ length: 3 }, (_, index) => current + index - 1).filter(value => value > 1 && value < pages),
        ...(current < pages - 2 ? ['right-ellipsis'] : []),
        pages,
      ]

  const start = recordCount ? firstRecord ?? ((current - 1) * pageSize + 1) : 0
  const end = recordCount ? lastRecord ?? Math.min(current * pageSize, recordCount) : 0
  const count = Number.isFinite(recordCount)
    ? <p className="portal-pagination__count">Showing {start}{'\u2013'}{end} of {recordCount} {recordLabel}</p>
    : null

  return <div className="portal-pagination table-pagination">
    {count}
    <nav className="portal-pagination__controls" aria-label="Table pagination">
      <button type="button" className="portal-pagination__step" aria-label="Previous page" onClick={() => onPageChange?.(Math.max(1, current - 1))} disabled={current === 1}>{'\u2039'}</button>
      {tokens.map(token => typeof token === 'number'
        ? <button type="button" key={token} className={`portal-pagination__page${token === current ? ' is-active' : ''}`} aria-label={`Page ${token}`} aria-current={token === current ? 'page' : undefined} onClick={() => onPageChange?.(token)}>{token}</button>
        : <span className="portal-pagination__ellipsis" key={token}>...</span>)}
      <button type="button" className="portal-pagination__step" aria-label="Next page" onClick={() => onPageChange?.(Math.min(pages, current + 1))} disabled={current === pages}>{'\u203a'}</button>
    </nav>
  </div>
}
