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

function canonicalTheme(value) {
  const key = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  return ({
    geografia: 'Geography', geography: 'Geography',
    historia: 'History', history: 'History',
    'ciencia y tecnologia': 'Science and technology', 'science and technology': 'Science and technology',
    math: 'Mathematics', mathematics: 'Mathematics', matematicas: 'Mathematics',
    football: 'Football', futbol: 'Football', soccer: 'Football',
    english: 'English', ingles: 'English',
    wildlife: 'Wildlife', 'vida salvaje': 'Wildlife', 'vida silvestre': 'Wildlife', fauna: 'Wildlife',
    'human body': 'Human body', 'cuerpo humano': 'Human body', cuerpo: 'Human body'
  })[key] || value.trim();
}

function previousParser(content) {
  const grupos = new Map();
  let bankTema = 'General';
  for (const bloque of content.replace(/\r/g, '').split(/\n\s*\n/)) {
    const q = { ronda: '1', opciones: {}, tema: bankTema };
    let temaBloque = null;
    let tieneCamposPregunta = false;
    for (const l of bloque.split('\n')) {
      const t = l.trim();
      let m;
      if (!t || t.startsWith('#')) continue;
      if ((m = t.match(/^tema\s*:\s*(.+)$/i))) temaBloque = canonicalTheme(m[1]);
      else if ((m = t.match(/^ronda\s*:\s*(.+)$/i))) { q.ronda = m[1].trim(); tieneCamposPregunta = true; }
      else if ((m = t.match(/^pregunta\s*:\s*(.+)$/i))) { q.texto = m[1]; tieneCamposPregunta = true; }
      else if ((m = t.match(/^correcta\s*:\s*([1-4])/))) { q.correcta = m[1]; tieneCamposPregunta = true; }
      else if ((m = t.match(/^dato\s*:\s*(.+)$/i))) { q.dato = m[1].trim(); tieneCamposPregunta = true; }
      else if ((m = t.match(/^([1-4])\s*[:).]\s*(.+)$/))) { q.opciones[m[1]] = m[2]; tieneCamposPregunta = true; }
    }
    if (!tieneCamposPregunta && temaBloque !== null) { bankTema = temaBloque; continue; }
    if (temaBloque !== null) q.tema = temaBloque;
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

test('allows per-question tema parameter to override the bank theme on individual questions', t => {
  const withBankTheme = repositoryFor(t, [
    'tema: General',
    'ronda: 1\npregunta: Pregunta uno\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: Geography\npregunta: Pregunta dos\n1: A\n2: B\n3: C\n4: D\ncorrecta: 2',
    'ronda: 1\npregunta: Pregunta tres\n1: A\n2: B\n3: C\n4: D\ncorrecta: 3'
  ].join('\n\n'));

  assert.deepEqual(withBankTheme.load()[0].map(question => question.tema), ['General', 'Geography', 'General']);

  const withoutBankTheme = repositoryFor(t, [
    'ronda: 1\npregunta: Sin tema\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\npregunta: Con tema en bloque\ntema: Geography\n1: A\n2: B\n3: C\n4: D\ncorrecta: 2',
    'ronda: 1\npregunta: Otra sin tema\n1: A\n2: B\n3: C\n4: D\ncorrecta: 3'
  ].join('\n\n'));

  assert.deepEqual(withoutBankTheme.load()[0].map(question => question.tema), ['General', 'Geography', 'General']);
});

test('supports all configured theme labels and falls back to General when omitted', t => {
  const themes = ['General', 'History', 'Geography', 'Science and technology', 'World records', 'Famous people', 'Countries and capitals', 'Weird facts', 'Mathematics', 'Football', 'English', 'Wildlife', 'Human body'];
  for (const theme of themes) {
    const repository = repositoryFor(t, `tema: ${theme}\n\nronda: 1\npregunta: ${theme}\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1`);
    assert.equal(repository.load()[0][0].tema, theme);
  }
  const legacy = repositoryFor(t, 'ronda: 1\npregunta: Sin tema\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1');
  assert.equal(legacy.load()[0][0].tema, 'General');
});

test('accepts Spanish, unaccented, and mixed-case tema variations', t => {
  const repository = repositoryFor(t, [
    'ronda: 1\ntema: Geografía\npregunta: P1\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: geografia\npregunta: P2\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: GEOGRAPHY\npregunta: P3\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: GEOGRAFÍA\npregunta: P4\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: Matemáticas\npregunta: P5\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: historia\npregunta: P6\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: Fútbol\npregunta: P7\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: futbol\npregunta: P8\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: FOOTBALL\npregunta: P9\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: soccer\npregunta: P10\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: Physics\npregunta: P11\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: Matemáticas y física\npregunta: P12\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: Tema desconocido\npregunta: P13\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1'
  ].join('\n\n'));

  assert.deepEqual(
    repository.load()[0].map(question => question.tema),
    ['Geography', 'Geography', 'Geography', 'Geography', 'Mathematics', 'History', 'Football', 'Football', 'Football', 'Football', 'Mathematics', 'Mathematics', 'General']
  );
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
  assert.equal(rounds.flat().length, 13);
  assert.deepEqual(rounds.flat().map(question => question.tema), [
    'General', 'History', 'Geography', 'Science and technology', 'World records',
    'Famous people', 'Countries and capitals', 'Weird facts', 'Mathematics',
    'Football', 'English', 'Wildlife', 'Human body'
  ]);
});

test('loads the current root bank and reports later sets as absent', () => {
  const repository = new QuestionRepository();
  assert.deepEqual(repository.load(1).map(round => round.length), [13]);
  assert.deepEqual(repository.load(1).flat().map(question => question.tema), [
    'General', 'History', 'Geography', 'Science and technology', 'World records',
    'Famous people', 'Countries and capitals', 'Weird facts', 'Mathematics',
    'Football', 'English', 'Wildlife', 'Human body'
  ]);
  assert.equal(repository.hasSet(2), false);
  assert.equal(repository.hasSet(3), false);
});

test('normalizes English and Inglés theme variations to English', t => {
  const repository = repositoryFor(t, [
    'tema: Inglés',
    '',
    'ronda: 1\npregunta: Question one\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema:  english \npregunta: Question two\n1: A\n2: B\n3: C\n4: D\ncorrecta: 2'
  ].join('\n\n'));

  assert.deepEqual(repository.load()[0].map(question => question.tema), ['English', 'English']);
});

test('normalizes English and Spanish wildlife theme variations to Wildlife', t => {
  const repository = repositoryFor(t, [
    'tema: Wildlife', '',
    'ronda: 1\npregunta: Question one\n1: A\n2: B\n3: C\n4: D\ncorrecta: 1',
    'ronda: 1\ntema: VIDA SILVESTRE\npregunta: Question two\n1: A\n2: B\n3: C\n4: D\ncorrecta: 2',
    'ronda: 1\ntema: fauna\npregunta: Question three\n1: A\n2: B\n3: C\n4: D\ncorrecta: 3'
  ].join('\n\n'));

  assert.deepEqual(repository.load()[0].map(question => question.tema), ['Wildlife', 'Wildlife', 'Wildlife']);
});
