import './logo.css'
/** The logo of the group while a page is on its way: its four towers go up from the ground, one after the other. The measures are of the logo itself.
    academy-app.html shows the same picture before this code has arrived, so the first thing on the screen is always the logo. Nothing waits for it */
export default function LogoLoad({ label = 'טוענים', dark, mark, page }) {
  return <div className={`lg${mark ? ' is-mark' : page ? ' is-page' : ''}`} role="status"><svg viewBox="0 0 434 1251" aria-hidden="true"><rect x="0" y="687" width="31" height="564" /><rect x="123" y="0" width="54" height="1251" /><rect x="269" y="257" width="30" height="994" /><rect x="403" y="925" width="31" height="326" /></svg>{!mark && <img src={`/academy-icons/word-${dark ? 'white' : 'dark'}.webp`} width="760" height="219" alt="KURKOOS GROUP" />}<span className={mark ? '' : 'ac-sr'}>{label}…</span></div>
}
