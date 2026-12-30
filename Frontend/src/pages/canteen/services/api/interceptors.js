/**
 * BTech HTTP requests must use the existing CMS apiClient; it already attaches the
 * active tenant/college/campus authentication context. Never inject campusId=1.
 * These helpers exist for legacy Canteen callers which import them directly.
 */
export const requestInterceptor = (config = {}) => ({ ...config });
export const responseInterceptor = async (response) => {
  if (response?.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('cms:auth-expired'));
  }
  if (!response?.ok) {
    const contentType = response?.headers?.get?.('content-type') || '';
    const body = contentType.includes('json') ? await response.json() : await response.text();
    throw { response: { status: response.status, data: body } };
  }
  return (response.headers?.get?.('content-type') || '').includes('json')
    ? response.json() : response.text();
};
