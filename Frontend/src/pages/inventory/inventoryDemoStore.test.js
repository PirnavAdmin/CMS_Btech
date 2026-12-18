import test from 'node:test'
import assert from 'node:assert/strict'
import { loadInventory, saveInventory, inventoryStorageKey, inventoryTotals } from './inventoryDemoStore.js'
import { findModuleForPath } from '../../config/moduleRegistry.js'
import { permissionModuleForScreen } from '../../auth/screenPermissions.js'

test('inventory demo persistence is isolated by college', () => {
  const values = new Map()
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  }
  const firstCollege = loadInventory('college-1')
  firstCollege.items[0].stock = 17
  saveInventory('college-1', firstCollege)

  assert.equal(loadInventory('college-1').items[0].stock, 17)
  assert.equal(loadInventory('college-2').items[0].stock, 84)
  assert.notEqual(inventoryStorageKey('college-1'), inventoryStorageKey('college-2'))
  delete globalThis.localStorage
})

test('inventory dashboard totals include stock alerts, assets and unpaid invoices', () => {
  const summary = inventoryTotals(loadInventory('metrics-test'))
  assert.equal(summary.itemCount, 6)
  assert.equal(summary.assetCount, 5)
  assert.equal(summary.lowStock, 2)
  assert.equal(summary.outOfStock, 1)
  assert.equal(summary.pendingRequests, 2)
  assert.equal(summary.pendingInvoices, 1)
  assert.equal(summary.pendingPaymentRequests, 1)
  assert.equal(summary.outstanding, 62686)
})

test('inventory deep routes map to the same explicit permission module', () => {
  assert.equal(findModuleForPath('/inventory/purchases'), findModuleForPath('/inventory'))
  for (const path of ['/inventory/items', '/inventory/register', '/inventory/assignments', '/inventory/purchases', '/inventory/reports']) {
    assert.equal(permissionModuleForScreen(path), 'inventory_management')
  }
})
