/* Shlomi in the course: one short silent moment for each kind of place (owner, 2026-12-28: dozens of different ones, never the same wave).
   A row is [id, place, chapter or null, film on Cloudinary, what he does]. The still picture is /academy-cast/act/<id>.webp, and it is what shows with less motion, with data saving and without a connection.
   A place that has no moment yet keeps the drawing it had, so a new batch only adds rows here. The words are for whoever chooses a scene; a student is never told them, because the picture repeats what the card says */
export const ACTS = [
  ['open', 'welcome', null, 'v1798490119/kurkoos/academy/cast/bjxntgnxyaveineojuju', "He opens a very large old book that lies on the table"],
  ['think2', 'hard', null, 'v1798490121/kurkoos/academy/cast/iyofhmkxflbuskjnvmyi', "He leans on the table with one elbow, turns a small wooden house slowly between his fingers and looks at it from below, eyes narrowed, thinking"],
  ['fits', 'ok', null, 'v1798490123/kurkoos/academy/cast/vaakxwkvderwlrksroj4', "He puts the last wooden roof onto a small wooden house, it fits exactly, and he gives one short satisfied nod with a broad closed-mouth smile and a small fist of joy at his chest"],
  ['again', 'no', null, 'v1798490125/kurkoos/academy/cast/joncawnfqswlgnm1qew7', "A small tower of three wooden blocks on the table leans"],
  ['floor', 'part', null, 'v1798490126/kurkoos/academy/cast/itsaiaacpgvxopjog09a', "A white model of a tall building stands on the table"],
  ['c0', 'chapter', 0, 'v1798493899/kurkoos/academy/cast/nvqp2gzlywhwgqaswc3u', "Three small wooden figures stand on the table around one small wooden house"],
  ['c1', 'chapter', 1, 'v1798493901/kurkoos/academy/cast/tjevchonnwhejt6pdfdy', "He bends down, lifts a handful of brown earth, lets it run through his fingers and looks along the plot with interest"],
  ['c3', 'chapter', 3, 'v1798493904/kurkoos/academy/cast/zynzv6ncfb2ayjp9lfku', "He slowly pushes a small bowl of oranges across the table towards the viewer with one open hand and tilts his head with a listening look"],
  ['c4', 'chapter', 4, 'v1798493906/kurkoos/academy/cast/qml10pmbhyal22dh7laf', "He holds a pen above a thick stack of blank papers, stops, lays the pen down, lifts the first sheet to the lamp and studies it closely"],
]
/** The moment for a place. A chapter always gets the same one, so a picture belongs to its card and does not change at every visit */
export function actFor(at, seed = 0, ch = null) {
  const all = ACTS.filter((x) => x[1] === at), own = ch === null ? null : all.find((x) => x[2] === ch), any = all.filter((x) => x[2] === null)
  return own || (any.length ? any[Math.abs(Math.trunc(seed) || 0) % any.length] : null)
}
