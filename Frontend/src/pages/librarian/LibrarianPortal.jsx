import { Navigate, useParams } from 'react-router-dom'
import LibraryWorkspace from '../../pages/campus/LibraryWorkspace.jsx'
import LibrarianPortalLayout from './LibrarianPortalLayout.jsx'
import LibrarianWorkspace from './LibrarianWorkspace.jsx'
import LibrarianDailyAttendance from './LibrarianDailyAttendance.jsx'
import LibrarianPayroll from './LibrarianPayroll.jsx'

const serviceScreens = new Set(['dashboard', 'all-books', 'add-book', 'issue-books', 'return-books', 'renew-books', 'issued-books', 'members', 'member-history', 'pending-fines', 'paid-fines', 'fine-collection', 'reports', 'overdue-report', 'member-activity', 'most-borrowed'])
const additionalScreens = new Set(['book-categories', 'authors-publishers', 'book-copies', 'reservations', 'inventory', 'damaged-books', 'lost-books', 'stock-verification', 'fine-rules', 'notifications', 'settings', 'profile', 'daily-attendance', 'faculty-accounts', 'student-accounts', 'my-payroll'])
const labels = { dashboard: 'Dashboard', 'all-books': 'All Books', 'add-book': 'Add New Book', 'issue-books': 'Issue & Return', 'return-books': 'Issued Books', 'renew-books': 'Issued Books', 'issued-books': 'Issued Books', members: 'All Members', 'student-accounts': 'Student Library Accounts', 'faculty-accounts': 'Faculty Library Accounts', 'member-history': 'Member History', 'pending-fines': 'Pending Fines', 'paid-fines': 'Paid Fines', 'fine-collection': 'Fine Collection', 'fine-rules': 'Fine Rules', inventory: 'Inventory', 'book-copies': 'Book Copies / Stock', 'book-categories': 'Book Categories', 'authors-publishers': 'Authors & Publishers', reservations: 'Reservation Requests', 'damaged-books': 'Damaged Books', 'lost-books': 'Lost Books', 'stock-verification': 'Stock Verification', reports: 'Reports & Analytics', 'overdue-report': 'Overdue Books Report', 'member-activity': 'Member Activity', 'most-borrowed': 'Most Borrowed Books', 'daily-attendance': 'Daily Attendance', 'my-payroll': 'My Salary & Payslips', notifications: 'Notifications', settings: 'Library Settings', profile: 'My Profile' }

export default function LibrarianPortal({ basePath = '/faculty-portal' }) {
  const { screen = 'dashboard' } = useParams()
  if (!serviceScreens.has(screen) && !additionalScreens.has(screen)) return <Navigate to={`${basePath}/dashboard`} replace />
  const title = labels[screen]
  return <LibrarianPortalLayout title={title} basePath={basePath}>
    {serviceScreens.has(screen) ? <LibraryWorkspace key={screen} portalScreen={screen} basePath={basePath} /> : screen === 'daily-attendance' ? <LibrarianDailyAttendance key={screen} /> : screen === 'my-payroll' ? <LibrarianPayroll key={screen} /> : <LibrarianWorkspace key={screen} screen={screen} />}
  </LibrarianPortalLayout>
}
