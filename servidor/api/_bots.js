// Los 1000 bots: cómo es cada uno, cuándo llega a una reseña y qué vota. Todo se calcula aquí, sin base de datos ni IA.
import crypto from 'node:crypto';

export const TOTAL = 1000;
export const TEMAS = ['recordatorios', 'notificaciones', 'gym', 'comida', 'memoria', 'diseño', 'velocidad', 'errores', 'privacidad', 'amigos', 'dinero', 'general'];
const NOMBRES = 'Sofía Mateo Valentina Santiago Camila Sebastián Mariana Nicolás Isabella Samuel Lucía Tomás Gabriela Martín Daniela Emiliano Paula Joaquín Sara Diego Antonia Felipe Laura Andrés Manuela Julián Elena Simón Renata Gael Carolina Bruno Natalia Iván Alejandra Hugo Ximena Óscar Fernanda Raúl Regina Esteban Abril Leonardo Julieta Marcos Catalina Adrián Emma Rodrigo Olivia Cristian Violeta Fabián Miranda Rafael Noa Álvaro Salomé Ignacio Luna Damián Jimena Pablo'.split(' ');
const INICIALES = 'ABCDEFGHJLMNOPRSTV';
const GUSTO = { recordatorios: 'vivo de los recordatorios', notificaciones: 'me fijo en cómo avisa', gym: 'voy al gym', comida: 'anoto lo que como', memoria: 'juego los juegos de memoria', 'diseño': 'me fijo en lo bonito', velocidad: 'quiero que todo abra rápido', errores: 'encuentro cada fallo', privacidad: 'cuido mis datos', amigos: 'compito con mis amigos' };
// manías: cambian cómo vota y se leen en su perfil (la parte de cada una, sobre 1; el resto no tiene)
const MANIAS = [['metido', .1, 'Opino de todo, hasta de lo que no me importa.'], ['callado', .16, 'Casi nunca voto.'], ['contrario', .07, 'Me gusta llevar la contraria.'],
  ['seguidor', .13, 'Me dejo llevar por lo que votan los demás.'], ['flojo', .1, 'Si es muy largo, no lo leo.'], ['desconfiado', .1, 'Sin foto no creo nada.'], ['cambiante', .12, 'Depende de cómo amanecí.']];
const CARACTER = [['Difícil de convencer', -.9], ['Exigente', -.45], ['Con calma', .1], ['Buena onda', .5], ['Fan de la app', .9]];

// número entre 0 y 1 que siempre sale igual para el mismo texto
export const azar = s => crypto.createHash('sha256').update(s).digest().readUInt32BE(0) / 2 ** 32;

export function bot(n) {
  const a = k => azar(`bot:${n}:${k}`);
  const nombre = `${NOMBRES[n % NOMBRES.length]} ${INICIALES[Math.floor(n / NOMBRES.length)]}.`;
  const posibles = Object.keys(GUSTO), temas = [...posibles].sort((x, y) => a(x) - a(y)).slice(0, 2 + Math.floor(a('cuantos') * 2));
  const [car, animo] = CARACTER[Math.floor(a('caracter') * CARACTER.length)];
  const novedad = a('novedad') * 2 - 1;   // -1: la quiere simple · 1: quiere más cosas
  let m = a('mania'); const mania = MANIAS.find(x => (m -= x[1]) < 0);
  const cierre = mania ? mania[2] : novedad > .35 ? 'Siempre quiero más funciones.' : novedad < -.35 ? 'Mientras más simple, mejor.' : 'Si funciona, funciona.';
  const bio = `${car}. ${GUSTO[temas[0]][0].toUpperCase() + GUSTO[temas[0]].slice(1)} y ${GUSTO[temas[1]]}. ${cierre}`;
  return { nombre, bio, color: Math.floor(a('color') * 8), rasgos: { temas, animo, mania: mania ? mania[0] : '', novedad: +novedad.toFixed(2), ganas: +(.2 + a('ganas') * .55).toFixed(2) } };
}

// cuántos bots han visto la reseña a los "ms" de leída: 15 % a los 10 min, 42 % a la hora, 83 % a las 6 h, 99 % al día, todos a los 3 días
export function llegaron(ms) {
  const h = ms / 36e5;
  if (h <= 0) return 0;
  return h >= 72 ? TOTAL : Math.min(TOTAL, Math.floor(TOTAL * (1 - Math.exp(-((h / 2.48) ** .6625)))));
}

