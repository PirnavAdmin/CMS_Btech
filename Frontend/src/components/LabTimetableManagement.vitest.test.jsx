import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import LabTimetableManagement from '../pages/timetable/LabTimetableManagement'
import { demoLabTimetables, labSessionConflict } from '../pages/timetable/labTimetableMockData'
import { exportToExcelXml } from '../utils/exportUtils'

vi.mock('../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
vi.mock('../utils/exportUtils', () => ({ exportToExcelXml: vi.fn() }))
afterEach(cleanup)

const candidate = { ...demoLabTimetables[0], id:'candidate', dayOfWeek:'Monday', startTime:'10:00', endTime:'12:00', status:'Active' }

test('frontend conflict checks reject shared lab, faculty, and batch overlaps but allow different batches', () => {
  expect(labSessionConflict(candidate,demoLabTimetables)).toMatch(/laboratory or room/i)
  expect(labSessionConflict({ ...candidate,labName:'New Lab',labNumber:'X',roomNumber:'X'},[{...demoLabTimetables[1],dayOfWeek:'Monday',startTime:'10:30',endTime:'12:00',facultyName:candidate.facultyName}])).toMatch(/faculty/i)
  expect(labSessionConflict({ ...candidate,labName:'New Lab',labNumber:'X',roomNumber:'X',facultyName:'Other'},[{...demoLabTimetables[0],dayOfWeek:'Monday',startTime:'10:30',endTime:'12:00'}])).toMatch(/batch and section/i)
  expect(labSessionConflict({ ...candidate,labName:'New Lab',labNumber:'X',roomNumber:'X',facultyName:'Other',batch:'Other Batch'},[{...demoLabTimetables[0],dayOfWeek:'Monday',startTime:'10:30',endTime:'12:00'}])).toBe('')
  expect(labSessionConflict({ ...candidate,studentCount:40,capacity:30},[])).toMatch(/cannot exceed/i)
})

test('dashboard provides list, day, week, filters, detail, edit, and delete interactions', () => {
  vi.spyOn(window,'confirm').mockReturnValue(true)
  vi.spyOn(window,'print').mockImplementation(()=>{})
  render(<LabTimetableManagement />)
  expect(screen.getByText('Total Laboratories')).toBeTruthy()
  expect(screen.getByText('Total Lab Subjects')).toBeTruthy()
  expect(screen.getAllByText('Monday').length).toBeGreaterThan(1)
  fireEvent.click(screen.getByRole('button',{name:'Day View'}))
  expect(screen.getByLabelText('Select day')).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Week View'}))
  fireEvent.click(screen.getByRole('button',{name:'List View'}))
  expect(screen.getByRole('columnheader',{name:'Actions'})).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Export Excel'}))
  expect(exportToExcelXml).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button',{name:'Export PDF'}))
  expect(window.print).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getAllByRole('button',{name:'View'})[0])
  expect(screen.getByRole('dialog',{name:'Lab Session Details'})).toBeTruthy()
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Edit'}))
  expect(screen.getByRole('dialog',{name:'Edit Lab Timetable'})).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Cancel'}))
  fireEvent.click(screen.getAllByRole('button',{name:'Delete'})[0])
  expect(screen.getByRole('status').textContent).toMatch(/removed from this demo/i)
})

