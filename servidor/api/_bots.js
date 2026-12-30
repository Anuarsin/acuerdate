// Los 1000 bots: cómo es cada uno, cuándo llega a una reseña y qué vota. Todo se calcula aquí, sin base de datos ni IA.
import crypto from 'node:crypto';

export const TOTAL = 1000;
export const TEMAS = ['recordatorios', 'notificaciones', 'gym', 'comida', 'memoria', 'diseño', 'velocidad', 'errores', 'privacidad', 'amigos', 'dinero', 'general'];
const NOMBRES = 'Sofía Mateo Valentina Santiago Camila Sebastián Mariana Nicolás Isabella Samuel Lucía Tomás Gabriela Martín Daniela Emiliano Paula Joaquín Sara Diego Antonia Felipe Laura Andrés Manuela Julián Elena Simón Renata Gael Carolina Bruno Natalia Iván Alejandra Hugo Ximena Óscar Fernanda Raúl Regina Esteban Abril Leonardo Julieta Marcos Catalina Adrián Emma Rodrigo Olivia Cristian Violeta Fabián Miranda Rafael Noa Álvaro Salomé Ignacio Luna Damián Jimena Pablo'.split(' ');
const INICIALES = 'ABCDEFGHJLMNOPRSTV';
const GUSTO = { recordatorios: 'vivo de los recordatorios', notificaciones: 'me fijo en cómo avisa', gym: 'voy al gym', comida: 'anoto lo que como', memoria: 'juego los juegos de memoria', 'diseño': 'me fijo en lo bonito', velocidad: 'quiero que todo abra rápido', errores: 'encuentro cada fallo', privacidad: 'cuido mis datos', amigos: 'compito con mis amigos' };
const CARACTER = [['Difícil de convencer', -.9], ['Exigente', -.45], ['Con calma', .1], ['Buena onda', .5], ['Fan de la app', .9]];

// número entre 0 y 1 que siempre sale igual para el mismo texto
export const azar = s => crypto.createHash('sha256').update(s).digest().readUInt32BE(0) / 2 ** 32;

export function bot(n) {
  const a = k => azar(`bot:${n}:${k}`);
  const nombre = `${NOMBRES[n % NOMBRES.length]} ${INICIALES[Math.floor(n / NOMBRES.length)]}.`;
  const posibles = Object.keys(GUSTO), temas = [...posibles].sort((x, y) => a(x) - a(y)).slice(0, 2 + Math.floor(a('cuantos') * 2));
  const [car, animo] = CARACTER[Math.floor(a('caracter') * CARACTER.length)];
  const novedad = a('novedad') * 2 - 1;   // -1: la quiere simple · 1: quiere más cosas
  const bio = `${car}. ${GUSTO[temas[0]][0].toUpperCase() + GUSTO[temas[0]].slice(1)} y ${GUSTO[temas[1]]}. ${novedad > .35 ? 'Siempre quiero más funciones.' : novedad < -.35 ? 'Mientras más simple, mejor.' : 'Si funciona, funciona.'}`;
  return { nombre, bio, color: Math.floor(a('color') * 8), rasgos: { temas, animo, novedad: +novedad.toFixed(2), ganas: +(.3 + a('ganas') * .45).toFixed(2) } };
}

// cuántos bots han visto la reseña a los "ms" de publicada: 8 % a los 10 min, 21 % a la hora, 50 % a las 6 h, 80 % al día, todos a los 8 días
export function llegaron(ms) {
  const h = ms / 36e5;
  if (h <= 0) return 0;
  return h >= 192 ? TOTAL : Math.min(TOTAL, Math.floor(TOTAL * (1 - Math.exp(-((h / 11) ** .6)))));
}

// juicio de la IA (una vez por reseña) + forma de ser del bot → 1 arriba, -1 abajo, 0 la ignora
export function vota(rasgos, juicio, semilla) {
  const { temas, animo, novedad, ganas } = rasgos, leGusta = juicio.temas.some(t => temas.includes(t));
  let interes = ganas + (leGusta ? .35 : 0) + (juicio.temas.includes('general') ? .05 : 0) - (juicio.tipo === 'otro' ? .3 : 0);
  if (juicio.temas.includes('dinero')) interes += .2;
  if (azar(semilla + ':interes') > Math.min(Math.max(interes, .05), .95)) return 0;
  const ap = Math.min(Math.max(juicio.apoyo, 3), 97) / 100;
  let x = Math.log(ap / (1 - ap));
  if (juicio.tipo === 'agregar') x += novedad * 1.1;
  if (juicio.tipo === 'quitar') x -= novedad * .9 + (leGusta ? .8 : 0);
  if (juicio.tipo === 'arreglar') x += (leGusta ? .5 : 0) - animo * .4;
  if (juicio.tipo === 'elogio') x += animo * 1.2 + (leGusta ? .4 : 0);
  if (juicio.tipo === 'queja') x -= animo * 1.4;
  return azar(semilla + ':voto') < 1 / (1 + Math.exp(-x)) ? 1 : -1;
}
