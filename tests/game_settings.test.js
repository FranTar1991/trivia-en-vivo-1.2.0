const assert = require('node:assert/strict');
const { test } = require('node:test');
const GameEngine = require('../src/game/GameEngine');
const { TITULO_JUEGO_PREDETERMINADO, DURACIONES_PREGUNTA } = require('../src/config');

const questions = [1, 2].map(number => ({
  ronda: '1',
  texto: `Pregunta ${number}`,
  opciones: { 1: 'Uno', 2: 'Dos', 3: 'Tres', 4: 'Cuatro' },
  correcta: '1'
}));

function createEngine(t, segundos = 20) {
  const events = [];
  const engine = new GameEngine({
    emit: (name, payload) => events.push({ name, payload }),
    questionRepository: { load: () => [[...questions]], hasSet: () => false },
    segundos
  });
  t.after(() => engine.stop());
  return { engine, events };
}

test('publishes the default title and immediately broadcasts a title capped at 35 characters', t => {
  const { engine, events } = createEngine(t);
  assert.equal(engine.getInitialState().configuracion.tituloJuego, TITULO_JUEGO_PREDETERMINADO);
  assert.equal(engine.actualizarTituloJuego('Título personalizado que supera los treinta y cinco caracteres'), true);
  assert.equal(Array.from(engine.tituloJuego).length, 35);
  assert.equal(events.at(-2).name, 'configuracion_juego');
  assert.equal(events.at(-2).payload.tituloJuego, engine.tituloJuego);
  assert.equal(events.at(-1).name, 'estado_control');
  assert.equal(engine.actualizarTituloJuego(null), false);
});

test('updates an active question to a fresh allowed duration and uses it on following questions', t => {
  const { engine, events } = createEngine(t);
  engine.start();
  const priorDeadline = engine.endsAt;

  assert.deepEqual(DURACIONES_PREGUNTA, [15, 20, 25, 30]);
  assert.equal(engine.actualizarDuracionPregunta(30), true);
  assert.equal(engine.SEGUNDOS, 30);
  assert.ok(engine.endsAt - Date.now() > 29_000);
  assert.ok(engine.endsAt > priorDeadline);
  assert.equal(engine.pubQ().segundos, 30);
  assert.equal(events.findLast(event => event.name === 'reanudar_pregunta').payload.segundos, 30);

  engine.siguiente();
  assert.equal(engine.actual.texto, 'Pregunta 2');
  assert.equal(engine.pubQ().segundos, 30);
  assert.equal(engine.actualizarDuracionPregunta(16), false);
  assert.equal(engine.SEGUNDOS, 30);
});

test('changing duration during a paused question resets its remaining time', t => {
  const { engine } = createEngine(t);
  engine.start();
  engine.pausar();

  const snapshot = engine.getInitialState();
  assert.equal(snapshot.fase, 'pausa');
  assert.equal(snapshot.pausado, true);
  assert.equal(snapshot.faseAntesPausa, 'pregunta');
  assert.equal(snapshot.restanteMs, engine.restanteMs);
  assert.equal(snapshot.pregunta.texto, engine.actual.texto);

  assert.equal(engine.actualizarDuracionPregunta(15), true);
  assert.equal(engine.fase, 'pausa');
  assert.equal(engine.restanteMs, 15_000);
  engine.reanudar();
  assert.ok(engine.endsAt - Date.now() > 14_000);
  assert.equal(engine.SEGUNDOS, 15);
});
