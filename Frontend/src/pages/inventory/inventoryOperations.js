import { inventoryApi } from './inventoryApi.js'

const resources = {
  vendors: 'vendors', assets: 'assets', assignments: 'asset-assignments',
  returnRequests: 'return-requests',
  maintenance: 'maintenance-requests', requests: 'purchase-requests',
  orders: 'purchase-orders', receipts: 'goods-receipts',
}
export const emptyOperations = Object.fromEntries(Object.keys(resources).map(key => [key, []]))
const day = date => date?.slice(0, 10) || ''
const label = value => ({
  AVAILABLE: 'In store', COMPLETED: 'Resolved', PENDING: 'Pending approval',
  PENDING_RETURN: 'Pending',
}[value] || (value ? value[0] + value.slice(1).toLowerCase().replaceAll('_', ' ') : ''))
const formatRole = value => {
  const raw = String(value || '').trim().replaceAll('_', ' ')
  if (!raw) return ''
  return raw === raw.toUpperCase()
    ? raw.split(/\s+/).map(word => word.length <= 3 ? word : word[0] + word.slice(1).toLowerCase()).join(' ')
    : raw
}
const conditionCode = value => String(value || 'GOOD').toUpperCase().replaceAll(' ', '_')

export async function loadOperations(catalog, includeRequestLines, isActive = () => true, needed = Object.keys(resources)) {
  const failures = []
  const result = { ...emptyOperations }
  await Promise.all(Object.entries(resources).map(async ([key, path]) => {
    if (!needed.includes(key)) return
    try { result[key] = await inventoryApi.pages(path) }
    catch (error) {
      result[key] = []
      failures.push(path + ' — ' + error.message)
    }
  }))
  const vendors = result.vendors.map(v => ({
    ...v, apiId: v.vendorId, id: v.code, contact: v.contactName, active: Number(v.isActive) === 1,
  }))
  const assets = result.assets.map(a => ({
    ...a, apiId: a.assetId, id: a.assetTag, name: a.itemName, serial: a.serialNumber,
    location: a.locationName, warranty: day(a.warrantyUntil), condition: label(a.condition), status: label(a.status),
  }))
  const byAsset = new Map(assets.map(a => [a.apiId, a]))
  const assignments = result.assignments.map(a => {
    const asset = byAsset.get(a.assetId)
    if (asset && a.status === 'ASSIGNED') asset.department = a.departmentName || a.notes || a.assignedTo
    return { ...a, apiId: a.assignmentId, id: 'ASN-' + a.assignmentId, asset: a.assetTag, name: asset?.name,
      department: a.departmentName || a.notes, location: a.locationName || a.assignedTo,
      person: a.responsiblePerson, date: day(a.assignedAtUtc), returned: day(a.returnedAtUtc),
      condition: label(a.handoverCondition), returnCondition: label(a.returnCondition), status: label(a.status) }
  })
  const returnRequests = result.returnRequests.map(r => ({
    ...r,
    apiId: r.requestId,
    id: 'RET-' + r.requestId,
    asset: r.assetTag,
    person: r.responsiblePerson,
    date: day(r.requestedAt || r.requestedAtUtc),
    status: r.status === 'PENDING' ? 'Pending' : label(r.status),
  }))
  const maintenance = result.maintenance.map(m => {
    const asset = byAsset.get(m.assetId)
    const location = m.locationName || asset?.location || ''
    const department = m.departmentName || asset?.department || ''
    const reportedBy = m.reportedByName || m.responsiblePerson || (m.reportedBy ? 'User #' + m.reportedBy : '')
    const reportedByRole = formatRole(m.reportedByDesignation)
    const origin = [department, location].filter(Boolean).filter((value, index, arr) => arr.indexOf(value) === index).join(' · ')
    return {
      ...m, apiId: m.maintenanceId, id: 'MNT-' + m.maintenanceId, asset: m.assetTag,
      itemName: m.itemName || asset?.name || '',
      department, location, origin, reportedBy, reportedByRole,
      assignedTo: m.serviceProvider, cost: m.finalCost, reported: day(m.reportedAtUtc), status: label(m.status),
    }
  })
  const requests = result.requests.map(r => ({
    ...r, id: r.requestNumber, apiId: r.purchaseRequestId, status: label(r.status), date: day(r.requestedAtUtc),
    requestedBy: r.requestedByName || (r.requestedBy ? 'User #' + r.requestedBy : ''),
  }))
  // List responses contain only headers. Limit concurrent detail requests.
  for (let start = 0; includeRequestLines && isActive() && start < requests.length; start += 5) {
    await Promise.all(requests.slice(start, start + 5).map(async row => {
      try {
        const { lines } = await inventoryApi.operation('purchase-requests/' + row.apiId)
        row.lines = lines.map(line => ({
          item: catalog.find(i => Number(i.apiId) === line.itemId)?.name || '#' + line.itemId,
          qty: line.quantity, price: line.unitPrice,
        }))
        row.amount = row.lines.reduce((total, line) => total + line.qty * line.price, 0)
      } catch (error) { failures.push(row.id + ' — ' + error.message) }
    }))
  }
  const orders = result.orders.map(o => ({
    ...o, apiId: o.purchaseOrderId, id: o.orderNumber,
    request: o.requestNumber || (o.purchaseRequestId ? '#' + o.purchaseRequestId : ''),
    date: day(o.createdAtUtc), expected: day(o.expectedDate),
    vendor: vendors.find(v => v.apiId === o.vendorId)?.name || '#' + o.vendorId,
    status: label(o.status), amount: o.totalAmount, gstAmount: o.totalAmount - o.subtotal,
    received: result.receipts.filter(r => r.purchaseOrderId === o.purchaseOrderId).map(r => r.referenceNumber).join(', '),
  }))
  return { data: { vendors, assets, assignments, returnRequests, maintenance, requests, orders, receipts: result.receipts }, failures }
}

