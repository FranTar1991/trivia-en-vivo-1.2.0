const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const GameEngine = require('../src/game/GameEngine');
const QuestionRepository = require('../src/questions/QuestionRepository');

const bank = question => [
  'ronda: 1',
  `pregunta: ${question}`,
  '1: Correcta',
  '2: Dos',
  '3: Tres',
  '4: Cuatro',
  'correcta: 1',
  'dato: Pregunta de prueba.'
].join('\n');

function createEngine(t, includeSecondSet = true) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-sets-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const firstPath = path.join(directory, 'preguntas.txt');
  fs.writeFileSync(firstPath, bank('Pregunta del Set 1'));
  if (includeSecondSet) fs.writeFileSync(path.join(directory, 'preguntas2.txt'), bank('Pregunta del Set 2'));

  const events = [];
  const engine = new GameEngine({
    emit: (name, payload) => events.push({ name, payload }),
    questionRepository: new QuestionRepository(firstPath),
    segundos: 60000,
    pausaRevelar: 2,
    pausaFinRonda: 2
  });
  t.after(() => engine.stop());
  return { engine, events };
}

function waitFor(events, name, predicate = () => true, timeoutMs = 1000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      const match = events.find(event => event.name === name && predicate(event.payload));
      if (match) return resolve(match.payload);
      if (Date.now() - started >= timeoutMs) return reject(new Error(`Timed out waiting for ${name}`));
      setTimeout(poll, 2);
    };
    poll();
  });
}

test('manual mode preserves set results until one guarded next-set start', async t => {
  const { engine, events } = createEngine(t);
  engine.start();
  engine.rankingService.recordCorrectAnswer('old-player', 'Jugador anterior', 180);
  engine.finRonda();
  const completed = await waitFor(events, 'set_completado');

  assert.equal(engine.fase, 'set_completado');
  assert.equal(engine.modoSiguienteSet, 'manual');
  assert.equal(completed.siguienteSetDisponible, true);
  assert.equal(engine.resultadoSet.set, 1);
  assert.equal(engine.rankingService.size, 1);
  assert.equal(engine.iniciarSiguienteSetManual(), false, 'manual progression waits for the celebration');
  assert.equal(engine.finalizarCelebracionSet(), true);
  assert.equal(engine.iniciarSiguienteSetManual(), true);
  assert.equal(engine.setNumber, 2);
  assert.equal(engine.fase, 'pregunta');
  assert.equal(engine.rondaIdx, 0);
  assert.equal(engine.idx, 0);
  assert.equal(engine.actual.texto, 'Pregunta del Set 2');
  assert.equal(engine.rankingService.size, 0);
  assert.equal(engine.victoriasRonda.size, 0);
  assert.equal(engine.resultadoSet, null);
  assert.equal(engine.iniciarSiguienteSetManual(), false, 'repeated starts cannot start the same set twice');
});

test('skipping reveals the answer briefly then advances without waiting for the question clock', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-skip-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const firstPath = path.join(directory, 'preguntas.txt');
  fs.writeFileSync(firstPath, `${bank('Pregunta uno')}\n\n${bank('Pregunta dos')}`);

  const events = [];
  const engine = new GameEngine({
    emit: (name, payload) => events.push({ name, payload, at: Date.now() }),
    questionRepository: new QuestionRepository(firstPath),
    segundos: 60,
    pausaRevelar: 10000,
    pausaFinRonda: 2
  });
  t.after(() => engine.stop());
  engine.start();
  assert.equal(engine.actual.texto, 'Pregunta uno');

  engine.saltar();
  const reveal = await waitFor(events, 'revelar');
  assert.equal(reveal.correcta, '1');
  assert.equal(engine.fase, 'revelar');
  const revealAt = events.find(event => event.name === 'revelar').at;
  await waitFor(events, 'pregunta', payload => payload.n === 2, 5000);
  const nextQuestionAt = events.find(event => event.name === 'pregunta' && event.payload.n === 2).at;

  assert.ok(nextQuestionAt - revealAt >= 1000, 'the answer remains visible briefly');
  assert.ok(nextQuestionAt - revealAt < 5000, 'the next question starts before the normal reveal delay expires');
  assert.equal(engine.actual.texto, 'Pregunta dos');
});

