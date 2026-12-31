import { buildStarterMaterial } from './placementTrainingStarterMaterials.js'

export const aptitudeCategories = ['Quantitative Aptitude', 'Logical Reasoning', 'Verbal Ability', 'Topic-wise Tests', 'Mock Tests']
export const technicalTopics = ['C', 'C++', 'Java', 'Python', 'Data Structures and Algorithms', 'DBMS and SQL', 'Operating Systems', 'Computer Networks', 'Web Development', 'Coding Interview Questions']
export const studentLevels = ['Beginner', 'Intermediate', 'Advanced']
export const mockInterviewTypes = ['Technical', 'HR', 'Coding', 'Communication Skills', 'Company-specific Preparation']

const KEY = 'placement-training-managed-content:v1'
const read = () => {
  try { const value = JSON.parse(localStorage.getItem(KEY) || '{"papers":[],"sessions":[]}'); return { ...value, papers: Array.isArray(value.papers) ? value.papers : [], sessions: Array.isArray(value.sessions) ? value.sessions : [] } }
  catch { return { papers: [], sessions: [] } }
}
const write = value => { localStorage.setItem(KEY, JSON.stringify(value)); return value }
const matches = (row, filters = {}) => Object.entries(filters).every(([key, value]) => !value || row[key] === value)
const upsert = (rows, row) => rows.some(item => item.id === row.id) ? rows.map(item => item.id === row.id ? row : item) : [row, ...rows]

// One replaceable service boundary for the training materials and session API.
export const placementTrainingContent = {
  async seedTechnicalMaterials() {
    const data = read()
    if (data.technicalSeeded) return 0
    const additions = []
    technicalTopics.forEach(topic => studentLevels.forEach(level => {
      if (data.papers.some(row => row.topic === topic && row.level === level)) return
      additions.push({ id: `starter-${encodeURIComponent(topic)}-${level.toLowerCase()}`, title: `${topic} Interview Preparation — ${level}`, topic, level, duration: level === 'Beginner' ? '35' : level === 'Intermediate' ? '45' : '60', content: buildStarterMaterial(topic, level), status: 'Draft', branch: '', batch: '', isStarter: true })
    }))
    write({ ...data, technicalSeeded: true, papers: [...data.papers, ...additions] })
    return additions.length
  },
  async listPapers(filters) { return read().papers.filter(row => matches(row, filters)) },
  async savePaper(input) { const data = read(); const row = { ...input, id: input.id || `paper-${Date.now()}`, status: input.status || 'Draft', updatedAt: new Date().toISOString() }; write({ ...data, papers: upsert(data.papers, row) }); return row },
  async setPaperStatus(id, status) { const data = read(); const row = data.papers.find(item => item.id === id); if (!row) throw new Error('Material not found.'); const next = { ...row, status, updatedAt: new Date().toISOString() }; write({ ...data, papers: data.papers.map(item => item.id === id ? next : item) }); return next },
  async deletePaper(id) { const data = read(); write({ ...data, papers: data.papers.filter(row => row.id !== id) }) },
  async listSessions(filters) { return read().sessions.filter(row => matches(row, filters)) },
  async listStudentContent(branch = localStorage.getItem('btech-user-branch') || '', batch = localStorage.getItem('btech-user-batch') || '') {
    const data = read()
    const eligible = row => row.status === 'Published' && (!row.branch || row.branch.toLowerCase() === 'all branches' || (branch && row.branch.toLowerCase() === branch.toLowerCase())) && (!row.batch || row.batch.toLowerCase() === 'all batches' || (batch && row.batch.toLowerCase() === batch.toLowerCase()))
    return { papers: data.papers.filter(eligible), sessions: data.sessions.filter(row => row.status === 'Scheduled' && (!row.targetBranch || row.targetBranch.toLowerCase() === 'all branches' || (branch && row.targetBranch.toLowerCase() === branch.toLowerCase())) && (!row.targetBatch || row.targetBatch.toLowerCase() === 'all batches' || (batch && row.targetBatch.toLowerCase() === batch.toLowerCase()))) }
  },
  async saveSession(input) { const data = read(); const row = { ...input, id: input.id || `session-${Date.now()}`, status: 'Scheduled', updatedAt: new Date().toISOString() }; write({ ...data, sessions: upsert(data.sessions, row) }); return row },
  async cancelSession(id) { const data = read(); write({ ...data, sessions: data.sessions.map(row => row.id === id ? { ...row, status: 'Cancelled' } : row) }) },
}
