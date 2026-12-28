/* Shlomi in the course: one short silent moment for each kind of place (owner, 2026-12-28: dozens of different ones, never the same wave).
   A row is [id, place, chapter or null, film on Cloudinary, what he does]. The still picture is /academy-cast/act/<id>.webp, and it is what shows with less motion, with data saving and without a connection.
   A place that has no moment yet keeps the drawing it had, so a new batch only adds rows here. The words are for whoever chooses a scene; a student is never told them, because the picture repeats what the card says */
export const ACTS = [
]
/** The moment for a place. A chapter always gets the same one, so a picture belongs to its card and does not change at every visit */
export function actFor(at, seed = 0, ch = null) {
  const all = ACTS.filter((x) => x[1] === at), own = ch === null ? null : all.find((x) => x[2] === ch), any = all.filter((x) => x[2] === null)
  return own || (any.length ? any[Math.abs(Math.trunc(seed) || 0) % any.length] : null)
}