test('required inputs, time order, capacity, and filters are enforced in the local demo', () => {
  render(<LabTimetableManagement />)
  fireEvent.click(screen.getByRole('button',{name:/Add Lab Timetable/}))
  const dialog = screen.getByRole('dialog',{name:'Add Lab Timetable'})
  const fields = within(dialog)
  fireEvent.change(fields.getByLabelText(/Academic Year/),{target:{value:'2026-27'}})
  fireEvent.change(fields.getByLabelText(/Department/),{target:{value:'Computer Science'}})
  fireEvent.change(fields.getByLabelText(/Branch/),{target:{value:'CSE'}})
  fireEvent.change(fields.getByLabelText(/Semester/),{target:{value:'Semester 5'}})
  fireEvent.change(fields.getByLabelText(/Subject Code/),{target:{value:'NEW101'}})
  fireEvent.change(fields.getByLabelText(/^Subject \*/),{target:{value:'New Lab Subject'}})
  fireEvent.change(fields.getByLabelText(/Laboratory Name/),{target:{value:'New Lab'}})
  fireEvent.change(fields.getByLabelText(/Lab Number/),{target:{value:'LAB-09'}})
  fireEvent.change(fields.getByLabelText(/Lab Room/),{target:{value:'Block Z Â· 9'}})
  fireEvent.change(fields.getByLabelText(/Faculty Name/),{target:{value:'New Faculty'}})
  fireEvent.change(fields.getByLabelText(/Lab Instructor/),{target:{value:'New Instructor'}})
  fireEvent.change(fields.getByLabelText(/^Batch/),{target:{value:'Batch Z'}})
  fireEvent.change(fields.getByLabelText(/^Section/),{target:{value:'Section Z'}})
  fireEvent.change(fields.getByLabelText(/Number of Students/),{target:{value:'31'}})
  fireEvent.change(fields.getByLabelText(/Lab Capacity/),{target:{value:'30'}})
  fireEvent.change(fields.getByLabelText(/Start Time/),{target:{value:'12:00'}})
  fireEvent.change(fields.getByLabelText(/End Time/),{target:{value:'11:00'}})
  fireEvent.submit(fields.getByRole('button',{name:'Save Lab Timetable'}).closest('form'))
  expect(within(dialog).getByRole('alert').textContent).toMatch(/later than start/i)
  fireEvent.change(fields.getByLabelText(/End Time/),{target:{value:'14:00'}})
  fireEvent.submit(fields.getByRole('button',{name:'Save Lab Timetable'}).closest('form'))
  expect(within(dialog).getByRole('alert').textContent).toMatch(/cannot exceed lab capacity/i)
  fireEvent.change(fields.getByLabelText(/Lab Capacity/),{target:{value:'40'}})
  fireEvent.submit(fields.getByRole('button',{name:'Save Lab Timetable'}).closest('form'))
  expect(screen.getByRole('status').textContent).toMatch(/added to this demo/i)
  fireEvent.change(screen.getByPlaceholderText(/Subject, laboratory, faculty or batch/i),{target:{value:'Networks'}})
  fireEvent.click(screen.getByRole('button',{name:'Apply Filters'}))
  expect(screen.getByText(/1 sessions in the current view/i)).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Reset'}))
  expect(screen.getByText(/5 sessions in the current view/i)).toBeTruthy()
})

test('bulk CSV preview validates rows and adds them to local state', async () => {
  render(<LabTimetableManagement />)
  const headers = ['academicYear','program','department','branch','semester','subjectCode','subjectName','labName','labNumber','roomNumber','facultyName','instructorName','batch','section','studentCount','capacity','dayOfWeek','sessionNumber','startTime','endTime','sessionType','requirements','remarks','status']
  const values = ['2026-27','B.Tech','Mechanical','MECH','Semester 1','ME101','New Workshop','Workshop Lab','LAB-10','Block Z-10','Faculty X','Instructor X','Batch X','Section X','20','25','Thursday','1','09:00','11:00','Regular','Tools','', 'Active']
  const file = new File([[headers.join(',')+'\n'+values.join(',')]],'lab-sessions.csv',{type:'text/csv'})
  Object.defineProperty(file,'text',{value:async()=>headers.join(',')+'\n'+values.join(',')})
  fireEvent.change(screen.getByLabelText('Bulk Add'),{target:{files:[file]}})
  expect(await screen.findByText('1 sessions ready for local validation')).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Add All'}))
  expect(screen.getByRole('status').textContent).toMatch(/1 sessions added to this demo/i)
  expect(screen.getByText(/5 sessions in the current view/i)).toBeTruthy()
})
