// Trivia en vivo para TikTok LIVE. Uso: node server.js   (o doble clic en INICIAR.command)
const express = require('express'), http = require('http'), path = require('path'), fs = require('fs');
const { Server } = require('socket.io');

const USUARIO_PREDETERMINADO = (process.env.TIKTOK_USER || 'fran.tardencilla').replace(/^@/, '');
const SEGUNDOS = +process.env.SEGUNDOS || 20;
const PAUSA_REVELAR = 10000;
const PAUSA_FIN_RONDA = +process.env.PAUSA_FIN_RONDA || 11000;
const PUERTO = process.env.PORT || 3000;
const ARCHIVO = path.join(__dirname, 'preguntas.txt');
const TOP_LIMIT = 20;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));
app.get('/estado', (_q, r) => r.json({
  tiktok,
  tiktokUsuario: tiktokUsername,
  fase,
  pausado: fase === 'pausa',
  ronda: rondas.length ? rondaIdx + 1 : 0,
  totalRondas: rondas.length,
  jugadores: ranking.size
}));

let tiktok = process.env.SIN_TIKTOK === '1' ? 'Modo prueba (sin TikTok)' : 'Sin conectar';
let tiktokConnection = null;
let tiktokConnecting = false;
let tiktokUsername = USUARIO_PREDETERMINADO;
let rondas = [];
let rondaIdx = -1;
let idx = -1;
let fase = 'espera';
let faseAntesPausa = null;
let restanteMs = 0;
let accionPendiente = null;
let actual = null;
let endsAt = 0;
let respuestas = new Map();
let timer = null;
let ultimo = null;
let ultimoPodio = null;
let ultimoConteo = 0;
const ranking = new Map();

function cargarRondas() {
  const grupos = new Map();
  for (const bloque of fs.readFileSync(ARCHIVO, 'utf8').replace(/\r/g, '').split(/\n\s*\n/)) {
    const q = { ronda: '1', opciones: {} };
    for (const l of bloque.split('\n')) {
      const t = l.trim();
      let m;
      if (!t || t.startsWith('#')) continue;
      if ((m = t.match(/^ronda\s*:\s*(.+)$/i))) q.ronda = m[1].trim();
      else if ((m = t.match(/^pregunta\s*:\s*(.+)$/i))) q.texto = m[1];
      else if ((m = t.match(/^correcta\s*:\s*([1-4])/))) q.correcta = m[1];
      else if ((m = t.match(/^dato\s*:\s*(.+)$/i))) q.dato = m[1].trim();
      else if ((m = t.match(/^([1-4])\s*[:).]\s*(.+)$/))) q.opciones[m[1]] = m[2];
    }
    if (q.texto && q.correcta && '1234'.split('').every(k => q.opciones[k])) {
      if (!grupos.has(q.ronda)) grupos.set(q.ronda, []);
      grupos.get(q.ronda).push(q);
    } else if (q.texto) {
      console.warn('[AVISO] Pregunta incompleta (revisa el formato):', q.texto);
    }
  }
  return [...grupos.values()];
}

const preguntasActuales = () => (rondas.length && rondaIdx >= 0 ? rondas[rondaIdx % rondas.length] : []);
const top = (limit = TOP_LIMIT) => [...ranking.values()].sort((a, b) => b.puntos - a.puntos).slice(0, limit);

const pubQ = () => {
  const lista = preguntasActuales();
  return actual && {
    ronda: rondaIdx + 1,
    totalRondas: rondas.length,
    n: idx + 1,
    total: lista.length,
    texto: actual.texto,
    opciones: actual.opciones,
    segundos: SEGUNDOS,
    endsAt,
    ahora: Date.now()
  };
};

function emitirEstadoControl() {
  io.emit('estado_control', {
    fase,
    pausado: fase === 'pausa',
    faseAntesPausa,
    ronda: rondas.length ? rondaIdx + 1 : 0,
    totalRondas: rondas.length
  });
}

function emitirEstadoTikTok() {
  io.emit('estado_tiktok', {
    estado: tiktok, usuario: tiktokUsername,
    conectando: tiktokConnecting,
    conectado: !!tiktokConnection && !tiktokConnecting && /^Conectado/.test(tiktok)
  });
}

function pausar() {
  if (fase === 'pausa') return;
  clearTimeout(timer);
  timer = null;
  faseAntesPausa = fase;
  restanteMs = 0;
  accionPendiente = null;

  if (fase === 'pregunta') {
    restanteMs = Math.max(0, endsAt - Date.now());
  } else if (fase === 'revelar') {
    const lista = preguntasActuales();
    const esUltima = lista.length > 0 && idx >= lista.length - 1;
    accionPendiente = esUltima ? 'fin_ronda' : 'siguiente';
  } else if (fase === 'fin_ronda') {
    accionPendiente = 'nueva_ronda';
  }

  fase = 'pausa';
  io.emit('pausa', { pausado: true, restanteMs, faseAnterior: faseAntesPausa });
  emitirEstadoControl();
  console.log('[PAUSA] Trivia detenida para hablar con el público.');
}

