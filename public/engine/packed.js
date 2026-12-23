/* Reads a data file of the engine. `npm run build` keeps the big ones only as <name>.json.gz (scripts/pack-engine-json.mjs), which
   takes 5 MB off every deploy; on a dev server the plain .json is read. The first two bytes tell which one arrived, because a server
   may unpack a .gz by itself, and a missing file may come back as an HTML page. */
window.kcJson = async (url) => {
  const get = async (u) => { const r = await fetch(u); return r.ok && !/text\/html/.test(r.headers.get('content-type') || '') ? new Uint8Array(await r.arrayBuffer()) : null }
  const b = await get(url + '.gz') || await get(url)
  if (!b) throw new Error(url + ' was not found')
  const plain = b[0] === 0x1f && b[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(b)
  return JSON.parse(plain)
}
