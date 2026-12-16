import test from 'node:test'
import assert from 'node:assert/strict'
import { collegeRequest } from './collegeRequest.js'

test('Inventory requests receive selected college scope without adding unsupported body fields', () => {
  const body = JSON.stringify({ itemCode: 'ITM-001', name: 'Paper', itemType: 'Stock', categoryId: 2, unit: 'ream', reorderLevel: 10 })
  const result = collegeRequest('https://api.example/api/v1/inventory/items', { method: 'POST', body }, '118')
  assert.equal(result.url, 'https://api.example/api/v1/inventory/items?collegeId=118')
  assert.equal(result.options.body, body)
})

test('Inventory GET keeps filters and adds college ID to the query', () => {
  const result = collegeRequest('/api/v1/inventory/items?page=2&pageSize=100', {}, '118')
  const params = new URLSearchParams(result.url.split('?')[1])
  assert.equal(params.get('page'), '2')
  assert.equal(params.get('pageSize'), '100')
  assert.equal(params.get('collegeId'), '118')
})
