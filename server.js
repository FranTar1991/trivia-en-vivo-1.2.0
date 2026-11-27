// Trivia en vivo para TikTok LIVE. Uso: node server.js   (o doble clic en INICIAR.command)
const express = require('express'), http = require('http'), path = require('path');
const { Server } = require('socket.io');
const GameEngine = require('./src/game/GameEngine');
const SocketManager = require('./src/realtime/SocketManager');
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
const responder = (id, nombre, texto, avatar) => gameEngine.responder(id, nombre, texto, avatar);

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_q, r) => r.json({ status: 'ok' }));
app.get('/estado', (_q, r) => r.json({
  tiktok,
  tiktokUsuario: tiktokUsername,
  ...gameEngine.getStatus()
}));

function emitirEstadoTikTok() {
  io.emit('estado_tiktok', obtenerEstadoTikTok());
}

function obtenerEstadoTikTok() {
  return {
    estado: tiktok, usuario: tiktokUsername,
    conectando: tiktokConnecting,
    conectado: !!tiktokConnection && !tiktokConnecting && /^Conectado/.test(tiktok)
  };
}

function extraerUsuario(d) {
  const fuentes = [d && d.user, d && d.sender, d && d.commenter, d].filter(Boolean);
  let id = '';
  let nombre = '';
  let avatar = '';

  for (const f of fuentes) {
    if (!id && (f.userId || f.uniqueId || f.id)) {
      id = String(f.userId || f.uniqueId || f.id);
    }
    if (!nombre && (f.nickname || f.uniqueId || f.name)) {
      nombre = String(f.nickname || f.uniqueId || f.name).slice(0, 24);
    }
    const pictureCandidates = [
      f.profilePictureUrl,
      f.profilePictureUrls,
      f.userDetails && f.userDetails.profilePictureUrls,
      f.avatarThumb && f.avatarThumb.urlList && f.avatarThumb.urlList[0],
      f.avatarThumb && f.avatarThumb.url_list && f.avatarThumb.url_list[0]
    ];
    const picture = pictureCandidates.map(value => Array.isArray(value) ? value[0] : value)
      .find(value => typeof value === 'string' && /^https?:\/\//i.test(value));
    if (!avatar && picture) avatar = picture;
  }

  if (!id) {
    id = `anon_${nombre || 'viewer'}_${Math.random().toString(36).slice(2, 7)}`;
  }
  if (!nombre) {
    nombre = 'Invitado';
  }

  return { id, nombre, avatar: avatar || undefined };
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
      responder(u.id, u.nombre, comentario, u.avatar);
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
  let disconnectError = null;
  if (c) {
    try {
      if (typeof c.disconnect === 'function') await c.disconnect();
    } catch (e) {
      console.error('[TIKTOK] Error al desconectar:', e.message || e);
      disconnectError = e;
    }
  }
  tiktok = 'Desconectado';
  console.log('[TIKTOK] Desconectado manualmente desde el panel.');
  emitirEstadoTikTok();
  return disconnectError;
}

const socketManager = new SocketManager(io, gameEngine, {
  getTikTokState: obtenerEstadoTikTok,
  connectTikTok: conectarTikTok,
  disconnectTikTok: desconectarTikTok
});
socketManager.start();

let shuttingDown = false;
let gameStarted = false;

function cerrarSocketIO() {
  return new Promise((resolve, reject) => {
    io.close(error => error ? reject(error) : resolve());
  });
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[SHUTDOWN] Recibida ${signal}; cerrando recursos...`);

  // Socket.IO also stops the HTTP server from accepting new connections.
  const socketClose = cerrarSocketIO();
  gameEngine.stop();

  let shutdownError = null;
  try {
    if (await desconectarTikTok()) shutdownError = new Error('TikTok connection did not close cleanly');
  } catch (error) {
    shutdownError = error;
    console.error('[SHUTDOWN] Error al cerrar TikTok:', error.message || error);
  }

  try {
    await socketClose;
  } catch (error) {
    shutdownError = shutdownError || error;
    console.error('[SHUTDOWN] Error al cerrar HTTP/Socket.IO:', error.message || error);
  }

  if (shutdownError) {
    console.error('[SHUTDOWN] El cierre terminó con errores.');
    process.exitCode = 1;
  } else {
    console.log('[SHUTDOWN] Servidor cerrado correctamente.');
  }
}

process.once('SIGINT', () => { void shutdown('SIGINT'); });
process.once('SIGTERM', () => { void shutdown('SIGTERM'); });

server.on('error', error => {
  console.error('[SERVER] No se pudo iniciar o mantener el servidor:', error.message || error);
  process.exitCode = 1;
  void shutdown('server error');
});

server.listen(PUERTO, () => {
  console.log(`\nTRIVIA EN VIVO\n  Pantalla: http://localhost:${PUERTO}\n  Panel:    http://localhost:${PUERTO}/control.html\n`);
  if (gameStarted) return;
  gameStarted = true;
  try {
    gameEngine.start();
    // TikTok permanece desconectado hasta que el usuario pulse Conectar en el panel.
    emitirEstadoTikTok();
  } catch (error) {
    console.error('[SERVER] Error al inicializar la trivia:', error.stack || error);
    void shutdown('startup error');
  }
});
