import { feeAccountingApi } from '../../api/apiEndpoints.js'

const registerCreates = {
  periods: 'createPeriod',
  accounts: 'createAccount',
  funds: 'createFund',
  budgets: 'createBudget',
  journals: 'createJournal',
  investments: 'createInvestment',
  observations: 'createObservation',
}

export const accountingApi = {
  workflows: () => feeAccountingApi.getWorkflows(),
  draft: body => body.id ? feeAccountingApi.updateWorkflow(body) : feeAccountingApi.createWorkflow(body),
  change: body => feeAccountingApi.updateWorkflow(body),
  upload: body => feeAccountingApi.uploadFile(body),
  file: id => feeAccountingApi.getFile(id),
  register: (name, page = 1, pageSize = 25) => feeAccountingApi.getRegister(name, { page, pageSize }),
  options: async name => {
    const rows = []
    for (let page = 1; ; page += 1) {
      const result = await feeAccountingApi.getRegister(name, { page, pageSize: 100 })
      rows.push(...(Array.isArray(result.items) ? result.items : []))
      if (page >= (Number(result.totalPages) || 1)) return rows
    }
  },
  submit: (name, body) => {
    const method = registerCreates[name]
    if (!method) throw new Error(`Unknown accounting register: ${name}`)
    return feeAccountingApi[method](body)
  },
  decide: (id, body) => feeAccountingApi.decideRecord(id, body),
  history: id => feeAccountingApi.getHistory(id),
  lines: id => feeAccountingApi.getJournalLines(id),
  report: (name, periodId, page = 1, accountId) => feeAccountingApi.getReport(name, {
    periodId,
    ...(name === 'general-ledger' ? { page, pageSize: 25, accountId: accountId || undefined } : {}),
  }),
}
