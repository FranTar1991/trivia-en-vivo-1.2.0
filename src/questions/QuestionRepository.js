const fs = require('node:fs');
const { ARCHIVO } = require('../config');

class QuestionRepository {
  constructor(filePath = ARCHIVO) {
    this.filePath = filePath;
  }

  load() {
    const grupos = new Map();
    for (const bloque of fs.readFileSync(this.filePath, 'utf8').replace(/\r/g, '').split(/\n\s*\n/)) {
      const q = { ronda: '1', opciones: {} };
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
}

module.exports = QuestionRepository;
