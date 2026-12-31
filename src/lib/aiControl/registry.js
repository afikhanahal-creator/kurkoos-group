// Every operation that can cost money, as found in the mapping of 2026-12-22 (docs/ai-control/README.md, "המיפוי").
// The ids are stable: usage rows, alerts and the change log point at them. The server writes a missing one into ai_jobs
// (never overwriting what the owner changed there); an id that arrives in a usage row and is not here is registered
// by the database as "unassigned" (supabase/ai_control.sql, ai_register_unknown).
//
// trigger_schedule is the cron of the REAL trigger, in UTC for Vercel / pg_cron / GitHub, in Israel time for the local tasks.
// monitored: yes = every call is recorded with tokens and cost; partial = runs or cost only; no = not recorded yet (why: `gap`).

export const SYSTEMS = {
  KG: 'קורקוס גרופ (אתר + אדמין)',
  AF: 'אפיק הנחל (אתר + CRM)',
  PC: 'מחשב המשרד (מקומי)',
  CL: 'Claude בענן',
  SO: "סולאיה (צ'אטבוט)",
  EXT: 'מערכות חיצוניות',
}

const kg = (id, project, name, o = {}) => ({ id, system: SYSTEMS.KG, project, name, ...o })
const af = (id, name, o = {}) => ({ id, system: SYSTEMS.AF, project: o.project || 'אפיק הנחל CRM', name, provider: 'anthropic', kind: 'on_demand', trigger: 'on_demand', monitored: 'yes', ...o })
const so = (id, name, o = {}) => ({ id, system: SYSTEMS.SO, project: 'סולאיה', name, provider: 'anthropic', kind: 'on_demand', trigger: 'on_demand', monitored: 'yes', ...o })
// tasks that run in Claude's cloud (claude.ai/code › scheduled). The cloud shows when a task ran, not how many tokens it used.
// trigger 'claude_scheduled' as the local ones: both are paused and rescheduled in the Claude app.
const cloud = (id, project, name, o = {}) => ({ id, system: SYSTEMS.CL, project, name, kind: 'agent', provider: 'claude-code', trigger: 'claude_scheduled', monitored: 'no', gap: 'רץ בענן של Claude, שמראה מתי המשימה רצה אבל לא כמה טוקנים צרכה', ...o })
const pc = (id, project, name, o = {}) => ({ id, system: SYSTEMS.PC, project, name, ...o })

