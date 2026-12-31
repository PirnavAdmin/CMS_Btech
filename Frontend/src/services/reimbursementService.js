export const CLAIM_STATUSES = Object.freeze({ PENDING: 'Pending', UNDER_REVIEW: 'Under Review', APPROVED: 'Approved', REJECTED: 'Rejected', PAID: 'Paid' })
export const PAYMENT_METHODS = ['BANK_TRANSFER', 'UPI', 'CASH']
export const normalizeClaim = claim => claim ? { ...claim, status: claim.status || claim.claimStatus || CLAIM_STATUSES.PENDING } : null
export const calculateReimbursementSummary = claims => (claims || []).reduce((summary, claim) => {
  const amount = Number(claim.amount ?? claim.claimAmount ?? 0) || 0
  summary.totalClaims += 1
  summary.totalAmount += amount
  const status = String(claim.status || '').toLowerCase()
  if (status === 'approved') summary.approvedAmount += amount
  if (status === 'paid') summary.paidAmount += amount
  return summary
}, { totalClaims: 0, totalAmount: 0, approvedAmount: 0, paidAmount: 0 })