function reanudar() {
  if (fase !== 'pausa') return;
  clearTimeout(timer);
  timer = null;

  const anterior = faseAntesPausa || 'pregunta';
  faseAntesPausa = null;

  if (anterior === 'pregunta') {
    fase = 'pregunta';
    const espera = restanteMs > 0 ? restanteMs : SEGUNDOS * 1000;
    endsAt = Date.now() + espera;
    restanteMs = 0;
    io.emit('reanudar_pregunta', { endsAt, ahora: Date.now() });
    io.emit('pausa', { pausado: false });
    timer = setTimeout(revelar, espera);
  } else if (anterior === 'revelar') {
    fase = 'revelar';
    io.emit('pausa', { pausado: false });
    const sig = accionPendiente;
    accionPendiente = null;
    timer = setTimeout(() => {
      if (sig === 'fin_ronda') finRonda();
      else siguiente();
    }, 1500);
  } else if (anterior === 'fin_ronda') {
    fase = 'fin_ronda';
    io.emit('pausa', { pausado: false });
    accionPendiente = null;
    timer = setTimeout(() => siguiente({ reiniciarPuntajes: true, avanzarRonda: true }), 1500);
  } else {
    io.emit('pausa', { pausado: false });
    siguiente();
  }

  emitirEstadoControl();
  console.log('[PLAY] Trivia reanudada.');
}

function siguiente({ reiniciarPuntajes = false, avanzarRonda = false } = {}) {
  clearTimeout(timer);
  faseAntesPausa = null;
  restanteMs = 0;
  accionPendiente = null;

  if (reiniciarPuntajes) {
    ranking.clear();
    ultimo = null;
    ultimoPodio = null;
    io.emit('ranking', []);
  }
  try {
    rondas = cargarRondas();
  } catch (e) {
    console.error('No pude leer preguntas.txt:', e.message);
  }
  if (!rondas.length) {
    console.log('No hay preguntas válidas en preguntas.txt');
    timer = setTimeout(() => siguiente({ reiniciarPuntajes, avanzarRonda }), 5000);
    return;
  }

  if (rondaIdx < 0) {
    rondaIdx = 0;
    idx = 0;
  } else if (avanzarRonda) {
    rondaIdx = (rondaIdx + 1) % rondas.length;
    idx = 0;
  } else {
    const lista = preguntasActuales();
    idx = (idx + 1) % lista.length;
  }

  const lista = preguntasActuales();
  actual = lista[idx];
  respuestas = new Map();
  ultimo = null;
  fase = 'pregunta';
  endsAt = Date.now() + SEGUNDOS * 1000;
  io.emit('pregunta', pubQ());
  emitirEstadoControl();
  console.log(`[RONDA ${rondaIdx + 1}/${rondas.length} | PREGUNTA ${idx + 1}/${lista.length}] ${actual.texto} (Correcta: ${actual.correcta})`);
  timer = setTimeout(revelar, SEGUNDOS * 1000);
}

function finRonda() {
  clearTimeout(timer);
  fase = 'fin_ronda';
  faseAntesPausa = null;
  restanteMs = 0;
  accionPendiente = null;

  const podio = top(3);
  const rondaActualNum = rondaIdx + 1;
  const totalRondas = rondas.length;
  const siguienteRondaNum = ((rondaIdx + 1) % totalRondas) + 1;
  ultimoPodio = {
    podio,
    ronda: rondaActualNum,
    totalRondas,
    siguienteRonda: siguienteRondaNum,
    duracion: PAUSA_FIN_RONDA
  };
  io.emit('fin_ronda', ultimoPodio);
  emitirEstadoControl();
  console.log(`[FIN DE RONDA ${rondaActualNum}/${totalRondas}] Top 3:`, podio.map((j, i) => `${i + 1}. ${j.nombre} (${j.puntos} pts)`).join(' | ') || 'Sin ganadores');
  timer = setTimeout(() => siguiente({ reiniciarPuntajes: true, avanzarRonda: true }), PAUSA_FIN_RONDA);
}

