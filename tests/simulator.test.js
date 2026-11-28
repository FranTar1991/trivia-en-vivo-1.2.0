const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const net = require('node:net');
const path = require('node:path');
const { after, before, test } = require('node:test');

const projectRoot = path.join(__dirname, '..');
const events = [];
let serverProcess;
let socket;
let port;

function waitForEvent(name, predicate = () => true, timeoutMs = 7000) {
  const existing = events.find(event => event.name === name && predicate(event.payload));
  if (existing) return Promise.resolve(existing.payload);

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for Socket.IO event: ${name}`));
    }, timeoutMs);
    const waiter = event => {
      if (event.name !== name || !predicate(event.payload)) return;
      cleanup();
      resolve(event.payload);
    };
    const cleanup = () => {
      clearTimeout(timeout);
      const index = eventWaiters.indexOf(waiter);
      if (index >= 0) eventWaiters.splice(index, 1);
    };
    eventWaiters.push(waiter);
  });
}

const eventWaiters = [];

function sendEvent(name, payload) {
  socket.send(`42${JSON.stringify([name, payload])}`);
}

async function reservePort() {
  const probe = net.createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port: availablePort } = probe.address();
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return availablePort;
}

function startServer() {
  return new Promise((resolve, reject) => {
    let output = '';
    const startupTimeout = setTimeout(() => reject(new Error(`Server did not start. Output:\n${output}`)), 7000);
    serverProcess = spawn(process.execPath, ['server.js'], {
      cwd: projectRoot,
      env: { ...process.env, PORT: String(port), SEGUNDOS: '4', SIN_TIKTOK: '1' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    serverProcess.stdout.on('data', chunk => {
      output += chunk;
      if (!output.includes('TRIVIA EN VIVO')) return;
      clearTimeout(startupTimeout);
      resolve();
    });
    serverProcess.stderr.on('data', chunk => { output += chunk; });
    serverProcess.once('error', error => {
      clearTimeout(startupTimeout);
      reject(error);
    });
    serverProcess.once('exit', code => {
      if (code === 0) return;
      clearTimeout(startupTimeout);
      reject(new Error(`Server exited with code ${code}. Output:\n${output}`));
    });
  });
}

async function connectSocket() {
  if (typeof WebSocket !== 'function') {
    throw new Error('This integration test requires the Node.js global WebSocket API.');
  }

  socket = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out opening the Socket.IO WebSocket')), 5000);
    socket.addEventListener('error', () => {
      clearTimeout(timeout);
      reject(new Error('Could not connect to the local trivia server'));
    }, { once: true });
    socket.addEventListener('message', message => {
      const packet = String(message.data);
      if (packet.startsWith('0')) socket.send('40');
      if (packet.startsWith('40')) {
        clearTimeout(timeout);
        resolve();
      }
      if (packet === '2') socket.send('3');
      if (!packet.startsWith('42')) return;
      const [name, payload] = JSON.parse(packet.slice(2));
      const event = { name, payload };
      events.push(event);
      for (const waiter of [...eventWaiters]) waiter(event);
    });
  });
}

before(async () => {
  port = await reservePort();
  await startServer();
  await connectSocket();
});

after(async () => {
  if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill('SIGTERM');
    await Promise.race([once(serverProcess, 'exit'), new Promise(resolve => setTimeout(resolve, 1500))]);
  }
});

test('test mode starts, pauses and resumes, then scores simulated numeric votes', async () => {
  const initial = await waitForEvent('estado');
  const tiktok = await waitForEvent('estado_tiktok');
  assert.equal(initial.pausado, false);
  assert.ok(initial.pregunta, 'the game should start with a question');
  assert.equal(initial.configuracion.tituloJuego, 'Quién es el más inteligente');
  assert.equal(initial.configuracion.segundosPregunta, 4);
  assert.equal(initial.pregunta.tema, 'Science and technology');
  assert.deepEqual(Object.keys(initial.pregunta.opciones), ['1', '2', '3', '4']);
  assert.equal(initial.pregunta.segundos, 4);
  assert.match(tiktok.estado, /Modo prueba/);
  assert.equal(tiktok.conectado, false);

  sendEvent('ctl', { accion: 'pausar' });
  const paused = await waitForEvent('pausa', payload => payload.pausado === true);
  assert.ok(paused.restanteMs > 0 && paused.restanteMs <= 4000);
  sendEvent('ctl', { accion: 'simular', n: 10 });
  await new Promise(resolve => setTimeout(resolve, 250));
  assert.equal(events.some(event => event.name === 'revelar'), false, 'a paused question must not reveal');

  sendEvent('ctl', { accion: 'reanudar' });
  await waitForEvent('reanudar_pregunta');
  await waitForEvent('pausa', payload => payload.pausado === false);

  sendEvent('ctl', { accion: 'actualizar_titulo', titulo: 'Reto relámpago' });
  const titleUpdate = await waitForEvent('configuracion_juego', data => data.tituloJuego === 'Reto relámpago');
  assert.equal(titleUpdate.tituloJuego, 'Reto relámpago');

  sendEvent('ctl', { accion: 'actualizar_duracion', segundos: 30 });
  const timerUpdate = await waitForEvent('reanudar_pregunta', data => data.segundos === 30);
  assert.equal(timerUpdate.segundos, 30);
  assert.ok(timerUpdate.endsAt - Date.now() > 29_000);

  sendEvent('ctl', { accion: 'simular', n: 50 });
  await new Promise(resolve => setTimeout(resolve, 250));
  sendEvent('ctl', { accion: 'saltar' });
  const reveal = await waitForEvent('revelar', () => true, 6000);
  assert.equal(reveal.total, 50);
  assert.deepEqual(Object.keys(reveal.conteos), ['1', '2', '3', '4']);
  assert.equal(Object.values(reveal.conteos).reduce((sum, count) => sum + count, 0), 50);
  assert.equal(reveal.aciertos, reveal.conteos[reveal.correcta]);
  assert.ok(Array.isArray(reveal.ranking));
  assert.ok(reveal.ranking.every(player => Number.isFinite(player.puntos) && player.aciertos > 0));
  assert.ok(reveal.ranking.every(player => player.puntos >= 100 && player.puntos <= 200));
});
