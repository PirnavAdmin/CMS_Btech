// Static, localStorage-backed demo store for the Hostel Management Head portal.
// Frontend-only for UI/workflow verification before backend integration.

export const HOSTEL_STORAGE_KEY = 'cms-hostel-head-demo-v1'

export const todayIso = () => new Date().toISOString().slice(0, 10)
export const nowTimeLabel = () => new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit', minute: '2-digit', hour12: true,
}).format(new Date())

export const formatINR = value => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(Number(value || 0))

export const formatDate = value => {
  if (!value) return '—'
  const iso = String(value).slice(0, 10)
  const parsed = new Date(`${iso}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? String(value)
    : parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const makeId = (prefix, rows = []) => {
  const nums = rows.map(r => Number(String(r.id || '').match(/(\d+)$/)?.[1] || 0))
  const next = (nums.length ? Math.max(...nums) : 0) + 1
  return `${prefix}-${String(next).padStart(3, '0')}`
}

export function exportCsv(filename, columns, rows) {
  const esc = v => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = columns.map(c => esc(c.label)).join(',')
  const body = rows.map(row => columns.map(c => esc(typeof c.value === 'function' ? c.value(row) : row[c.key])).join(',')).join('\n')
  const blob = new Blob([`${head}\n${body}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function createHostelSeed() {
  const today = todayIso()
  const addDays = offset => {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    return d.toISOString().slice(0, 10)
  }

  const blocks = [
    {
      id: 'BLK-A', code: 'VBA', name: 'Vivekananda Block A', type: 'Boys Hostel',
      floors: 4, warden: 'Dr. Ramesh Babu', wardenPhone: '+91 98480 11220',
      email: 'warden.blocka@college.edu.in', totalRooms: 48, monthlyRent: 4800, messFee: 3800,
      facilities: ['Wi-Fi', 'RO Water', 'Power Backup', 'Gym', 'CCTV', 'Reading Hall'],
      status: 'Active', established: '2018', notes: 'Senior B.Tech boys block (3rd & 4th year).'
    },
    {
      id: 'BLK-B', code: 'ABB', name: 'Aryabhatta Block B', type: 'Boys Hostel',
      floors: 4, warden: 'Mr. Srinivas Rao', wardenPhone: '+91 98480 33445',
      email: 'warden.blockb@college.edu.in', totalRooms: 44, monthlyRent: 4500, messFee: 3800,
      facilities: ['Wi-Fi', 'RO Water', 'Power Backup', 'Indoor Games', 'CCTV'],
      status: 'Active', established: '2020', notes: '1st & 2nd year B.Tech boys hostel with anti-ragging desk.'
    },
    {
      id: 'BLK-C', code: 'GGC', name: 'Gargi Girls Block C', type: 'Girls Hostel',
      floors: 4, warden: 'Mrs. Lakshmi Narayana', wardenPhone: '+91 98480 55661',
      email: 'warden.blockc@college.edu.in', totalRooms: 40, monthlyRent: 5200, messFee: 3800,
      facilities: ['Wi-Fi', 'RO Water', 'Power Backup', 'Biometric Entry', 'CCTV', 'Medical Room'],
      status: 'Active', established: '2019', notes: 'Main girls hostel with 24×7 female security.'
    },
    {
      id: 'BLK-D', code: 'KCD', name: 'Kalpana Girls Block D', type: 'Girls Hostel',
      floors: 3, warden: 'Ms. Padmavathi Devi', wardenPhone: '+91 98480 77882',
      email: 'warden.blockd@college.edu.in', totalRooms: 30, monthlyRent: 6200, messFee: 4000,
      facilities: ['AC Rooms', 'Wi-Fi', 'RO Water', 'Laundry', 'Biometric Entry', 'Study Lounge'],
      status: 'Active', established: '2023', notes: 'AC wing for final-year & postgraduate students.'
    },
  ]

  const rooms = [
    { id: 'RM-A101', blockId: 'BLK-A', number: 'A-101', floor: 1, roomType: 'Double', acType: 'Non-AC', fee: 4800, status: 'Active', beds: [{ id: 'A-101-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-001' }, { id: 'A-101-B2', label: 'Bed 2', status: 'Occupied', studentId: 'RES-002' }] },
    { id: 'RM-A102', blockId: 'BLK-A', number: 'A-102', floor: 1, roomType: 'Double', acType: 'AC', fee: 6500, status: 'Active', beds: [{ id: 'A-102-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-003' }, { id: 'A-102-B2', label: 'Bed 2', status: 'Available', studentId: null }] },
    { id: 'RM-A201', blockId: 'BLK-A', number: 'A-201', floor: 2, roomType: 'Triple', acType: 'Non-AC', fee: 4200, status: 'Active', beds: [{ id: 'A-201-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-004' }, { id: 'A-201-B2', label: 'Bed 2', status: 'Occupied', studentId: 'RES-005' }, { id: 'A-201-B3', label: 'Bed 3', status: 'Available', studentId: null }] },
    { id: 'RM-A204', blockId: 'BLK-A', number: 'A-204', floor: 2, roomType: 'Single', acType: 'AC', fee: 8500, status: 'Maintenance', beds: [{ id: 'A-204-B1', label: 'Bed 1', status: 'Maintenance', studentId: null }] },
    { id: 'RM-B101', blockId: 'BLK-B', number: 'B-101', floor: 1, roomType: 'Triple', acType: 'Non-AC', fee: 4000, status: 'Active', beds: [{ id: 'B-101-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-006' }, { id: 'B-101-B2', label: 'Bed 2', status: 'Occupied', studentId: 'RES-007' }, { id: 'B-101-B3', label: 'Bed 3', status: 'Occupied', studentId: 'RES-008' }] },
    { id: 'RM-B102', blockId: 'BLK-B', number: 'B-102', floor: 1, roomType: 'Quad', acType: 'Non-AC', fee: 3600, status: 'Active', beds: [{ id: 'B-102-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-009' }, { id: 'B-102-B2', label: 'Bed 2', status: 'Available', studentId: null }, { id: 'B-102-B3', label: 'Bed 3', status: 'Available', studentId: null }, { id: 'B-102-B4', label: 'Bed 4', status: 'Available', studentId: null }] },
    { id: 'RM-B205', blockId: 'BLK-B', number: 'B-205', floor: 2, roomType: 'Double', acType: 'Non-AC', fee: 4500, status: 'Active', beds: [{ id: 'B-205-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-010' }, { id: 'B-205-B2', label: 'Bed 2', status: 'Available', studentId: null }] },
    { id: 'RM-C101', blockId: 'BLK-C', number: 'C-101', floor: 1, roomType: 'Double', acType: 'Non-AC', fee: 5200, status: 'Active', beds: [{ id: 'C-101-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-011' }, { id: 'C-101-B2', label: 'Bed 2', status: 'Occupied', studentId: 'RES-012' }] },
    { id: 'RM-C104', blockId: 'BLK-C', number: 'C-104', floor: 1, roomType: 'Triple', acType: 'Non-AC', fee: 4600, status: 'Active', beds: [{ id: 'C-104-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-013' }, { id: 'C-104-B2', label: 'Bed 2', status: 'Occupied', studentId: 'RES-014' }, { id: 'C-104-B3', label: 'Bed 3', status: 'Available', studentId: null }] },
    { id: 'RM-C202', blockId: 'BLK-C', number: 'C-202', floor: 2, roomType: 'Double', acType: 'AC', fee: 6800, status: 'Active', beds: [{ id: 'C-202-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-015' }, { id: 'C-202-B2', label: 'Bed 2', status: 'Maintenance', studentId: null }] },
    { id: 'RM-D101', blockId: 'BLK-D', number: 'D-101', floor: 1, roomType: 'Double', acType: 'AC', fee: 6200, status: 'Active', beds: [{ id: 'D-101-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-016' }, { id: 'D-101-B2', label: 'Bed 2', status: 'Occupied', studentId: 'RES-017' }] },
    { id: 'RM-D201', blockId: 'BLK-D', number: 'D-201', floor: 2, roomType: 'Single', acType: 'AC', fee: 8800, status: 'Active', beds: [{ id: 'D-201-B1', label: 'Bed 1', status: 'Occupied', studentId: 'RES-018' }] },
    { id: 'RM-D202', blockId: 'BLK-D', number: 'D-202', floor: 2, roomType: 'Double', acType: 'AC', fee: 6200, status: 'Active', beds: [{ id: 'D-202-B1', label: 'Bed 1', status: 'Available', studentId: null }, { id: 'D-202-B2', label: 'Bed 2', status: 'Available', studentId: null }] },
  ]

  const residents = [
    { id: 'RES-001', rollNo: '22REC0501', name: 'Arjun Reddy', gender: 'Male', branch: 'CSE', year: '4th Year', phone: '+91 90001 23401', email: 'arjun.r@student.edu.in', guardian: 'M. Prakash Reddy', guardianPhone: '+91 94400 11201', blockId: 'BLK-A', roomId: 'RM-A101', roomNo: 'A-101', bedLabel: 'Bed 1', messPlan: 'Veg + Egg', feeStatus: 'Paid', checkIn: '2023-08-05', status: 'Active' },
    { id: 'RES-002', rollNo: '22REC0514', name: 'Karthik Varma', gender: 'Male', branch: 'CSE', year: '4th Year', phone: '+91 90001 23402', email: 'karthik.v@student.edu.in', guardian: 'S. Venkata Varma', guardianPhone: '+91 94400 11202', blockId: 'BLK-A', roomId: 'RM-A101', roomNo: 'A-101', bedLabel: 'Bed 2', messPlan: 'Non-Veg', feeStatus: 'Paid', checkIn: '2023-08-05', status: 'Active' },
    { id: 'RES-003', rollNo: '22REC0418', name: 'Sai Teja Goud', gender: 'Male', branch: 'ECE', year: '4th Year', phone: '+91 90001 23403', email: 'saiteja.g@student.edu.in', guardian: 'G. Narasimha', guardianPhone: '+91 94400 11203', blockId: 'BLK-A', roomId: 'RM-A102', roomNo: 'A-102', bedLabel: 'Bed 1', messPlan: 'Veg', feeStatus: 'Partial', checkIn: '2023-08-12', status: 'On Outpass' },
    { id: 'RES-004', rollNo: '23REC0522', name: 'Rohit Sharma K', gender: 'Male', branch: 'AI&DS', year: '3rd Year', phone: '+91 90001 23404', email: 'rohit.k@student.edu.in', guardian: 'K. Mahesh', guardianPhone: '+91 94400 11204', blockId: 'BLK-A', roomId: 'RM-A201', roomNo: 'A-201', bedLabel: 'Bed 1', messPlan: 'Non-Veg', feeStatus: 'Paid', checkIn: '2024-07-20', status: 'Active' },
    { id: 'RES-005', rollNo: '23REC0310', name: 'Nikhil Kumar P', gender: 'Male', branch: 'ME', year: '3rd Year', phone: '+91 90001 23405', email: 'nikhil.p@student.edu.in', guardian: 'P. Sudhakar', guardianPhone: '+91 94400 11205', blockId: 'BLK-A', roomId: 'RM-A201', roomNo: 'A-201', bedLabel: 'Bed 2', messPlan: 'Veg', feeStatus: 'Overdue', checkIn: '2024-07-22', status: 'Active' },
    { id: 'RES-006', rollNo: '24REC0508', name: 'Pranav Krishna', gender: 'Male', branch: 'CSE', year: '2nd Year', phone: '+91 90001 23406', email: 'pranav.k@student.edu.in', guardian: 'V. Gopala Krishna', guardianPhone: '+91 94400 11206', blockId: 'BLK-B', roomId: 'RM-B101', roomNo: 'B-101', bedLabel: 'Bed 1', messPlan: 'Veg', feeStatus: 'Paid', checkIn: '2025-08-01', status: 'Active' },
    { id: 'RES-007', rollNo: '24REC0409', name: 'Vamsi Mohan', gender: 'Male', branch: 'ECE', year: '2nd Year', phone: '+91 90001 23407', email: 'vamsi.m@student.edu.in', guardian: 'T. Murali Mohan', guardianPhone: '+91 94400 11207', blockId: 'BLK-B', roomId: 'RM-B101', roomNo: 'B-101', bedLabel: 'Bed 2', messPlan: 'Non-Veg', feeStatus: 'Paid', checkIn: '2025-08-01', status: 'Active' },
    { id: 'RES-008', rollNo: '24REC0205', name: 'Harsha Vardhan', gender: 'Male', branch: 'EEE', year: '2nd Year', phone: '+91 90001 23408', email: 'harsha.v@student.edu.in', guardian: 'D. Venkatesh', guardianPhone: '+91 94400 11208', blockId: 'BLK-B', roomId: 'RM-B101', roomNo: 'B-101', bedLabel: 'Bed 3', messPlan: 'Veg + Egg', feeStatus: 'Partial', checkIn: '2025-08-03', status: 'Active' },
    { id: 'RES-009', rollNo: '25REC0103', name: 'Tarun Nair', gender: 'Male', branch: 'Civil', year: '1st Year', phone: '+91 90001 23409', email: 'tarun.n@student.edu.in', guardian: 'R. Sunil Nair', guardianPhone: '+91 94400 11209', blockId: 'BLK-B', roomId: 'RM-B102', roomNo: 'B-102', bedLabel: 'Bed 1', messPlan: 'Non-Veg', feeStatus: 'Paid', checkIn: '2026-08-18', status: 'Active' },
    { id: 'RES-010', rollNo: '25REC0544', name: 'Aditya Kulkarni', gender: 'Male', branch: 'CSE', year: '1st Year', phone: '+91 90001 23410', email: 'aditya.k@student.edu.in', guardian: 'A. S. Kulkarni', guardianPhone: '+91 94400 11210', blockId: 'BLK-B', roomId: 'RM-B205', roomNo: 'B-205', bedLabel: 'Bed 1', messPlan: 'Veg', feeStatus: 'Paid', checkIn: '2026-08-19', status: 'Active' },
    { id: 'RES-011', rollNo: '23REC0531', name: 'Ananya Rao', gender: 'Female', branch: 'CSE', year: '3rd Year', phone: '+91 90001 23411', email: 'ananya.r@student.edu.in', guardian: 'K. Raghavendra Rao', guardianPhone: '+91 94400 11211', blockId: 'BLK-C', roomId: 'RM-C101', roomNo: 'C-101', bedLabel: 'Bed 1', messPlan: 'Veg', feeStatus: 'Paid', checkIn: '2024-07-21', status: 'Active' },
    { id: 'RES-012', rollNo: '23REC0539', name: 'Divya Sri M', gender: 'Female', branch: 'AI&DS', year: '3rd Year', phone: '+91 90001 23412', email: 'divya.m@student.edu.in', guardian: 'M. Srinivasulu', guardianPhone: '+91 94400 11212', blockId: 'BLK-C', roomId: 'RM-C101', roomNo: 'C-101', bedLabel: 'Bed 2', messPlan: 'Veg + Egg', feeStatus: 'Paid', checkIn: '2024-07-21', status: 'Active' },
    { id: 'RES-013', rollNo: '24REC0415', name: 'Sneha Reddy', gender: 'Female', branch: 'ECE', year: '2nd Year', phone: '+91 90001 23413', email: 'sneha.r@student.edu.in', guardian: 'B. Ravinder Reddy', guardianPhone: '+91 94400 11213', blockId: 'BLK-C', roomId: 'RM-C104', roomNo: 'C-104', bedLabel: 'Bed 1', messPlan: 'Non-Veg', feeStatus: 'Overdue', checkIn: '2025-08-02', status: 'Active' },
    { id: 'RES-014', rollNo: '24REC0211', name: 'Kavya Priya', gender: 'Female', branch: 'EEE', year: '2nd Year', phone: '+91 90001 23414', email: 'kavya.p@student.edu.in', guardian: 'N. Ashok Kumar', guardianPhone: '+91 94400 11214', blockId: 'BLK-C', roomId: 'RM-C104', roomNo: 'C-104', bedLabel: 'Bed 2', messPlan: 'Veg', feeStatus: 'Paid', checkIn: '2025-08-02', status: 'On Outpass' },
    { id: 'RES-015', rollNo: '23REC0402', name: 'Meghana Chowdary', gender: 'Female', branch: 'ECE', year: '3rd Year', phone: '+91 90001 23415', email: 'meghana.c@student.edu.in', guardian: 'C. Madhava Rao', guardianPhone: '+91 94400 11215', blockId: 'BLK-C', roomId: 'RM-C202', roomNo: 'C-202', bedLabel: 'Bed 1', messPlan: 'Veg', feeStatus: 'Paid', checkIn: '2024-07-23', status: 'Active' },
    { id: 'RES-016', rollNo: '22REC0519', name: 'Keerthi Bala', gender: 'Female', branch: 'CSE', year: '4th Year', phone: '+91 90001 23416', email: 'keerthi.b@student.edu.in', guardian: 'B. Rajasekhar', guardianPhone: '+91 94400 11216', blockId: 'BLK-D', roomId: 'RM-D101', roomNo: 'D-101', bedLabel: 'Bed 1', messPlan: 'Veg', feeStatus: 'Paid', checkIn: '2023-08-06', status: 'Active' },
    { id: 'RES-017', rollNo: '22REC0527', name: 'Harini Iyer', gender: 'Female', branch: 'AI&DS', year: '4th Year', phone: '+91 90001 23417', email: 'harini.i@student.edu.in', guardian: 'S. Subramanian', guardianPhone: '+91 94400 11217', blockId: 'BLK-D', roomId: 'RM-D101', roomNo: 'D-101', bedLabel: 'Bed 2', messPlan: 'Veg', feeStatus: 'Partial', checkIn: '2023-08-06', status: 'Active' },
    { id: 'RES-018', rollNo: '22REC0304', name: 'Poojitha V', gender: 'Female', branch: 'ME', year: '4th Year', phone: '+91 90001 23418', email: 'poojitha.v@student.edu.in', guardian: 'V. Nagarjuna', guardianPhone: '+91 94400 11218', blockId: 'BLK-D', roomId: 'RM-D201', roomNo: 'D-201', bedLabel: 'Bed 1', messPlan: 'Non-Veg', feeStatus: 'Paid', checkIn: '2023-08-08', status: 'Active' },
  ]

  const allocations = [
    { id: 'ALC-001', studentName: 'Rakesh Babu', rollNo: '25REC0551', gender: 'Male', branch: 'CSE', year: '1st Year', phone: '+91 91234 55001', guardian: 'R. Venkat Rao', guardianPhone: '+91 94411 22001', requestType: 'New Allocation', preferredBlockId: 'BLK-B', preferredType: 'Double · Non-AC', submittedOn: addDays(-2), reason: 'Outstation student from Guntur seeking hostel accommodation.', status: 'Pending', assignedRoom: '' },
    { id: 'ALC-002', studentName: 'Bhavana Sree', rollNo: '25REC0428', gender: 'Female', branch: 'ECE', year: '1st Year', phone: '+91 91234 55002', guardian: 'S. Murali', guardianPhone: '+91 94411 22002', requestType: 'New Allocation', preferredBlockId: 'BLK-D', preferredType: 'Double · AC', submittedOn: addDays(-1), reason: 'Prefers AC twin-sharing room close to study lounge.', status: 'Pending', assignedRoom: '' },
    { id: 'ALC-003', studentName: 'Nikhil Kumar P', rollNo: '23REC0310', gender: 'Male', branch: 'ME', year: '3rd Year', phone: '+91 90001 23405', guardian: 'P. Sudhakar', guardianPhone: '+91 94400 11205', requestType: 'Room Transfer', preferredBlockId: 'BLK-A', preferredType: 'Double · AC', submittedOn: addDays(-3), reason: 'Requesting shift to AC room A-102 for health reasons.', status: 'Pending', assignedRoom: '' },
    { id: 'ALC-004', studentName: 'Sravani Devi', rollNo: '24REC0511', gender: 'Female', branch: 'CSE', year: '2nd Year', phone: '+91 91234 55004', guardian: 'D. Prasad', guardianPhone: '+91 94411 22004', requestType: 'New Allocation', preferredBlockId: 'BLK-C', preferredType: 'Triple · Non-AC', submittedOn: addDays(-6), reason: 'Joining semester 3 from day-scholar commute.', status: 'Approved', assignedRoom: 'C-104 · Bed 2' },
    { id: 'ALC-005', studentName: 'Manoj Teja', rollNo: '23REC0215', gender: 'Male', branch: 'EEE', year: '3rd Year', phone: '+91 91234 55005', guardian: 'T. Ramesh', guardianPhone: '+91 94411 22005', requestType: 'Room Transfer', preferredBlockId: 'BLK-A', preferredType: 'Single · AC', submittedOn: addDays(-8), reason: 'Requested single room; currently under maintenance.', status: 'Rejected', assignedRoom: '', notes: 'A-204 under AC repair. Re-apply next month.' },
  ]

  const outpasses = [
    { id: 'OUT-001', studentId: 'RES-003', studentName: 'Sai Teja Goud', rollNo: '22REC0418', blockId: 'BLK-A', roomNo: 'A-102', type: 'Home Outpass', fromDate: addDays(-1), toDate: addDays(1), outTime: '04:30 PM', returnTime: '', destination: 'Warangal', reason: 'Sister engagement ceremony', parentVerified: true, status: 'Out' },
    { id: 'OUT-002', studentId: 'RES-014', studentName: 'Kavya Priya', rollNo: '24REC0211', blockId: 'BLK-C', roomNo: 'C-104', type: 'Day Out', fromDate: today, toDate: today, outTime: '10:15 AM', returnTime: '', destination: 'City Hospital / Market', reason: 'Dental appointment & books', parentVerified: true, status: 'Out' },
    { id: 'OUT-003', studentId: 'RES-001', studentName: 'Arjun Reddy', rollNo: '22REC0501', blockId: 'BLK-A', roomNo: 'A-101', type: 'Home Outpass', fromDate: addDays(1), toDate: addDays(3), outTime: '', returnTime: '', destination: 'Vijayawada', reason: 'Weekend visit home', parentVerified: true, status: 'Pending' },
    { id: 'OUT-004', studentId: 'RES-011', studentName: 'Ananya Rao', rollNo: '23REC0531', blockId: 'BLK-C', roomNo: 'C-101', type: 'Medical Leave', fromDate: today, toDate: addDays(2), outTime: '', returnTime: '', destination: 'Home, Hyderabad', reason: 'Fever recovery advised by doctor', parentVerified: false, status: 'Pending' },
    { id: 'OUT-005', studentId: 'RES-008', studentName: 'Harsha Vardhan', rollNo: '24REC0205', blockId: 'BLK-B', roomNo: 'B-101', type: 'Day Out', fromDate: addDays(-2), toDate: addDays(-2), outTime: '02:00 PM', returnTime: '', destination: 'Nellore Town', reason: 'Bank work', parentVerified: true, status: 'Overdue' },
    { id: 'OUT-006', studentId: 'RES-016', studentName: 'Keerthi Bala', rollNo: '22REC0519', blockId: 'BLK-D', roomNo: 'D-101', type: 'Day Out', fromDate: addDays(-1), toDate: addDays(-1), outTime: '09:30 AM', returnTime: '05:45 PM', destination: 'Tech Park Seminar', reason: 'Final-year hackathon', parentVerified: true, status: 'Returned' },
    { id: 'OUT-007', studentId: 'RES-004', studentName: 'Rohit Sharma K', rollNo: '23REC0522', blockId: 'BLK-A', roomNo: 'A-201', type: 'Emergency', fromDate: addDays(-3), toDate: addDays(-1), outTime: '07:00 AM', returnTime: '08:10 PM', destination: 'Kurnool', reason: 'Family emergency', parentVerified: true, status: 'Returned' },
    { id: 'OUT-008', studentId: 'RES-009', studentName: 'Tarun Nair', rollNo: '25REC0103', blockId: 'BLK-B', roomNo: 'B-102', type: 'Day Out', fromDate: addDays(-1), toDate: addDays(-1), outTime: '', returnTime: '', destination: 'City Mall', reason: 'Movie outing (past curfew)', parentVerified: false, status: 'Rejected' },
  ]

  const visitors = [
    { id: 'VIS-001', visitorName: 'K. Raghavendra Rao', relation: 'Father', phone: '+91 94400 11211', studentName: 'Ananya Rao', rollNo: '23REC0531', blockId: 'BLK-C', roomNo: 'C-101', idProof: 'Aadhaar (XXXX-4821)', purpose: 'Dropping medicines & clothes', date: today, checkIn: '10:30 AM', checkOut: '', status: 'Inside' },
    { id: 'VIS-002', visitorName: 'V. Gopala Krishna', relation: 'Father', phone: '+91 94400 11206', studentName: 'Pranav Krishna', rollNo: '24REC0508', blockId: 'BLK-B', roomNo: 'B-101', idProof: 'PAN Card', purpose: 'Semester fee discussion', date: today, checkIn: '11:45 AM', checkOut: '', status: 'Inside' },
    { id: 'VIS-003', visitorName: 'M. Sunitha Reddy', relation: 'Mother', phone: '+91 94400 11201', studentName: 'Arjun Reddy', rollNo: '22REC0501', blockId: 'BLK-A', roomNo: 'A-101', idProof: 'Aadhaar (XXXX-1190)', purpose: 'Family visit', date: addDays(-1), checkIn: '03:10 PM', checkOut: '05:25 PM', status: 'Checked Out' },
    { id: 'VIS-004', visitorName: 'S. Subramanian', relation: 'Father', phone: '+91 94400 11217', studentName: 'Harini Iyer', rollNo: '22REC0527', blockId: 'BLK-D', roomNo: 'D-101', idProof: 'Driving License', purpose: 'Laptop charger hand-over', date: addDays(-1), checkIn: '01:20 PM', checkOut: '02:05 PM', status: 'Checked Out' },
    { id: 'VIS-005', visitorName: 'C. Madhava Rao', relation: 'Guardian', phone: '+91 94400 11215', studentName: 'Meghana Chowdary', rollNo: '23REC0402', blockId: 'BLK-C', roomNo: 'C-202', idProof: 'Voter ID', purpose: 'Monthly check-in', date: addDays(-2), checkIn: '04:00 PM', checkOut: '06:00 PM', status: 'Checked Out' },
  ]

  const complaints = [
    { id: 'CMP-001', studentName: 'Nikhil Kumar P', blockId: 'BLK-A', roomNo: 'A-201', category: 'Electrical', priority: 'Urgent', title: 'Ceiling fan sparking on speed 3', description: 'Sparks observed near regulator switch during evening study hours.', raisedOn: addDays(-1), assignedTo: 'K. Mahesh (Electrician)', status: 'In Progress', resolution: '' },
    { id: 'CMP-002', studentName: 'Meghana Chowdary', blockId: 'BLK-C', roomNo: 'C-202', category: 'Plumbing', priority: 'High', title: 'Washroom tap leaking continuously', description: 'Hot water tap dripping heavily since yesterday night.', raisedOn: today, assignedTo: '', status: 'Open', resolution: '' },
    { id: 'CMP-003', studentName: 'Pranav Krishna', blockId: 'BLK-B', roomNo: 'B-101', category: 'Wi-Fi', priority: 'Normal', title: 'Slow Wi-Fi on 1st floor east wing', description: 'Frequent disconnects during online coding assignments.', raisedOn: addDays(-2), assignedTo: 'IT Helpdesk', status: 'Assigned', resolution: '' },
    { id: 'CMP-004', studentName: 'Keerthi Bala', blockId: 'BLK-D', roomNo: 'D-101', category: 'Electrical', priority: 'High', title: 'AC cooling not working properly', description: 'Unit blows normal air even at 18°C setting.', raisedOn: today, assignedTo: '', status: 'Open', resolution: '' },
    { id: 'CMP-005', studentName: 'Tarun Nair', blockId: 'BLK-B', roomNo: 'B-102', category: 'Carpentry', priority: 'Low', title: 'Study table drawer latch broken', description: 'Unable to lock drawer properly.', raisedOn: addDays(-4), assignedTo: 'S. Raju (Carpenter)', status: 'Resolved', resolution: 'Replaced drawer latch and tested lock.' },
    { id: 'CMP-006', studentName: 'Ananya Rao', blockId: 'BLK-C', roomNo: 'C-101', category: 'Housekeeping', priority: 'Normal', title: 'Corridor dustbin overflow on weekend', description: 'Needs extra evening pickup on Sunday.', raisedOn: addDays(-5), assignedTo: 'Housekeeping Team C', status: 'Resolved', resolution: 'Added Sunday 6 PM clearing shift.' },
    { id: 'CMP-007', studentName: 'Arjun Reddy', blockId: 'BLK-A', roomNo: 'A-101', category: 'Security', priority: 'Normal', title: 'Rear gate solar light flickering', description: 'Light turns off intermittently after 9 PM.', raisedOn: addDays(-1), assignedTo: 'Campus Maintenance', status: 'Assigned', resolution: '' },
  ]

  const fees = residents.slice(0, 12).map((r, i) => {
    const rent = rooms.find(rm => rm.id === r.roomId)?.fee || 4800
    const semesterRent = rent * 5
    const messTotal = 19000
    const total = semesterRent + messTotal
    const paid = r.feeStatus === 'Paid' ? total : r.feeStatus === 'Partial' ? Math.round(total * 0.6) : Math.round(total * 0.25)
    return {
      id: `FEE-${String(i + 1).padStart(3, '0')}`,
      studentId: r.id, studentName: r.name, rollNo: r.rollNo,
      blockId: r.blockId, roomNo: r.roomNo, semester: 'Sem 2026-27 (Odd)',
      hostelRent: semesterRent, messFee: messTotal, total, paid,
      balance: total - paid, dueDate: addDays(r.feeStatus === 'Overdue' ? -10 : 18),
      status: r.feeStatus,
      receipts: paid > 0 ? [{ receiptNo: `HST-RCP-${2601 + i}`, date: addDays(-20 - i), amount: paid, mode: i % 2 === 0 ? 'UPI' : 'NEFT' }] : [],
    }
  })

  const messMenu = [
    { day: 'Monday', breakfast: 'Idli, Sambar, Coconut Chutney, Tea/Coffee', lunch: 'Steamed Rice, Dal Tadka, Aloo Gobi, Curd, Papad', snacks: 'Mirchi Bajji, Masala Tea', dinner: 'Chapati, Paneer Butter Masala, Jeera Rice, Rasam' },
    { day: 'Tuesday', breakfast: 'Masala Dosa, Ginger Chutney, Milk/Coffee', lunch: 'Rice, Sambar, Bhindi Fry, Curd, Pickle', snacks: 'Veg Puff, Coffee', dinner: 'Roti, Mix Veg Curry, Dal Fry, Curd Rice' },
    { day: 'Wednesday', breakfast: 'Puri, Potato Kurma, Tea/Coffee', lunch: 'Veg Pulao, Raita, Dal Makhani, Salad', snacks: 'Samosa, Mint Chutney, Tea', dinner: 'Rice, Chicken Curry / Kadai Paneer, Roti, Sweet' },
    { day: 'Thursday', breakfast: 'Upma, Vada, Chutney, Coffee', lunch: 'Rice, Mudda Pappu, Cabbage Fry, Sambar, Curd', snacks: 'Bonda, Ginger Tea', dinner: 'Chapati, Chole Masala, Steamed Rice, Buttermilk' },
    { day: 'Friday', breakfast: 'Pesarattu, Upma, Ginger Chutney, Tea', lunch: 'Rice, Gongura Dal, Egg Curry / Veg Kofta, Curd', snacks: 'Corn Chaat, Lemon Tea', dinner: 'Parotta, Veg Kurma, Dal Tadka, Curd Rice' },
    { day: 'Saturday', breakfast: 'Pongal, Medu Vada, Sambar, Coffee', lunch: 'Rice, Palak Dal, Potato Roast, Rasam, Curd', snacks: 'Banana Chips, Tea', dinner: 'Chapati, Rajma Masala, Pulao, Fruit Custard' },
    { day: 'Sunday', breakfast: 'Aloo Paratha, Curd, Pickle, Tea/Coffee', lunch: 'Hyderabadi Biryani (Veg / Chicken), Mirchi ka Salan, Raita', snacks: 'Cake Slice, Juice', dinner: 'Light Dosa, Tomato Chutney, Sambar, Warm Milk' },
  ]

  const messRebates = [
    { id: 'REB-001', studentName: 'Sai Teja Goud', rollNo: '22REC0418', blockId: 'BLK-A', days: 4, fromDate: addDays(-1), toDate: addDays(2), amount: 520, reason: 'Home visit outpass approved', status: 'Pending' },
    { id: 'REB-002', studentName: 'Rohit Sharma K', rollNo: '23REC0522', blockId: 'BLK-A', days: 3, fromDate: addDays(-8), toDate: addDays(-6), amount: 390, reason: 'Emergency leave', status: 'Approved' },
    { id: 'REB-003', studentName: 'Meghana Chowdary', rollNo: '23REC0402', blockId: 'BLK-C', days: 5, fromDate: addDays(-12), toDate: addDays(-8), amount: 650, reason: 'Medical absence', status: 'Approved' },
  ]

  const notices = [
    { id: 'NTC-001', title: 'Revised Night Curfew & Biometric Roll Call Timings', audience: 'All Hostels', category: 'Rule Update', date: addDays(-2), pinned: true, body: 'All B.Tech hostel residents must complete biometric roll call by 9:30 PM (Boys) and 8:30 PM (Girls). Late entry requires prior warden SMS approval.' },
    { id: 'NTC-002', title: 'Solar Water Heater Maintenance — Block A & B', audience: 'Boys Hostels', category: 'Maintenance', date: addDays(-1), pinned: true, body: 'Hot water supply in Block A & B will pause between 10:00 AM and 1:00 PM on Saturday for scheduled descaling.' },
    { id: 'NTC-003', title: 'Semester Hostel & Mess Fee Deadline Reminder', audience: 'All Hostels', category: 'Fees', date: addDays(-4), pinned: false, body: 'Students with pending odd-semester hostel/mess dues are requested to clear balances before the 20th to avoid late fees.' },
    { id: 'NTC-004', title: 'Republic Day Special Mess Menu & Cultural Evening', audience: 'All Hostels', category: 'Event', date: addDays(-6), pinned: false, body: 'Special lunch menu will be served on 26th January followed by cultural events at the Main Hostel Lawn at 5:30 PM.' },
  ]

  const defaultAttendance = {}
  for (const r of residents) {
    defaultAttendance[r.id] = r.status === 'On Outpass' ? 'Outpass' : 'Present'
  }
  const attendance = {
    [today]: defaultAttendance,
    [addDays(-1)]: Object.fromEntries(residents.map((r, i) => [r.id, i === 4 ? 'Absent' : i === 13 ? 'Outpass' : 'Present'])),
  }

  return { blocks, rooms, residents, allocations, outpasses, visitors, complaints, fees, messMenu, messRebates, notices, attendance }
}

export function loadHostelData() {
  try {
    const raw = localStorage.getItem(HOSTEL_STORAGE_KEY)
    if (!raw) return createHostelSeed()
    const parsed = JSON.parse(raw)
    const seed = createHostelSeed()
    return Object.fromEntries(Object.keys(seed).map(k => [k, parsed?.[k] ?? seed[k]]))
  } catch {
    return createHostelSeed()
  }
}

export function saveHostelData(data) {
  try {
    localStorage.setItem(HOSTEL_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Ignore storage quota errors in preview mode.
  }
}
