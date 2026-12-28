/** How much may be built on a plot, the simple way: inside the building lines, and no more than the part of the land that may be covered. The smaller one decides (`stop`) */
export function plotOf({ w, d, front, side, back, cover, floors }) {
  const area = w * d, inW = Math.max(0, w - 2 * side), inD = Math.max(0, d - front - back), inside = inW * inD, allowed = (area * cover) / 100, foot = Math.min(inside, allowed)
  return { area, inW, inD, inside, allowed, foot, footD: inW ? foot / inW : 0, total: foot * floors, stop: inside < allowed ? 'lines' : 'cover' }
}
