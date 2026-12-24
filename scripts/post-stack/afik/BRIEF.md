# Writing posts for Afik HaNahal

Afik HaNahal (אפיק הנחל) is a property brokerage office in Hod HaSharon, Israel. It sells and finds homes, apartments and plots in the Sharon.
These are ready social posts (Facebook and Instagram). Each has a picture made of layers and a caption.

## Voice
A broker who walks through homes with buyers and sellers every day. Short sentences, dry warm humour, one sharp observation per post, something the
reader recognises or can use. Speaks to people ("אתם"), says "אנחנו" as brokers. Never sells itself with adjectives. Every caption is a different thought:
no two posts with the same idea, opening pattern or ending. Natural spoken Israeli Hebrew, never translated English.

## Hard rules
- Only brokerage and property. The office never "builds", "supervises" or "plans": no "אנחנו בונים", no construction site talk.
- No invented facts: no prices, percentages, statistics, tax amounts, clients, deals, "last week a client told us", years of experience. Numbers only when they
  are the reader's own count (three questions, two visits) or a joke clearly marked "מקור הנתונים: תחושת בטן".
- Law and tax: only what is well established, in general words, and send the reader to a lawyer, an appraiser or the municipality for their own case.
- No discrimination: never say which kind of people a home or a street is for (religion, origin, age, family status). No fear, no pressure.
- Forbidden: any dash as punctuation (– — or " - "), exclamation marks, "הכי טוב", "מוביל", "ללא פשרות", "בית החלומות", "הזדמנות שלא תחזור", "לא תאמינו", names of
  employees, names of competitors, the names קורקוס or ראיתה, a phone number or address (the signature is added automatically), hashtags, emojis.
- Quotation marks inside abbreviations: use ״ (נדל״ן, ממ״ד, מ״ר, עו״ד). JS strings are in single quotes: use ׳ for a Hebrew geresh, never '.

## The formats (`forms.mjs`, see `sample.mjs` for one of each)
Every call: (cat, name, bg, ...format fields..., foot, idea, cap, cta, options?)
- cat: 'קונים' | 'מוכרים' | 'תיווך' | 'מגרשים' | 'בית וחיים' ('השרון' belongs to another file).
- name: 'סקר: ...', a short unique name. bg: N dark, T deep blue, M light blue, E off white, W cream, D blue. Vary it.
- the headline has at most 9 words, in 1 to 2 lines (\n), each line up to about 20 characters, and is unique. foot: one short line up to 45 characters, or ''.
- idea: one short sentence for the owner, what the post is. cap: the caption, 35 to 80 words, paragraphs split by |, a line break by ^. It must add something the picture does
  not say, and when the picture asks (quiz, puzzle) the caption answers it. End with a real question in about half of the posts. cta: 2 to 4 words, such as 'כתבו קומה'.
- drawings come from I (see forms.mjs and ../forms.mjs): I.key(mainColour, accentColour). Use colours that show on the background: on N use W M D, on T use W M N, on M use N T W D, on E and W use N T D M, on D use W N.
- bars and pie are jokes: foot 'מקור הנתונים: תחושת בטן.'
- green posts (glow.mjs) also have lit, route, toggle, search and note. Every format there marks exactly one thing in neon green: colours for it are chosen by the format, Z only inside pick.
- Use every format, about evenly, never two alike in a row.

## Check your file
`node scripts/post-stack/check.mjs <a folder of your own in the scratchpad> --afik=scripts/post-stack/afik/<file>.mjs` lists cut or overlapping text and saves contact sheets: look at every sheet and fix
what is ugly, unclear or empty. The file starts with `import { ... } from './forms.mjs'` and has `export default [ ... ]`. Change only your own file. No git commands.