export async function orderLines(order, catalog) {
  const { lines } = await inventoryApi.operation('purchase-orders/' + order.apiId)
  return lines.filter(line => line.remaining > 0).map(line => ({
    itemId: line.itemId, qty: line.remaining,
    item: catalog.find(i => Number(i.apiId) === line.itemId)?.name || '#' + line.itemId,
  }))
}

export async function saveOperation(kind, form, row, data) {
  const call = inventoryApi.operation
  const save = (path, body) => row ? call(path + '/' + row.apiId, 'PUT', body) : call(path, 'POST', body)
  const assetId = form.asset ? data.assets.find(a => a.id === form.asset)?.apiId : undefined
  const resolveAssignment = (targetAssetId, departmentValue, locationValue) => {
    const department = data.departments.find(item => String(item.id) === String(departmentValue) || item.name === departmentValue)
    const location = data.locations.find(item => String(item.id) === String(locationValue))
    const employee = data.employees.find(item => String(item.employeeProfileId) === String(form.person))
    if (!department || !location || !employee) throw new Error('Choose an active department, existing location, and staff account.')
    return {
      assetId: Number(targetAssetId), employeeProfileId: employee.employeeProfileId,
      departmentId: Number(department.id), locationId: Number(location.id),
      assignedTo: location.name, responsiblePerson: employee.fullName, notes: department.name,
    }
  }
  switch (kind) {
    case 'vendor':
      return save('vendors', { code: form.id, name: form.name, contactName: form.contact, phone: form.phone, email: form.email, gstin: form.gstin })
    case 'asset': {
      const qty = row ? 1 : Math.floor(Number(form.quantity || 1))
      if (!Number.isFinite(qty) || qty < 1 || qty > 100) throw new Error('Quantity must be a whole number between 1 and 100.')
      const makeTag = (base, index) => {
        if (qty === 1 || index === 0) return base
        const match = String(base || '').match(/^(.*?)(\d+)$/)
        if (!match) return `${base}-${index + 1}`
        const num = String(Number(match[2]) + index).padStart(match[2].length, '0')
        return `${match[1]}${num}`
      }
      const serialValue = qty === 1 ? (String(form.serial || '').trim() || null) : null
      let firstCreated = null
      let createdCount = 0
      try {
        for (let i = 0; i < qty; i++) {
          const created = await save('assets', {
            itemId: Number(form.itemId),
            locationId: Number(form.locationId),
            assetTag: makeTag(String(form.id || '').trim(), i),
            serialNumber: serialValue,
            warrantyUntil: form.warranty || null,
            condition: conditionCode(form.condition),
          })
          if (i === 0) firstCreated = created
          createdCount++
        }
      } catch (cause) {
        const msg = String(cause?.message || '')
        if (!serialValue && /serial/i.test(msg)) {
          throw new Error('Serial number is still required by this database. Apply Backend/Database/Migrations/20261222_OptionalAssetSerialNumber.sql to allow furniture/bulk assets without serial numbers, or enter a serial number.')
        }
        if (createdCount > 0) {
          throw new Error(`Created ${createdCount} of ${qty} assets before stopping: ${msg || 'Inventory API request failed.'}`)
        }
        throw cause
      }
      if (row || qty > 1 || !(form.assignmentDepartment || form.assignmentLocationId || form.person)) return firstCreated
      try {
        const newAssetId = Number(firstCreated?.assetId ?? firstCreated?.id)
        if (!Number.isSafeInteger(newAssetId) || newAssetId <= 0) throw new Error('The API did not return the new asset ID.')
        await call('asset-assignments', 'POST', resolveAssignment(newAssetId, form.assignmentDepartment, form.assignmentLocationId))
      } catch (cause) {
        const error = new Error(`The asset was registered, but its assignment failed: ${cause?.message || 'Inventory API request failed.'}`)
        error.assetCreated = true
        throw error
      }
      return firstCreated
    }
    case 'assignment':
      return call('asset-assignments', 'POST', resolveAssignment(assetId, form.department, form.locationId))
    case 'assetReturn':
      return call('asset-assignments/' + row.apiId + '/return', 'PATCH', { condition: conditionCode(form.condition), notes: form.returnNotes })
    case 'maintenance':
      return call('maintenance-requests', 'POST', { assetId, title: form.title, priority: form.priority, description: form.description })
    case 'maintenanceResult':
      return call('maintenance-requests/' + row.apiId + '/status', 'PATCH', { status: 'COMPLETED',
        serviceProvider: form.provider, condition: conditionCode(form.condition), finalCost: Number(form.cost), resolution: form.resolution })
    case 'maintenanceCancel':
      return call('maintenance-requests/' + row.apiId + '/status', 'PATCH', { status: 'CANCELLED', resolution: form.resolution })
    case 'maintenanceStart':
      return call('maintenance-requests/' + row.apiId + '/status', 'PATCH', { status: 'IN_PROGRESS', serviceProvider: form.provider || null })
    case 'request':
      return call('purchase-requests', 'POST', { requestNumber: form.id, department: form.department, purpose: form.purpose,
        lines: form.lines.map(line => ({ itemId: Number(line.item), quantity: Number(line.qty), unitPrice: Number(line.price) })) })
    case 'reject':
      return call('purchase-requests/' + row.apiId + '/decision', 'PATCH', { status: 'REJECTED', notes: form.notes })
    case 'purchaseOrder':
      return call('purchase-orders', 'POST', { purchaseRequestId: row.apiId, vendorId: Number(form.vendorId),
        orderNumber: form.orderNumber, expectedDate: form.expected || null, gstRate: Number(form.gstRate) })
    case 'receipt': {
      const lines = form.lines.map(line => ({ itemId: line.itemId, acceptedQty: Number(line.qty), damagedQty: Number(line.damagedQty) }))
        .filter(line => line.acceptedQty || line.damagedQty)
      if (!lines.length) throw new Error('Enter the delivered quantities.')
      return call('goods-receipts', 'POST', { purchaseOrderId: row.apiId, locationId: Number(form.locationId),
        referenceNumber: form.reference, requestId: form.requestId, lines })
    }
    default: throw new Error('Unsupported inventory operation.')
  }
}
