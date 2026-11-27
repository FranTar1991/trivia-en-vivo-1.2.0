const fs = require('node:fs');
const path = require('node:path');
const { ARCHIVO } = require('../config');

const TEMAS = new Map([
  ['general', 'General'],
  ['history', 'History'],
  ['geography', 'Geography'],
  ['science and technology', 'Science and technology'],
  ['world records', 'World records'],
  ['famous people', 'Famous people'],
  ['countries and capitals', 'Countries and capitals'],
  ['weird facts', 'Weird facts'],
  ['mathematics', 'Mathematics']
]);

function normalizarTema(valor) {
  return TEMAS.get(String(valor || '').trim().toLocaleLowerCase()) || 'General';
}

class QuestionRepository {
  constructor(filePath = ARCHIVO) {
    this.filePath = filePath;
  }

  load(setNumber = 1) {
    const filePath = this.getSetPath(setNumber);
    const grupos = new Map();
    const contenido = fs.readFileSync(filePath, 'utf8').replace(/\r/g, '');
    const temaMatch = contenido.match(/^\s*tema\s*:\s*(.+?)\s*$/im);
    const tema = normalizarTema(temaMatch?.[1]);
    const contenidoPreguntas = contenido.replace(/^\s*tema\s*:\s*.+?\s*$/im, '');
    for (const bloque of contenidoPreguntas.split(/\n\s*\n/)) {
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
