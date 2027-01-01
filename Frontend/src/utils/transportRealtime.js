import { API_BASE_URL } from '../api/apiEndpoints'
import { getAccessToken } from '../auth/auth'

const RS = '\x1e'

export function openStreetMapEmbedUrl(latitude, longitude) {
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return ''
  const d = 0.015
  return `https://www.openstreetmap.org/export/embed.html?bbox=${(lng - d).toFixed(5)},${(lat - d).toFixed(5)},${(lng + d).toFixed(5)},${(lat + d).toFixed(5)}&layer=mapnik&marker=${lat.toFixed(6)},${lng.toFixed(6)}`
}

export function subscribeTransportHub({ collegeId, onLocation, onNotification }) {
  const token = getAccessToken()
  if (!collegeId || !token || typeof WebSocket === 'undefined') return () => {}

  let ws = null
  let closed = false

  const base = API_BASE_URL || window.location.origin
  const negotiateUrl = `${base.replace(/\/$/, '')}/hubs/transport/negotiate?negotiateVersion=1`

  fetch(negotiateUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
    .then(res => (res.ok ? res.json() : null))
    .then(info => {
      if (closed || !info?.connectionToken) return
      const wsBase = base.replace(/^http/i, 'ws').replace(/\/$/, '')
      const url = `${wsBase}/hubs/transport?id=${encodeURIComponent(info.connectionToken)}&access_token=${encodeURIComponent(token)}`
      ws = new WebSocket(url)
      ws.onopen = () => {
        ws.send(`${JSON.stringify({ protocol: 'json', version: 1 })}${RS}`)
        ws.send(`${JSON.stringify({ type: 1, target: 'JoinCollegeGroup', arguments: [Number(collegeId)] })}${RS}`)
      }
      ws.onmessage = evt => {
        const frames = String(evt.data || '').split(RS).filter(Boolean)
        for (const frame of frames) {
          try {
            const msg = JSON.parse(frame)
            if (msg.type === 1 && msg.target === 'TransportLocationUpdated' && msg.arguments?.[0]) {
              onLocation?.(msg.arguments[0])
            } else if (msg.type === 1 && msg.target === 'TransportNotification' && msg.arguments?.[0]) {
              onNotification?.(msg.arguments[0])
            }
          } catch {
            // ignore non-JSON keepalive frames
          }
        }
      }
    })
    .catch(() => {})

  return () => {
    closed = true
    try { ws?.close() } catch {}
  }
}
