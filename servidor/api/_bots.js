// Los 1000 bots: cómo es cada uno, cuándo llega a una reseña y qué vota. Todo se calcula aquí, sin base de datos ni IA.
// Lo que sienten por cada persona está en _alma.js y cómo hablan en _voz.js.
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

// Lo que pesa al votar, en orden: qué tan buena es la idea (juicio de la IA), sus gustos y lo que siente por quien la escribió.
// El azar solo desempata: algo bueno sube y algo malo baja, aunque cada bot tenga su propio criterio.
const inclina = ap => { const p = Math.min(Math.max(ap, 4), 96) / 100; return Math.log(p / (1 - p)) * 1.2; };
const animoDelDia = (mania, c) => (azar(`${c.bot}:dia:${c.dia}`) - .5) * (mania === 'cambiante' ? 1.6 : .4);
function decide(x, mania, s, c) {
  if (mania === 'seguidor' && c.arriba + c.abajo >= 10) x += (c.arriba / (c.arriba + c.abajo) - .5) * 4;
  if (mania === 'contrario' && azar(s + ':contra') < .5) x = -x * .6;
  return azar(s + ':voto') < 1 / (1 + Math.exp(-x)) ? 1 : -1;
}
// si el texto habla de alguien (los bots lo hacen), pesa lo que siente por esa persona: a favor le gusta a sus fans, en contra a sus haters
const porQuien = (juicio, c) => ({ favor: 1, contra: -1 }[juicio.hacia] || 0) * (c.sobre || 0) / 100 * 2.6;

// juicio de la IA (una vez por reseña) + forma de ser del bot → 1 arriba, -1 abajo, 0 la ignora.
// c: { bot, resena, dia, largo, foto, arriba, abajo, autor, sobre }; autor y sobre: su opinión (-100 a 100) de quien escribe y de quien se habla
export function vota(rasgos, juicio, c) {
  const { temas, animo, novedad, ganas, mania } = rasgos, leGusta = juicio.temas.some(t => temas.includes(t)), s = `${c.bot}:${c.resena}`;
  const op = c.autor || 0, fuerte = Math.max(Math.abs(op), juicio.hacia && juicio.hacia !== 'nada' ? Math.abs(c.sobre || 0) : 0) / 100;

  let interes = ganas + (leGusta ? .35 : 0) + (juicio.temas.includes('dinero') ? .2 : 0) + fuerte * .4;
  if (juicio.relacion === 'poco') interes -= .2;
  if (juicio.relacion === 'no') interes -= .15;   // charla: también se lee, pero menos
  if (c.largo > 350) interes -= mania === 'flojo' ? .6 : .08;
  if (mania === 'callado') interes *= .25;
  if (mania === 'metido') interes = Math.max(interes, .85);
  if (juicio.tipo === 'spam') interes *= .15;
  if (juicio.repite) interes *= .4;   // eso ya lo leyeron
  if (azar(s + ':interes') > Math.min(interes, .95)) return 0;

  let x = inclina(juicio.apoyo) + animoDelDia(mania, c) + op / 100 * 1.2 + porQuien(juicio, c);
  if (juicio.tipo === 'agregar') x += novedad * .7;
  if (juicio.tipo === 'quitar') x -= novedad * .6 + (leGusta ? .8 : 0);
  if (juicio.tipo === 'arreglar') x += (leGusta ? .5 : 0) - animo * .3;
  if (juicio.tipo === 'elogio') x += animo * .7 + (leGusta ? .4 : 0);
  if (juicio.tipo === 'queja') x -= animo * .8;
  if (mania === 'desconfiado' && (juicio.tipo === 'arreglar' || juicio.tipo === 'queja')) x += c.foto ? .6 : -.9;
  return decide(x, mania, s, c);
}

// una respuesta la lee cerca de un tercio de los bots, y solo los que ya vieron la reseña
export const TOTAL_RESP = 300;
export const llegaronResp = ms => Math.floor(llegaron(ms) * TOTAL_RESP / TOTAL);
// igual que vota(), pero pesa lo que él votó en aquello que contesta: apoya a quien piensa como él.
// juicio: { postura: apoya | contradice | aparte, apoyo, trato, hacia } · c: { bot, respuesta, dia, previo: su voto en lo que contesta, arriba, abajo, autor, sobre }
export function votaResp(rasgos, juicio, c) {
  const { ganas, mania } = rasgos, s = `${c.bot}:r${c.respuesta}`, op = c.autor || 0;
  let interes = ganas * .8 + (c.previo ? .25 : -.1) + Math.abs(op) / 100 * .3;
  if (juicio.postura === 'aparte') interes -= .15;
  if (juicio.repite) interes *= .4;
  if (mania === 'callado') interes *= .25;
  if (mania === 'metido') interes = Math.max(interes, .8);
  if (azar(s + ':interes') > Math.min(interes, .95)) return 0;
  let x = inclina(juicio.apoyo) + animoDelDia(mania, c) + op / 100 * 1.2 + porQuien(juicio, c);
  if (juicio.postura === 'apoya') x += c.previo * 1.5;
  if (juicio.postura === 'contradice') x -= c.previo * 1.5;
  return decide(x, mania, s, c);
}
