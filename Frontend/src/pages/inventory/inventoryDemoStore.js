const STORAGE_PREFIX = 'cms-inventory-demo-v2'

const demoSeed = () => ({
  items: [
    { id: 'ITM-001', name: 'A4 copier paper', category: 'Stationery', subcategory: 'Paper', unit: 'ream', stock: 84, minimum: 30, reorder: 50, price: 285, supplier: 'Sri Lakshmi Enterprises', active: true },
    { id: 'ITM-002', name: 'Cat 6 UTP cable', category: 'Electrical & IT', subcategory: 'Networking', unit: 'metre', stock: 42, minimum: 60, reorder: 100, price: 38, supplier: 'Pioneer Systems', active: true },
    { id: 'ITM-003', name: 'Sodium chloride, AR grade', category: 'Laboratory', subcategory: 'Chemicals', unit: 'bottle', stock: 12, minimum: 8, reorder: 12, price: 410, supplier: 'Labline Scientific', active: true },
    { id: 'ITM-004', name: 'USB keyboard', category: 'Computer accessories', subcategory: 'Peripherals', unit: 'piece', stock: 0, minimum: 5, reorder: 10, price: 540, supplier: 'Pioneer Systems', active: true },
    { id: 'ITM-005', name: 'LED tube light 20W', category: 'Electrical & IT', subcategory: 'Lighting', unit: 'piece', stock: 18, minimum: 10, reorder: 20, price: 220, supplier: 'Sai Electricals', active: true },
    { id: 'ITM-006', name: 'Whiteboard marker, blue', category: 'Stationery', subcategory: 'Writing supplies', unit: 'box', stock: 26, minimum: 12, reorder: 20, price: 360, supplier: 'Sri Lakshmi Enterprises', active: true },
  ],
  assets: [
    { id: 'AST-2024-0142', name: 'Dell OptiPlex 7010', category: 'Computer', serial: 'DOP7-CSE-1842', purchased: '2024-06-12', cost: 68400, warranty: '2027-06-11', condition: 'Good', location: 'CSE Block · Lab 2', department: 'CSE', status: 'Assigned' },
    { id: 'AST-2024-0091', name: 'Epson EB-X06 projector', category: 'AV equipment', serial: 'EPX06-88201', purchased: '2024-02-18', cost: 42800, warranty: '2027-02-17', condition: 'Good', location: 'ECE Block · Room 204', department: 'ECE', status: 'Assigned' },
    { id: 'AST-2023-0317', name: 'Digital storage oscilloscope', category: 'Lab instrument', serial: 'TBS1102B-7710', purchased: '2023-08-03', cost: 92750, warranty: '2026-08-02', condition: 'Needs service', location: 'ECE · Circuits Lab', department: 'ECE', status: 'Maintenance' },
    { id: 'AST-2025-0034', name: 'Ergonomic faculty chair', category: 'Furniture', serial: 'CH-MECH-034', purchased: '2025-01-20', cost: 8900, warranty: '2026-01-19', condition: 'Good', location: 'Mechanical Block · HOD Office', department: 'Mechanical', status: 'Assigned' },
    { id: 'AST-2024-0220', name: 'HP LaserJet Pro M404dn', category: 'Printer', serial: 'HP-M404-20220', purchased: '2024-11-08', cost: 31900, warranty: '2026-11-07', condition: 'Good', location: 'Admin Block · Store', department: 'Administration', status: 'In store' },
  ],
  vendors: [
    { id: 'VEN-001', name: 'Sri Lakshmi Enterprises', contact: 'Ravi Kumar', phone: '98765 43210', email: 'orders@slelabs.in', gstin: '37AABCS4567L1Z2', city: 'Vijayawada', outstanding: 18450 },
    { id: 'VEN-002', name: 'Pioneer Systems', contact: 'Anusha Reddy', phone: '98480 22110', email: 'sales@pioneersys.in', gstin: '37AACCP1276D1Z8', city: 'Guntur', outstanding: 0 },
    { id: 'VEN-003', name: 'Labline Scientific', contact: 'M. Prasad', phone: '93929 55441', email: 'support@labline.in', gstin: '37AAEFL9012K1ZD', city: 'Hyderabad', outstanding: 32680 },
    { id: 'VEN-004', name: 'Sai Electricals', contact: 'Kiran Babu', phone: '97010 88776', email: 'sai.electricals@example.in', gstin: '37ABNFS3011H1ZA', city: 'Vijayawada', outstanding: 0 },
  ],
  requests: [
    { id: 'PR-2026-018', department: 'CSE', requestedBy: 'Dr. S. Kavitha', date: '2026-12-14', purpose: 'Data structures lab refresh', lines: [{ item: 'USB keyboard', qty: 10, price: 540 }], amount: 5400, status: 'Pending approval' },
    { id: 'PR-2026-019', department: 'ECE', requestedBy: 'Dr. P. Lakshmi', date: '2026-12-13', purpose: 'Replacement Cat 6 network cables for teaching labs', lines: [{ item: 'Cat 6 UTP cable', qty: 40, price: 38 }], amount: 1520, status: 'Approved' },
    { id: 'PR-2026-017', department: 'ECE', requestedBy: 'Dr. P. Lakshmi', date: '2026-12-08', purpose: 'Circuit lab consumables; fulfilled by PO-2026-017', lines: [{ item: 'Sodium chloride, AR grade', qty: 6, price: 410 }], amount: 2460, status: 'Ordered' },
    { id: 'PR-2026-016', department: 'Administration', requestedBy: 'R. Murthy', date: '2026-12-01', purpose: 'Central store paper stock; fulfilled by PO-2026-015', lines: [{ item: 'A4 copier paper', qty: 20, price: 270 }], amount: 5400, status: 'Ordered' },
  ],
  orders: [
    { id: 'PO-2026-017', request: 'PR-2026-017', vendor: 'Labline Scientific', date: '2026-12-09', expected: '2026-12-15', status: 'Received', received: 'GRN-2026-021', amount: 2903, gstRate: 18, gstAmount: 443, lines: [{ item: 'Sodium chloride, AR grade', qty: 6, unit: 'bottle', price: 410, receivedQty: 6, damagedQty: 0 }] },
    { id: 'PO-2026-015', request: 'PR-2026-016', vendor: 'Sri Lakshmi Enterprises', date: '2026-12-02', expected: '2026-12-10', status: 'Received', received: 'GRN-2026-019', amount: 6372, gstRate: 18, gstAmount: 972, lines: [{ item: 'A4 copier paper', qty: 20, unit: 'ream', price: 270, receivedQty: 20, damagedQty: 0 }] },
    { id: 'PO-2026-016', vendor: 'Sri Lakshmi Enterprises', date: '2026-12-05', expected: '2026-12-20', status: 'Partially received', received: 'GRN-2026-020', amount: 3186, gstRate: 18, gstAmount: 486, lines: [{ item: 'A4 copier paper', qty: 10, unit: 'ream', price: 270, receivedQty: 6, damagedQty: 0 }] },
  ],
  invoices: [
    { id: 'INV-2026-017', po: 'PO-2026-017', vendor: 'Labline Scientific', date: '2026-12-16', total: 2903, paid: 0, status: 'Verified' },
    { id: 'INV-2026-016', po: 'PO-2026-015', vendor: 'Sri Lakshmi Enterprises', date: '2026-12-11', total: 6372, paid: 6372, status: 'Paid' },
  ],
  payments: [
    { id: 'PAY-2026-014', invoice: 'INV-2026-016', date: '2026-12-18', amount: 6372, method: 'NEFT', reference: 'DEMO-UTR-2612014' },
  ],
  paymentRequests: [
    { id: 'PAY-2026-004', invoice: 'INV-2026-017', vendor: 'Labline Scientific', requestedBy: 'Accounts Office', date: '2026-12-19', amount: 1451, method: 'NEFT', reference: 'DEMO-UTR-2612004', status: 'Pending owner verification' },
  ],
  assignments: [
    { id: 'ASN-0098', asset: 'AST-2024-0142', name: 'Dell OptiPlex 7010', assignedTo: 'CSE · Programming Lab 2', person: 'IT Lab staff', date: '2024-07-02', due: '', condition: 'Good', receiptStatus: 'Accepted', status: 'Assigned' },
    { id: 'ASN-0097', asset: 'AST-2024-0091', name: 'Epson EB-X06 projector', assignedTo: 'ECE · Room 204', person: 'Dr. P. Lakshmi', date: '2024-03-01', due: '2025-03-01', condition: 'Good', receiptStatus: 'Awaiting confirmation', status: 'Assigned' },
    { id: 'ASN-0095', asset: 'AST-2023-0317', name: 'Digital storage oscilloscope', assignedTo: 'ECE · Circuits Lab', person: 'Lab technician', date: '2023-09-10', due: '', condition: 'Needs service', receiptStatus: 'Accepted', status: 'Assigned' },
  ],
  maintenance: [
    { id: 'MNT-2026-0021', asset: 'AST-2023-0317', itemName: 'Digital storage oscilloscope', department: 'ECE', location: 'ECE · Circuits Lab', origin: 'ECE · Circuits Lab', reportedBy: 'Lab technician', reportedByRole: 'Lab Assistant', source: 'EMPLOYEE', title: 'Display intermittently blanks', priority: 'HIGH', description: 'Oscilloscope display blanks after 15 minutes of continuous lab use.', reported: '2026-12-18', assignedTo: 'Techtron Services', cost: 0, status: 'Open' },
    { id: 'MNT-2026-0019', asset: 'AST-2024-0142', itemName: 'Dell OptiPlex 7010', department: 'CSE', location: 'CSE Block · Lab 2', origin: 'CSE · CSE Block · Lab 2', reportedBy: 'Admin Office', reportedByRole: '', source: 'ADMIN', title: 'Annual preventive service', priority: 'NORMAL', description: 'Routine thermal cleaning and diagnostics for lab desktop.', reported: '2026-12-14', assignedTo: 'Campus IT', cost: 1800, status: 'In progress' },
  ],
  receipts: [{ id: 'GRN-2026-021', referenceNumber: 'GRN-2026-021', purchaseOrder: 'PO-2026-017', location: 'Central Store', date: '2026-12-15' }, { id: 'GRN-2026-019', referenceNumber: 'GRN-2026-019', purchaseOrder: 'PO-2026-015', location: 'Central Store', date: '2026-12-10' }, { id: 'GRN-2026-020', referenceNumber: 'GRN-2026-020', purchaseOrder: 'PO-2026-016', location: 'Central Store', date: '2026-12-12' }],
  movements: [{ id: 'MOV-2026-032', date: '2026-12-15', item: 'Sodium chloride, AR grade', type: 'Receipt', qty: 6, reference: 'GRN-2026-021', department: 'Central Store' }, { id: 'MOV-2026-031', date: '2026-12-13', item: 'A4 copier paper', type: 'Receipt', qty: 10, reference: 'GRN-2026-020', department: 'Central Store' }, { id: 'MOV-2026-030', date: '2026-12-10', item: 'A4 copier paper', type: 'Receipt', qty: 20, reference: 'GRN-2026-019', department: 'Central Store' }, { id: 'MOV-2026-029', date: '2026-12-09', item: 'Whiteboard marker, blue', type: 'Issue', qty: 4, reference: 'ISS-2026-148', department: 'Administration' }],
})