function revelar() {
  if (fase !== 'pregunta') return;
  clearTimeout(timer);
  fase = 'revelar';

  const conteos = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let aciertos = 0;

  for (const [id, r] of respuestas) {
    conteos[r.op]++;
    if (r.op !== actual.correcta) continue;
    aciertos++;

    const actualJugador = ranking.get(id) || { id, nombre: r.nombre, puntos: 0, aciertos: 0 };
    actualJugador.nombre = r.nombre;
    actualJugador.puntos += r.pts;
    actualJugador.aciertos += 1;
    ranking.set(id, actualJugador);
  }

  const lista = preguntasActuales();
  const leaderboard = top(TOP_LIMIT);
  const esUltima = lista.length > 0 && idx >= lista.length - 1;
  ultimo = {
    correcta: actual.correcta,
    dato: actual.dato || '',
    conteos,
    total: respuestas.size,
    aciertos,
    ranking: leaderboard,
    esUltima
  };
  io.emit('revelar', ultimo);
  emitirEstadoControl();
  console.log('[RANKING]', leaderboard.map((j, i) => `${i + 1}. ${j.nombre}: ${j.puntos} pts (${j.aciertos} aciertos)`).join(' | ') || 'Sin puntos aún');

  timer = setTimeout(() => {
    if (esUltima) finRonda();
    else siguiente();
  }, PAUSA_REVELAR);
}

function responder(id, nombre, texto) {
  if (fase !== 'pregunta') return;
  if (!id || respuestas.has(id)) return;

const m = String(texto || '').trim().match(/^(?:opci[oó]n\s*)?([1-4])\s*[).:!]?$/i);
if (!m) return;

  const rapidez = Math.max(0, Math.min(1, (endsAt - Date.now()) / (SEGUNDOS * 1000)));
  const pts = 100 + Math.round(100 * rapidez);
const op = m[1];

  respuestas.set(id, { op, nombre, pts });
  console.log(`[VOTO] ${nombre} (${id}) -> opción ${op} (+${pts} pts si acierta)`);

  if (Date.now() - ultimoConteo > 600) {
    ultimoConteo = Date.now();
    io.emit('conteo', respuestas.size);
  }
}

