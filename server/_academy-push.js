/* Notifications to the students' own phones and computers (Web Push: RFC 8030, 8291, 8292), with nothing to install and no outside account.
   The sending key is made from the server's own secret, so there is no key to keep: if that secret is replaced, a device signs up again the next time the settings are opened.
   A message holds a general sentence only: never a name, a mark or what the mentor wrote, because it is shown on a locked screen */
import crypto from 'node:crypto'
const b64 = (b) => Buffer.from(b).toString('base64url'), un = (s) => Buffer.from(String(s || ''), 'base64url'), SITE = 'https://www.kurkoos-group.co.il'
/* only the four known services of the browsers. Any other address is refused, so the server cannot be sent to knock on doors */
const HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/]
export function cleanSub(x) {
  let u; try { u = new URL(String(x?.endpoint || '')) } catch { return null }
  const p = un(x?.keys?.p256dh), a = un(x?.keys?.auth)
  if (u.protocol !== 'https:' || u.port || u.username || String(u).length > 900 || !HOSTS.some((h) => h.test(u.hostname)) || p.length !== 65 || p[0] !== 4 || a.length !== 16) return null
  return { e: String(u), p: b64(p), a: b64(a) }
}
export const subId = (endpoint) => crypto.createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 14)
let made = null
export function keysOf(secret) {
  if (made?.of === secret) return made
  for (let i = 0; i < 9; i++) { try { const d = crypto.createHmac('sha256', secret).update(`academy push ${i}`).digest(), e = crypto.createECDH('prime256v1'); e.setPrivateKey(d); const pub = e.getPublicKey(), key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: b64(d), x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } }); made = { of: secret, pub: b64(pub), key }; return made } catch { /* a number outside the curve: the next one */ } }
  throw new Error('no push key')
}
const hkdf = (salt, ikm, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, n))
/** One message, closed for one device. Only that browser can open it, not the service that carries it */
export function seal(sub, text, eph, salt = crypto.randomBytes(16)) {
  const ua = un(sub.p), mine = eph.getPublicKey(), shared = eph.computeSecret(ua), ikm = hkdf(un(sub.a), shared, Buffer.concat([Buffer.from('WebPush: info\0'), ua, mine]), 32)
  const c = crypto.createCipheriv('aes-128-gcm', hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12)), size = Buffer.alloc(4); size.writeUInt32BE(4096)
  return Buffer.concat([salt, size, Buffer.from([mine.length]), mine, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()])
}
export function passFor(endpoint, secret, now = Date.now()) {
  const k = keysOf(secret), t = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 6 * 3600, sub: SITE }))}`
  return `vapid t=${t}.${b64(crypto.sign('sha256', Buffer.from(t), { key: k.key, dsaEncoding: 'ieee-p1363' }))}, k=${k.pub}`
}
/** ok, gone (the person removed it: forget the device) or failed. Never tried twice: a reminder that comes twice is worse than one that did not come */
export async function sendPush(sub, msg, secret) {
  if (!cleanSub({ endpoint: sub?.e, keys: { p256dh: sub?.p, auth: sub?.a } })) return 'gone'
  try {
    const eph = crypto.createECDH('prime256v1'); eph.generateKeys()
    const r = await fetch(sub.e, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000), headers: { Authorization: passFor(sub.e, secret), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '7200', Urgency: 'normal' }, body: seal(sub, JSON.stringify(msg), eph) })
    return r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'gone' : 'failed'
  } catch { return 'failed' }
}
