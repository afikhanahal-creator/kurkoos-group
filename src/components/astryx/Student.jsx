/* The Astryx controls of the students' app. They come with the screens that have them and never with the first screen (pages/academy/Controls.jsx) */
import 'virtual:astryx/Student.css'
import './kit.css'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Switch } from '@astryxdesign/core/Switch'
import Kit from './Kit.jsx'

export default function Control({ as, label, note, value, on, list, disabled }) {
  if (as === 'switch') return <Kit><Switch label={label} description={note} value={value} onChange={(v) => on(v)} isDisabled={disabled} labelPosition="start" labelSpacing="spread" width="100%" /></Kit>
  return <Kit><SegmentedControl label={label} layout="fill" size="lg" value={String(value)} onChange={(v) => on(list.find(([k]) => String(k) === v)[0])}>{list.map(([k, t]) => <SegmentedControlItem key={String(k)} value={String(k)} label={t} />)}</SegmentedControl></Kit>
}
