import { getAccessToken } from '../auth/auth.js'

const request = async (method, url, data, config = {}) => {
  const headers = new Headers(config.headers || {})
  const token = getAccessToken?.()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (data !== undefined && !(data instanceof FormData)) headers.set('Content-Type', 'application/json')
  const response = await fetch(url, {
    method,
    headers,
    credentials: 'include',
    body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data),
    signal: config.signal,
  })
  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('json') ? await response.json() : await response.text()
  if (!response.ok) {
    const error = new Error(getApiErrorMessage({ response: { status: response.status, data: payload } }))
    error.response = { status: response.status, data: payload }
    throw error
  }
  return { data: payload, status: response.status, headers: response.headers }
}

const apiClient = {
  get: (url, config) => request('GET', url, undefined, config),
  post: (url, data, config) => request('POST', url, data, config),
  put: (url, data, config) => request('PUT', url, data, config),
  patch: (url, data, config) => request('PATCH', url, data, config),
  delete: (url, config) => request('DELETE', url, undefined, config),
}

export const getApiErrorMessage = (error) => {
  const data = error?.response?.data
  return data?.message || data?.Message || data?.detail || data?.Detail || error?.message || 'Request failed'
}

export const getJwtExpiryState = () => ({ expired: false })
export default apiClient
