import { downloadFile } from '../../utils/exportUtils'

const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842
const SCALE = 2
const MARGIN = 36
const ROW_LIMIT = PAGE_HEIGHT - 56
const bodyText = '#172840'
const mutedText = '#4d6077'
const display = value => value == null || String(value).trim() === '' ? '—' : String(value)

function createPage() {
  const canvas = document.createElement('canvas')
  canvas.width = PAGE_WIDTH * SCALE
  canvas.height = PAGE_HEIGHT * SCALE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Your browser could not prepare the report PDF.')
  context.scale(SCALE, SCALE)
  context.fillStyle = '#fff'
  context.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT)
  context.textBaseline = 'top'
  return { canvas, context }
}

function wrapText(context, value, width) {
  const words = display(value).trim().split(/\s+/)
  const lines = []
  let line = ''
  for (const word of words) {
    if (line && context.measureText(line + ' ' + word).width > width) {
      lines.push(line)
      line = ''
    }
    if (context.measureText(word).width > width) {
      for (const character of word) {
        if (line && context.measureText(line + character).width > width) {
          lines.push(line)
          line = ''
        }
        line += character
      }
    } else {
      line = line ? line + ' ' + word : word
    }
  }
  if (line) lines.push(line)
  return lines
}

function renderPages(profile, result, resultDate) {
  const pages = []
  const columns = [
    ['Subject', 156], ['Code', 65], ['Marks', 60], ['Max', 54],
    ['%', 53], ['Grade', 57], ['Status', 78],
  ]
  let context
  let y

  function heading(label, value) {
    context.font = '11px Arial, sans-serif'
    context.fillStyle = mutedText
    context.fillText(label, MARGIN, y)
    context.fillStyle = bodyText
    const lines = wrapText(context, value, PAGE_WIDTH - 2 * MARGIN - 112)
    lines.forEach((line, index) => context.fillText(line, MARGIN + 112, y + index * 15))
    y += lines.length * 15 + 3
  }

  function addPage() {
    const page = createPage()
    pages.push(page.canvas)
    context = page.context
    context.fillStyle = bodyText
    context.font = 'bold 22px Arial, sans-serif'
    context.fillText('Published Grade Report', MARGIN, MARGIN)
    y = MARGIN + 37
    heading('Student', profile?.fullName)
    heading('Registration no.', profile?.registrationNumber || profile?.rollNumber || profile?.admissionNumber)
    heading('Examination', result.exam?.examName || result.exam?.name || `Exam ${result.examId}`)
    heading('Academic year', result.exam?.academicYearName)
    heading('Semester', result.exam?.semesterName)
    heading('Result date', resultDate)
    heading('Total marks', `${display(result.totalMarksObtained)} / ${display(result.totalMaximumMarks)}`)
    heading('Overall result', `${display(result.percentage)}% · ${display(result.overallGrade)} · ${display(result.resultStatus)}`)
    y += 10
    context.fillStyle = '#edf2f8'
    context.fillRect(MARGIN, y, PAGE_WIDTH - 2 * MARGIN, 24)
    context.font = 'bold 10px Arial, sans-serif'
    context.fillStyle = bodyText
    let x = MARGIN
    for (const [label, width] of columns) {
      context.fillText(label, x + 5, y + 7)
      x += width
    }
    y += 24
  }

  addPage()
  for (const subject of result.subjects) {
    const values = [
      subject.subjectName, subject.subjectCode, subject.isAbsent ? 'Absent' : subject.marksObtained,
      subject.maximumMarks, subject.percentage, subject.grade, subject.resultStatus,
    ]
    const rowFont = '10px Arial, sans-serif'
    context.font = rowFont
    const cells = columns.map(([, width], index) => wrapText(context, values[index], width - 10))
    const rowHeight = Math.max(24, Math.max(...cells.map(lines => lines.length)) * 13 + 10)
    if (y + rowHeight > ROW_LIMIT) addPage()
    context.fillStyle = bodyText
    context.font = rowFont
    let x = MARGIN
    cells.forEach((lines, index) => {
      lines.forEach((line, lineIndex) => context.fillText(line, x + 5, y + 5 + lineIndex * 13))
      x += columns[index][1]
    })
    y += rowHeight
    context.fillStyle = '#dce5ef'
    context.fillRect(MARGIN, y - 1, PAGE_WIDTH - 2 * MARGIN, 1)
  }

  pages.forEach((page, index) => {
    const footer = page.getContext('2d')
    footer.font = '10px Arial, sans-serif'
    footer.fillStyle = mutedText
    footer.fillText(`Page ${index + 1} of ${pages.length}`, MARGIN, PAGE_HEIGHT - 37)
  })
  return pages
}

function jpegBytes(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob.arrayBuffer())
      else reject(new Error('Your browser could not render the report PDF.'))
    }, 'image/jpeg', 0.92)
  })
}

function buildPdf(images) {
  const chunks = []
  const offsets = [0]
  let size = 0
  const encoder = new TextEncoder()

  function append(part) {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(bytes)
    size += bytes.byteLength
  }

  function object(contents) {
    offsets.push(size)
    append(`${offsets.length - 1} 0 obj\n`)
    contents.forEach(append)
    append('\nendobj\n')
  }

  append('%PDF-1.4\n')
  object(['<< /Type /Catalog /Pages 2 0 R >>'])
  const children = images.map((_, index) => `${3 + index * 3} 0 R`).join(' ')
  object([`<< /Type /Pages /Kids [${children}] /Count ${images.length} >>`])
  images.forEach((image, index) => {
    const imageId = 4 + index * 3
    const drawId = imageId + 1
    const drawing = `q ${PAGE_WIDTH} 0 0 ${PAGE_HEIGHT} 0 0 cm /Report Do Q\n`
    object([`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /XObject << /Report ${imageId} 0 R >> >> /Contents ${drawId} 0 R >>`])
    object([`<< /Type /XObject /Subtype /Image /Width ${PAGE_WIDTH * SCALE} /Height ${PAGE_HEIGHT * SCALE} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.byteLength} >>\nstream\n`, image, '\nendstream'])
    object([`<< /Length ${drawing.length} >>\nstream\n`, drawing, 'endstream'])
  })

  const xref = size
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`)
  offsets.slice(1).forEach(offset => append(`${String(offset).padStart(10, '0')} 00000 n \n`))
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(chunks, { type: 'application/pdf' })
}

export async function downloadStudentGradeReport(profile, result, resultDate) {
  if (!result.subjects?.length) throw new Error('This report has no published subject marks.')
  const pages = renderPages(profile, result, resultDate)
  const images = await Promise.all(pages.map(jpegBytes))
  const pdf = buildPdf(images)
  downloadFile(pdf, `grade-report-exam-${result.examId}.pdf`, pdf.type)
}
