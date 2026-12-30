/** UI-only role recognition; server authorization is mandatory for every action. */
const tokens = (user = {}) => [
  user?.role, user?.roleCode, user?.roleName, user?.roleType,
  ...(Array.isArray(user?.roles) ? user.roles.map((r) => typeof r === 'string' ? r : (r?.roleCode || r?.name || r?.roleName)) : []),
].filter(Boolean).map((x) => String(x).toUpperCase().replace(/[\s-]+/g, '_'));
export const isCanteenManagerRole = (role, user = {}) =>
  tokens({ ...user, role: role ?? user.role }).some((x) =>
    x === 'CANTEEN_MANAGER' || x === 'CANTEEN_ADMIN' || x === 'CANTEENMANAGER');
export const isCanteenCashierRole = (user = {}) =>
  tokens(user).some((x) => x.includes('CASHIER'));
export const isCanteenStaffRole = (user = {}) =>
  tokens(user).some((x) => x.includes('CANTEEN_STAFF') || x.includes('KITCHEN') || x === 'CHEF');
