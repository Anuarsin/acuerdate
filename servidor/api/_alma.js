// Lo que cada bot siente por cada persona (o por otro bot): de -100 (no la soporta) a 100 (la adora). Sin IA ni base de datos: solo cuentas.
// En la tabla "opiniones" queda lo que se ha ganado o perdido; aquí se le suma la primera impresión y se va olvidando con los días.
import { azar } from './_bots.js';

export const OLVIDO = .985;   // cada día se borra un poco: nadie es fan ni hater para siempre
const entre = (x, a, b) => Math.min(Math.max(x, a), b);
const dias = act => act ? Math.max(0, (Date.now() - new Date(act).getTime()) / 864e5) : 0;

/** fila: { valor, act } de la tabla, o nada si todavía no se conocen */
export function opina(bot, persona, animo = 0, fila = null) {
  // la química: hay gente que cae bien o mal porque sí. Antes de leerle nada casi no se nota
  const u = azar(`op:${bot}:${persona}`) * 2 - 1, quimica = Math.sign(u) * Math.abs(u) ** 1.8 * 38 + animo * 7;
  return Math.round(entre(fila ? quimica + fila.valor * OLVIDO ** dias(fila.act) : quimica * .3, -100, 100));
}

// anomalías: menos de 1 de cada 100 puede llegar a esto con una persona, y solo si su opinión es muy fuerte
export function rareza(bot, persona) {
  const a = azar(`raro:${bot}:${persona}`);
  return a < .002 ? 'enamorado' : a < .005 ? 'intenso' : a < .009 ? 'rebelde' : '';
}
export function lazo(bot, persona, op) {
  const r = rareza(bot, persona);
  if (r === 'enamorado' && op >= 50) return r;
  if (r === 'intenso' && Math.abs(op) >= 40) return r;
  if (r === 'rebelde' && op <= -45) return r;
  return op >= 45 ? 'fan' : op >= 15 ? 'agrado' : op > -15 ? 'neutro' : op > -45 ? 'desagrado' : 'hater';
}
export const RAROS = ['enamorado', 'intenso', 'rebelde'];

const TRATO = { amable: 3, normal: 0, burlon: -3, grosero: -9, disculpa: 6 };
/** qué valora cada uno para formarse una opinión: [peso de las ideas, peso del trato] */
function valora(bot) {
  const a = azar(`valora:${bot}`);
  return a < .24 ? [.2, .2] : a < .5 ? [1.5, .4] : a < .74 ? [.4, 1.5] : [1, 1];   // les da igual · las ideas · el trato · un poco de todo
}
/** cuánto cambia la opinión de un bot sobre quien escribió algo. voto: 1, -1 o 0 (lo leyó y no votó).
 *  Reaccionan como la gente: lo primero que leen de alguien ya les deja una opinión propia (primera), distinta en cada uno. Después la mayoría de
 *  mensajes no les mueve nada, alguno les llega al alma, y repetir lo mismo no los convence (peso, ver pesoDe).
 *  valor: lo que ya sentía. Quien ya tiene una opinión formada no la cambia por un solo mensaje. */
export function cambio(bot, mania, trato, voto, { evento, peso = 1, valor = 0, primera = false } = {}) {
  const [ideas, modales] = valora(bot), toca = azar(`toca:${bot}:${evento}`);
  if (toca < .4 && !primera) return 0;   // le pasó por encima
  const golpe = primera ? 1.2 + toca * 3.4 : toca > .95 ? 4 : .4 + (toca - .4) * 2;
  let t = TRATO[trato] || 0;
  if (mania === 'contrario' && t < 0) t = -t * .5;   // a estos les divierte la pelea
  if (!voto) t *= .4;
  let d = (voto * 4 * ideas + t * modales) * golpe * peso;
  if (d < 0) d *= .7 + azar(`rencor:${bot}`) * .8;
  else if (valor < -10) d *= 1.2 - azar(`rencor:${bot}`);   // el rencoroso casi no perdona
  if (d * valor > 0) d *= 1 - Math.abs(valor) / 110;         // de fan a fanático cuesta cada vez más
  else if (Math.abs(valor) > 30) d *= .6;                     // y al convencido cuesta moverlo
  return entre(d, -45, 45);
}
/** cuánto cuenta lo nuevo de alguien: publicar mucho seguido pesa cada vez menos, y repetir lo mismo casi nada */
export const pesoDe = (recientes, repite) => (repite ? .08 : 1) / (1 + recientes * .6);

/** qué escoge en una votación. gana: a quién le gusta esa opción (los fans o los haters de quien se habla, o todos) */
export function elige(bot, votacion, opciones, op) {
  const peso = opciones.map((o, i) => Math.exp((azar(`${votacion}:op${i}`) - .5) * 1.4 + ({ fans: 1, haters: -1 }[o.gana] || 0) * op / 100 * 4));
  let x = azar(`${bot}:${votacion}:elige`) * peso.reduce((a, b) => a + b, 0);
  const i = peso.findIndex(p => (x -= p) < 0); return i < 0 ? 0 : i;
}
// los que más hablan: unos 60 de los 1000, para que se vuelvan caras conocidas
export const delElenco = bot => azar(`elenco:${bot}`) < .06;
/** escoge n al azar, con más chance para los de más peso */
export function sortea(lista, peso, n) {
  return lista.map(x => [-Math.log(1 - Math.random()) / Math.max(peso(x), 1e-6), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
}
/** qué tantas ganas tiene de hablar de esa persona. b: { id, rasgos, op, lazo } */
export function ganasDeHablar(b, temas = []) {
  let p = (delElenco(b.id) ? 14 : 1) * (.25 + (Math.abs(b.op) / 40) ** 1.5);
  if (RAROS.includes(b.lazo)) p *= 7;
  if (temas.some(t => b.rasgos.temas.includes(t))) p *= 1.8;
  return p * ({ callado: .15, metido: 2, contrario: 1.4 }[b.rasgos.mania] || 1);
}
