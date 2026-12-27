import { useCallback, useRef } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import LibraryWorkspace from '../../pages/campus/LibraryWorkspace.jsx'
import EmployeeInventoryPortal from '../../components/inventory/EmployeeInventoryPortal.jsx'
import LibrarianPortalLayout from './LibrarianPortalLayout.jsx'
import LibrarianWorkspace from './LibrarianWorkspace.jsx'
import LibrarianDailyAttendance from './LibrarianDailyAttendance.jsx'
import { useLibrarianRefreshRegistration } from './LibrarianRefreshContext.jsx'

const serviceScreens = new Set(['dashboard', 'all-books', 'add-book', 'issue-books', 'return-books', 'renew-books', 'issued-books', 'members', 'member-history', 'pending-fines', 'paid-fines', 'fine-collection', 'reports', 'overdue-report', 'member-activity', 'most-borrowed'])
const additionalScreens = new Set(['book-categories', 'authors-publishers', 'book-copies', 'reservations', 'inventory', 'damaged-books', 'lost-books', 'stock-verification', 'fine-rules', 'notifications', 'settings', 'profile', 'daily-attendance', 'payslips', 'my-assets', 'supply-requests', 'faculty-accounts', 'student-accounts'])
const labels = {
  dashboard: 'Dashboard', 'all-books': 'All Books', 'add-book': 'Add New Book', 'issue-books': 'Issue & Return',
  'return-books': 'Issued Books', 'renew-books': 'Issued Books', 'issued-books': 'Issued Books', members: 'All Members',
  'student-accounts': 'Student Library Accounts', 'faculty-accounts': 'Faculty Library Accounts', 'member-history': 'Member History',
  'pending-fines': 'Pending Fines', 'paid-fines': 'Paid Fines', 'fine-collection': 'Fine Collection', 'fine-rules': 'Fine Rules',
  inventory: 'Book Inventory', 'book-copies': 'Book Copies / Stock', 'book-categories': 'Book Categories',
  'authors-publishers': 'Authors & Publishers', reservations: 'Reservation Requests', 'damaged-books': 'Damaged Books',
  'damaged-books': 'Damaged Books', 'lost-books': 'Lost Books', 'stock-verification': 'Stock Verification',
  'my-assets': 'My Assets & Supplies', 'supply-requests': 'My Assets & Supplies',
  reports: 'Reports & Analytics', 'overdue-report': 'Overdue Books Report',
  'member-activity': 'Member Activity', 'most-borrowed': 'Most Borrowed Books', 'daily-attendance': 'Attendance & Leave',
  payslips: 'My Payslips', notifications: 'Notifications', settings: 'Library Settings', profile: 'My Profile',
}

function LibrarianEmployeeInventory({ defaultTab }) {
  const refreshRef = useRef(null)
  const registerRefresh = useCallback(fn => {
    refreshRef.current = fn
    return () => { if (refreshRef.current === fn) refreshRef.current = null }
  }, [])
  const handleRefresh = useCallback(() => refreshRef.current?.(), [])
  useLibrarianRefreshRegistration(handleRefresh)
  return <EmployeeInventoryPortal
    defaultTab={defaultTab}
    title="My Assets & Supplies"
    subtitle="Track Central Store equipment assigned to you, issued consumables (papers, pens, labels), repairs, and supply requests to Admin."
    defaultDepartment="Library"
    requestPrefix="LIB-PR"
    suppliesNote="Request non-book consumables (barcode stickers, labels, receipt rolls, glue, stationery) from the Central Store. Library books stay separate under Book Inventory."
    showRefreshButton={false}
    onRegisterRefresh={registerRefresh}
  />
}

export default function LibrarianPortal({ basePath = '/faculty-portal' }) {
  const { screen = 'dashboard' } = useParams()
  if (!serviceScreens.has(screen) && !additionalScreens.has(screen)) return <Navigate to={`${basePath}/dashboard`} replace />
  const title = labels[screen]
  return <LibrarianPortalLayout title={title} basePath={basePath}>
    {serviceScreens.has(screen)
      ? <LibraryWorkspace key={screen} portalScreen={screen} basePath={basePath} />
      : screen === 'daily-attendance'
        ? <LibrarianDailyAttendance key="daily-attendance" defaultTab="attendance" />
        : screen === 'payslips'
          ? <LibrarianDailyAttendance key="payslips" defaultTab="payslips" />
          : screen === 'my-assets'
            ? <LibrarianEmployeeInventory key="my-assets" defaultTab="assets" />
            : screen === 'supply-requests'
              ? <LibrarianEmployeeInventory key="supply-requests" defaultTab="supplies" />
              : <LibrarianWorkspace key={screen} screen={screen} />}
  </LibrarianPortalLayout>
}
