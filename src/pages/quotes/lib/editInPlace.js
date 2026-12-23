/* Typing straight on the document. The document is drawn again after every key, so the box being typed in is not part of it:
   it lies over the cell, in the same font and place, and follows the cell after every drawing.
   Enter: the same column in the next row. Shift+Enter: a new line. Tab: the next cell. Escape: the value from before. */
import { readAmount } from './money.js'

export const EDIT_CSS = `<style>
  .page [data-f] { cursor: text; border-radius: 3px; }
  .page .client .v, .page h1, .page .point [data-f] { flex: 1; }
  .page .meta [data-f] { cursor: pointer; }
  .page .ph::before { content: attr(data-ph); color: #8a93a3; font-weight: 400; font-size: 13.5px; }
  .page .brand { cursor: pointer; }
  @media (hover: hover) {
    .page [data-f]:hover { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--a) 55%, white) !important; }
    .page .brand:hover { outline: 1.5px solid #8fb4d2; outline-offset: 5px; border-radius: 3px; }
  }
  .page tr.on > td { box-shadow: inset 0 0 0 100px color-mix(in srgb, #e0a100 13%, transparent); }
  .typing { position: absolute; z-index: 4; display: block; margin: 0; border: 0; box-sizing: border-box; resize: none; overflow: hidden; border-radius: 3px;
    outline: 2.5px solid #1f6aa5; box-shadow: 0 3px 14px rgb(15 26 58 / 0.22); overflow-wrap: anywhere; }
  .typing[aria-invalid=true] { outline-color: #b3261e; }
</style>`

const LIMITS = { title: 120, ref: 40, clientName: 160, clientPhone: 40, projectAddress: 240, subject: 240, notes: 4000, paymentTerms: 4000, text: 2000, qty: 20, price: 20 }
const NAMES = { title: 'כותרת המסמך', ref: 'מספר או שם', date: 'תאריך', clientName: 'שם הלקוח', clientPhone: 'טלפון הלקוח', projectAddress: 'כתובת הפרויקט', subject: 'נושא העבודה', notes: 'הערות', paymentTerms: 'תנאי תשלום', text: 'תיאור', qty: 'כמות', price: 'מחיר ליחידה' }
const isNumber = (field) => field === 'qty' || field === 'price'
const shown = (value) => (value === null ? '' : String(value))

/**
 * get(line, field) and set(line, field, value): line is the id of a row, or null for the details of the document.
 * active(line): the row being edited. addAfter(line): Enter on the last row. brand(): a click on the letterhead or the signature.
 * tap(line): a click when the document is too small for typing on it.
 */
