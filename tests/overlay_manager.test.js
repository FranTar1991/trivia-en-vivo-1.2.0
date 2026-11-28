const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { TriviaOverlayManager, normalizeCategory } = require('../public/overlay-manager');

class FakeSocket {
  constructor() { this.handlers = new Map(); this.outgoing = []; }
  on(name, handler) { this.handlers.set(name, handler); }
  off(name) { this.handlers.delete(name); }
  emit(name, payload) { this.outgoing.push({ name, payload }); }
  receive(name, payload) { this.handlers.get(name)?.(payload); }
}

class FakeFrame {
  constructor() {
    this.listeners = new Map();
    this.messages = [];
    this.loadCount = 0;
    this.classList = { add() {}, remove() {} };
    this.contentWindow = {
      location: { href: 'about:blank' },
      postMessage: (message, origin) => this.messages.push({ message, origin })
    };
  }
  set src(value) {
    this._src = value;
    this.contentWindow.location.href = value;
    this.loadCount++;
  }
  get src() { return this._src; }
  addEventListener(name, handler) { this.listeners.set(name, handler); }
  removeEventListener(name) { this.listeners.delete(name); }
  dispatch(name) { this.listeners.get(name)?.({ currentTarget: this }); }
  ready(windowObject, origin) {
    const session = new URL(this.src).searchParams.get('overlaySession');
    windowObject.dispatch('message', {
      source: this.contentWindow, origin,
      data: { type: 'trivia-overlay:ready', session }
    });
  }
  initialized(windowObject, origin) {
    const session = new URL(this.src).searchParams.get('overlaySession');
    windowObject.dispatch('message', {
      source: this.contentWindow, origin,
      data: { type: 'trivia-overlay:initialized', session }
    });
  }
}

function createHarness(options = {}) {
  const listeners = new Map();
  const windowObject = {
    location: { origin: 'https://trivia.test' },
    crypto: { randomUUID: () => `session-${Math.random()}` },
    addEventListener: (name, handler) => listeners.set(name, handler),
    removeEventListener: name => listeners.delete(name),
    dispatch: (name, event) => listeners.get(name)?.(event)
  };
  const frame = new FakeFrame();
  const socket = new FakeSocket();
  const manager = new TriviaOverlayManager({
    frame, socket, windowObject, locationObject: windowObject.location,
    loadTimeoutMs: 1000, ...options
  });
  return { manager, frame, socket, windowObject };
}

const overlayList = [
  { path: '/overlays/general.html', categories: ['General'] },
  { path: '/overlays/history.html', categories: ['History', 'Historia'] }
];

test('normalizes category names and falls back to General for unregistered categories', () => {
  const { manager, frame } = createHarness({ overlays: overlayList });
  assert.equal(normalizeCategory('  HISTÓRIA   '), 'historia');
  assert.equal(manager.resolve(' hIsTóRy ').path, '/overlays/history.html');
  assert.equal(manager.resolve('Geography').path, '/overlays/general.html');
  assert.equal(new URL(frame.src).pathname, '/overlays/general.html');
  manager.destroy();
});

