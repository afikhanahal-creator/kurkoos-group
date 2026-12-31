import { useEffect, useRef, useState } from 'react'
import './PropertyMap.css'

/* ============================================================
   PropertyMap — מפת Google מעוצבת (Maps JavaScript API) בצבעי
   המותג: גווני כחול/טורקיז במקום ירוק, כבישים לבנים, מינימום
   תוויות, וסמן הנכס. דורש VITE_GOOGLE_MAPS_KEY + coords {lat,lng}.
   ============================================================ */

let mapsPromise
function loadGoogleMaps(key) {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'))
  if (window.google?.maps) return Promise.resolve(window.google.maps)
  if (mapsPromise) return mapsPromise
  mapsPromise = new Promise((resolve, reject) => {
    const cb = '__kgMapsReady'
    window[cb] = () => resolve(window.google.maps)
    // Google קורא לזה כשהמפתח לא תקין / לא מורשה / ללא billing / הגבלת domain
    window.gm_authFailure = () => {
      console.error('[המפה] Google דחה את המפתח. בדקו ב-Google Cloud: (1) Maps JavaScript API + Geocoding API מופעלים (2) Billing מופעל (3) הגבלות ה-domain של המפתח כוללות את האתר.')
      reject(new Error('gm_authFailure'))
    }
    const s = document.createElement('script')
    s.src = `https://maps.googleapis.com/maps/api/js?key=${key}&callback=${cb}&language=he&region=IL`
    s.async = true
    s.defer = true
    s.onerror = () => reject(new Error('script_load_error'))
    document.head.appendChild(s)
  })
  return mapsPromise
}

/* סגנון מפה מותג — "חום + כחול" שניהם בולטים יחד: יבשה ובלוקים בגוון חול חם,
   מים וכבישים מהירים בכחול חזק, פארקים בטורקיז — כך ששני הצבעים נראים במפה. */
const MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#eadfca' }] },                 /* בסיס — חול חם (החום) */
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5a5240' }] },         /* כיתוב — חום כהה */
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }, { weight: 3 }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#a9d2cc' }] }, /* פארקים — טורקיז (כחול-ירקרק) */
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#e6dcc6' }] }, /* טבע — חול חם */
  { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: '#ecd9bd' }] },   /* בלוקים — חום */
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: '#dcc7a3' }] },
  /* כבישים בכחול רך — כך הכחול מופיע בכל זום, על היבשה החומה (שילוב שני הצבעים) */
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#d2e6f2' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#aacde0' }] },
  { featureType: 'road', elementType: 'labels', stylers: [{ visibility: 'off' }] },        /* רחובות קטנים — בלי שמות */
  /* רחובות ראשיים — שמות גלויים */
  { featureType: 'road.arterial', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'road.arterial', elementType: 'labels.text.fill', stylers: [{ color: '#2f5366' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#a9cfe2' }] },  /* כבישים מהירים — כחול עמוק יותר */
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#84b4d0' }] },
  { featureType: 'road.highway', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#2f5366' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#4f9fc2' }] },      /* מים — כחול חזק (הכחול הבולט) */
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#07293a' }] },
]

/* סגנון מפת המשרד. מפה של "איך מגיעים" צריכה קודם כל להיות קריאה:
   שמות של כל הרחובות, גם הקטנים, כי הרחוב הקטן הוא בדיוק זה שמחפשים.
   הפלטה היא של האתר: אפור בהיר מאוד ליבשה, לבן לכבישים, נייבי לכיתוב,
   כחול רך למים, והסמן האדום הוא נקודת הצבע היחידה. בלי חול ובלי טורקיז
   של סגנון הפרויקטים, שנראים זרים על עמוד לבן. */
const OFFICE_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#f2f4f6' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#3d5462' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }, { weight: 3 }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#07293a' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#6b7885' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#e1eae4' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: '#eceff2' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: '#e0e5ea' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#f2f4f6' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#d9dfe4' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#3d5462' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e6ebef' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#cfd7de' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#07293a' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9dbe6' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#105572' }] },
]

/* variant: 'project' (ברירת המחדל, עמודי הפרויקטים, ללא שינוי) או 'office',
   מפת המשרד: סגנון בהיר, סיכה במקום קוביה, ושלט קבוע עם השם והכתובת.
   השלט קבוע ולא בריחוף כי בטלפון אין ריחוף, ושם השלט הוא כל התועלת. */
export default function PropertyMap({ lat, lng, query, label = '', sublabel = '', zoom = 15, variant = 'project' }) {
  const ref = useRef(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const key = import.meta.env.VITE_GOOGLE_MAPS_KEY
    const hasCoords = lat != null && lng != null
    if (!key) {
      console.warn('[המפה] חסר VITE_GOOGLE_MAPS_KEY ב-build. הגדירו אותו ב-Vercel ואז עשו Redeploy ללא build cache (Vite מטמיע משתנים בזמן build).')
      setFailed(true); return
    }
    if (!hasCoords && !query) { setFailed(true); return }
    let cancelled = false
    let ro = null
    let timers = []
    loadGoogleMaps(key)
      .then(async (maps) => {
        if (cancelled || !ref.current) return
        // אם אין קואורדינטות — מאתרים אותן מהכתובת (geocoding) כדי להציג את המפה המעוצבת
        let center = hasCoords ? { lat, lng } : null
        if (!center && query) {
          center = await new Promise((resolve) => {
            new maps.Geocoder().geocode({ address: query, region: 'IL' }, (res, status) => {
              if (status === 'OK' && res && res[0]) {
                const loc = res[0].geometry.location
                resolve({ lat: loc.lat(), lng: loc.lng() })
              } else resolve(null)
            })
          })
        }
        if (cancelled) return
        if (!center) { setFailed(true); return }
        const office = variant === 'office'
        const map = new maps.Map(ref.current, {
          center,
          zoom,
          styles: office ? OFFICE_STYLE : MAP_STYLE,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: 'cooperative',
          clickableIcons: false,
          backgroundColor: office ? '#f2f4f6' : '#e9f1f5',
        })
        const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
        const latLng = new maps.LatLng(center.lat, center.lng)

        // סיכת המשרד: ראש אדום, גבעול, צל, ושלט לבן קבוע עם השם והכתובת.
        // קצה הגבעול יושב בדיוק על הקואורדינטה.
        class PinMarker extends maps.OverlayView {
          onAdd() {
            const el = document.createElement('div')
            el.className = 'pm-pin'
            el.setAttribute('title', label)
            el.innerHTML =
              '<div class="pm-pin__label" dir="rtl">' +
              '<span class="pm-pin__name">' + esc(label) + '</span>' +
              (sublabel ? '<span class="pm-pin__sub">' + esc(sublabel) + '</span>' : '') +
              '</div>' +
              '<div class="pm-pin__head"></div>' +
              '<div class="pm-pin__stem"></div>' +
              '<div class="pm-pin__shadow"></div>'
            this.el = el
            this.getPanes().overlayMouseTarget.appendChild(el)
          }
          draw() {
            const proj = this.getProjection()
            if (!proj || !this.el) return
            const p = proj.fromLatLngToDivPixel(latLng)
            this.el.style.left = Math.round(p.x) + 'px'
            this.el.style.top = Math.round(p.y) + 'px'
          }
          onRemove() { if (this.el) { this.el.remove(); this.el = null } }
        }

        // סמן הנכס בעמודי הפרויקטים — קוביה תלת-ממדית + שלט מותג בריחוף.
        // מומש כ-OverlayView כדי שיהיה אלמנט DOM אמיתי (CSS 3D), לא תמונה.
        class CubeMarker extends maps.OverlayView {
          onAdd() {
            const el = document.createElement('div')
            el.className = 'pm-cube-marker'
            el.setAttribute('title', label)
            // שלט קבוע (תמיד גלוי, ממורכז) מעל הקוביה + 6 פאות הקוביה
            el.innerHTML =
              '<div class="pm-cube-label" dir="rtl">' +
              '<span class="pm-info__name">' + esc(label) + '</span>' +
              '<span class="pm-info__sep"></span>' +
              '<img class="pm-info__logo" src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" />' +
              '</div>' +
              '<div class="pm-cube">' +
              '<div></div><div></div><div></div><div></div><div></div><div></div>' +
              '</div>'
            /* לחיצה מדליקה ומכבה את הסיבוב ואת השלט. בטלפון אין ריחוף, ולכן
               בלי זה הקוביה עומדת. לחיצה במקום אחר במפה מכבה. */
            el.setAttribute('role', 'button')
            el.setAttribute('tabindex', '0')
            el.setAttribute('aria-pressed', 'false')
            const flip = (on) => { el.classList.toggle('is-on', on); el.setAttribute('aria-pressed', String(el.classList.contains('is-on'))) }
            el.addEventListener('click', (e) => { e.stopPropagation(); flip() })
            el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip() } })
            this.off = map.addListener('click', () => flip(false))
            this.el = el
            this.getPanes().overlayMouseTarget.appendChild(el)
          }
          draw() {
            const proj = this.getProjection()
            if (!proj || !this.el) return
            const p = proj.fromLatLngToDivPixel(latLng)
            // עיגול לפיקסל שלם — מונע טשטוש/ריצוד (subpixel) של השלט והקוביה
            this.el.style.left = Math.round(p.x) + 'px'
            this.el.style.top = Math.round(p.y) + 'px'
          }
          onRemove() { this.off?.remove(); if (this.el) { this.el.remove(); this.el = null } }
        }
        new (office ? PinMarker : CubeMarker)().setMap(map)

        /* ציור חוזר בכמה נקודות זמן אחרי היצירה. דפדפן בתוך אפליקציה
           (אינסטגרם, פייסבוק, וואטסאפ) פותח את העמוד בחלון שמשנה את גובהו
           ורוחבו בשניות הראשונות, אחרי שגוגל כבר מדד. הצופה שלמטה תופס
           את רוב המקרים; אלה תופסים את מה שקורה לפני שהוא נרשם. */
        const settle = () => { if (cancelled) return; maps.event.trigger(map, 'resize'); map.setCenter(center) }
        timers = [0, 400, 1500].map((ms) => setTimeout(settle, ms))

        /* גוגל מודד את גודל המיכל פעם אחת, כשהמפה נוצרת, ומצייר לפיו.
           אם המיכל משתנה אחר כך, והוא משתנה: דפדפן בתוך אפליקציה שמשנה
           את גובה החלון, סיבוב מכשיר, או שורת כתובת שנעלמת בגלילה,
           נשאר ציור בגודל הישן ומופיע פס ריק בצד. הצופה הזה מודיע לגוגל
           לצייר מחדש, ומחזיר את המרכז שלא יזוז תוך כדי. */
        if (typeof ResizeObserver !== 'undefined' && ref.current) {
          let raf = 0
          ro = new ResizeObserver(() => {
            cancelAnimationFrame(raf)
            raf = requestAnimationFrame(() => {
              if (cancelled) return
              maps.event.trigger(map, 'resize')
              map.setCenter(center)
            })
          })
          ro.observe(ref.current)
        }
      })
      .catch((e) => {
        if (!cancelled) {
          console.warn('[המפה] טעינת מפת Google נכשלה — מציג מפה רגילה במקום. סיבה:', e?.message || e)
          setFailed(true)
        }
      })
    return () => { cancelled = true; ro?.disconnect(); timers.forEach(clearTimeout) }
  }, [lat, lng, query, zoom, label, sublabel, variant])

  // נפילה-לאחור: אם ה-Maps JS API לא זמין/מאופשר — embed רגיל (לא ריק)
  if (failed) {
    // בלי קואורדינטות (למשל מפת המשרד, שמוגדרת לפי כתובת) חיפוש לפי
    // lat,lng היה מייצר q=undefined,undefined ומפה ריקה. לכן נופלים לכתובת.
    const q = lat != null && lng != null ? `${lat},${lng}` : encodeURIComponent(query || '')
    const src = `https://www.google.com/maps?q=${q}&z=${zoom}&output=embed`
    return <iframe className="property-map" title={label} src={src} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
  }
  /* dir="ltr" על מיכל המפה: גוגל ממקם אריחים ופקדים לפי left/top, ומיכל
     בכיוון ימין-לשמאל הוא המקור הקלאסי למפה שנחתכת בצד או זזה. השלטים
     שבתוך הסמנים מצהירים rtl בעצמם, כך שהעברית בהם לא נפגעת. */
  return <div ref={ref} className="property-map" role="img" aria-label={label} dir="ltr" />
}
