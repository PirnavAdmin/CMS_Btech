export const resolveEmployeeName = (value, fallback = '') => {
  const user = value || {};
  return [user.fullName, user.name, user.displayName, user.username]
    .map((item) => String(item || '').trim())
    .find(Boolean) || fallback;
};
