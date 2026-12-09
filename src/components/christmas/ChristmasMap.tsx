'use client'

import { useEffect, useRef, useState } from 'react'
import type { PublicChristmasEntry } from '@/lib/christmas-queries'

interface ChristmasMapProps {
  entries: PublicChristmasEntry[]
  selectedId: string | null
  onSelect: (id: string) => void
}

const SCRIPT_ID = 'google-maps-christmas-script'
const MORENO_VALLEY_CENTER = { lat: 33.9425, lng: -117.2297 }
const LOAD_TIMEOUT_MS = 15_000

declare global {
  interface Window {
    __movalChristmasMapsReady?: () => void
  }
}

// Evergreen "night" map style.
const NIGHT_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#07160f' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#07160f' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8fb8a1' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#f5c451' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#10301f' }, { visibility: 'on' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#16352a' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#0c2119' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#2b6b4a' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#ffe7a3' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#040d12' }] },
]

/** A decorated tree pin. Glow + star when the house is selected. */
function treeIcon(selected: boolean): string {
  const size = selected ? 54 : 42
  const glow = selected ? '<circle cx="24" cy="22" r="21" fill="#f5c451" opacity="0.22"/>' : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">${glow}
<path d="M24 8l2.6 5.2 5.7.8-4.1 4 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.1-4 5.7-.8z" fill="#f5c451"/>
<path d="M24 17l9 12h-18z" fill="#1f8a4c"/>
<path d="M24 23l11 14H13z" fill="#166b3b"/>
<rect x="22" y="37" width="4" height="5" rx="1" fill="#7a4a21"/>
<circle cx="19" cy="29" r="1.3" fill="#ff5252"/><circle cx="28" cy="31" r="1.3" fill="#ffd166"/><circle cx="24" cy="34" r="1.3" fill="#4fc3f7"/>
</svg>`
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg)
}

export function ChristmasMap({ entries, selectedId, onSelect }: ChristmasMapProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  const mapRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapObj = useRef<any>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markers = useRef<Map<string, any>>(new Map())
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const infoWindow = useRef<any>(null)
  const fitted = useRef(false)
  const onSelectRef = useRef(onSelect)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [msg, setMsg] = useState('Untangling the lights…')
  const [mapVersion, setMapVersion] = useState(0)

  useEffect(() => { onSelectRef.current = onSelect }, [onSelect])

  // Load the Maps script + create the map once.
  useEffect(() => {
    if (!apiKey) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMsg('Map unavailable (no API key configured).')
      setStatus('error')
      return
    }
    let cancelled = false
    const timeout = setTimeout(() => {
      if (cancelled) return
      setMsg('The map took too long to load.')
      setStatus('error')
    }, LOAD_TIMEOUT_MS)

    function init() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const g = (window as any).google
      if (cancelled || !g?.maps?.Map || !mapRef.current) return
      clearTimeout(timeout)
      mapObj.current = new g.maps.Map(mapRef.current, {
        center: MORENO_VALLEY_CENTER,
        zoom: 12,
        styles: NIGHT_STYLE,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        clickableIcons: false,
        gestureHandling: 'greedy',
      })
      infoWindow.current = new g.maps.InfoWindow()
      setStatus('ready')
      setMapVersion((v) => v + 1)
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((window as any).google?.maps?.Map) {
      init()
    } else {
      window.__movalChristmasMapsReady = init
      if (!document.getElementById(SCRIPT_ID)) {
        const script = document.createElement('script')
        script.id = SCRIPT_ID
        script.src =
          `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
          `&v=weekly&callback=__movalChristmasMapsReady`
        script.async = true
        script.onerror = () => {
          clearTimeout(timeout)
          setMsg('The map failed to load.')
          setStatus('error')
        }
        document.head.appendChild(script)
      }
    }
    return () => {
      cancelled = true
      clearTimeout(timeout)
    }
  }, [apiKey])

  // Sync markers with entries.
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).google
    const map = mapObj.current
    if (status !== 'ready' || !g?.maps || !map) return

    const seen = new Set<string>()
    const bounds = new g.maps.LatLngBounds()
    let hasAny = false
    for (const e of entries) {
      if (e.latitude == null || e.longitude == null) continue
      seen.add(e.id)
      hasAny = true
      const pos = { lat: e.latitude, lng: e.longitude }
      bounds.extend(pos)
      const existing = markers.current.get(e.id)
      if (existing) {
        existing.setPosition(pos)
        existing.setTitle(e.displayName)
      } else {
        const m = new g.maps.Marker({
          map,
          position: pos,
          title: e.displayName,
          icon: { url: treeIcon(false), scaledSize: new g.maps.Size(42, 42), anchor: new g.maps.Point(21, 38) },
        })
        m.addListener('click', () => onSelectRef.current(e.id))
        markers.current.set(e.id, m)
      }
    }
    for (const [id, m] of markers.current) {
      if (!seen.has(id)) {
        m.setMap(null)
        markers.current.delete(id)
      }
    }
    if (hasAny && !fitted.current) {
      fitted.current = true
      map.fitBounds(bounds, 60)
      g.maps.event.addListenerOnce(map, 'idle', () => {
        if (map.getZoom() > 15) map.setZoom(15)
      })
    }
  }, [entries, status, mapVersion])

  // Highlight the selected home.
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).google
    const map = mapObj.current
    if (status !== 'ready' || !g?.maps || !map) return
    for (const [id, m] of markers.current) {
      const sel = id === selectedId
      const size = sel ? 54 : 42
      m.setIcon({ url: treeIcon(sel), scaledSize: new g.maps.Size(size, size), anchor: new g.maps.Point(size / 2, size * 0.9) })
      m.setZIndex(sel ? 999 : 1)
    }
    const entry = entries.find((e) => e.id === selectedId)
    if (entry && entry.latitude != null && entry.longitude != null) {
      map.panTo({ lat: entry.latitude, lng: entry.longitude })
      if ((map.getZoom() ?? 0) < 14) map.setZoom(14)
      const wrap = document.createElement('div')
      wrap.style.cssText = 'font-family:system-ui,sans-serif;color:#0a2418;max-width:220px'
      const title = document.createElement('div')
      title.style.cssText = 'font-weight:700;font-size:14px'
      title.textContent = entry.displayName
      const sub = document.createElement('div')
      sub.style.cssText = 'font-size:12px;margin-top:2px;color:#2c6047'
      sub.textContent = `${entry.locationLabel ?? ''} · ${entry.votes} vote${entry.votes === 1 ? '' : 's'}`
      wrap.append(title, sub)
      infoWindow.current?.setContent(wrap)
      const marker = markers.current.get(entry.id)
      if (marker) infoWindow.current?.open({ map, anchor: marker })
    } else {
      infoWindow.current?.close()
    }
  }, [selectedId, entries, status])

  return (
    <div className="relative w-full h-full min-h-[320px] rounded-2xl overflow-hidden border border-[#0f2b21] bg-[#07160f] shadow-[0_10px_30px_rgba(20,52,42,0.12)]">
      <div ref={mapRef} className="absolute inset-0" />
      {status !== 'ready' && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-[#cfe3d6] pointer-events-none">
          {msg}
        </div>
      )}
    </div>
  )
}
