import { useEffect, useState } from 'react'
import { platformLogoUpdated, platformLogoUrl } from '../api/apiEndpoints.js'

function savedVersion() {
  try { return localStorage.getItem(platformLogoUpdated) || '' } catch { return '' }
}

const logoSource = version => platformLogoUrl && (version ? `${platformLogoUrl}?v=${encodeURIComponent(version)}` : platformLogoUrl)

export default function PlatformLogo({ fallback, className, alt = '' }) {
  const [source, setSource] = useState(() => logoSource(savedVersion()))

  useEffect(() => {
    const refreshLogo = () => setSource(logoSource(savedVersion() || Date.now()))
    const refreshFromStorage = event => {
      if (event.key === platformLogoUpdated) setSource(logoSource(event.newValue))
    }
    window.addEventListener(platformLogoUpdated, refreshLogo)
    window.addEventListener('storage', refreshFromStorage)
    return () => {
      window.removeEventListener(platformLogoUpdated, refreshLogo)
      window.removeEventListener('storage', refreshFromStorage)
    }
  }, [])

  return source
    ? <img className={className} src={source} alt={alt} onError={() => setSource(current => current === source ? '' : current)} />
    : fallback
}
