const path = require('node:path');

const USUARIO_PREDETERMINADO = (process.env.TIKTOK_USER || 'fran.tardencilla').replace(/^@/, '');
const SEGUNDOS = +process.env.SEGUNDOS || 20;
const PAUSA_REVELAR = 10000;
const GRACIA_RESPUESTA_MS = 3000;
const PAUSA_FIN_RONDA = +process.env.PAUSA_FIN_RONDA || 11000;
const PUERTO = process.env.PORT || 3000;
const ARCHIVO = path.join(__dirname, '..', '..', 'preguntas.txt');
const TOP_LIMIT = 20;
const SIN_TIKTOK = process.env.SIN_TIKTOK === '1';
const TITULO_JUEGO_PREDETERMINADO = '¿Qué tanto sabes de ';
const DURACIONES_PREGUNTA = Object.freeze([15, 20, 25, 30]);

module.exports = {
  USUARIO_PREDETERMINADO,
  SEGUNDOS,
  PAUSA_REVELAR,
  GRACIA_RESPUESTA_MS,
  PAUSA_FIN_RONDA,
  PUERTO,
  ARCHIVO,
  TOP_LIMIT,
  SIN_TIKTOK,
  TITULO_JUEGO_PREDETERMINADO,
  DURACIONES_PREGUNTA
};