io.on('connection', s => {
  s.emit('estado', {
    fase,
    pausado: fase === 'pausa',
    pregunta: pubQ(),
    reveal: ultimo,
    podio: ultimoPodio,
    ranking: top(TOP_LIMIT),
    n: respuestas.size
  });
  emitirEstadoControl();
  s.emit('estado_tiktok', {
    estado: tiktok, usuario: tiktokUsername,
    conectando: tiktokConnecting,
    conectado: !!tiktokConnection && !tiktokConnecting && /^Conectado/.test(tiktok)
  });

  s.on('pausar', pausar);
  s.on('reanudar', reanudar);

  s.on('ctl', c => {
    if (!c || !c.accion) return;
    if (c.accion === 'tiktok_conectar') conectarTikTok(c.usuario);
    if (c.accion === 'tiktok_desconectar') desconectarTikTok();
    if (c.accion === 'pausar' || c.accion === 'detener') pausar();
    if (c.accion === 'reanudar' || c.accion === 'play') reanudar();
    if (c.accion === 'toggle_pausa') {
      if (fase === 'pausa') reanudar();
      else pausar();
    }
    if (c.accion === 'saltar') {
      const lista = preguntasActuales();
      if (fase === 'pausa') reanudar();
      else if (fase === 'pregunta') revelar();
      else if (fase === 'revelar' && lista.length > 0 && idx >= lista.length - 1) finRonda();
      else if (fase === 'fin_ronda') siguiente({ reiniciarPuntajes: true, avanzarRonda: true });
      else siguiente();
    }
    if (c.accion === 'simular') {
      const cantidad = Math.max(1, Math.min(50, +(c.n || 10)));
      for (let i = 0; i < cantidad; i++) {
        const num = 1 + Math.floor(Math.random() * 40);
responder(`sim_${i}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, `Prueba${num}`, String(1 + Math.floor(Math.random() * 4)));      }
    }
    if (c.accion === 'bienvenida') {
      const nombres = [
        'CarlosM', 'Valeria_23', 'MateoGT', 'SofiaReyes', 'DiegoNica',
        'Camila_ok', 'Andres99', 'Lucia_V', 'KevinP', 'Fernanda_m',
        'Jafet_CR', 'Mariana_sv', 'Sebas_07', 'AlejandraL', 'Bryan_t'
      ];
      const cantidad = Math.max(1, Math.min(20, +(c.n || 1)));
      for (let i = 0; i < cantidad; i++) {
        const base = nombres[Math.floor(Math.random() * nombres.length)];
        const sufijo = Math.random() < 0.5 ? '' : Math.floor(10 + Math.random() * 89);
        const nombre = `${base}${sufijo}`;
        console.log('[SIMULAR ENTRADA]', nombre);
        io.emit('bienvenida', { nombre });
      }
    }
  });
});

function extraerUsuario(d) {
  const fuentes = [d && d.user, d && d.sender, d && d.commenter, d].filter(Boolean);
  let id = '';
  let nombre = '';

  for (const f of fuentes) {
    if (!id && (f.userId || f.uniqueId || f.id)) {
      id = String(f.userId || f.uniqueId || f.id);
    }
    if (!nombre && (f.nickname || f.uniqueId || f.name)) {
      nombre = String(f.nickname || f.uniqueId || f.name).slice(0, 24);
    }
  }

  if (!id) {
    id = `anon_${nombre || 'viewer'}_${Math.random().toString(36).slice(2, 7)}`;
  }
  if (!nombre) {
    nombre = 'Invitado';
  }

  return { id, nombre };
}

async function conectarTikTok(usuarioSolicitado) {
  if (process.env.SIN_TIKTOK === '1') {
    tiktok = 'Modo prueba (TikTok desactivado por SIN_TIKTOK=1)';
    emitirEstadoTikTok();
    return;
  }
  if (tiktokConnecting || (tiktokConnection && /^Conectado/.test(tiktok))) return;

  const usuario = String(usuarioSolicitado || tiktokUsername || USUARIO_PREDETERMINADO)
    .trim().replace(/^@/, '');
  if (!usuario) {
    tiktok = 'Escribe un usuario de TikTok';
    emitirEstadoTikTok();
    return;
  }

  tiktokUsername = usuario;
  tiktokConnecting = true;
  tiktok = `Conectando a @${usuario}...`;
  emitirEstadoTikTok();

  try {
    const { TikTokLiveConnection, WebcastEvent, ControlEvent } = await import('tiktok-live-connector');
    // enableExtendedGiftInfo debe quedarse en false (true requiere un plan de pago).
    const c = new TikTokLiveConnection(usuario, { enableExtendedGiftInfo: false });
    tiktokConnection = c;

    c.on(ControlEvent.CONNECTED, () => {
      tiktokConnecting = false;
      tiktok = 'Conectado a @' + usuario;
      console.log('[TIKTOK] Conectado a @' + usuario);
      emitirEstadoTikTok();
    });

    c.on(ControlEvent.DISCONNECTED, () => {
      tiktokConnection = null;
      tiktokConnecting = false;
      tiktok = 'Desconectado';
      console.log('[TIKTOK] Desconectado');
      emitirEstadoTikTok();
    });

    c.on(ControlEvent.ERROR, e => {
      const mensaje = (e && (e.info || e.message)) || e;
      console.error('[TIKTOK ERROR]', mensaje);
      tiktok = 'Error: ' + String(mensaje).slice(0, 140);
      emitirEstadoTikTok();
    });

    c.on(WebcastEvent.MEMBER, d => {
      const u = extraerUsuario(d);
      console.log('[ENTRÓ]', u.nombre);
      io.emit('bienvenida', { nombre: u.nombre });
    });

    c.on(WebcastEvent.CHAT, d => {
      const u = extraerUsuario(d);
      const comentario = String(d.content || d.comment || d.text || '').trim();
      if (!comentario) {
        console.log('[CHAT] Mensaje recibido sin texto:', d);
        return;
      }
      console.log('[CHAT]', u.nombre, ':', comentario);
      responder(u.id, u.nombre, comentario);
    });

    console.log('[TIKTOK] Solicitud manual: conectando a @' + usuario + '...');
    await c.connect();
    tiktokConnecting = false;
    if (!/^Conectado/.test(tiktok)) tiktok = 'Conexión iniciada con @' + usuario;
    emitirEstadoTikTok();
  } catch (e) {
    console.error('[TIKTOK] No se pudo conectar:', e.message || e);
    tiktokConnection = null;
    tiktokConnecting = false;
    tiktok = 'No se pudo conectar: ' + String(e.message || e).slice(0, 120);
    emitirEstadoTikTok();
  }
}

async function desconectarTikTok() {
  const c = tiktokConnection;
  tiktokConnection = null;
  tiktokConnecting = false;
  if (c) {
    try {
      if (typeof c.disconnect === 'function') await c.disconnect();
    } catch (e) {
      console.error('[TIKTOK] Error al desconectar:', e.message || e);
    }
  }
  tiktok = 'Desconectado';
  console.log('[TIKTOK] Desconectado manualmente desde el panel.');
  emitirEstadoTikTok();
}

server.listen(PUERTO, () => {
  console.log(`\nTRIVIA EN VIVO\n  Pantalla: http://localhost:${PUERTO}\n  Panel:    http://localhost:${PUERTO}/control.html\n`);
  siguiente();
  // TikTok permanece desconectado hasta que el usuario pulse Conectar en el panel.
  emitirEstadoTikTok();
});
