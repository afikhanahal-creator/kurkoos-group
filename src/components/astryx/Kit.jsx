import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import he from 'virtual:astryx/words.js'
const WORDS = { 'he-IL': he }

/** Everything of Astryx sits inside this: the Kurkoos theme, in Hebrew, from right to left.
    Astryx's own <Theme> is not used: at the top of a page it writes the theme on <html>, and the admin and the site would change with it */
export default function Kit({ className = '', children }) {
  return <InternationalizationProvider locale="he-IL" dir="rtl" messages={WORDS}><div className={`kx ${className}`} data-astryx-theme="kurkoos" dir="rtl">{children}</div></InternationalizationProvider>
}