// juicio de la IA (una vez por reseña) + forma de ser del bot → 1 arriba, -1 abajo, 0 la ignora.
// c: { bot, resena, dia, largo, foto, arriba, abajo }, lo que el bot ve al llegar. Todo son cuentas: 1000 bots tardan milisegundos.
export function vota(rasgos, juicio, c) {
  const { temas, animo, novedad, ganas, mania } = rasgos, leGusta = juicio.temas.some(t => temas.includes(t)), s = `${c.bot}:${c.resena}`;
  const humor = (azar(`${c.bot}:dia:${c.dia}`) - .5) * (mania === 'cambiante' ? 3 : .8);   // unos días está de buenas y otros no

  let interes = ganas + (leGusta ? .35 : 0) + (juicio.temas.includes('dinero') ? .2 : 0) + humor * .1;
  if (juicio.relacion === 'poco') interes -= .3;
  if (c.largo > 350) interes -= mania === 'flojo' ? .6 : .08;
  if (mania === 'callado') interes *= .25;
  if (mania === 'metido') interes = Math.max(interes, .85);
  if (juicio.relacion === 'no') interes = mania === 'metido' ? .55 : mania === 'callado' ? 0 : .04;   // fuera de lugar: casi todos la ignoran
  if (azar(s + ':interes') > Math.min(interes, .95)) return 0;

  const ap = Math.min(Math.max(juicio.apoyo, 4), 94) / 100;
  let x = Math.log(ap / (1 - ap)) * .85 + humor + (azar(`${c.resena}:suerte`) - .5) * .6;
  if (juicio.tipo === 'agregar') x += novedad * 1.1;
  if (juicio.tipo === 'quitar') x -= novedad * .9 + (leGusta ? .8 : 0);
  if (juicio.tipo === 'arreglar') x += (leGusta ? .5 : 0) - animo * .4;
  if (juicio.tipo === 'elogio') x += animo * 1.2 + (leGusta ? .4 : 0);
  if (juicio.tipo === 'queja') x -= animo * 1.4;
  if (mania === 'desconfiado' && (juicio.tipo === 'arreglar' || juicio.tipo === 'queja')) x += c.foto ? .9 : -1.6;
  if (mania === 'seguidor' && c.arriba + c.abajo >= 10) x += (c.arriba / (c.arriba + c.abajo) - .5) * 5;
  if (mania === 'contrario') x = -x * .8;
  return azar(s + ':voto') < 1 / (1 + Math.exp(-x)) ? 1 : -1;
}

// una respuesta la lee cerca de un tercio de los bots, y solo los que ya vieron la reseña
export const TOTAL_RESP = 300;
export const llegaronResp = ms => Math.floor(llegaron(ms) * TOTAL_RESP / TOTAL);
// igual que vota(), pero pesa lo que él votó en la reseña: apoya a quien piensa como él.
// juicio: { postura: apoya | contradice | aparte (respecto a la reseña), apoyo } · c: { bot, respuesta, dia, resena: su voto en la reseña, arriba, abajo }
export function votaResp(rasgos, juicio, c) {
  const { animo, ganas, mania } = rasgos, s = `${c.bot}:r${c.respuesta}`;
  const humor = (azar(`${c.bot}:dia:${c.dia}`) - .5) * (mania === 'cambiante' ? 3 : .8);
  let interes = ganas * .8 + (c.resena ? .25 : -.1);
  if (juicio.postura === 'aparte') interes -= .3;
  if (mania === 'callado') interes *= .25;
  if (mania === 'metido') interes = Math.max(interes, .8);
  if (azar(s + ':interes') > Math.min(interes, .95)) return 0;
  const ap = Math.min(Math.max(juicio.apoyo, 4), 94) / 100;
  let x = Math.log(ap / (1 - ap)) * .85 + humor + animo * .3 + (azar(`r${c.respuesta}:suerte`) - .5) * .6;
  if (juicio.postura === 'apoya') x += c.resena * 1.5;
  if (juicio.postura === 'contradice') x -= c.resena * 1.5;
  if (mania === 'seguidor' && c.arriba + c.abajo >= 10) x += (c.arriba / (c.arriba + c.abajo) - .5) * 5;
  if (mania === 'contrario') x = -x * .8;
  return azar(s + ':voto') < 1 / (1 + Math.exp(-x)) ? 1 : -1;
}
