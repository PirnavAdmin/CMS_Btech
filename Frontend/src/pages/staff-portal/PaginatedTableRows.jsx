import { Children, cloneElement, isValidElement, useEffect, useState } from 'react'
import Pagination, { DEFAULT_PAGE_SIZE } from '../../components/common/Pagination.jsx'

const rowKey = (row, index) => row?.id ?? row?.studentFeeId ?? row?.paymentId ?? row?.requestId ?? row?.vendorId ?? row?.structureId ?? row?.feeStructureId ?? row?.expenseRequestId ?? row?.refundRequestId ?? JSON.stringify(row) ?? index

function sliceTableRows(node, start, end) {
  if (!isValidElement(node)) return node
  if (node.type === 'tbody') {
    const bodyRows = Children.toArray(node.props.children)
    const dataRows = bodyRows.filter(row => !(isValidElement(row) && row.props['data-pagination-empty']))
    if (!dataRows.length) return node
    return cloneElement(node, {}, [...dataRows.slice(start, end), ...bodyRows.filter(row => isValidElement(row) && row.props['data-pagination-empty'])])
  }
  if (!node.props.children) return node
  return cloneElement(node, {}, Children.map(node.props.children, child => sliceTableRows(child, start, end)))
}

function findTableRows(node) {
  if (!isValidElement(node)) return null
  if (node.type === 'tbody') return Children.toArray(node.props.children).filter(row => isValidElement(row) && row.type === 'tr' && !row.props['data-pagination-empty'])
  for (const child of Children.toArray(node.props.children)) {
    const found = findTableRows(child)
    if (found) return found
  }
  return null
}

export default function PaginatedTableRows({ rows, children, pageSize = DEFAULT_PAGE_SIZE, recordLabel = 'records', showWhenEmpty = false }) {
  const [page, setPage] = useState(1)
  const records = rows ?? findTableRows(children) ?? []
  const signature = records.map((row, index) => isValidElement(row) ? row.key ?? index : rowKey(row, index)).join('|')
  useEffect(() => setPage(1), [signature])

  const totalPages = Math.max(1, Math.ceil(records.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const firstRecord = records.length ? (currentPage - 1) * pageSize + 1 : 0
  const lastRecord = Math.min(currentPage * pageSize, records.length)
  const startIndex = firstRecord ? firstRecord - 1 : 0
  const pagedChildren = Children.map(children, child => sliceTableRows(child, startIndex, lastRecord))

  return <>
    {pagedChildren}
    <Pagination currentPage={currentPage} totalPages={totalPages} pageSize={pageSize} onPageChange={setPage}
    recordCount={records.length} firstRecord={firstRecord} lastRecord={lastRecord} recordLabel={recordLabel} showStepButtons={false} showWhenEmpty={showWhenEmpty} />
  </>
}