export const REGISTRY = [
  // ---- Kurkoos: finance (KURKOOS FINANCE AI) ----
  kg('KG-FIN-SCANTICK', 'הנהלת חשבונות', 'סריקת מייל, וואטסאפ ו-Drive + קריאת חשבוניות', { kind: 'agent', provider: 'anthropic', model: 'claude-haiku-5-5 → sonnet-5-5 → opus-5-5', trigger: 'pg_cron', trigger_schedule: '* * * * *', trigger_ref: 'finance-scan-tick', critical: true, monitored: 'yes', description: 'כל דקה: Drive, השלמת וואטסאפ, מייל חדש (כל 15 דק׳), השומר (כל 20 דק׳), דוחות מתוזמנים, וקריאת מסמכים ע"י Claude' }),
  kg('KG-FIN-NIGHTLY', 'הנהלת חשבונות', 'בדיקת לילה: ניסיונות חוזרים ואיסוף', { kind: 'cron', provider: 'anthropic', model: 'claude-sonnet-5-5', trigger: 'vercel_cron', trigger_schedule: '23 0 * * *', trigger_ref: '/api/finance?action=cron', critical: true, monitored: 'yes' }),
  kg('KG-FIN-MORNING', 'הנהלת חשבונות', 'דוח בוקר ותיקון מסמכים תקועים', { kind: 'cron', provider: 'anthropic', model: 'claude-haiku-5-5', trigger: 'vercel_cron', trigger_schedule: '57 4 * * *', trigger_ref: '/api/finance?action=morning', critical: false, monitored: 'yes' }),
  kg('KG-FIN-WHATSAPP', 'הנהלת חשבונות', 'קבלת מסמכים מוואטסאפ (Webhook)', { kind: 'webhook', provider: 'anthropic', model: 'claude-haiku-5-5', trigger: 'webhook', critical: true, monitored: 'yes' }),
  kg('KG-FIN-DRIVEHOOK', 'הנהלת חשבונות', 'התראות שינוי מ-Google Drive (Webhook)', { kind: 'webhook', provider: 'google', trigger: 'webhook', monitored: 'partial', description: 'קריאות Drive API: ללא עלות טוקנים' }),
  kg('KG-FIN-APP', 'הנהלת חשבונות', 'פעולות במסך: העלאה, "קריאה מחדש", ייצוא', { kind: 'on_demand', provider: 'anthropic', model: 'claude-haiku-5-5 → sonnet-5-5 → opus-5-5', trigger: 'on_demand', monitored: 'yes' }),
  kg('KG-FIN-ASSISTANT', 'הנהלת חשבונות', 'העוזר החכם בהנהלת החשבונות', { kind: 'on_demand', provider: 'anthropic', model: 'claude-opus-5-5', trigger: 'on_demand', monitored: 'yes' }),
  // ---- Kurkoos: budget / quotes ----
  kg('KG-BUD-CRON', 'ניהול תקציב', 'תזכורות וואטסאפ יומיות לתשלומים', { kind: 'cron', provider: 'green-api', trigger: 'vercel_cron', trigger_schedule: '7 5 * * *', trigger_ref: '/api/budget?action=cron', monitored: 'partial', description: 'הודעות וואטסאפ דרך Green API (מנוי, לא לפי טוקנים)' }),
  kg('KG-BUD-APP', 'ניהול תקציב', 'קריאת מסמכים וייבוא חכם בתקציב', { kind: 'on_demand', provider: 'anthropic', model: 'claude-haiku-5-5 → sonnet-5-5', trigger: 'on_demand', monitored: 'yes' }),
  kg('KG-QUOTES-OCR', 'הצעות מחיר', 'קריאת כתב יד והצעות מחיר', { kind: 'on_demand', provider: 'anthropic', model: 'claude-opus-5-5', trigger: 'on_demand', monitored: 'yes' }),
  // ---- Kurkoos: content engine & site ----
  kg('KG-ENGINE-CLAUDE', 'מנוע התוכן', 'בקשה לעורך / שיפור פרומפט (Claude)', { kind: 'on_demand', provider: 'anthropic', model: 'claude-sonnet-5-5', trigger: 'on_demand', monitored: 'yes' }),
  kg('KG-ENGINE-IMAGE', 'מנוע התוכן', 'סטודיו התמונות (gpt-image-1)', { kind: 'on_demand', provider: 'openai', model: 'gpt-image-1', trigger: 'on_demand', monitored: 'yes' }),
  kg('KG-ENGINE-VIDEO', 'מנוע התוכן', 'יצירת וידאו מפרומפט (Sora / Veo)', { kind: 'on_demand', provider: 'openai', model: 'sora-2', trigger: 'on_demand', monitored: 'yes' }),
  kg('KG-ENGINE-TTS', 'מנוע התוכן', 'הקראה (TTS)', { kind: 'on_demand', provider: 'openai', model: 'gpt-4o-mini-tts', trigger: 'on_demand', monitored: 'partial', gap: 'OpenAI לא מחזיר שימוש ל-TTS: נספרים תווים, העלות חסרה' }),
  kg('KG-ENGINE-TRANSCRIBE', 'מנוע התוכן', 'תמלול וידאו (Whisper)', { kind: 'on_demand', provider: 'openai', model: 'whisper-1', trigger: 'on_demand', monitored: 'yes' }),
  kg('KG-ADMIN-IMAGE', 'אדמין האתר', 'יצירת תמונה בעורך (DALL·E 3)', { kind: 'on_demand', provider: 'openai', model: 'dall-e-3', trigger: 'on_demand', monitored: 'yes' }),
  kg('KG-ARTICLE-IMAGES', 'מאמרים', 'סוכן תמונות למאמרים', { kind: 'cron', provider: 'anthropic', model: 'claude-haiku-5-5 + dall-e-3', trigger: 'vercel_cron', trigger_schedule: '40 6 * * *', trigger_ref: '/api/article-images', monitored: 'yes' }),
  kg('KG-INDEXNOW', 'SEO', 'דיווח עמודים חדשים ל-Bing (IndexNow)', { kind: 'cron', provider: 'indexnow', trigger: 'vercel_cron', trigger_schedule: '17 5 * * *', trigger_ref: '/api/indexnow', monitored: 'partial', description: 'חינמי' }),
  kg('KG-METRICOOL', 'רשתות חברתיות', 'תזמון פוסטים ב-Metricool', { kind: 'on_demand', provider: 'metricool', trigger: 'on_demand', monitored: 'partial', description: 'לפי מנוי' }),
  kg('KG-SOCIAL-PUBLISH', 'רשתות חברתיות', 'פרסום ישיר לפייסבוק/אינסטגרם', { kind: 'cron', provider: 'meta', trigger: 'pg_cron', trigger_schedule: '*/5 * * * *', trigger_ref: 'social-publish', monitored: 'partial', description: 'Edge Function social: קריאות Meta Graph, ללא טוקנים של AI' }),
  kg('KG-SOCIAL-VIDEOS', 'רשתות חברתיות', 'סרטונים לסושיאל: רישום תאריכי הפרסום', { kind: 'cron', provider: 'meta', trigger: 'vercel_cron', trigger_schedule: '11 6,7,8,9,10,11,12,13,14,15,16,17,18,19,20 * * *', trigger_ref: '/api/social-videos', monitored: 'partial', description: 'קורא מה פורסם בעמודים של קורקוס (פייסבוק, אינסטגרם, טיקטוק, יוטיוב). שולח וואטסאפ כשמשהו מתוזמן לא עלה. רק קריאה, חינמי, ללא טוקנים של AI' }),
  kg('KG-DM-QUEUE', 'הודעות', 'תור הודעות ותגובות אינסטגרם/פייסבוק', { kind: 'cron', provider: 'meta', trigger: 'pg_cron', trigger_schedule: '*/5 * * * *', trigger_ref: 'dm-queue', monitored: 'partial', description: 'Edge Function dm: קריאות Meta Graph' }),
  // ---- Kurkoos: weekly article agents (GitHub Actions) ----
  kg('KG-GH-YAZAMUT', 'מאמרים', 'כתבת השבוע: יזמות נדל"ן', { kind: 'workflow', provider: 'anthropic', trigger: 'github_actions', trigger_schedule: '0 5 * * 0', trigger_ref: '.github/workflows/weekly-article.yml', monitored: 'yes' }),
  kg('KG-GH-BROKERAGE', 'מאמרים', 'כתבת השבוע: המדריך לרוכש ולמוכר', { kind: 'workflow', provider: 'anthropic', trigger: 'github_actions', trigger_schedule: '30 5 * * 0', trigger_ref: '.github/workflows/weekly-brokerage.yml', monitored: 'yes' }),
  kg('KG-GH-CONSTRUCTION', 'מאמרים', 'כתבת השבוע: ביצוע ובנייה', { kind: 'workflow', provider: 'anthropic', trigger: 'github_actions', trigger_schedule: '10 5 * * 0', trigger_ref: '.github/workflows/weekly-construction.yml', monitored: 'yes' }),
  kg('KG-GH-SUPERVISION', 'מאמרים', 'כתבת השבוע: פיקוח בנייה', { kind: 'workflow', provider: 'anthropic', trigger: 'github_actions', trigger_schedule: '20 5 * * 0', trigger_ref: '.github/workflows/weekly-supervision.yml', monitored: 'yes' }),
  kg('KG-GH-MENTOR', 'מאמרים', 'כתבת השבוע: מדריך המנטור', { kind: 'workflow', provider: 'anthropic', trigger: 'github_actions', trigger_schedule: '40 5 * * 0', trigger_ref: '.github/workflows/weekly-mentorguide.yml', monitored: 'yes' }),
  kg('KG-VIDEO-LOCAL', 'וידאו', 'מנוע הווידאו המקומי (Gemini TTS, OpenAI)', { kind: 'local', provider: 'google', model: 'gemini tts', trigger: 'on_demand', monitored: 'partial', gap: 'סקריפטי הקריינות והתמלול מדווחים קריאות, תווים וטוקנים. המחיר של רוב השירותים האלה לא ידוע' }),

  // ---- Afik Hanahal (its own Vercel + Supabase; every call goes through lib/ai-usage.js recordAiUsage) ----
  af('AF-LEAD-ANALYZE', 'ניתוח ליד', { model: 'claude-opus-5-5' }),
  af('AF-LEAD-RESEARCH', 'מחקר ליד (עם חיפוש ברשת)', { model: 'claude-opus-5-5' }),
  af('AF-CALLBACK-TIME', 'קריאת זמן חזרה מהשיחה (אוטומטי)', { model: 'claude-haiku-5-5', kind: 'agent', trigger: 'webhook' }),
  af('AF-NAME-PROOF', 'הגהת שמות (אוטומטי)', { model: 'claude-haiku-5-5', kind: 'agent', trigger: 'webhook' }),
  af('AF-WA-INTEL', 'ניתוח שיחות וואטסאפ', { model: 'claude-haiku-5-5', kind: 'agent', trigger: 'webhook' }),
  af('AF-CHAT-SUMMARY', 'סיכום שיחה', { model: 'claude-opus-5-5' }),
  af('AF-DOC-EXTRACT', 'קריאת מסמכים', { model: 'claude-opus-5-5' }),
  af('AF-ASSET-CLASSIFY', 'סיווג נכסים', { model: 'claude-opus-5-5' }),
  af('AF-MARKET-TITLES', 'כותרות למרקטפלייס', { model: 'claude-opus-5-5' }),
  af('AF-MARKETING-ANGLES', 'טיוטות שיווק (אוטומטי)', { model: 'claude-opus-5-5', kind: 'agent' }),
  af('AF-SEO-AI', 'בדיקת SEO שבועית', { model: 'claude-opus-5-5', kind: 'cron' }),
  af('AF-PROBE', 'בדיקת חיבור Claude', { model: 'claude-haiku-5-5' }),
  af('AF-WA-REPLY', 'בוט וואטסאפ (api/whatsapp.js)', { model: 'claude-haiku-4-5', kind: 'webhook', trigger: 'webhook' }),
  af('AF-VOICE', 'עיבוד הודעות קוליות', { model: 'claude-opus-5-5' }),
  af('AF-PROPERTY-TEXT', 'טקסטים לנכסים', { monitored: 'partial', gap: 'קריאות שהדפדפן שולח ישר לשרת Render לא נמדדות' }),
  af('AF-TRANSCRIBE', 'תמלול (gpt-4o-transcribe)', { provider: 'openai', model: 'gpt-4o-transcribe', monitored: 'partial', gap: 'כשהתמלול עובר דרך ElevenLabs נספרת הקריאה, והעלות לא ידועה' }),
  af('AF-CRON-WARM', 'חימום יומי', { provider: 'vercel', kind: 'cron', trigger: 'vercel_cron', trigger_schedule: '30 5 * * *', monitored: 'no', model: null }),
  af('AF-CRON-ROTATE', 'סבב יומי', { provider: 'vercel', kind: 'cron', trigger: 'vercel_cron', trigger_schedule: '5 6 * * *', monitored: 'no', model: null }),

  // ---- The office computer: Claude Code (the subscription, not the API key) ----
  pc('PC-CC-MARKETPLACE', 'אפיק הנחל', 'סוכן מרקטפלייס (משימה מתוזמנת ב-Claude)', { kind: 'local', provider: 'claude-code', model: 'claude-opus-5-5', trigger: 'claude_scheduled', trigger_schedule: '0 9,13,17 * * *', trigger_ref: 'afik-marketplace-agent', monitored: 'yes', description: 'נמדד מתוך קבצי השיחה של Claude Code (scripts/ai-usage-collector.mjs). המחיר מחושב לפי מחירון ה-API לצורך השוואה בלבד: בפועל זה המנוי.' }),
  pc('PC-CC-IBI', 'השקעות', 'סנכרון החזקות IBI לגיליון (משימה מתוזמנת)', { kind: 'local', provider: 'claude-code', model: 'claude-opus-5-5', trigger: 'claude_scheduled', trigger_schedule: '50 7 * * 1-4', trigger_ref: 'ibi-holdings-sheet-sync', monitored: 'yes' }),
  pc('PC-WIN-MARKETQUEUE', 'אפיק הנחל', 'שומר התור של המרקטפלייס (Windows, כל 5 דק׳)', { kind: 'local', provider: 'claude-code', model: 'claude-sonnet-5-5', trigger: 'windows_task', trigger_schedule: '*/5 * * * *', trigger_ref: 'AfikMarketplaceQueue', monitored: 'yes', description: 'בודק כל 5 דקות בלי AI; מפעיל את Claude רק כשיש בקשה שהגיע זמנה (עד 6 פעמים ביום)' }),
  pc('PC-CC-SESSIONS', 'עבודה ידנית', 'שיחות Claude Code ידניות (כל הפרויקטים)', { kind: 'on_demand', provider: 'claude-code', trigger: 'on_demand', monitored: 'yes' }),

  // ---- Claude in the cloud (found 2026-12-23; Israel time) ----
  cloud('CL-SOLAYA-QA', 'סולאיה', 'איסוף שו"ת יומי', { model: 'claude-fable-5-2', trigger_schedule: '13 8 * * *', trigger_ref: 'trig_01Ey9UJqMcdsrx7Ebtb2uxbB' }),
  cloud('CL-SEO-SPRINT', 'SEO וקישורים', 'ספרינט SEO שבועי', { trigger_schedule: '41 6 * * 0', trigger_ref: 'trig_01HW4gj4vLv7c2zoqwsmFWJY' }),
  cloud('CL-SEO-WEEKLY', 'SEO וקישורים', 'Kurkoos SEO weekly', { model: 'claude-fable-5-1', trigger_schedule: '56 8 * * 1', trigger_ref: 'trig_014PDXmFECuoKcveisooQmLz' }),
  cloud('CL-SEO-MONTHLY', 'SEO וקישורים', 'ביקורת SEO חודשית', { trigger_schedule: '13 6 1 * *', trigger_ref: 'trig_01UUsir1SjC2i61oVbP8aicy' }),
  cloud('CL-NEWS-POSTS', 'מנוע התוכן', 'פוסטים מחדשות הנדל"ן בשרון', { trigger_schedule: '47 7 * * 0,3', trigger_ref: 'trig_01QdL7cSqZK9ASTQxeYrFtSc' }),
  cloud('CL-DAILY-REEL', 'שלומי עושה סדר', 'הריל היומי', { trigger_schedule: '38 5 * * *', trigger_ref: 'trig_01JWTAyo8gq4akxNr8PDLSpz' }),
  cloud('CL-MEETINGS', 'דף הפגישות עם שלומי', 'רענון דף הפגישות', { trigger_schedule: '13 6-22/2 * * *', trigger_ref: 'trig_01Pv7EWSfje4M8jxEcwacDzh' }),

  // ---- Solaya's chatbot (its own repo, solaya-chatbot; reports from src/lib/ai-control.ts there; cron in UTC) ----
  so('SO-CHAT-GUEST', 'צ\'אט: תשובה לאורח', { model: 'claude-sonnet-5', description: 'כשאורח שואל' }),
  so('SO-CHAT-STAFF', 'צ\'אט: תשובה לצוות', { model: 'claude-sonnet-5', description: 'כשעובד שואל' }),
  so('SO-CHAT-TEST', 'צ\'אט: בדיקות שלנו, לא אורחים', { model: 'claude-sonnet-5', description: 'שאלות שסקריפטים ומשימות בדיקה שולחים לצ\'אט דרך /api/chat/debug' }),
  so('SO-CHAT-PREP', 'צ\'אט: הבנת השאלה לפני התשובה', { model: 'claude-haiku-5-5', description: 'קריאות קצרות לפני תשובה: הקשר השיחה, תכנון והרחבת החיפוש' }),
  so('SO-CHAT-LANG', 'צ\'אט: תרגום לשפת האורח ובחזרה', { model: 'claude-haiku-5-5' }),
  so('SO-INSIGHTS', 'צ\'אט התובנות להנהלה', { model: 'claude-sonnet-5' }),
  so('SO-EXTRACT', 'חילוץ שאלות ותשובות משיחות ומיילים', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '5 3 * * *', trigger_ref: 'solaya-chatbot/.github/workflows/agent-worker.yml', description: 'רץ גם ב-Vercel Cron ב-03:15, ובסבבים answers-watchdog ו-deep-worker (UTC)' }),
  so('SO-ANSWER-RECOVERY', 'איתור תשובות חסרות בשיחות', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '10 3,15 * * *', trigger_ref: 'solaya-chatbot/.github/workflows/answers-watchdog.yml', description: 'רץ גם ב-deep-worker כל לילה, וב-answer-recovery בראשון וברביעי' }),
  so('SO-REFILL-GAPS', 'ניסוח תשובות לשאלות פתוחות', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '40 21 * * *', trigger_ref: 'solaya-chatbot/.github/workflows/deep-worker.yml', description: 'רץ גם ב-answer-recovery בראשון וברביעי' }),
  so('SO-LEARN', 'למידה ושיפור תשובות (לילה)', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '50 21 * * *', trigger_ref: 'solaya-chatbot/.github/workflows/learn.yml' }),
  so('SO-SCOPE', 'סיווג שאלות חדשות', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '50 3 * * *', trigger_ref: 'solaya-chatbot/.github/workflows/scope-classify.yml' }),
  so('SO-TAXONOMY', 'סיווג לפי נושאים (שבועי)', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '55 3 * * 2', trigger_ref: 'solaya-chatbot/.github/workflows/taxonomy-classify.yml' }),
  so('SO-CATEGORIZE', 'אימות קטגוריות (שבועי)', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '55 21 * * 1', trigger_ref: 'solaya-chatbot/.github/workflows/recheck-categories.yml' }),
  so('SO-PROOFREAD', 'הגהת עברית', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '55 3 * * 1,4', trigger_ref: 'solaya-chatbot/.github/workflows/hebrew-quality.yml' }),
  so('SO-PERSONA-POLISH', 'ליטוש תשובות בסגנון הדמות', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '55 3 * * 0,3', trigger_ref: 'solaya-chatbot/.github/workflows/persona-polish.yml' }),
  so('SO-SCHEDULE', 'קריאת הלו"ז השבועי מהמייל', { kind: 'workflow', model: 'claude-haiku-5-5', trigger: 'github_actions', trigger_schedule: '0 9,12,15,18 * * 0', trigger_ref: 'solaya-chatbot/.github/workflows/schedule-ingest.yml', description: 'רץ גם בשני ב-04:00, 07:00 ו-10:00 (UTC)' }),
  so('SO-OCR', 'קריאת מסמכים סרוקים ותמונות', { model: 'claude-opus-4-8' }),
  so('SO-IMPORT', 'ייבוא שיחות ידני', { model: 'claude-haiku-5-5' }),
  so('SO-REWRITE', 'ניסוח ושכתוב תשובות', { model: 'claude-haiku-5-5' }),
  so('SO-DOCS-QA', 'יצירת שאלות ותשובות ממסמכים', { model: 'claude-haiku-5-5' }),
  so('SO-SITE-QA', 'יצירת שאלות ותשובות מאתר המלון', { model: 'claude-haiku-5-5' }),
  so('SO-QUALITY', 'סריקת איכות של תשובות', { model: 'claude-haiku-5-5' }),
  so('SO-MERGE', 'הצעות לאיחוד שאלות כפולות', { model: 'claude-haiku-5-5' }),
  so('SO-TRANSLATE', 'תרגום המסכים והתשובות', { model: 'claude-haiku-5-5' }),
  so('SO-OPS-FILES', 'קריאת קבצי תפעול וסגירות', { model: 'claude-haiku-5-5' }),
  so('SO-EMBED', 'חיפוש לפי משמעות (embeddings)', { provider: 'google', model: 'gemini-embedding-001', monitored: 'partial', gap: 'נספרות קריאות. המחיר של מודל החיפוש לא ידוע כאן' }),
  so('SO-HACKATHON', 'סיכום תובנות מהאקתון', { model: 'claude-haiku-5-5' }),

  // ---- outside our code ----
  { id: 'EX-IBI-REPORT', system: SYSTEMS.EXT, project: 'השקעות', name: 'שליחת דוח תיק IBI (Make → וואטסאפ)', kind: 'cron', provider: 'make', trigger: 'unknown', trigger_schedule: '30 8 * * 1-4', trigger_ref: 'make', monitored: 'no', gap: 'תרחיש ב-Make.com. לא מחובר לכאן' },
]

