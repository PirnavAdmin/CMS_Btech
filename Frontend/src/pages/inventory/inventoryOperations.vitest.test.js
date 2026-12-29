import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./inventoryApi.js', () => ({ inventoryApi: { operation: vi.fn() } }))
import { inventoryApi } from './inventoryApi.js'
import { saveOperation } from './inventoryOperations.js'

const data = {
  assets: [{ id: 'AST-001', apiId: 77 }],
  departments: [{ id: 3, name: 'Computer Science' }],
  locations: [{ id: '9', name: 'CSE Lab 1' }],
  employees: [{ employeeProfileId: 105, fullName: 'Anita Rao' }],
}

afterEach(() => vi.resetAllMocks())

describe('inventory asset assignments', () => {
  it('sends the selected employee profile, department, and location IDs', async () => {
    inventoryApi.operation.mockResolvedValue({ assignmentId: 12 })
    await saveOperation('assignment', { asset: 'AST-001', department: 'Computer Science', locationId: '9', person: '105' }, null, data)
    expect(inventoryApi.operation).toHaveBeenCalledWith('asset-assignments', 'POST', {
      assetId: 77, employeeProfileId: 105, departmentId: 3, locationId: 9,
      assignedTo: 'CSE Lab 1', responsiblePerson: 'Anita Rao', notes: 'Computer Science',
    })
  })

  it('creates and assigns an asset from the same form', async () => {
    inventoryApi.operation.mockResolvedValueOnce({ assetId: 88 }).mockResolvedValueOnce({ assignmentId: 14 })
    await saveOperation('asset', {
      itemId: '5', locationId: '9', id: 'AST-002', serial: 'S-002', condition: 'Good',
      assignmentDepartment: '3', assignmentLocationId: '9', person: '105',
    }, null, data)
    expect(inventoryApi.operation).toHaveBeenNthCalledWith(1, 'assets', 'POST', expect.objectContaining({ itemId: 5, assetTag: 'AST-002' }))
    expect(inventoryApi.operation).toHaveBeenNthCalledWith(2, 'asset-assignments', 'POST', expect.objectContaining({
      assetId: 88, employeeProfileId: 105, departmentId: 3, locationId: 9,
    }))
  })

  it('registers bulk furniture assets without serial numbers', async () => {
    inventoryApi.operation.mockResolvedValue({ assetId: 90 })
    await saveOperation('asset', {
      itemId: '6', locationId: '9', id: 'BENCH-001', quantity: '3', condition: 'Good',
    }, null, data)
    expect(inventoryApi.operation).toHaveBeenCalledTimes(3)
    expect(inventoryApi.operation).toHaveBeenNthCalledWith(1, 'assets', 'POST', expect.objectContaining({ assetTag: 'BENCH-001', serialNumber: null }))
    expect(inventoryApi.operation).toHaveBeenNthCalledWith(2, 'assets', 'POST', expect.objectContaining({ assetTag: 'BENCH-002', serialNumber: null }))
    expect(inventoryApi.operation).toHaveBeenNthCalledWith(3, 'assets', 'POST', expect.objectContaining({ assetTag: 'BENCH-003', serialNumber: null }))
  })
})
