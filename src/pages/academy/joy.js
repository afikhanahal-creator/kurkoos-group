/* The good moments: which animation and which tune belong to each. A moment is something that really happened, and it is shown once. The small ones take turns, so the same picture does not come twice in a row */
export const JOY = { right: ['level', 'stamp', 'floor', 'bulb'], row: ['row', 'lights', 'flag'], part: ['crane', 'tower', 'sun'] }
export const pickOf = (list, n) => list[Math.abs(Math.round(n) || 0) % list.length]
/** A right answer in a round: the count of them in a row decides, and three, five and eight have a picture of their own */
export const answerLot = (run) => (run >= 8 ? 'flag' : run >= 5 ? 'lights' : run >= 3 ? 'row' : pickOf(['floor', 'level'], run))
