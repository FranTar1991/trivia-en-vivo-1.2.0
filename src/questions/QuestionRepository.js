const fs = require('node:fs');
const path = require('node:path');
const { ARCHIVO } = require('../config');

const TEMAS = new Map([
  ['general', 'General'],
  ['history', 'History'],
  ['historia', 'History'],
  ['geography', 'Geography'],
  ['geografia', 'Geography'],
  ['science and technology', 'Science and technology'],
  ['ciencia y tecnologia', 'Science and technology'],
  ['world records', 'World records'],
  ['records mundiales', 'World records'],
  ['famous people', 'Famous people'],
  ['personajes famosos', 'Famous people'],
  ['countries and capitals', 'Countries and capitals'],
  ['paises y capitales', 'Countries and capitals'],
  ['weird facts', 'Weird facts'],
  ['datos curiosos', 'Weird facts'],
  ['mathematics', 'Mathematics'],
  ['matematicas', 'Mathematics'],
  ['matematica', 'Mathematics'],
  ['math', 'Mathematics'],
  ['physics', 'Mathematics'],
  ['fisica', 'Mathematics'],
  ['math and physics', 'Mathematics'],
  ['mathematics and physics', 'Mathematics'],
  ['matematicas y fisica', 'Mathematics'],
  ['football', 'Football'],
  ['futbol', 'Football'],
  ['soccer', 'Football'],
  ['english', 'English'],
  ['ingles', 'English'],
  ['wildlife', 'Wildlife'],
  ['vida salvaje', 'Wildlife'],
  ['vida silvestre', 'Wildlife'],
  ['fauna', 'Wildlife'],
  ['human body', 'Human body'],
  ['cuerpo humano', 'Human body'],
  ['cuerpo', 'Human body']
]);

function normalizarTema(valor) {
  const clave = String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase();
  return TEMAS.get(clave) || 'General';
}

class QuestionRepository {
  constructor(filePath = ARCHIVO) {
    this.filePath = filePath;
  }

  load(setNumber = 1) {
    const filePath = this.getSetPath(setNumber);
    const grupos = new Map();
    const contenido = fs.readFileSync(filePath, 'utf8').replace(/\r/g, '');
    let bankTema = 'General';
    for (const bloque of contenido.split(/\n\s*\n/)) {
      const q = { ronda: '1', opciones: {}, tema: bankTema };
      let temaBloque = null;
      let tieneCamposPregunta = false;
      for (const l of bloque.split('\n')) {
        const t = l.trim();
        let m;
        if (!t || t.startsWith('#')) continue;
        if ((m = t.match(/^tema\s*:\s*(.+)$/i))) {
          temaBloque = normalizarTema(m[1]);
          continue;
        }
        if ((m = t.match(/^ronda\s*:\s*(.+)$/i))) { q.ronda = m[1].trim(); tieneCamposPregunta = true; }
        else if ((m = t.match(/^pregunta\s*:\s*(.+)$/i))) { q.texto = m[1]; tieneCamposPregunta = true; }
        else if ((m = t.match(/^correcta\s*:\s*([1-4])/))) { q.correcta = m[1]; tieneCamposPregunta = true; }
        else if ((m = t.match(/^dato\s*:\s*(.+)$/i))) { q.dato = m[1].trim(); tieneCamposPregunta = true; }
        else if ((m = t.match(/^([1-4])\s*[:).]\s*(.+)$/))) { q.opciones[m[1]] = m[2]; tieneCamposPregunta = true; }
      }
      if (!tieneCamposPregunta && temaBloque !== null) {
        bankTema = temaBloque;
        continue;
      }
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

  getSetPath(setNumber = 1) {
    if (!Number.isInteger(setNumber) || setNumber < 1) {
      throw new RangeError('El número del set debe ser un entero positivo.');
    }
    const directory = path.dirname(this.filePath);
    const extension = path.extname(this.filePath);
    const baseName = path.basename(this.filePath, extension);
    const suffix = setNumber === 1 ? '' : String(setNumber);
    return path.join(directory, `${baseName}${suffix}${extension}`);
  }

  hasSet(setNumber = 1) {
    return fs.existsSync(this.getSetPath(setNumber));
  }
}

module.exports = QuestionRepository;
