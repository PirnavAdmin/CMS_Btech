/** BTech canteen configuration. Tenant/campus auth always comes from CMS session, not env defaults. */
const readEnv = (key, fallback = '') => import.meta.env?.[key] ?? fallback;
export const ENV = {
  appName: readEnv('VITE_APP_NAME', 'CMS BTech Canteen'),
  appVersion: readEnv('VITE_APP_VERSION', '1.0.0'),
  environment: readEnv('VITE_APP_ENV', import.meta.env?.MODE || 'development'),
  portalName: readEnv('VITE_PORTAL_NAME', 'BTech College Management System'),
  // Values are deliberately null when not supplied; do not fall back to campus/college 1.
  campusId: null,
  institutionId: null,
  apiBaseUrl: readEnv('VITE_API_BASE_URL', ''),
  apiTimeout: Number(readEnv('VITE_API_TIMEOUT', '60000')),
  features: {
    analyticsExport: readEnv('VITE_ENABLE_ANALYTICS_EXPORT', 'true') === 'true',
    liveOrderQueue: readEnv('VITE_ENABLE_LIVE_ORDER_QUEUE', 'true') === 'true',
    auditLogging: readEnv('VITE_ENABLE_AUDIT_LOGGING', 'true') === 'true',
  },
  isDevelopment: import.meta.env?.DEV ?? false,
  isProduction: import.meta.env?.PROD ?? false,
};
export default ENV;
