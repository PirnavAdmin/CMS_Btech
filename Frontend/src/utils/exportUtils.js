export const exportValue = (value) => value == null || typeof value === 'object' ? '' : String(value)

export function sanitizeFilename(value = 'export') {
  const name = String(value).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/g, '').trim().slice(0, 120)
  return !name || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ? 'export' : name
}

export function csvCell(value) {
  let text = exportValue(value)
  // Prevent spreadsheet formula execution, including formulas preceded by whitespace.
  if (/^[\s\uFEFF]*[=+@-]/u.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

export function reportRows(rows, columns) {
  return rows.map(row => columns.map(column => exportValue(typeof column.value === 'function' ? column.value(row) : row[column.value])))
}

export function toCsv(rows, columns) {
  if (!rows.length || !columns.length) throw new Error('No records available to export.')
  return '\uFEFF' + [columns.map(column => column.label), ...reportRows(rows, columns)].map(row => row.map(csvCell).join(',')).join('\r\n')
}

export function downloadFile(content, filename, mimeType) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }))
  const link = document.createElement('a')
  link.href = url
  link.download = sanitizeFilename(filename)
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const exportToCsv = ({ rows, columns, filename }) => downloadFile(toCsv(rows, columns), `${sanitizeFilename(filename)}.csv`, 'text/csv;charset=utf-8')

const spreadsheetXmlValue = value => exportValue(value)
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;')

export function exportToExcelXml({ rows = [], columns = [], filename = 'attendance', title = 'Report', scope = '' }) {
  if (!rows.length || !columns.length) throw new Error('No records available to export.')
  const cell = value => `<Cell><Data ss:Type="String">${spreadsheetXmlValue(value)}</Data></Cell>`
  const sheetName = String(title || 'Report').replace(/[\\/?*\[\]:]/g, ' ').trim().slice(0, 31) || 'Report'
  const xmlRows = [
    `<Row>${cell(title)}</Row>`,
    `<Row>${cell(`${scope}${scope ? ' · ' : ''}${rows.length} records`)}</Row>`,
    `<Row>${columns.map(column => cell(column.label)).join('')}</Row>`,
    ...rows.map(row => `<Row>${columns.map(column => cell(typeof column.value === 'function' ? column.value(row) : row[column.value])).join('')}</Row>`),
  ].join('')
  const workbook = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="${spreadsheetXmlValue(sheetName)}"><Table>${xmlRows}</Table></Worksheet></Workbook>`
  downloadFile(`\uFEFF${workbook}`, `${sanitizeFilename(filename)}.xml`, 'application/vnd.ms-excel;charset=utf-8')
}

export async function exportToXlsx({ rows, columns, filename, title }) {
  if (!rows.length || !columns.length) throw new Error('No records available to export.')
  const { default: writeExcelFile } = await import('write-excel-file/universal')
  const workbook = await writeExcelFile([
    columns.map(column => column.label),
    ...reportRows(rows, columns),
  ], {
    sheet: title,
    columns: columns.map(column => ({ width: column.spreadsheetWidth })),
  }).toBlob()
  downloadFile(workbook, `${sanitizeFilename(filename)}.xlsx`, workbook.type)
}

export function downloadServerExport({ blob, contentDisposition, contentType }, fallback = 'export') {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition)?.[1]
  const plain = /filename="([^"]+)"|filename=([^;]+)/i.exec(contentDisposition)
  let filename = plain?.[1] || plain?.[2]?.trim()
  if (encoded) {
    try { filename = decodeURIComponent(encoded) } catch { /* Use the plain filename. */ }
  }
  const extension = /csv/i.test(contentType) ? 'csv' : /pdf/i.test(contentType) ? 'pdf' : /spreadsheetml/i.test(contentType) ? 'xlsx' : /excel/i.test(contentType) ? 'xls' : 'bin'
  const fallbackName = new RegExp(`\\.${extension}$`, 'i').test(fallback) ? fallback : `${fallback}.${extension}`
  downloadFile(blob, filename || fallbackName, contentType)
}
const escapeHtml = value => exportValue(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

export function reportHtml({ title, scope, rows, columns }) {
  if (!rows.length) throw new Error('No records available to print.')
  const columnWidths = columns.map(({ printWidth }) =>
    Number.isFinite(printWidth) && printWidth > 0 && printWidth <= 100 ? printWidth : null,
  )
  const hasColumnWidths = columnWidths.some(Boolean)
  const colgroup = hasColumnWidths
    ? `<colgroup>${columnWidths.map(width => width ? `<col style="width:${width}%">` : '<col>').join('')}</colgroup>`
    : ''
  const heading = `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(scope)} | ${rows.length} records</p>`
  const headers = columns.map(column => `<th scope="col">${escapeHtml(column.label)}</th>`).join('')
  const body = reportRows(rows, columns).map(row => `<tr>${row.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')
  return `${heading}<table${hasColumnWidths ? ' class="print-table-fixed"' : ''}>${colgroup}<thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table>`
}