test('automatic mode starts only the next sequential file and keeps the mode active', async t => {
  const { engine, events } = createEngine(t);
  engine.setModoSiguienteSet('automatico');
  engine.start();
  engine.rankingService.recordCorrectAnswer('player', 'Jugador', 200);
  engine.finRonda();
  const completed = await waitFor(events, 'set_completado');

  assert.equal(completed.set, 1);
  assert.equal(engine.setNumber, 1, 'automatic mode waits for the champion celebration');
  assert.equal(engine.fase, 'set_completado');
  assert.equal(engine.finalizarCelebracionSet(), true);
  assert.equal(engine.setNumber, 2);
  assert.equal(engine.actual.texto, 'Pregunta del Set 2');
  assert.equal(engine.modoSiguienteSet, 'automatico');
  assert.equal(engine.rankingService.size, 0);
  assert.equal(engine.victoriasRonda.size, 0);
  assert.equal(events.findIndex(event => event.name === 'set_completado') < events.findIndex(event => event.name === 'pregunta' && event.payload.texto === 'Pregunta del Set 2'), true);
});

test('missing next set reports its exact filename and does not schedule retries', async t => {
  const { engine, events } = createEngine(t, false);
  engine.setModoSiguienteSet('automatico');
  engine.start();
  engine.finRonda();
  await waitFor(events, 'set_completado');
  engine.finalizarCelebracionSet();
  await new Promise(resolve => setTimeout(resolve, 20));

  assert.equal(engine.fase, 'set_completado');
  assert.equal(engine.setNumber, 1);
  assert.equal(engine.timer, null);
  assert.match(engine.mensajeSet, /preguntas2\.txt/);
  assert.equal(engine.iniciarSiguienteSetManual(), false);
});

test('reset clears the game and starts again from set 1', t => {
  const { engine, events } = createEngine(t);
  engine.start();
  engine.setNumber = 2;
  engine.modoSiguienteSet = 'automatico';
  engine.rankingService.recordCorrectAnswer('old-player', 'Jugador anterior', 200);
  engine.respuestas.set('old-player', '1');
  engine.victoriasRonda.set('old-player', {
    id: 'old-player', nombre: 'Jugador anterior', victorias: 2
  });
  engine.resultadoSet = { set: 2, campeones: [{ id: 'old-player' }] };
  engine.celebracionTerminada = true;
  engine.fase = 'set_completado';

  assert.equal(engine.reiniciarJuego(), true);
  assert.equal(engine.setNumber, 1);
  assert.equal(engine.fase, 'pregunta');
  assert.equal(engine.rondaIdx, 0);
  assert.equal(engine.idx, 0);
  assert.equal(engine.actual.texto, 'Pregunta del Set 1');
  assert.equal(engine.rankingService.size, 0);
  assert.equal(engine.respuestas.size, 0);
  assert.equal(engine.victoriasRonda.size, 0);
  assert.equal(engine.resultadoSet, null);
  assert.equal(engine.celebracionTerminada, false);
  assert.equal(engine.modoSiguienteSet, 'manual');
  assert.equal(events.some(event => event.name === 'ranking' && event.payload.length === 0), true);
});

test('manual mode waits and reports when the next set is missing', async t => {
  const { engine, events } = createEngine(t, false);
  engine.start();
  engine.finRonda();
  const completed = await waitFor(events, 'set_completado');

  assert.equal(completed.siguienteSetDisponible, false);
  assert.match(engine.mensajeSet, /preguntas2\.txt/);
  assert.equal(engine.fase, 'set_completado');
  assert.equal(engine.resultadoSet.set, 1);
  assert.equal(engine.finalizarCelebracionSet(), true);
  assert.equal(engine.resultadoSet.set, 1);
  assert.equal(engine.iniciarSiguienteSetManual(), false);
  assert.equal(engine.resultadoSet.set, 1);
});
