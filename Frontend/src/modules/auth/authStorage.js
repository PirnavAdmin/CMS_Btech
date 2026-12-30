import { getAccessToken, getAuthStorage, getUserRole, signOut } from '../../auth/auth.js'

export const getAuthToken = () => getAccessToken()
export const getAuthUser = () => {
  const storage = getAuthStorage()
  const raw = storage?.getItem?.('user') || storage?.getItem?.('auth_user')
  try { return raw ? JSON.parse(raw) : { role: getUserRole() } } catch { return { role: getUserRole() } }
}
export const getAuthItem = key => getAuthStorage()?.getItem?.(key) || null
export const clearAuthSession = () => signOut()