export function editInPlace(host, actions) {
  const root = host.shadowRoot
  let cur = null
  let wanted = null

  const cells = () => [...root.querySelectorAll('[data-f]')]
  const lineOf = (el) => el.closest('tr[data-line]')?.dataset.line ?? null
  const find = (line, field) => cells().find((el) => el.dataset.f === field && lineOf(el) === line)
  const scale = () => host.getBoundingClientRect().width / host.offsetWidth || 1

  const place = () => {
    if (!cur) return
    const el = find(cur.line, cur.field)
    if (!el) return close()
    const { input } = cur
    const k = scale()
    const from = host.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'color', 'textAlign', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']) input.style[p] = css[p]
    let back = el
    while (back && getComputedStyle(back).backgroundColor === 'rgba(0, 0, 0, 0)') back = back.parentElement
    input.style.backgroundColor = back ? getComputedStyle(back).backgroundColor : '#fff'
    const wide = cur.field === 'date' || cur.field === 'ref' ? Math.max(box.width / k + 8, 130) : box.width / k
    input.style.width = `${wide}px`
    input.style.left = `${(box.left - from.left) / k}px`
    input.style.top = `${(box.top - from.top) / k}px`
    if (cur.field === 'date') {
      input.style.height = `${box.height / k + 4}px`
      return
    }
    input.style.height = '0'
    const need = input.scrollHeight
    // an empty last line is not drawn in the document, but the box needs the room
    if (need > box.height / k + 1) el.style.height = `${need}px`
    input.style.height = `${Math.max(need, box.height / k)}px`
  }

  const close = () => {
    if (!cur) return
    const { input } = cur
    cur = null
    input.remove()
  }

  const open = (line, field, at, center = false) => {
    const el = find(line, field)
    if (!el) {
      wanted = { line, field }
      return
    }
    wanted = null
    close()
    const value = actions.get(line, field)
    const input = document.createElement(field === 'date' ? 'input' : 'textarea')
    if (field === 'date') input.type = 'date'
    else {
      input.rows = 1
      input.maxLength = LIMITS[field]
      input.spellcheck = false
    }
    input.className = 'typing'
    input.dir = field === 'date' || field === 'clientPhone' || isNumber(field) ? 'ltr' : 'rtl'
    if (isNumber(field)) input.inputMode = field === 'price' ? 'text' : 'decimal'
    input.setAttribute('aria-label', NAMES[field])
    input.value = shown(value)
    if (field === 'ref') {
      input.dir = 'auto'
      input.style.whiteSpace = 'pre'
      if (!value) input.value = el.textContent // the running number, to start from
    }
    cur = { line, field, was: value, last: value, input }
    root.append(input)
    actions.active(line)
    place()
    input.focus({ preventScroll: true })
    el.style.scrollMarginBlock = '70px'
    el.scrollIntoView(center ? { block: 'center', behavior: 'smooth' } : { block: 'nearest' })
    if (field === 'date') {
      if (at) try { input.showPicker() } catch { /* the date can still be typed */ }
    } else if (isNumber(field) || field === 'ref') input.select()
    else {
      const spot = at && document.caretPositionFromPoint?.(at.x, at.y, { shadowRoots: [root] })
      const caret = spot && spot.offsetNode === input ? spot.offset : input.value.length
      input.setSelectionRange(caret, caret)
    }
    input.addEventListener('input', onInput)
    input.addEventListener('keydown', onKey)
    // another window in front is not leaving the cell
    input.addEventListener('blur', () => document.hasFocus() && cur?.input === input && close())
  }

  const send = (value) => {
    cur.last = value
    actions.set(cur.line, cur.field, value)
  }
  const onInput = () => {
    const { input, field } = cur
    if (field === 'date') return input.value && send(input.value)
    if (field !== 'text' && field !== 'notes' && field !== 'paymentTerms' && /[\r\n]/.test(input.value)) input.value = input.value.replace(/\s*[\r\n]+\s*/g, ' ')
    if (!isNumber(field)) send(input.value)
    else {
      const typed = input.value.trim()
      const n = typed ? readAmount(typed, field === 'price') : null
      input.setAttribute('aria-invalid', String(n === undefined && typed !== '-'))
      if (n !== undefined) send(n)
    }
    place()
  }

  const step = (by) => {
    const all = cells()
    const next = all[all.indexOf(find(cur.line, cur.field)) + by]
    if (next) open(lineOf(next), next.dataset.f)
    return !!next
  }
  const onKey = (e) => {
    if (e.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      const { line, field, was, last } = cur
      close()
      if (last !== was) actions.set(line, field, was)
    } else if (e.key === 'Tab') {
      if (step(e.shiftKey ? -1 : 1)) e.preventDefault()
    } else if (e.key === 'Enter') {
      const { line, field } = cur
      if (field === 'notes' || field === 'paymentTerms' || (field === 'text' && e.shiftKey)) return
      e.preventDefault()
      if (line === null) return void step(1)
      const rows = cells().filter((el) => el.dataset.f === field && lineOf(el) !== null)
      const next = rows[rows.indexOf(find(line, field)) + (e.shiftKey ? -1 : 1)]
      if (next) open(lineOf(next), field)
      else if (!e.shiftKey && (actions.get(line, 'text').trim() || actions.get(line, 'price') !== null)) actions.addAfter(line)
      else close()
    }
  }

  const onClick = (e) => {
    const { target } = e
    if (target.closest('.grip, .typing')) return
    if (target.closest('.brand')) return actions.brand?.()
    const row = target.closest('tr[data-line]')
    const el = target.closest('[data-f]') ?? row?.querySelector(target.closest('.total') ? '[data-f=price]' : '[data-f=text]')
    if (!el) return
    if (scale() < 0.6) return actions.tap(lineOf(el))
    open(lineOf(el), el.dataset.f, { x: e.clientX, y: e.clientY })
  }
  root.addEventListener('click', onClick)

  return {
    open,
    place,
    /** After every drawing. */
    drawn() {
      if (wanted) open(wanted.line, wanted.field)
      if (!cur) return
      if (find(cur.line, cur.field)) {
        const now = actions.get(cur.line, cur.field)
        if (now !== cur.last) {
          cur.last = now
          cur.input.value = shown(now)
        }
      }
      place()
    },
    end() {
      close()
      root.removeEventListener('click', onClick)
    },
  }
}
