/* What a person sees after an action: which animation, and whether it deserves the big card in the middle.
   Big is for what is worth a second of attention (money recorded or paid, a project created, lists brought in, rows merged).
   A value edited in place answers with a small card only, because it happens many times in a row. */
export const ARTS = ['save', 'add', 'paid', 'approve', 'remove', 'merge', 'divide', 'house', 'lock', 'received', 'send', 'download', 'undo', 'fail']

const big = (art) => ({ art, big: true })
const small = (art) => ({ art })
const paid = (r) => r.status === 'paid'

export function moment(op, table, now, was) {
  if (op === 'merge') return big('merge')
  if (op === 'remove') return small('remove')
  if (op === 'replace') return now.some(paid) && !was.some(paid) ? big('paid') : now.length > was.length ? big('divide') : big('merge')
  if (op === 'add') {
    if (table === 'bud_projects') return big('house')
    if (table === 'bud_baselines') return big('lock')
    if (table === 'bud_expenses') return now.every(paid) ? big('paid') : big('add')
    return small('add')
  }
  if (now.status === 'paid') return big('paid')
  if (table === 'bud_stages' && now.progress >= 100) return big('house')
  if (now.approval === 'approved' || now.done === true) return small('approve')
  if (now.approval === 'cancelled') return small('remove')
  return small('save')
}