/** the projects on Anthropic's bill that report their calls here, and since when: what `connections` (logic.js) checks the bill
    against. fix: what is usually wrong when the bill shows calls and no report came */
export const CONNECTED = [
  { project: 'סולאיה', since: '2026-12-24T12:00:00Z', fix: 'solaya' },
  { project: 'אפיק הנחל', since: '2026-12-23T08:00:00Z', fix: 'afik' },
  { project: 'אתר קורקוס ומנוע התוכן', since: '2026-12-22T14:00:00Z' },
  { project: 'מאמרים', since: '2026-12-22T14:00:00Z' },
]

/** rows an earlier registry wrote into ai_jobs, replaced since (Solaya now reports per operation, SO-*): not shown any more */
export const RETIRED = new Set(['EX-SOLAYA-BOT'])

export const REGISTRY_BY_ID = Object.fromEntries(REGISTRY.map((j) => [j.id, j]))

/** the job an API request belongs to, from its route and action (api/[fn].js sets it for the whole request) */
export function jobForRequest(route, { action, method, path } = {}) {
  if (route === 'finance' || route === 'finance-oauth') {
    if (action === 'scan-tick') return 'KG-FIN-SCANTICK'
    if (action === 'cron') return 'KG-FIN-NIGHTLY'
    if (action === 'morning') return 'KG-FIN-MORNING'
    return 'KG-FIN-APP'
  }
  if (route === 'finance-whatsapp') return 'KG-FIN-WHATSAPP'
  if (route === 'finance-drive-hook') return 'KG-FIN-DRIVEHOOK'
  if (route === 'budget') return action === 'cron' && method === 'GET' ? 'KG-BUD-CRON' : 'KG-BUD-APP'
  const map = { quotes: 'KG-QUOTES-OCR', claude: 'KG-ENGINE-CLAUDE', 'engine-image': 'KG-ENGINE-IMAGE', 'video-gen': 'KG-ENGINE-VIDEO', tts: 'KG-ENGINE-TTS', transcribe: 'KG-ENGINE-TRANSCRIBE', 'generate-image': 'KG-ADMIN-IMAGE', 'article-images': 'KG-ARTICLE-IMAGES', indexnow: 'KG-INDEXNOW', metricool: 'KG-METRICOOL' }
  return map[route] || null
}
