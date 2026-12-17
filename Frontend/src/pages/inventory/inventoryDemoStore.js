const STORAGE_PREFIX = 'cms-inventory-demo-v1'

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
    { id: 'PR-2026-017', department: 'Civil', requestedBy: 'Prof. N. Ramesh', date: '2026-12-12', purpose: 'Surveying practicals', lines: [{ item: 'Survey chain, 20 m', qty: 4, price: 1850 }], amount: 7400, status: 'Pending approval' },
    { id: 'PR-2026-016', department: 'ECE', requestedBy: 'Dr. P. Lakshmi', date: '2026-12-08', purpose: 'Circuit lab consumables', lines: [{ item: 'Sodium chloride, AR grade', qty: 6, price: 410 }], amount: 2460, status: 'Approved' },
  ],
  orders: [
    { id: 'PO-2025-006', vendor: 'Labline Scientific', date: '2026-12-02', expected: '2026-12-18', status: 'Partially received', received: '2 / 506 units', amount: 25323, gstRate: 18, gstAmount: 3863, lines: [{ item: 'Sodium chloride, AR grade', qty: 6, unit: 'bottle', price: 410, receivedQty: 2, damagedQty: 0 }, { item: 'Cat 6 UTP cable', qty: 500, unit: 'metre', price: 38, receivedQty: 0, damagedQty: 0 }] },
    { id: 'PO-2025-005', vendor: 'Sri Lakshmi Enterprises', date: '2026-11-25', expected: '2026-12-05', status: 'Received', received: '220 units', amount: 75756, gstRate: 18, gstAmount: 11556, lines: [{ item: 'A4 copier paper', qty: 200, unit: 'ream', price: 285, receivedQty: 200, damagedQty: 0 }, { item: 'Whiteboard marker, blue', qty: 20, unit: 'box', price: 360, receivedQty: 20, damagedQty: 0 }] },
  ],
  invoices: [
    { id: 'INV-25-041', po: 'PO-2025-005', vendor: 'Sri Lakshmi Enterprises', date: '2026-12-06', total: 75756, paid: 45750, status: 'Partially paid' },
    { id: 'INV-25-039', po: 'PO-2025-004', vendor: 'Labline Scientific', date: '2025-02-04', total: 32680, paid: 0, status: 'Pending Accounts verification' },
    { id: 'INV-25-036', po: 'PO-2025-003', vendor: 'Pioneer Systems', date: '2025-01-29', total: 24800, paid: 24800, status: 'Paid' },
  ],
  payments: [
    { id: 'PAY-25-014', invoice: 'INV-25-041', date: '2025-02-12', amount: 45750, method: 'NEFT', reference: 'HDFC-NEFT-558104' },
    { id: 'PAY-25-013', invoice: 'INV-25-036', date: '2025-02-01', amount: 24800, method: 'Bank transfer', reference: 'SBI-UTR-845191' },
  ],
  paymentRequests: [
    { id: 'PRQ-2026-004', invoice: 'INV-25-041', vendor: 'Sri Lakshmi Enterprises', requestedBy: 'Accounts Office', date: '2026-12-10', amount: 30006, status: 'Payment requested' },
  ],
  assignments: [
    { id: 'ASN-0098', asset: 'AST-2024-0142', name: 'Dell OptiPlex 7010', assignedTo: 'CSE · Programming Lab 2', person: 'IT Lab staff', date: '2024-07-02', due: '', condition: 'Good', receiptStatus: 'Accepted', status: 'Assigned' },
    { id: 'ASN-0097', asset: 'AST-2024-0091', name: 'Epson EB-X06 projector', assignedTo: 'ECE · Room 204', person: 'Dr. P. Lakshmi', date: '2024-03-01', due: '2025-03-01', condition: 'Good', receiptStatus: 'Awaiting confirmation', status: 'Assigned' },
    { id: 'ASN-0095', asset: 'AST-2023-0317', name: 'Digital storage oscilloscope', assignedTo: 'ECE · Circuits Lab', person: 'Lab technician', date: '2023-09-10', due: '', condition: 'Needs service', receiptStatus: 'Accepted', status: 'Assigned' },
  ],
  maintenance: [
    { id: 'MNT-0021', asset: 'AST-2023-0317', title: 'Display intermittently blanks', reported: '2025-02-11', assignedTo: 'Techtron Services', cost: 0, status: 'Open' },
    { id: 'MNT-0019', asset: 'AST-2024-0142', title: 'Annual preventive service', reported: '2025-02-04', assignedTo: 'Campus IT', cost: 1800, status: 'In progress' },
  ],
  movements: [{ id: 'MOV-1032', date: '2025-02-13', item: 'A4 copier paper', type: 'Issue', qty: 8, reference: 'ISS-2025-148', department: 'Administration' }, { id: 'MOV-1031', date: '2025-02-12', item: 'Whiteboard marker, blue', type: 'Receipt', qty: 10, reference: 'GRN-2025-021', department: 'Central Store' }],
})

export function inventoryStorageKey(collegeId) { return `${STORAGE_PREFIX}:${collegeId || 'unselected'}` }
export function loadInventory(collegeId) {
  try {
    const saved = localStorage.getItem(inventoryStorageKey(collegeId))
    if (!saved) return demoSeed()
    const parsed = JSON.parse(saved)
    const seed = demoSeed()
    return Object.fromEntries(Object.keys(seed).map(key => [key, Array.isArray(parsed[key]) ? parsed[key] : seed[key]]))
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
    pendingInvoices: data.invoices.filter(row => row.status === 'Pending Accounts verification').length,
    pendingPaymentRequests: (data.paymentRequests || []).filter(row => row.status === 'Payment requested').length,
    outstanding,
  }
}