function printDocument(title, html, { receipt = false, landscape = false, extraCss = '' } = {}) {
  const target = window.open('', '_blank')
  if (!target) throw new Error('Allow pop-ups to open the print preview.')
  target.opener = null
  target.document.open()
  target.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(sanitizeFilename(title))}</title><style>
    *{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#172b3a;font:12px/1.5 Arial,sans-serif}body{padding:28px}h1{font-size:22px;margin:0 0 18px;color:#102a4c}h2{font-size:17px}h3{font-size:14px}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #bbc6ce;padding:7px;text-align:left;overflow-wrap:anywhere}th{background:#eef2f5}thead{display:table-header-group}tr{break-inside:avoid}section,article{margin:16px 0}dl>div,[class*="info-row"],[class*="detail-row"],[class*="cm-detail"]{padding:8px 0;border-bottom:1px solid #dbe3e8}dt{font-weight:bold}dd{margin:4px 0}small{display:block}svg,img,button,input,select,textarea,nav,footer,[data-no-print]{display:none!important}dialog{position:static;display:block;border:0;width:auto;max-height:none}a{color:inherit;text-decoration:none}
    ${receipt ? `.receipt-document{max-width:720px;margin:0 auto;border:1px solid #cbd5e1;padding:30px 34px}.receipt-document h1{font-size:20px;margin:0}.receipt-document .receipt-subtitle{color:#64748b;margin:3px 0 18px}.receipt-document .receipt-heading{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #174c88;padding-bottom:16px;margin-bottom:18px}.receipt-document .receipt-number{text-align:right;color:#526a86}.receipt-document .receipt-number strong{display:block;color:#102a4c;font-size:13px}.receipt-document h2{font-size:13px;color:#174c88;margin:18px 0 8px}.receipt-document table{margin:0}.receipt-document th{width:36%;background:#f1f6fb;color:#294564;font-weight:700}.receipt-document td,.receipt-document th{padding:9px 11px;border:1px solid #d5dfeb}.receipt-document .receipt-total td{font-weight:800;background:#f7fafc}.receipt-document .receipt-note{margin-top:18px;color:#526a86;font-size:11px}` : ''}
    .print-table-fixed{table-layout:fixed}
    .print-table-fixed th,.print-table-fixed td{padding:6px 7px;vertical-align:top}${extraCss}
    @media print{@page{size:${landscape ? 'landscape' : 'auto'};margin:12mm}body{padding:0}h1,h2,h3{break-after:avoid}}
  </style></head><body>${html}</body></html>`)
  target.document.close()
  const closeAfterPrint = () => window.setTimeout(() => { if (!target.closed) target.close() }, 0)
  target.addEventListener('afterprint', closeAfterPrint, { once: true })
  const ready = () => {
    if (receipt) {
      const removeBrowserArtifacts = () => {
        target.document.title = '\u00a0'
        target.document.body.setAttribute('aria-label', 'Fee receipt')
      }
      removeBrowserArtifacts()
      target.addEventListener('beforeprint', removeBrowserArtifacts)
    }
    target.focus()
    target.print()
  }
  if (target.document.readyState === 'complete') ready()
  else target.addEventListener('load', ready, { once: true })
}

export const printResults = options => printDocument(options.title, reportHtml(options), { landscape: options.printLandscape })

export function singleRecordHtml({ title, sections, receipt = false }) {
  if (!sections?.some(section => section.rows?.length)) throw new Error('No record details available to print.')
  const rows = sections.flatMap(section => section.rows || [])
  if (receipt) {
    const receiptNumber = rows.find(([label]) => /receipt number/i.test(label))?.[1]
    const subtitle = sections.map(section => section.title).filter(Boolean).join(' · ')
    const printableRows = rows.filter(([label, value]) => value != null && String(value).trim() && !/^(—|-|n\/a|not provided)$/i.test(String(value).trim()))
    return `<article class="receipt-document"><header class="receipt-heading"><div><h1>${escapeHtml(title)}</h1><p class="receipt-subtitle">${escapeHtml(subtitle)}</p></div><div class="receipt-number">Receipt Number<strong>${escapeHtml(receiptNumber || '')}</strong></div></header><table><tbody>${printableRows.map(([label, value]) => `<tr${/total amount|amount paid/i.test(label) ? ' class="receipt-total"' : ''}><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('')}</tbody></table><p class="receipt-note">This is a computer-generated fee receipt.</p></article>`
  }
  return `<h1>${escapeHtml(title)}</h1>${sections.map(section => `<section><h2>${escapeHtml(section.title)}</h2><table><tbody>${section.rows.map(([label, value]) => `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('')}</tbody></table></section>`).join('')}`
}

export const printSingleRecord = options => printDocument(options.title, singleRecordHtml(options), { receipt: options.receipt })

export function printEntityDetails({ title, element }) {
  if (!element) throw new Error('Details are not available to print.')
  const clone = element.cloneNode(true)
  clone.querySelectorAll('script,style,link,iframe,object,embed,button,input,select,textarea,nav,footer,[data-no-print],.export-control,.print-control').forEach(node => node.remove())
  const emptyValues = new Set(['', '-', '-', 'n/a', 'not provided', 'not available', 'null', 'undefined'])
  clone.querySelectorAll('.erp-view-field,.cm-info-row,.profile-detail,.detail-grid > div,dl > div').forEach(field => {
    const valueNode = field.querySelector('.erp-view-value,.cm-info-val,.profile-detail strong,dd') || field.lastElementChild
    const value = valueNode?.textContent?.replace(/\s+/g, ' ').trim().toLowerCase() || ''
    if (emptyValues.has(value)) field.remove()
  })
  clone.querySelectorAll('.erp-view-section,.cm-info-card,.profile-preview-group,.sa-detail-panel').forEach(section => {
    const hasValue = [...section.querySelectorAll('.erp-view-value,.cm-info-val,.profile-detail strong,dd')]
      .some(node => !emptyValues.has(node.textContent.replace(/\s+/g, ' ').trim().toLowerCase()))
    if (!hasValue) section.remove()
  })
  // Use only the rendered detail content. Strip event handlers and external resource URLs.
  for (const node of [clone, ...clone.querySelectorAll('*')]) {
    for (const attr of [...node.attributes]) if (!['class', 'colspan', 'rowspan', 'open', 'data-print-only'].includes(attr.name)) node.removeAttribute(attr.name)
  }
  const timetable = clone.querySelector('[data-print-only]')
  const extraCss = timetable ? `.tt-timetable-print-heading{text-align:center;margin:0 0 8px}.tt-timetable-print-heading h1{font-size:18px;margin:0}.tt-timetable-print-heading h2{font-size:13px;margin:2px 0 5px}.tt-timetable-print-heading p{margin:0;font-size:10px}.tt-timetable-print-heading span{display:inline-block;margin:0 8px}.tt-clean-workspace{padding:0!important}.tt-clean-workspace>.tt-card-heading,.tt-clean-workspace>.tt-notice,.tt-clean-workspace>p,.tt-clean-workspace>.tt-review-analytics,.tt-clean-workspace>.tt-section-tabs{display:none!important}.tt-grid-scroll{overflow:visible!important}.tt-week{min-width:0!important;width:100%!important;table-layout:fixed!important;font-size:8px!important}.tt-week th,.tt-week td{padding:4px!important;border:1px solid #444!important;vertical-align:middle!important}.tt-week thead th{font-size:8px!important;background:#e9edf2!important;color:#111!important}.tt-week th:first-child{position:static!important;width:8%!important;background:#e9edf2!important;color:#111!important}.tt-week td{height:auto!important}.tt-class{padding:3px!important;margin:0 0 2px!important;border:0!important;background:transparent!important;break-inside:avoid!important}.tt-print-slot{display:block!important;font-size:7px!important;line-height:1.2!important}.tt-class-content{display:none!important}.tt-inter-break{background:#f3f3f3!important;font-weight:700!important;text-align:center!important}.tt-week thead{display:table-header-group}.tt-week tr{break-inside:avoid}` : ''
  printDocument(title, clone.outerHTML, { landscape: Boolean(timetable), extraCss })
}
