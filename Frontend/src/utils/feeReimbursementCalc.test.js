import test from 'node:test';
import assert from 'node:assert/strict';

function computeReimbursementSummary({
  totalAssignedFee,
  approvedReimbursement,
  verificationStatus,
  studentPaymentsReceived = 0,
  governmentReceivedAmount = 0,
}) {
  const effectiveReimbursement =
    String(verificationStatus || '').toUpperCase() === 'VERIFIED'
      ? Math.min(totalAssignedFee, Math.max(0, approvedReimbursement))
      : 0;
  const studentFundedFee = Math.max(0, totalAssignedFee - effectiveReimbursement);
  const studentOutstandingBalance = Math.max(0, studentFundedFee - studentPaymentsReceived);
  const pendingGovernmentReimbursement = Math.max(0, effectiveReimbursement - governmentReceivedAmount);
  const paymentStatus =
    studentOutstandingBalance === 0 && pendingGovernmentReimbursement === 0
      ? 'Paid'
      : studentOutstandingBalance === 0 && pendingGovernmentReimbursement > 0
      ? 'Pending Govt'
      : studentPaymentsReceived > 0 || governmentReceivedAmount > 0
      ? 'Partial'
      : 'Pending';
  return {
    totalAssignedFee,
    approvedReimbursement: effectiveReimbursement,
    studentFundedFee,
    studentPaymentsReceived,
    studentOutstandingBalance,
    governmentReceivedAmount,
    pendingGovernmentReimbursement,
    paymentStatus,
  };
}

test('full tuition reimbursement reduces student-funded payable from 90,000 to 10,000', () => {
  const res = computeReimbursementSummary({
    totalAssignedFee: 90000,
    approvedReimbursement: 80000,
    verificationStatus: 'VERIFIED',
    studentPaymentsReceived: 0,
    governmentReceivedAmount: 0,
  });
  assert.equal(res.approvedReimbursement, 80000);
  assert.equal(res.studentFundedFee, 10000);
  assert.equal(res.studentOutstandingBalance, 10000);
  assert.equal(res.pendingGovernmentReimbursement, 80000);
  assert.equal(res.paymentStatus, 'Pending');
});

test('partial reimbursement (35,000) leaves 55,000 student-funded fee and keeps student/govt receipts separate', () => {
  const afterStudentPays = computeReimbursementSummary({
    totalAssignedFee: 90000,
    approvedReimbursement: 35000,
    verificationStatus: 'VERIFIED',
    studentPaymentsReceived: 55000,
    governmentReceivedAmount: 0,
  });
  assert.equal(afterStudentPays.studentFundedFee, 55000);
  assert.equal(afterStudentPays.studentOutstandingBalance, 0);
  assert.equal(afterStudentPays.pendingGovernmentReimbursement, 35000);
  assert.equal(afterStudentPays.paymentStatus, 'Pending Govt');

  const afterGovtPays = computeReimbursementSummary({
    totalAssignedFee: 90000,
    approvedReimbursement: 35000,
    verificationStatus: 'VERIFIED',
    studentPaymentsReceived: 55000,
    governmentReceivedAmount: 35000,
  });
  assert.equal(afterGovtPays.pendingGovernmentReimbursement, 0);
  assert.equal(afterGovtPays.paymentStatus, 'Paid');
});

test('unverified pending or rejected reimbursement deducts zero from student fee', () => {
  const pendingRes = computeReimbursementSummary({
    totalAssignedFee: 90000,
    approvedReimbursement: 80000,
    verificationStatus: 'PENDING',
  });
  assert.equal(pendingRes.approvedReimbursement, 0);
  assert.equal(pendingRes.studentFundedFee, 90000);

  const rejectedRes = computeReimbursementSummary({
    totalAssignedFee: 90000,
    approvedReimbursement: 80000,
    verificationStatus: 'REJECTED',
  });
  assert.equal(rejectedRes.approvedReimbursement, 0);
  assert.equal(rejectedRes.studentFundedFee, 90000);
});
