/* Where a parcel is, by gush and helka, and a link that opens GovMap on it. GovMap (the government map) has no documented link by gush and helka: a link with the words alone often stays on the map of
   the whole country (checked 2026-12-28), and only a link with coordinates always lands. So we ask its own search for the point, turn it into the Israeli grid, and build the link. Only two numbers go out */
const A = 6378137, F = 1 / 298.257223563, E2 = 2 * F - F * F, EP2 = E2 / (1 - E2), D = Math.PI / 180, MERC = 20037508.342789244
const LAT0 = (31 + 44 / 60 + 3.817 / 3600) * D, LON0 = (35 + 12 / 60 + 16.261 / 3600) * D, K0 = 1.0000067, FE = 219529.584, FN = 626907.39
const arc = (p) => A * ((1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256) * p - (3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * p) + (15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * p) - (35 * E2 ** 3 / 3072) * Math.sin(6 * p))
/* GovMap itself moves between the world's datum and the Israeli one by (-48, 55, 52) metres. A more exact shift lands some 80 metres away on its map, so we use its own */
function shift(lat, lon) {
  const n = A / Math.sqrt(1 - E2 * Math.sin(lat) ** 2), x = n * Math.cos(lat) * Math.cos(lon) + 48, y = n * Math.cos(lat) * Math.sin(lon) - 55, z = n * (1 - E2) * Math.sin(lat) - 52, p = Math.hypot(x, y)
  let f = Math.atan2(z, p * (1 - E2)); for (let i = 0; i < 5; i++) f = Math.atan2(z + E2 * (A / Math.sqrt(1 - E2 * Math.sin(f) ** 2)) * Math.sin(f), p)
  return [f, Math.atan2(y, x)]
}
/** Web Mercator, as the search answers, to the Israeli grid as GovMap counts it, for its link */
export function toItm(mx, my) {
  const lat0 = 2 * Math.atan(Math.exp((my / MERC) * Math.PI)) - Math.PI / 2, lon0 = (mx / MERC) * Math.PI
  if (!(lat0 > 29.3 * D && lat0 < 33.5 * D && lon0 > 34.1 * D && lon0 < 35.95 * D)) return null
  const [lat, lon] = shift(lat0, lon0)
  const n = A / Math.sqrt(1 - E2 * Math.sin(lat) ** 2), t = Math.tan(lat) ** 2, c = EP2 * Math.cos(lat) ** 2, a = (lon - LON0) * Math.cos(lat)
  return [FE + K0 * n * (a + (1 - t + c) * a ** 3 / 6 + (5 - 18 * t + t ** 2 + 72 * c - 58 * EP2) * a ** 5 / 120), FN + K0 * (arc(lat) - arc(LAT0) + n * Math.tan(lat) * (a ** 2 / 2 + (5 - t + 9 * c + 4 * c ** 2) * a ** 4 / 24 + (61 - 58 * t + t ** 2 + 600 * c - 330 * EP2) * a ** 6 / 720))].map((x) => Math.round(x * 100) / 100)
}
const name = (g, h) => `גוש ${g} חלקה ${h}`, exact = (x, g, h) => { const m = /^\s*גוש\s+(\d+)\s+חלקה\s+(\d+)\s*$/.exec(x?.text || ''); return !!m && +m[1] === g && +m[2] === h }
export const mapUrl = (g, h, at) => `https://www.govmap.gov.il/?${at ? `c=${at[0]},${at[1]}&z=12&` : ''}lay=21,15&q=${encodeURIComponent(name(g, h))}`
/** { found: true, near: [], url } | { found: false, near: [helka], url: null } | { found: null, url } when the map did not answer: then the link opens its search */
export async function findParcel(g, h, get = fetch) {
  try {
    const r = await get('https://www.govmap.gov.il/api/search-service/autocomplete', { method: 'POST', signal: AbortSignal.timeout(7000), headers: { 'Content-Type': 'application/json', Origin: 'https://www.govmap.gov.il', Referer: 'https://www.govmap.gov.il/', 'User-Agent': 'Mozilla/5.0' }, body: JSON.stringify({ searchText: name(g, h), language: 'he', isAccurate: false, maxResults: 10 }) })
    if (!r.ok) throw new Error(String(r.status))
    const b = await r.json(); if (!Array.isArray(b?.results) && !Array.isArray(b?.suggestions)) throw new Error('shape')
    const all = [...(b.results || []), ...(b.suggestions || [])], hit = all.find((x) => exact(x, g, h)), p = /POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)/i.exec(hit?.shape || ''), at = p && toItm(+p[1], +p[2])
    if (hit) return { found: true, near: [], url: mapUrl(g, h, at) }
    const near = [...new Set(all.map((x) => /^\s*גוש\s+(\d+)\s+חלקה\s+(\d+)\s*$/.exec(x?.text || '')).filter((m) => m && +m[1] === g).map((m) => +m[2]))].slice(0, 3).sort((x, y) => x - y)
    return { found: false, near, url: null }
  } catch { return { found: null, near: [], url: mapUrl(g, h, null) } }
}
