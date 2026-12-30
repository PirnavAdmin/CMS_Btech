export function accountantRights(access, status, collegeId, preview) {
  if (preview) return { fees: true, payroll: true, recordPayment: false, create: false, edit: false,
    salaryCreate: false, salaryEdit: false, payrollExport: false, checkIn: false, checkOut: false }
  if (status !== 'ready' || preview || !/^accountant$/i.test(access?.staffDesignation || '') ||
      !access.roleCodes?.includes('NON_TEACHING') || access.roleCodes.includes('STUDENT') ||
      !Number.isSafeInteger(Number(collegeId)) || Number(collegeId) <= 0 ||
      String(access.collegeId) !== String(collegeId)) return {}
  const rights = access.accountantAccess
  const fees = access.permissions?.fees?.view === true && rights?.fees === true
  const payroll = access.permissions?.faculty_payroll?.view === true && rights?.payroll === true
  return {
    fees, payroll,
    recordPayment: fees && rights.recordPayment === true,
    create: fees && rights.create === true,
    edit: fees && rights.edit === true,
    salaryCreate: payroll && rights.salaryCreate === true,
    salaryEdit: payroll && rights.salaryEdit === true,
    payrollExport: payroll && rights.payrollExport === true,
    checkIn: rights?.checkIn === true,
    checkOut: rights?.checkOut === true,
  }
}
