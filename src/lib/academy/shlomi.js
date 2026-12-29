/* Shlomi in the course: one short silent moment for each kind of place (owner, 2026-12-28: dozens of different ones, never the same wave).
   A row is [id, place, chapter or null, film on Cloudinary, what he does, where he stands from left to right in percent, 50 when it is left out]. The still picture is /academy-cast/act/<id>.webp, and it is what shows with less motion, with data saving and without a connection.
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
  ['c5', 'chapter', 5, 'v1798518964/kurkoos/academy/cast/nba9gqjhnanc4qzitayg', "He pushes the big yellow block with his flat hand to test that it stands firmly, it does not move, and he nods", 22],
  ['c6', 'chapter', 6, 'v1798518966/kurkoos/academy/cast/xb8qq34s5ughy7ghfbbi', "He lowers a white model house into an empty rectangular wooden frame on the table"],
  ['c7', 'chapter', 7, 'v1798518968/kurkoos/academy/cast/ntffzmdfo9uwcpbare0k', "He turns the sand timer over, puts it next to the jar of coins, and looks from the running sand to the jar"],
  ['c8', 'chapter', 8, 'v1798518970/kurkoos/academy/cast/t0seizlbn2vtajzwbhzi', "He knocks twice on the wall with his knuckles, puts his ear close to it and listens, then looks at the open pipes"],
  ['c9', 'chapter', 9, 'v1798518972/kurkoos/academy/cast/fzbtmhv4fidospuvm4ni', "He opens the window wide, a light curtain moves in the wind, and he stops and listens to the outside with a small smile"],
  ['c10', 'chapter', 10, 'v1798518999/kurkoos/academy/cast/z9jnftn0ouna8xpaykrr', "He takes a key on a wooden key ring from his jacket pocket, looks at it for a moment and holds it out on his open palm"],
  ['c11', 'chapter', 11, 'v1798519002/kurkoos/academy/cast/ojkzszolrxfnvibzyjgb', "He looks to the left path, then to the right path, strokes his chin, and takes one sure step towards the right one"],
  ['empty', 'empty', null, 'v1798519004/kurkoos/academy/cast/zjqkxyer8zvvvy6zvl6f', "He puts one single blue folder on an empty shelf, sets it straight with two fingers and looks at the empty places beside it, inviting"],
  ['back', 'back', null, 'v1798519006/kurkoos/academy/cast/kwvkhj9a9elk5kts4q9i', "He is watering a pot of red flowers, notices somebody, straightens up with a surprised happy smile and opens the gate wide with one hand"],
  ['ok2', 'ok', null, 'v1798519379/kurkoos/academy/cast/ftdh6bez83lryubmg7ax', "He lays a long wooden spirit level on top of a low brick wall that stands on the table, bends to look at it at eye height, and nods with a satisfied closed-mouth smile"],
  ['ok4', 'ok', null, 'v1798519382/kurkoos/academy/cast/njxtmz2etsossov5z0v8', "He turns the switch of a desk lamp, warm light falls on a small white model house, and his face lights up with a smile"],
  ['no2', 'no', null, 'v1798519384/kurkoos/academy/cast/b6qrx7giovycyfvyb33n', "He rubs out one pencil line with an eraser, blows the crumbs away softly and draws the line again, calm and patient"],
  ['case2', 'case', null, 'v1798519907/kurkoos/academy/cast/okbjq8bqa5ruxmzjpazd', "He weighs two different bricks, one in each hand, lifts one a little, then the other, and tilts his head, undecided"],
  ['case4', 'case', null, 'v1798519909/kurkoos/academy/cast/oqcwkxqua45vml7s02dj', "He stands with a cup of coffee, looks out thinking, lowers the cup slowly and narrows his eyes", 14],
  ['case5', 'case', null, 'v1798519911/kurkoos/academy/cast/etescmckjc2yucffijex', "He holds one rolled plan under each arm, looks at the left one, then at the right one, and raises one eyebrow"],
  ['w1', 'terms', null, 'v1798520169/kurkoos/academy/cast/t2ibkbu4ynhdjfdklqdv', "He pulls out one long narrow drawer full of blank cards, runs his finger over them and lifts one out with interest", 24],
  ['w2', 'terms', null, 'v1798520171/kurkoos/academy/cast/vxoal70nv3brx4blcjzd', "He takes off his glasses, wipes them with a cloth, puts them on again and leans in to look closely at a tiny model door"],
  ['w3', 'terms', null, 'v1798520173/kurkoos/academy/cast/urh2bfgahxls6f68ye7p', "He holds a hollow red clay block in both hands and turns it slowly to show its side, its top and its holes"],
  ['w4', 'terms', null, 'v1798520174/kurkoos/academy/cast/rvzyt8du7khaivlwsvpi', "He unfolds a yellow folding ruler, one joint after the other, until it is as long as his arms are wide, and looks along it"],
  ['nt', 'notes', null, 'v1798520176/kurkoos/academy/cast/vjaf9i035oosr9v6iq32', "He writes in a small black notebook, stops, underlines, closes it with its elastic band and puts it in his jacket pocket"],
  ['d1', 'deep', null, 'v1798520618/kurkoos/academy/cast/ae4jlb9obfxagbyrvoub', "He stands on a rolling library ladder, pulls a thick red book from a high shelf and opens it with one hand"],
  ['d3', 'deep', null, 'v1798520620/kurkoos/academy/cast/nofoewydqrit8o1ektjj', "A tall glass box on the table shows layers of earth, sand and stone"],
  ['d4', 'deep', null, 'v1798520622/kurkoos/academy/cast/tciemc7oxopzm02fpip4', "He bends to a brass telescope on a stand, turns its wheel with two fingers and looks through it, then lifts his head, amazed", 40],
  ['tb', 'teach', null, 'v1798520624/kurkoos/academy/cast/il6rqnypy4vnwnyimrlv', "Two wooden towers stand apart on the table"],
  ['p2', 'part', null, 'v1798522585/kurkoos/academy/cast/h0ccqw7rfqvzb09utw9i', "He paints the last white strip of a wall with a paint roller, steps back and looks at the clean wall, content", 36],
  ['p4', 'part', null, 'v1798522587/kurkoos/academy/cast/fr81uob8enj3xrwhiafh', "Two keys hang on the first two hooks", 72],
  ['st', 'streak', null, 'v1798522589/kurkoos/academy/cast/ii7n0vomgigkpc22pbps', "A row of small glass lanterns stands on the sill, two are lit"],
  ['rv', 'review', null, 'v1798522592/kurkoos/academy/cast/en0zy1knf0tbo21df5tz', "He opens the glass door of the clock, winds it with a small key, closes the door, and the pendulum begins to swing"],
  ['a1', 'won', null, 'v1798523328/kurkoos/academy/cast/zysrrzju1mfnfcsoieb1', "He presses the earth around a small young tree with both hands, stands up and brushes the earth off his hands, proud"],
  ['a2', 'won', null, 'v1798523331/kurkoos/academy/cast/lz1ie4cua9a2txf4fkqm', "He hangs a picture frame with a drawing of a house, moves one corner a little until it is straight, and steps back"],
  ['a3', 'won', null, 'v1798523333/kurkoos/academy/cast/m2nyojjqjmdsgl8axcuc', "He pulls the curtains open with both hands, bright light comes in, and outside stands a finished white building", 40],
  ['fin', 'finish', null, 'v1798523335/kurkoos/academy/cast/qqb0mem5xmucgnrp7v4p', "He cuts the red ribbon with large scissors, the two ends fall, and he opens his arms with a big closed-mouth smile"],
  ['lv1', 'levels', null, 'v1798523337/kurkoos/academy/cast/jmbmes1fnpm4mcayawvh', "He sharpens a red pencil with a small sharpener, blows on the tip, checks it with one eye closed and nods"],
]
/** The moment for a place. A chapter always gets the same one, so a picture belongs to its card and does not change at every visit */
export function actFor(at, seed = 0, ch = null) {
  const all = ACTS.filter((x) => x[1] === at), own = ch === null ? null : all.find((x) => x[2] === ch), any = all.filter((x) => x[2] === null)
  return own || (any.length ? any[Math.abs(Math.trunc(seed) || 0) % any.length] : null)
}
