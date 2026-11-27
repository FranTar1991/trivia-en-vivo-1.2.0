// Trivia en vivo para TikTok LIVE. Uso: node server.js   (o doble clic en INICIAR.command)
const express = require('express'), http = require('http'), path = require('path');
const { Server } = require('socket.io');
const GameEngine = require('./src/game/GameEngine');
const {
  USUARIO_PREDETERMINADO,
  PUERTO,
  SIN_TIKTOK
} = require('./src/config');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

let tiktok = SIN_TIKTOK ? 'Modo prueba (sin TikTok)' : 'Sin conectar';
let tiktokConnection = null;
let tiktokConnecting = false;
let tiktokUsername = USUARIO_PREDETERMINADO;
const gameEngine = new GameEngine({ emit: (event, payload) => io.emit(event, payload) });
const responder = (id, nombre, texto) => gameEngine.responder(id, nombre, texto);

app.use(express.static(path.join(__dirname, 'public')));
app.get('/estado', (_q, r) => r.json({
  tiktok,
  tiktokUsuario: tiktokUsername,
  ...gameEngine.getStatus()
}));

function emitirEstadoTikTok() {
  io.emit('estado_tiktok', {
    estado: tiktok, usuario: tiktokUsername,
    conectando: tiktokConnecting,
    conectado: !!tiktokConnection && !tiktokConnecting && /^Conectado/.test(tiktok)
  });
}

io.on('connection', s => {
  s.emit('estado', gameEngine.getInitialState());
  gameEngine.emitirEstadoControl();
  s.emit('estado_tiktok', {
    estado: tiktok, usuario: tiktokUsername,
    conectando: tiktokConnecting,
    conectado: !!tiktokConnection && !tiktokConnecting && /^Conectado/.test(tiktok)
  });

  s.on('pausar', () => gameEngine.pausar());
  s.on('reanudar', () => gameEngine.reanudar());

  s.on('ctl', c => {
    if (!c || !c.accion) return;
    if (c.accion === 'tiktok_conectar') conectarTikTok(c.usuario);
    if (c.accion === 'tiktok_desconectar') desconectarTikTok();
    if (c.accion === 'pausar' || c.accion === 'detener') gameEngine.pausar();
    if (c.accion === 'reanudar' || c.accion === 'play') gameEngine.reanudar();
    if (c.accion === 'toggle_pausa') gameEngine.togglePausa();
    if (c.accion === 'saltar') gameEngine.saltar();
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
  if (SIN_TIKTOK) {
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
  gameEngine.start();
  // TikTok permanece desconectado hasta que el usuario pulse Conectar en el panel.
  emitirEstadoTikTok();
});