export function inventoryStorageKey(collegeId) { return `${STORAGE_PREFIX}:${collegeId || 'unselected'}` }
export function loadInventory(collegeId) {
  try {
    const saved = localStorage.getItem(inventoryStorageKey(collegeId))
    if (!saved) return demoSeed()
    const parsed = JSON.parse(saved)
    const seed = demoSeed()
    const data = Object.fromEntries(Object.keys(seed).map(key => [key, Array.isArray(parsed[key]) ? parsed[key] : seed[key]]))
    data.invoices = data.invoices.map(row => row.status === 'Pending Accounts verification' ? { ...row, status: 'Pending owner verification' } : row)
    data.paymentRequests = data.paymentRequests.map(row => row.status === 'Payment requested' ? { ...row, status: 'Pending owner verification' } : row)
    return data
  } catch { return demoSeed() }
}
export function saveInventory(collegeId, data) {
  localStorage.setItem(inventoryStorageKey(collegeId), JSON.stringify(data))
}
export function inventoryTotals(data) {
  const activeItems = data.items.filter(row => row.active)
  const totalValue = activeItems.reduce((sum, row) => sum + Number(row.stock || 0) * Number(row.price || 0), 0)
  const outstanding = data.invoices.reduce((sum, row) => sum + Math.max(0, Number(row.total) - Number(row.paid)), 0)
  return {
    itemCount: activeItems.length,
    assetCount: data.assets.length,
    valuation: totalValue + data.assets.reduce((sum, row) => sum + Number(row.cost || 0), 0),
    lowStock: activeItems.filter(row => Number(row.stock) <= Number(row.minimum)).length,
    outOfStock: activeItems.filter(row => Number(row.stock) === 0).length,
    pendingRequests: data.requests.filter(row => row.status === 'Pending approval').length,
    pendingInvoices: data.invoices.filter(row => row.status === 'Pending owner verification').length,
    pendingPaymentRequests: (data.paymentRequests || []).filter(row => ['Payment requested', 'Pending owner verification'].includes(row.status)).length,
    outstanding,
  }
}
