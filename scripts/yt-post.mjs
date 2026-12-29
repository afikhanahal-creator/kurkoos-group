// The YouTube details of one queue row, by the same rules as the publishing server (supabase/functions/social/yt-meta.js).
// Used by the scheduled task of docs/engine/tiktok-bridge.md. In: JSON on stdin { label, title, text, link }. Out: { text, youtubeData }.
import { readFileSync } from 'node:fs'
import '../supabase/functions/social/yt-meta.js'

const q = JSON.parse(readFileSync(0, 'utf8')), Y = globalThis.ytMeta, text = String(q.text || '')
console.log(JSON.stringify({ text: Y.description(text, q.link), youtubeData: Y.data({ name: q.label, text, exact: q.title && q.title !== q.label ? q.title : '' }) }))