test('loads once per category, initializes with the latest snapshot, and keeps server timer data', () => {
  const { manager, frame, socket, windowObject } = createHarness({ overlays: overlayList });
  socket.receive('estado', {
    fase: 'pregunta', pausado: false,
    pregunta: { tema: 'General', texto: 'Primera', ronda: 1, n: 1, total: 2, segundos: 20, endsAt: 50000, ahora: 30000, opciones: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' } },
    ranking: [{ id: 'player-1', nombre: 'Ana', puntos: 120 }],
    configuracion: { tituloJuego: 'Trivia', segundosPregunta: 20 }, n: 2
  });
  assert.equal(frame.loadCount, 1, 'the initial General iframe is reused');

  socket.receive('pregunta', {
    tema: 'History', texto: 'Segunda', ronda: 1, n: 2, total: 2,
    segundos: 17, endsAt: 62000, ahora: 45000,
    opciones: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' }
  });
  assert.equal(frame.loadCount, 2, 'a changed registered category loads its own page');
  const timerAtSwitch = manager.state.pregunta.endsAt;
  assert.equal(timerAtSwitch, 62000);
  assert.deepEqual(manager.state.ranking, [{ id: 'player-1', nombre: 'Ana', puntos: 120 }]);

  socket.receive('pregunta', {
    tema: '  HISTÓRIA ', texto: 'Tercera', ronda: 2, n: 1, total: 1,
    segundos: 17, endsAt: 77000, ahora: 60000,
    opciones: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' }
  });
  assert.equal(frame.loadCount, 2, 'an alias for the same category does not reload the iframe');
  assert.equal(manager.state.pregunta.endsAt, 77000, 'the overlay receives, but does not recalculate, server timing');

  frame.ready(windowObject, windowObject.location.origin);
  frame.initialized(windowObject, windowObject.location.origin);
  const init = frame.messages.find(item => item.message.type === 'trivia-overlay:init');
  assert.equal(init.message.state.pregunta.texto, 'Tercera');
  assert.equal(init.message.state.pregunta.endsAt, 77000);
  assert.deepEqual(init.message.state.ranking, [{ id: 'player-1', nombre: 'Ana', puntos: 120 }]);

  socket.receive('ranking', [{ id: 'player-1', nombre: 'Ana', puntos: 150 }]);
  const update = frame.messages.at(-1).message;
  assert.equal(update.type, 'trivia-overlay:update');
  assert.equal(update.state.pregunta.endsAt, 77000);
  assert.equal(update.state.ranking[0].puntos, 150);
  manager.destroy();
});

test('keeps pause and championship snapshots intact and validates child controls', () => {
  const { manager, frame, socket, windowObject } = createHarness({ overlays: overlayList });
  const question = { tema: 'General', texto: 'Activa', n: 1, ronda: 1, total: 1, endsAt: 50000, ahora: 30000, segundos: 20, opciones: {} };
  socket.receive('estado', { fase: 'pregunta', pregunta: question, ranking: [], configuracion: {} });
  frame.ready(windowObject, windowObject.location.origin);
  frame.initialized(windowObject, windowObject.location.origin);

  socket.receive('pausa', { pausado: true, restanteMs: 9300, faseAnterior: 'pregunta' });
  socket.receive('ranking', [{ id: 'player-2', nombre: 'Luis', puntos: 210 }]);
  socket.receive('set_completado', { campeones: [{ id: 'player-2', nombre: 'Luis', victorias: 2 }] });
  assert.equal(manager.state.fase, 'set_completado');
  assert.equal(manager.state.pausado, true);
  assert.equal(manager.state.restanteMs, 9300);
  assert.equal(manager.state.pregunta.endsAt, 50000);
  assert.equal(manager.state.ranking[0].puntos, 210);

  const session = new URL(frame.src).searchParams.get('overlaySession');
  windowObject.dispatch('message', {
    source: {}, origin: windowObject.location.origin,
    data: { type: 'trivia-overlay:control', session, action: 'set_celebracion_finalizada' }
  });
  assert.equal(socket.outgoing.length, 0, 'messages from another frame are ignored');
  windowObject.dispatch('message', {
    source: frame.contentWindow, origin: 'https://untrusted.test',
    data: { type: 'trivia-overlay:control', session, action: 'set_celebracion_finalizada' }
  });
  assert.equal(socket.outgoing.length, 0, 'messages from another origin are ignored');
  windowObject.dispatch('message', {
    source: frame.contentWindow, origin: windowObject.location.origin,
    data: { type: 'trivia-overlay:control', session, action: 'set_celebracion_finalizada' }
  });
  assert.deepEqual(socket.outgoing, [{ name: 'ctl', payload: { accion: 'set_celebracion_finalizada' } }]);
  manager.destroy();
});

test('falls back to General if a registered overlay never completes its ready handshake', async () => {
  const { manager, frame, socket } = createHarness({ overlays: overlayList, loadTimeoutMs: 10 });
  socket.receive('pregunta', { tema: 'History', texto: 'Pregunta', n: 1, endsAt: 1000, ahora: 0, opciones: {} });
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(new URL(frame.src).pathname, '/overlays/general.html');
  manager.destroy();
});

test('plays exit transition before switching from an initialized question to another category', async () => {
  const { manager, frame, socket, windowObject } = createHarness({ overlays: overlayList, exitTransitionMs: 15 });
  socket.receive('estado', {
    fase: 'pregunta',
    pregunta: { tema: 'General', texto: 'Primera', n: 1, total: 2, segundos: 20, endsAt: 50000, ahora: 30000, opciones: {} },
    ranking: [],
    configuracion: {}
  });
  frame.ready(windowObject, windowObject.location.origin);
  frame.initialized(windowObject, windowObject.location.origin);

  socket.receive('pregunta', {
    tema: 'History', texto: 'Segunda', n: 2, total: 2, segundos: 20, endsAt: 70000, ahora: 50000, opciones: {}
  });
  const exitMessage = frame.messages.at(-1).message;
  assert.equal(exitMessage.type, 'trivia-overlay:update');
  assert.equal(exitMessage.event.name, 'pregunta_salida');
  assert.equal(frame.loadCount, 1);

  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(frame.loadCount, 2);
  assert.equal(new URL(frame.src).pathname, '/overlays/history.html');
  manager.destroy();
});

test('keeps the active overlay visible until the next iframe has initialized', () => {
  const standby = new FakeFrame();
  const { manager, frame: primary, socket, windowObject } = createHarness({ overlays: overlayList, standbyFrame: standby, exitTransitionMs: 0 });
  socket.receive('estado', { fase: 'pregunta', pregunta: { tema: 'General', texto: 'Primera' }, ranking: [] });
  primary.ready(windowObject, windowObject.location.origin);
  primary.initialized(windowObject, windowObject.location.origin);
  socket.receive('pregunta', { tema: 'History', texto: 'Siguiente' });
  assert.equal(standby.loadCount, 1);
  assert.equal(manager.activeFrame, primary, 'the old overlay remains active while the new page loads');
  standby.ready(windowObject, windowObject.location.origin);
  standby.initialized(windowObject, windowObject.location.origin);
  assert.equal(manager.activeFrame, standby, 'the new overlay becomes active after initialization');
  manager.destroy();
});

test('registers History, Mathematics, Football, Science and technology, English, Wildlife, Human body, and Countries and capitals in DEFAULT_OVERLAYS with contract-compliant overlays and no sample data', () => {
  const { manager } = createHarness();
  assert.equal(manager.resolve('History').path, '/overlays/history.html');
  assert.equal(manager.resolve('Historia').path, '/overlays/history.html');
  assert.equal(manager.resolve('  HISTÓRIA  ').path, '/overlays/history.html');
  assert.equal(manager.resolve('Mathematics').path, '/overlays/mathematics.html');
  assert.equal(manager.resolve('  MATEMÁTICAS ').path, '/overlays/mathematics.html');
  assert.equal(manager.resolve('Physics').path, '/overlays/mathematics.html');
  assert.equal(manager.resolve('Matemáticas y física').path, '/overlays/mathematics.html');
  assert.equal(manager.resolve('Football').path, '/overlays/football.html');
  assert.equal(manager.resolve('  FÚTBOL ').path, '/overlays/football.html');
  assert.equal(manager.resolve('Soccer').path, '/overlays/football.html');
  assert.equal(manager.resolve('Science and technology').path, '/overlays/science-technology.html');
  assert.equal(manager.resolve('  CIENCIA Y TECNOLOGÍA ').path, '/overlays/science-technology.html');
  assert.equal(manager.resolve('English').path, '/overlays/english.html');
  assert.equal(manager.resolve('  INGLÉS ').path, '/overlays/english.html');
  assert.equal(manager.resolve('Wildlife').path, '/overlays/wildlife.html');
  assert.equal(manager.resolve('  VIDA SALVAJE ').path, '/overlays/wildlife.html');
  assert.equal(manager.resolve('Fauna').path, '/overlays/wildlife.html');
  assert.equal(manager.resolve('Human body').path, '/overlays/human-body.html');
  assert.equal(manager.resolve('  CUERPO HUMANO ').path, '/overlays/human-body.html');
  assert.equal(manager.resolve('Cuerpo').path, '/overlays/human-body.html');
  assert.equal(manager.resolve('Countries and capitals').path, '/overlays/countries-capitals.html');
  assert.equal(manager.resolve('  PAÍSES Y CAPITALES ').path, '/overlays/countries-capitals.html');
  assert.equal(manager.resolve('Geography').path, '/overlays/general.html');
  manager.destroy();

  const overlayChecks = [
    {
      file: 'history.html',
      forbidden: ['HISTORIA UNIVERSAL', 'Cristóbal Colón', '1453', 'Alex23', 'Carito']
    },
    {
      file: 'mathematics.html',
      forbidden: ['MATEMÁTICAS Y FÍSICA', 'número π', '2.14', '3.14', 'Alex23', 'Carito']
    },
    {
      file: 'football.html',
      forbidden: ['TRIVIA DE FÚTBOL', 'Mundiales de fútbol', 'Brasil', 'Alex23', 'Carito']
    },
    {
      file: 'science-technology.html',
      forbidden: ['CIENCIA Y TECNOLOGÍA', 'sistema solar', 'Júpiter', 'Saturno', 'Alex23', 'Carito']
    },
    {
      file: 'english.html',
      forbidden: ['Alex23', 'Carito']
    },
    {
      file: 'wildlife.html',
      forbidden: ['ANIMALES SALVAJES', '¿Qué animal', 'Alex23', 'Carito']
    },
    {
      file: 'human-body.html',
      forbidden: ['Alex23', 'Carito']
    },
    {
      file: 'countries-capitals.html',
      forbidden: ['Alex23', 'Carito']
    }
  ];
  for (const { file, forbidden } of overlayChecks) {
    const filePath = path.join(__dirname, '..', 'public', 'overlays', file);
    const html = fs.readFileSync(filePath, 'utf8');
    assert.match(html, /<h3>Ranking<\/h3>/, `${file} uses the requested ranking title`);
    assert.match(html, /<html lang="es" data-category="[^"]+">/, `${file} declares its visible title category`);
    for (const requiredId of [
      'id="hook-title"', 'id="num"', 'id="qbox"', 'id="q"',
      'id="timer"', 'id="ring"', 'id="t"', 'id="ans"',
      'id="cnt"', 'id="fact"', 'id="toast"', 'id="rank"',
      'id="rank-player-template"', 'id="pause-banner"',
      'id="podium"', 'id="champion-screen"', 'id="champion-player-template"'
    ]) {
      assert.ok(html.includes(requiredId), `${file} is missing ${requiredId}`);
    }
    assert.ok(html.includes('<script src="./general.js"></script>'));
    for (const sampleText of forbidden) {
      assert.equal(html.includes(sampleText), false, `${file} must not contain sample data: ${sampleText}`);
    }
  }
});
