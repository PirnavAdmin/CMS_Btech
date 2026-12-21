import { Children, cloneElement, isValidElement, useEffect, useState } from 'react'
import Pagination, { DEFAULT_PAGE_SIZE as PAGE_SIZE } from './common/Pagination.jsx'

export default function PaginatedTable({ children, className = 'acct-table-wrap', recordLabel = 'records', resetKey = '', countPlacement = 'above' }) {
  const elements = Children.toArray(children)
  const table = elements.find(child => isValidElement(child) && child.type === 'table')
  const tableChildren = table ? Children.toArray(table.props.children) : []
  const body = tableChildren.find(child => isValidElement(child) && child.type === 'tbody')
  const bodyRows = body ? Children.toArray(body.props.children) : []
  const emptyRows = bodyRows.filter(row => isValidElement(row) && row.type === 'tr' && row.props['data-pagination-empty'])
  const rows = bodyRows.filter(row => isValidElement(row) && row.type === 'tr' && !row.props['data-pagination-empty'])
  const [page, setPage] = useState(1)
  const rowSignature = rows.map((row, index) => row.key || index).join('|')
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  useEffect(() => { setPage(1) }, [rowSignature, resetKey])
  const firstRecord = rows.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0
  const lastRecord = Math.min(currentPage * PAGE_SIZE, rows.length)
  const displayedRows = [...rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), ...emptyRows]
  const pagedTable = body
    ? cloneElement(table, undefined, tableChildren.map(child => child === body ? cloneElement(body, undefined, displayedRows) : child))
    : table

  if (!table) return <div className={className}>{children}</div>

  return <div className="paginated-table-records">
    <div className={className}>{pagedTable}</div>
    {elements.filter(child => child !== table)}
    <Pagination currentPage={currentPage} totalPages={totalPages} pageSize={PAGE_SIZE} onPageChange={setPage} recordCount={rows.length} firstRecord={firstRecord} lastRecord={lastRecord} recordLabel={recordLabel} countPlacement={countPlacement} />
  </div>
}

export function PaginatedItems({ items = [], renderItem, itemKey = (item, index) => item?.id ?? index, className = '', recordLabel = 'records', resetKey = '' }) {
  const [page, setPage] = useState(1)
  const signature = items.map(itemKey).join('|')
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  useEffect(() => { setPage(1) }, [signature, resetKey])
  const firstRecord = items.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0
  const lastRecord = Math.min(currentPage * PAGE_SIZE, items.length)
  const currentItems = items.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  return <div className={`paginated-items ${className}`}>
    {currentItems.map((item, index) => renderItem(item, (currentPage - 1) * PAGE_SIZE + index))}
    <Pagination currentPage={currentPage} totalPages={totalPages} pageSize={PAGE_SIZE} onPageChange={setPage} recordCount={items.length} firstRecord={firstRecord} lastRecord={lastRecord} recordLabel={recordLabel} />
  </div>
}
