import { API_BASE_URL, authenticatedRequest, blobRequest } from '../../api/apiEndpoints.js'

const base = `${API_BASE_URL}/api/v1/lab-assistant`
const request = async (path, options) => {
  const response = await authenticatedRequest(base + path, { suppressApiFailureNotice: true, ...options })
  return response.data
}

const json = (path, method, payload) => request(path, {
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
})

const multipart = (path, fields, photo) => {
  const body = new FormData()
  for (const [key, value] of Object.entries(fields)) body.set(key, String(value))
  if (photo) body.set('photo', photo)
  return request(path, { method: 'POST', body })
}
const equipmentWrite = async operation => {
  try { return await operation() } catch (error) {
    if (error.status === 404 || error.status === 405) {
      error.message = 'Equipment registration is not available because the backend equipment create, update, and delete API is not implemented.'
    }
    throw error
  }
}

export const labAssistantApi = {
  workspace: (date, days, signal) => request(`/workspace?${new URLSearchParams({ date, days })}`, { signal }),
  maintenance: ({ equipmentId, description, priority, photo }) =>
    multipart('/maintenance', { equipmentId, description, priority }, photo),
  createEquipment: payload => equipmentWrite(() => json('/equipment', 'POST', payload)),
  updateEquipment: (id, payload) => equipmentWrite(() => json(`/equipment/${encodeURIComponent(id)}`, 'PUT', payload)),
  deleteEquipment: id => equipmentWrite(() => request(`/equipment/${encodeURIComponent(id)}`, { method: 'DELETE' })),
  stockUsage: id => json(`/stock/${id}/usage`, 'POST', { quantity: 1 }),
  stockRequest: (id, payload) => json(`/stock/${id}/requests`, 'POST', payload),
  checklist: (id, payload) => json(`/practicals/${id}/checklist`, 'PUT', payload),
  inspection: ({ classroomId, period, results, photo }) =>
    multipart('/safety/inspections', { classroomId, period, results: JSON.stringify(results) }, photo),
  inspectionDetails: id => request(`/safety/inspections/${id}`),
  photo: (group, id) => blobRequest(`${base}/${group}/${id}/photo`),
}
