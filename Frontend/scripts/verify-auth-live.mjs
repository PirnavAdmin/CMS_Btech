import { setTimeout as delay } from 'node:timers/promises'

const base = new URL(process.env.CMS_AUTH_BASE_URL || 'http://localhost:5173')
if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))) {
  throw new Error('Use HTTPS or a local HTTP endpoint.')
}
const accounts = [
  { role: 'COLLEGE_ADMIN', id: process.env.CMS_AUTH_ADMIN_ID, password: process.env.CMS_AUTH_ADMIN_PASSWORD },
  { role: 'SUPER_ADMIN', id: process.env.CMS_AUTH_SUPER_ADMIN_ID, password: process.env.CMS_AUTH_SUPER_ADMIN_PASSWORD },
]
if (accounts.some(account => !account.id || !account.password)) {
  console.error('Set CMS_AUTH_ADMIN_ID, CMS_AUTH_ADMIN_PASSWORD, CMS_AUTH_SUPER_ADMIN_ID and CMS_AUTH_SUPER_ADMIN_PASSWORD in this shell.')
  process.exit(2)
}
const switches = Number(process.env.CMS_AUTH_SWITCHES ?? 1)
if (!Number.isSafeInteger(switches) || switches < 1) throw new Error('CMS_AUTH_SWITCHES must be a positive integer.')

const roleCode = value => typeof value === 'string' && /^[A-Za-z][ A-Za-z0-9_-]{0,63}$/.test(value) ? value : undefined
const roleCodes = value => [value].flat().map(roleCode).filter(Boolean)
const canonical = value => value.toUpperCase().replace(/[\s-]+/g, '_').replace(/^(SUPERADMIN|SUPER_ADMINISTRATOR)$/, 'SUPER_ADMIN').replace(/^(COLLEGEADMIN|ADMIN|ADMINISTRATOR|COLLEGE_ADMINISTRATOR)$/, 'COLLEGE_ADMIN')
function claimsOf(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'))
    return {
      roles: [payload.role, payload.roles, payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']].flatMap(roleCodes),
      hasCollegeClaim: Boolean(payload.collegeId ?? payload.college_id),
    }
  } catch { return { roles: [], hasCollegeClaim: false } }
}

const knownReasons = new Map([
  ['College Admin requires exactly one active college assignment. Ask Super Admin to review college assignments.', 'College Admin requires exactly one active college assignment.'],
  ['An active college assignment is required.', 'No active assignment for the requested college.'],
  ['No active role is assigned.', 'No active role is assigned.'],
  ['User does not have an active role.', 'No active role is assigned.'],
])
async function request(role, phase, path, { body, token } = {}) {
  const response = await fetch(new URL(path, base), {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const envelope = await response.json().catch(() => null)
  const data = envelope?.data
  const correlationId = envelope?.correlationId ?? envelope?.traceId ?? response.headers.get('X-Correlation-ID')
  const safeCode = typeof envelope?.code === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(envelope.code) ? envelope.code : undefined
  console.log(JSON.stringify({
    role, phase, path: path.split('?')[0], status: response.status,
    correlationId: typeof correlationId === 'string' && /^[A-Za-z0-9:_-]{1,100}$/.test(correlationId) ? correlationId : undefined,
    code: safeCode,
    reason: knownReasons.get(envelope?.message),
    ...(phase === 'login' ? { responseRoles: roleCodes(data?.roles), profileSetupRequired: data?.profileCompleted === false, passwordSetupRequired: data?.mustChangePassword === true } : {}),
    ...(data?.accessToken ? { jwt: claimsOf(data.accessToken) } : {}),
    ...(phase.includes('access') && data ? { effectiveRoles: roleCodes(data.roleCodes), isSuperAdmin: data.isSuperAdmin === true, isCollegeAdmin: data.isCollegeAdmin === true, hasCollegeAssignment: Boolean(data.primaryCollegeId) } : {}),
  }))
  return { status: response.status, data }
}

const assert = (condition, message) => { if (!condition) throw new Error(message) }
async function verify(account, rememberMe) {
  const { role, id, password } = account
  const login = await request(role, 'login', '/api/v1/auth/login', { body: { loginId: id, password, rememberMe } })
  assert(login.status === 200 && login.data?.accessToken && login.data?.refreshToken, `${role} login failed`)
  const verifyClaims = token => {
    const { roles, hasCollegeClaim } = claimsOf(token)
    assert(roles.map(canonical).includes(role) && (roles.map(canonical).includes('SUPER_ADMIN') === (role === 'SUPER_ADMIN')) && hasCollegeClaim === (role === 'COLLEGE_ADMIN'), `${role} JWT role or college scope mismatch`)
  }
  const verifyAccess = async (token, phase) => {
    const access = await request(role, phase, '/api/auth/me/access', { token })
    assert(access.status === 200 && access.data, `${role} effective access failed`)
    assert(access.data.isSuperAdmin === (role === 'SUPER_ADMIN') && (role !== 'COLLEGE_ADMIN' || access.data.isCollegeAdmin === true), `${role} effective access role mismatch`)
    return access.data
  }
  verifyClaims(login.data.accessToken)
  const access = await verifyAccess(login.data.accessToken, 'login access')
  assert(login.data.profileCompleted !== false && login.data.mustChangePassword !== true, `${role} account setup is pending`)
  const refreshed = await request(role, 'refresh', '/api/v1/auth/refresh', { body: { refreshToken: login.data.refreshToken } })
  assert(refreshed.status === 200 && refreshed.data?.accessToken && refreshed.data?.refreshToken !== login.data.refreshToken, `${role} refresh did not rotate successfully`)
  const token = refreshed.data.accessToken
  verifyClaims(token)
  await verifyAccess(token, 'refreshed access')
  const platform = await request(role, 'platform authorization', '/api/v1/subscriptions', { token })
  assert(platform.status === (role === 'SUPER_ADMIN' ? 200 : 403), `${role} platform endpoint authorization mismatch`)
  if (role !== 'COLLEGE_ADMIN') return
  assert(Number.isSafeInteger(access.primaryCollegeId) && access.primaryCollegeId > 0, 'College Admin has no primary college')
  const resources = { student_admissions: 'student-admissions', student_profiles: 'student-profiles', faculty_directory: 'faculty', subjects: 'subjects' }
  for (const [module, resource] of Object.entries(resources)) {
    if (access.permissions?.[module]?.view !== true) continue
    const result = await request(role, 'dashboard API', `/api/v1/${resource}?collegeId=${access.primaryCollegeId}`, { token })
    assert(result.status === 200, `${role} dashboard API failed for ${module}`)
  }
}

let failures = 0
for (let index = 0; index <= switches; index++) {
  const account = accounts[index % accounts.length]
  const rememberMe = Math.floor(index / 2) % 2 === 0
  console.log(JSON.stringify({ attempt: index + 1, role: account.role, rememberMe }))
  try { await verify(account, rememberMe) }
  catch (error) {
    failures++
    console.error(error.name === 'TypeError' || error.name === 'TimeoutError' ? 'API request could not be reached.' : error.message)
  }
  if (index < switches) await delay(1000)
}
console.log(JSON.stringify({ attemptedSwitches: switches, passedAttempts: switches + 1 - failures, failedAttempts: failures }))
process.exitCode = failures ? 1 : 0
