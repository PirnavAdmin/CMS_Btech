export function useEffectivePermissions() {
  return { isSuperOrAdmin: true, can: () => true }
}
export default useEffectivePermissions
