const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const QuestionRepository = require('../src/questions/QuestionRepository');
const { ARCHIVO } = require('../src/config');

function repositoryFor(t, content) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-questions-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const filePath = path.join(directory, 'preguntas.txt');
  fs.writeFileSync(filePath, content);
  return new QuestionRepository(filePath);
}

function previousParser(content) {
  const themeMatch = content.match(/^\s*tema\s*:\s*(.+?)\s*$/im);
  const tema = themeMatch?.[1].trim() || 'General';
  content = content.replace(/^\s*tema\s*:\s*.+?\s*$/im, '');
  const grupos = new Map();
  for (const bloque of content.replace(/\r/g, '').split(/\n\s*\n/)) {
    const q = { ronda: '1', opciones: {}, tema };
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

test('loads a valid numeric-format question with all fields', t => {
  const repository = repositoryFor(t, [
    'ronda: 3',
    'pregunta: ¿Cuál opción es correcta?',
    '1: Primera',
    '2: Segunda',
    '3: Tercera',
    '4: Cuarta',
    'correcta: 2',
    'dato: Una explicación.'
  ].join('\n'));

  assert.deepEqual(repository.load(), [[{
    ronda: '3',
    opciones: { 1: 'Primera', 2: 'Segunda', 3: 'Tercera', 4: 'Cuarta' },
    tema: 'General',
    texto: '¿Cuál opción es correcta?',
    correcta: '2',
    dato: 'Una explicación.'
  }]]);
});

test('reads a bank theme and applies it to every question', t => {
  const repository = repositoryFor(t, [
    'tema: Geography',
    '',
    'ronda: 1\npregunta: Pregunta uno\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\npregunta: Pregunta dos\n1: A\n2: B\n3: C\n4: D\ncorrecta: 2'
  ].join('\n\n'));

  assert.deepEqual(repository.load()[0].map(question => question.tema), ['Geography', 'Geography']);
});

test('supports all configured theme labels and falls back to General when omitted', t => {
  const themes = ['General', 'History', 'Geography', 'Science and technology', 'World records', 'Famous people', 'Countries and capitals', 'Weird facts', 'Mathematics'];
  for (const theme of themes) {
    const repository = repositoryFor(t, `tema: ${theme}\n\nronda: 1\npregunta: ${theme}\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1`);
    assert.equal(repository.load()[0][0].tema, theme);
  }
  const legacy = repositoryFor(t, 'ronda: 1\npregunta: Sin tema\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1');
  assert.equal(legacy.load()[0][0].tema, 'General');
});

test('groups multiple rounds in first-seen order and preserves question order within each round', t => {
  const repository = repositoryFor(t, [
    'ronda: 2\npregunta: R2 primera\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\npregunta: R1 primera\n1: A\n2: B\n3: C\n4: D\ncorrecta: 2',
    'ronda: 2\npregunta: R2 segunda\n1: A\n2: B\n3: C\n4: D\ncorrecta: 3',
    'ronda: 1\npregunta: R1 segunda\n1: A\n2: B\n3: C\n4: D\ncorrecta: 4'
  ].join('\n\n'));

  const rounds = repository.load();
  assert.deepEqual(rounds.map(round => round.map(question => question.texto)), [
    ['R2 primera', 'R2 segunda'],
    ['R1 primera', 'R1 segunda']
  ]);
});

test('ignores comment lines and keeps numeric option identifiers', t => {
  const repository = repositoryFor(t, [
    '# Bank heading',
    'ronda: 1',
    '# Question note',
    'pregunta: Pregunta de prueba',
    '1: Uno',
    '2: Dos',
    '3: Tres',
    '4: Cuatro',
    'correcta: 4'
  ].join('\n'));

  const [[question]] = repository.load();
  assert.deepEqual(Object.keys(question.opciones), ['1', '2', '3', '4']);
  assert.equal(question.correcta, '4');
});

test('warns with the existing message and excludes incomplete questions', t => {
  const repository = repositoryFor(t, [
    'ronda: 1\npregunta: Válida\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\npregunta: Incompleta\n1: A\n2: B\n3: C\ncorrecta: 2'
  ].join('\n\n'));
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  let rounds;
  try {
    rounds = repository.load();
  } finally {
    console.warn = originalWarn;
  }

  assert.deepEqual(rounds.map(round => round.map(question => question.texto)), [['Válida']]);
  assert.deepEqual(warnings, [['[AVISO] Pregunta incompleta (revisa el formato):', 'Incompleta']]);
});

test('returns no rounds for an empty or wholly invalid file', t => {
  const empty = repositoryFor(t, '');
  const invalid = repositoryFor(t, 'ronda: 1\npregunta: Sin opciones\ncorrecta: 1');
  assert.deepEqual(empty.load(), []);

  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    assert.deepEqual(invalid.load(), []);
  } finally {
    console.warn = originalWarn;
  }
});

test('preserves the filesystem error for a missing question file', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-missing-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const repository = new QuestionRepository(path.join(directory, 'missing.txt'));
  assert.throws(() => repository.load(), { code: 'ENOENT' });
});

test('resolves sequential question set names without replacing the first bank', t => {
  const repository = repositoryFor(t, 'ronda: 1\npregunta: Set uno\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1');
  const secondPath = repository.getSetPath(2);
  fs.writeFileSync(secondPath, 'ronda: 1\npregunta: Set dos\n1: A\n2: B\n3: C\n4: D\ncorrecta: 2');

  assert.match(secondPath, /preguntas2\.txt$/);
  assert.equal(repository.hasSet(1), true);
  assert.equal(repository.hasSet(2), true);
  assert.equal(repository.hasSet(3), false);
  assert.equal(repository.load(1)[0][0].texto, 'Set uno');
  assert.equal(repository.load(2)[0][0].texto, 'Set dos');
  assert.throws(() => repository.load(0), RangeError);
});

test('matches the previous parser output for the complete current question bank', () => {
  const content = fs.readFileSync(ARCHIVO, 'utf8');
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  let rounds;
  try {
    rounds = new QuestionRepository().load();
  } finally {
    console.warn = originalWarn;
  }

  assert.deepEqual(rounds, previousParser(content));
  assert.deepEqual(warnings, []);
  assert.equal(rounds.flat().length, 1);
  assert.equal(rounds.flat()[0].tema, 'General');
});

test('loads the current root and third test banks with their current round counts', () => {
  const repository = new QuestionRepository();
  assert.deepEqual(repository.load(1).map(round => round.length), [1]);
  assert.deepEqual(repository.load(3).map(round => round.length), [1, 1]);
  assert.equal(repository.load(1)[0][0].tema, 'General');
  assert.equal(repository.load(3)[0][0].tema, 'General');
  assert.equal(repository.hasSet(2), false);
  assert.equal(repository.hasSet(3), true);
  assert.equal(repository.hasSet(4), false);
});
