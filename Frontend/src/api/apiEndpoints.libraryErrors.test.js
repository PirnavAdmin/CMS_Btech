import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const source = (await readFile(new URL('./apiEndpoints.js', import.meta.url), 'utf8'))
  .replace(/^import .*$/gm, '')
  .replaceAll('import.meta.env', '({ DEV: false, VITE_API_BASE_URL: "https://example.test/" })')
const api = await import(`data:text/javascript;base64,${Buffer.from(`const getSessionRevision = () => 0; const getAccessToken = () => 'test-token';\n${source}`).toString('base64')}`)

test('uses Library-specific permission messages when the API response has no message', async () => {
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response(null, { status: 403 })
    await assert.rejects(
      api.authenticatedRequest('https://example.test/api/v1/library/issues', { method: 'GET' }),
      error => error.status === 403 && error.message === 'You do not have permission to view library records in this college.',
    )
    await assert.rejects(
      api.authenticatedRequest('https://example.test/api/v1/library/fines/5/payments', { method: 'POST' }),
      error => error.status === 403 && error.message === 'Only a Librarian may manage library records.',
    )
    await assert.rejects(
      api.authenticatedRequest('https://example.test/api/v1/library/me/attendance', { method: 'GET' }),
      error => error.status === 403 && error.message === 'No active Librarian staff profile is mapped to your user account in this college.',
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})
