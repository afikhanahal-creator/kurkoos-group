import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import astryx, { kitFiles } from './scripts/astryx-css.mjs'

/* Astryx in two parts: what the students' app uses, and what only the management adds to it */
const APP_KIT = await kitFiles('Student'), OFFICE_KIT = await kitFiles('Office')

// https://vite.dev/config/
export default defineConfig({
  /* Tailwind is used by the price quotes only (src/pages/quotes/quotes.css); it ignores every CSS file that does not import it */
  plugins: [astryx(), react(), tailwindcss()],
  server: {
    port: 5173,
    open: true,
  },
  build: {
    rollupOptions: {
      /* five pages: the public site, and four that load none of its code: finance, price quotes, project budgets and the students' academy */
      input: { main: 'index.html', finance: 'finance-app.html', quotes: 'quotes-app.html', budget: 'budget-app.html', academy: 'academy-app.html' },
      output: {
        /* קוד-ספליטינג מפורש:
           - ספריות-ליבה משותפות (React/Router, framer-motion, Supabase) יוצאות
             לצ'אנקים ייעודיים עם caching ארוך-טווח. בלעדיהם Rollup עלול לקבע
             מודולים משותפים בתוך צ'אנק האדמין — מה שגרם ל-entry הציבורי לייבא
             סטטית את האדמין (modulepreload + CSS חוסם-רינדור בכל ביקור!).
           - כל קוד האדמין (כולל עורך התמונות הכבד) בצ'אנק נפרד שנטען רק לפי
             דרישה. שאר ה-node_modules (כמו @imgly) נשארים בברירת המחדל של
             Rollup כדי שמודולים שנטענים דינמית לא ייגררו לטעינה מוקדמת. */
        manualChunks(id) {
          /* מודולים וירטואליים של Vite (preload-helper, commonjs-helpers) משותפים
             לכל הצ'אנקים — מוצמדים ל-vendor-react (הצ'אנק העמוק ביותר שכולם
             מייבאים) כדי שלא ייווצר מעגל-ייבוא בין צ'אנקים (shared⇄vendor-react),
             שגורם לשגיאת אתחול (TDZ) ולמסך לבן. */
          /* חוץ מהעטיפות ש-Vite יוצר לספריות CommonJS כבדות שנטענות רק לפי דרישה (lottie-web, utif ו-pako שלו):
             העטיפה שלהן מתחילה גם היא ב-\0, והכלל הזה גרר את הספריות עצמן (כ-250KB) לתוך vendor-react,
             כלומר לכל ביקור באתר ובמערכת הכספים. הן נשארות בצ'אנק העצל של מי שמייבא אותן. */
          if (id.startsWith('\0') && /[\\/]node_modules[\\/](lottie-web|utif|pako)[\\/]/.test(id)) return undefined
          if (/virtual:astryx\/(Student|words)|components\/astryx\/kit\.css/.test(id) || APP_KIT.has(id.split('?')[0])) return 'astryx'
          if (id.includes('virtual:astryx/Office') || OFFICE_KIT.has(id.split('?')[0])) return 'astryx-office'
          if (id.startsWith('\0') || id.includes('vite/preload-helper')) return 'vendor-react'
          if (id.includes('node_modules')) {
            if (id.includes('framer-motion')) return 'vendor-motion'
            if (id.includes('@supabase/')) return 'vendor-supabase'
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/.test(id)) return 'vendor-react'
            return undefined
          }
          /* מודולים משותפים לאתר ולאדמין (מילוני i18n, lib) מקובעים לצ'אנק 'shared' —
             אחרת Rollup עלול לשבץ אותם בתוך צ'אנק האדמין ולגרור אותו לכל ביקור. */
          /* the Supabase client and the sign-in hook travel with the Supabase library, not with the site's shared chunk
             (dictionaries, helpers): the finance page needs only these two */
          if (/\/src\/lib\/(supabase|useAuth)\.js$/.test(id)) return 'vendor-supabase'
          /* רשימת הסרטונים לסושיאל משמשת רק את האדמין: בלי השורה הזו כל גולש באתר היה מוריד אותה (כ-10KB) */
          if (id.includes('/src/lib/socialVideos/')) return 'admin'
          /* מרכז הידע: האדמין ועמוד השיתוף בלבד */
          if (id.includes('/src/lib/library/') || id.includes('/src/pages/library/') || id.includes('/src/lib/academy/')) return 'library'
          if (id.includes('/src/pages/academy/')) return 'academy'
          if (id.includes('/src/lib/') || id.includes('/src/i18n/')) return 'shared'
          /* נתוני האתר, hooks ורכיבי UI שגם האדמין משתמש בהם. בלי השורות האלה
             Rollup שיבץ אותם בצ'אנק האדמין, וכל גולש באתר הוריד את כל קוד ה-CSS
             וה-JS של האדמין לפני שראה את העמוד (כ-250KB, כ-15 שניות ברשת איטית). */
          if (/\/src\/data\/(activities|testimonials|logos|projects|divisions|executionGallery|villasPage)\.js$/.test(id)) return 'site-data'
          if (id.includes('/src/components/ui/Toaster')) return 'shared'
          /* משותפים לכתבות, לעמוד הביצוע ולאדמין: בלי שם משלהם הם נדבקו לצ'אנק האדמין, וכל כתבה הורידה אותו (כ-280KB).
             scripts/check-bundle.mjs מכשיל את הבנייה אם זה חוזר */
          if (id.includes('/src/components/ui/ArticleCover') || id.includes('/src/data/executionShowcase')) return 'article-cover'
          /* the management of the academy and its Astryx components: only when the tab opens */
          if (/\/src\/pages\/admin\/Academy(Tab|Parts|Bank)\.jsx/.test(id)) return 'admin-academy'
          if (id.includes('/src/pages/admin/') || id.includes('/src/components/admin/')) return 'admin'
        },
      },
    },
  },
})
