import {stars, constellations} from '../assets/sky-catalog.js';
import {BY_ID} from './data.js';

const planets = [
 ['Mercury', 'Меркурий'], ['Venus', 'Венера'], ['Mars', 'Марс'],
 ['Jupiter', 'Юпитер', 'Есекқырған'], ['Saturn', 'Сатурн', 'Қоңырқай'],
 ['Uranus', 'Уран'], ['Neptune', 'Нептун']
].map(([target, ...aliases]) => {
 const {id, name, type, color} = BY_ID[target.toLowerCase()];
 return {id, target, name, type, color, aliases: [target, ...aliases],
  aid: id === 'uranus' ? 'Әдетте бинокль немесе телескоп қажет.' : id === 'neptune' ? 'Телескоп қажет.' : '',
  href: 'explore.html?body=' + id, link: '3D моделін ашу'};
});

export const solarObjects = [
 {id: 'sun', target: 'Sun', name: 'Күн', type: 'Жұлдыз', color: '#ffca79',
  aliases: ['Sun', 'Солнце', 'Sol', '10', 'JPL 10'], href: 'solar.html', link: 'Күн жүйесін ашу',
  aid: 'Күнге тікелей қарама. Арнайы қорғаныш сүзгісі қажет.'},
 {id: 'moon', target: 'Moon', name: 'Ай', type: 'Жердің табиғи серігі', color: '#f0e4c9',
  aliases: ['Moon', 'Луна', 'Luna', '301', 'JPL 301'], href: 'moon.html?observation=1', link: '«Ай қайда?» бетін ашу'},
 ...planets.map((planet, i) => {
  const code = [199, 299, 499, 599, 699, 799, 899][i];
  return {...planet, aliases: [...planet.aliases, String(code), 'JPL ' + code]};
 })
];
export const skyObjects = [...solarObjects, ...stars.map(star => ({
 ...star, id: 'hip-' + star.hip, target: star, type: 'Жұлдыз', color: '#e2ebff'
}))];
export {constellations};

const normalize = value => value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '');
const searchIndex = skyObjects.map(object => ({object, terms: [object.name, ...object.aliases].map(normalize)}));

export function findObjects(value) {
 const query = normalize(value);
 if (!query) return value.trim() ? [] : skyObjects;
 const exact = [], partial = [];
 for (const {object, terms} of searchIndex) {
  if (terms.includes(query)) exact.push(object);
  else if (terms.some(term => term.includes(query))) partial.push(object);
 }
 return [...exact, ...partial];
}
