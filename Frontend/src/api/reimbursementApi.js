import apiClient from './axios.js'

export const getMyClaims = async (params = {}) => (await apiClient.get('/api/v1/reimbursements/my', { params }))?.data
export const submitReimbursementClaim = async payload => (await apiClient.post('/api/v1/reimbursements', payload))?.data
export const uploadProof = async (claimId, file) => {
  const form = new FormData()
  form.append('file', file)
  return (await apiClient.post(`/api/v1/reimbursements/${claimId}/proof`, form))?.data
}

