// Temporary local instrumentation. Enable per tab with cms-auth-debug=1.
export function authDiagnostic(event, fields) {
  if (import.meta.env?.DEV !== true) return
  try {
    if (window.sessionStorage.getItem('cms-auth-debug') === '1') console.debug('[cms auth]', event, fields)
  } catch { /* Storage may be unavailable. */ }
}

export function authResponseDiagnostic(event, response, body) {
  const id = body?.correlationId ?? body?.traceId ?? response.headers?.get('X-Correlation-ID')
  authDiagnostic(event, {
    status: response.status,
    code: /^[A-Z][A-Z0-9_]{1,63}$/.test(body?.code ?? '') ? body.code : undefined,
    correlationId: /^[A-Za-z0-9:_-]{1,100}$/.test(id ?? '') ? id : undefined,
  })
}
