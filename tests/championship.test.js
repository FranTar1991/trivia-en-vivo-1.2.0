const assert = require('node:assert/strict');
const { test } = require('node:test');
const GameEngine = require('../src/game/GameEngine');

function question(text, correcta = '1') {
  return {
    ronda: text,
    texto: text,
    opciones: { 1: 'Correcta', 2: 'Dos', 3: 'Tres', 4: 'Cuatro' },
    correcta
  };
}

function createEngine(t, rounds, setNumber = 1) {
  const events = [];
  const engine = new GameEngine({
    emit: (name, payload) => events.push({ name, payload }),
    questionRepository: {
      load: () => rounds,
      hasSet: () => false,
      getSetPath: number => `preguntas${number === 1 ? '' : number}.txt`
    },
    segundos: 60000,
    pausaRevelar: 3,
    pausaFinRonda: 5,
    setNumber
  });
  t.after(() => engine.stop());
  return { engine, events };
}

function waitFor(events, name, predicate = () => true, timeoutMs = 1000) {
  const existing = events.find(event => event.name === name && predicate(event.payload));
  if (existing) return Promise.resolve(existing.payload);
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      const found = events.find(event => event.name === name && predicate(event.payload));
      if (found) return resolve(found.payload);
      if (Date.now() - started >= timeoutMs) return reject(new Error(`Timed out waiting for ${name}`));
      setTimeout(poll, 2);
    };
    poll();
  });
}

test('accumulates round victories across rounds, resets round points, and ends on the last round', async t => {
  const { engine, events } = createEngine(t, [
    [question('Pregunta ronda uno')],
    [question('Pregunta ronda dos')]
  ]);

  engine.start();
  engine.responder('player-a', 'Ana', '1');
  engine.revelar();
  await waitFor(events, 'fin_ronda', payload => payload.ronda === 1);
  assert.equal(engine.victoriasRonda.get('player-a').victorias, 1);

  await waitFor(events, 'pregunta', payload => payload.ronda === 2);
  assert.equal(engine.rankingService.size, 0, 'round scores reset before round two');
  engine.responder('player-b', 'Beto', '1');
  engine.revelar();

  const result = await waitFor(events, 'set_completado');
  assert.equal(engine.fase, 'set_completado');
  assert.equal(result.set, 1);
  assert.equal(result.totalRondas, 2);
  assert.deepEqual(result.campeones.map(player => player.id).sort(), ['player-a', 'player-b']);
  assert.equal(result.victorias, 1);
  assert.deepEqual(engine.rankingService.getTop().map(player => player.id), ['player-b'], 'final round results remain available');

  const completedEvents = events.filter(event => event.name === 'set_completado').length;
  engine.saltar();
  engine.siguiente();
  assert.equal(engine.fase, 'set_completado', 'completed sets do not wrap to round one');
  assert.equal(events.filter(event => event.name === 'set_completado').length, completedEvents);
  assert.equal(events.filter(event => event.name === 'fin_ronda').length, 2, 'both round podium events remain emitted');
});

test('awards a round victory to every player tied for first place', async t => {
  const { engine } = createEngine(t, [[question('Ronda empatada')]], 3);
  engine.start();
  engine.rankingService.recordCorrectAnswer('player-a', 'Ana', 150, '/test-avatar.svg');
  engine.rankingService.recordCorrectAnswer('player-b', 'Beto', 150);
  engine.finRonda();

  const result = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out waiting for tied champions')), 1000);
    const check = () => {
      if (engine.resultadoSet) {
        clearTimeout(timeout);
        resolve(engine.resultadoSet);
      } else setTimeout(check, 2);
    };
    check();
  });

  assert.equal(result.set, 3);
  assert.deepEqual(result.campeones.map(player => player.id).sort(), ['player-a', 'player-b']);
  assert.equal(result.campeones.find(player => player.id === 'player-a').avatar, '/test-avatar.svg');
  assert.equal(result.campeones.find(player => player.id === 'player-b').avatar, undefined);
  assert.deepEqual([...engine.victoriasRonda.values()].map(player => player.victorias), [1, 1]);
});
