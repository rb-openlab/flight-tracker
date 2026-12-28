/* What the Earth looked like at a date: electric light, ice, the Sahara and the seasons. The tables hold [year, how much], with a straight line between two rows */
const line = (rows, y) => { if (y <= rows[0][0]) return rows[0][1]; for (let i = 1; i < rows.length; i++) if (y <= rows[i][0]) { const [a, p] = rows[i - 1], [b, q] = rows[i]; return p + (q - p) * (y - a) / (b - a); } return rows.at(-1)[1]; };
/* electric light: first the places that had it early (North America, Europe, Japan), then the rest */
const EARLY = [[1880, 0], [1900, .06], [1930, .28], [1950, .45], [1970, .72], [1992, .90], [2016, 1]], LATER = [[1890, 0], [1930, .04], [1950, .10], [1970, .24], [1992, .50], [2005, .75], [2016, 1]];
/* the great ice sheets, 1 at their largest */
const SHEETS = [[-128000, .9], [-123000, 0], [-112000, .3], [-90000, .35], [-75000, .4], [-63000, .7], [-52000, .5], [-30000, .75], [-24000, 1], [-17000, .97], [-12700, .66], [-10900, .62], [-9700, .5], [-8000, .3], [-6200, .12], [-5000, .03], [-4000, 0]];
/* the Sahara had grass, lakes and rivers for some thousands of years */
const GREEN = [[-12800, 0], [-10900, .5], [-9500, 1], [-6000, 1], [-4500, .7], [-3500, .25], [-2500, 0]], SEAS = [[1950, 1], [2015, 0]];
export const yearOf = days => 2000 + days / 365.2425;
/* sun: the longitude of the Sun along its yearly path, 270 degrees = 21 December. fast: 1 when years fly by and the seasons would only flicker */
export function earthAt(days, sun, fast) {
  const y = yearOf(days), D = Math.PI / 180, wave = at => Math.cos((sun - at) * D) * (1 - fast), sheets = line(SHEETS, y);
  return { early: line(EARLY, y), later: line(LATER, y), sheets, green: line(GREEN, y), snow: Math.max(0, .42 + .58 * wave(318)), north: 76.5 - 4.5 * wave(350) - 2 * line(SEAS, y) - 13 * sheets, south: 66 - 4 * wave(180) - 5 * sheets };
}
export function saysAt(days) {
  const y = yearOf(days), s = line(SHEETS, y), g = line(GREEN, y), out = []; if (y > 2060) return ' Nobody knows how it will look at this date, so it is drawn as it is today.'; if (y >= 2000) return '';
  if (s > .5) out.push('Ice up to three kilometres thick lies on the north of America and Europe'); else if (s > .04) out.push('The last of the great ice sheets are melting'); if (g > .3) out.push('The Sahara is green'); if (y < 1880) out.push('There is no electric light yet, so the night side is dark'); else out.push('Electric light is still spreading');
  return ` At this date: ${out.map(t => t[0].toLowerCase() + t.slice(1)).join('; ')}. The coasts and the land are drawn as they are today.`;
}
