// The father's story, carried over word for word from the native game.
import { circuits } from './data.js'
import { save } from './save.js'
export const INTRO = "You inherited a shuttered garage and your father's Solstice. Mika, your oldest friend and mechanic, has a plan: enter the Afterlight Festival, win back the garage's reputation, and reach the summit race your father never finished."
export const CHAPTERS = [
  { who: 'Luca', place: 'Palm Coast', tone: '#ff8a4c', text: 'Luca runs the coastal delivery route. He knew your father, and offers your first invitation to the festival. Learn the rhythm of the coast and prove you belong.', says: 'Speed is easy. A clean line takes heart.', page: "The coast taught me that a road is never just asphalt. It's every person waiting at the other end. Take care of the car. Take better care of the people." },
  { who: 'Nova', place: 'Neon Harbor', tone: '#25d9ff', text: "Nova is the harbor's night-racing champion. Her crew protects the old waterfront from becoming another silent luxury district. Win her respect, and the city's roads open to you.", says: "The lights don't make the city. The people do.", page: "Nova was right: we drive to keep a place alive. Neon Harbor doesn't belong to the fastest driver. It belongs to everyone who calls it home." },
  { who: 'Rafa', place: 'Ember Canyon', tone: '#ffb547', text: "Rafa builds engines in a desert workshop. He values control over bravado. The canyon's tightening bends test whether you have learned to listen to your car.", says: 'Out here, patience is faster than pride.', page: 'I lost a race in Ember Canyon and found something better: patience. Lift before the bend. Look further than the next corner. That works off the road, too.' },
  { who: 'Iris', place: 'Cloudline', tone: '#b59bff', text: "Iris was your father's final rival. At Cloudline, the festival becomes more than a race: a chance to finish an old story and begin your own.", says: 'Your father left a road. You get to choose where it leads.', page: "Iris, if I never make it back to Cloudline, tell my kid this: the finish line was never the point. I wanted to see what waited beyond the mountain. Now it's their turn." }
]
export const CHIPS = 12, OPEN = 5
const here = i => circuits.filter(c => c.district === i).map(c => c.id)
export const starsIn = i => { const ids = here(i); return Object.entries(save.stars).reduce((n, [k, v]) => n + (ids.includes(parseInt(k)) ? v : 0), 0) }
export const chipsIn = i => Math.min(CHIPS, here(i).reduce((n, id) => n + (save.chips[id] || 0), 0))
export const chapter = () => { for (let i = 0; i < 3; i++) if (starsIn(i) < OPEN) return i; return 3 }
export const milestones = () => [['First light', 'Finish your first event', save.races > 0], ['A place on the podium', 'Win a circuit race', save.wins > 0], ['Collector', 'Own three cars', save.owned.length >= 3], ['Road to the summit', 'Reach Cloudline in the story', chapter() === 3], ['The whole notebook', 'Recover all four pages', [0, 1, 2, 3].every(i => chipsIn(i) >= CHIPS)]]
