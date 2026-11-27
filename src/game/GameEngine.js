const {
  ARCHIVO,
  SEGUNDOS,
  PAUSA_REVELAR,
  PAUSA_FIN_RONDA,
  TOP_LIMIT
} = require('../config');
const QuestionRepository = require('../questions/QuestionRepository');
const ScoringService = require('../scoring/ScoringService');
const RankingService = require('../ranking/RankingService');

class GameEngine {
  constructor({
    emit = () => {},
    questionRepository = new QuestionRepository(ARCHIVO),
    segundos = SEGUNDOS,
    pausaRevelar = PAUSA_REVELAR,
    pausaFinRonda = PAUSA_FIN_RONDA,
    topLimit = TOP_LIMIT
  } = {}) {
    this.emit = emit;
    this.questionRepository = questionRepository;
    this.scoringService = new ScoringService();
    this.rankingService = new RankingService(topLimit);
    this.SEGUNDOS = segundos;
    this.PAUSA_REVELAR = pausaRevelar;
    this.PAUSA_FIN_RONDA = pausaFinRonda;

    this.rondas = [];
    this.rondaIdx = -1;
    this.idx = -1;
    this.fase = 'espera';
    this.faseAntesPausa = null;
    this.restanteMs = 0;
    this.accionPendiente = null;
    this.actual = null;
    this.endsAt = 0;
    this.respuestas = new Map();
    this.timer = null;
    this.ultimo = null;
    this.ultimoPodio = null;
    this.ultimoConteo = 0;
  }

  getStatus() {
    return {
      fase: this.fase,
      pausado: this.fase === 'pausa',
      ronda: this.rondas.length ? this.rondaIdx + 1 : 0,
      totalRondas: this.rondas.length,
      jugadores: this.rankingService.size
    };
  }

  getInitialState() {
    return {
      fase: this.fase,
      pausado: this.fase === 'pausa',
      pregunta: this.pubQ(),
      reveal: this.ultimo,
      podio: this.ultimoPodio,
      ranking: this.rankingService.getTop(),
      n: this.respuestas.size
    };
  }

  preguntasActuales() {
    return this.rondas.length && this.rondaIdx >= 0
      ? this.rondas[this.rondaIdx % this.rondas.length]
      : [];
  }

  pubQ() {
    const lista = this.preguntasActuales();
    return this.actual && {
      ronda: this.rondaIdx + 1,
      totalRondas: this.rondas.length,
      n: this.idx + 1,
      total: lista.length,
      texto: this.actual.texto,
      opciones: this.actual.opciones,
      segundos: this.SEGUNDOS,
      endsAt: this.endsAt,
      ahora: Date.now()
    };
  }

  emitirEstadoControl() {
    this.emit('estado_control', {
      fase: this.fase,
      pausado: this.fase === 'pausa',
      faseAntesPausa: this.faseAntesPausa,
      ronda: this.rondas.length ? this.rondaIdx + 1 : 0,
      totalRondas: this.rondas.length
    });
  }

  start() {
    this.siguiente();
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  pausar() {
    if (this.fase === 'pausa') return;
    clearTimeout(this.timer);
    this.timer = null;
    this.faseAntesPausa = this.fase;
    this.restanteMs = 0;
    this.accionPendiente = null;

    if (this.fase === 'pregunta') {
      this.restanteMs = Math.max(0, this.endsAt - Date.now());
    } else if (this.fase === 'revelar') {
      const lista = this.preguntasActuales();
      const esUltima = lista.length > 0 && this.idx >= lista.length - 1;
      this.accionPendiente = esUltima ? 'fin_ronda' : 'siguiente';
    } else if (this.fase === 'fin_ronda') {
      this.accionPendiente = 'nueva_ronda';
    }

    this.fase = 'pausa';
    this.emit('pausa', { pausado: true, restanteMs: this.restanteMs, faseAnterior: this.faseAntesPausa });
    this.emitirEstadoControl();
    console.log('[PAUSA] Trivia detenida para hablar con el público.');
  }

  reanudar() {
    if (this.fase !== 'pausa') return;
    clearTimeout(this.timer);
    this.timer = null;

    const anterior = this.faseAntesPausa || 'pregunta';
    this.faseAntesPausa = null;

    if (anterior === 'pregunta') {
      this.fase = 'pregunta';
      const espera = this.restanteMs > 0 ? this.restanteMs : this.SEGUNDOS * 1000;
      this.endsAt = Date.now() + espera;
      this.restanteMs = 0;
      this.emit('reanudar_pregunta', { endsAt: this.endsAt, ahora: Date.now() });
      this.emit('pausa', { pausado: false });
      this.timer = setTimeout(() => this.revelar(), espera);
    } else if (anterior === 'revelar') {
      this.fase = 'revelar';
      this.emit('pausa', { pausado: false });
      const sig = this.accionPendiente;
      this.accionPendiente = null;
      this.timer = setTimeout(() => {
        if (sig === 'fin_ronda') this.finRonda();
        else this.siguiente();
      }, 1500);
    } else if (anterior === 'fin_ronda') {
      this.fase = 'fin_ronda';
      this.emit('pausa', { pausado: false });
      this.accionPendiente = null;
      this.timer = setTimeout(() => this.siguiente({ reiniciarPuntajes: true, avanzarRonda: true }), 1500);
    } else {
      this.emit('pausa', { pausado: false });
      this.siguiente();
    }

    this.emitirEstadoControl();
    console.log('[PLAY] Trivia reanudada.');
  }

  togglePausa() {
    if (this.fase === 'pausa') this.reanudar();
    else this.pausar();
  }

  saltar() {
    const lista = this.preguntasActuales();
    if (this.fase === 'pausa') this.reanudar();
    else if (this.fase === 'pregunta') this.revelar();
    else if (this.fase === 'revelar' && lista.length > 0 && this.idx >= lista.length - 1) this.finRonda();
    else if (this.fase === 'fin_ronda') this.siguiente({ reiniciarPuntajes: true, avanzarRonda: true });
    else this.siguiente();
  }

  siguiente({ reiniciarPuntajes = false, avanzarRonda = false } = {}) {
    clearTimeout(this.timer);
    this.faseAntesPausa = null;
    this.restanteMs = 0;
    this.accionPendiente = null;

    if (reiniciarPuntajes) {
      this.rankingService.clear();
      this.ultimo = null;
      this.ultimoPodio = null;
      this.emit('ranking', []);
    }
    try {
      this.rondas = this.questionRepository.load();
    } catch (e) {
      console.error('No pude leer preguntas.txt:', e.message);
    }
    if (!this.rondas.length) {
      console.log('No hay preguntas válidas en preguntas.txt');
      this.timer = setTimeout(() => this.siguiente({ reiniciarPuntajes, avanzarRonda }), 5000);
      return;
    }

    if (this.rondaIdx < 0) {
      this.rondaIdx = 0;
      this.idx = 0;
    } else if (avanzarRonda) {
      this.rondaIdx = (this.rondaIdx + 1) % this.rondas.length;
      this.idx = 0;
    } else {
      const lista = this.preguntasActuales();
      this.idx = (this.idx + 1) % lista.length;
    }

    const lista = this.preguntasActuales();
    this.actual = lista[this.idx];
    this.respuestas = new Map();
    this.ultimo = null;
    this.fase = 'pregunta';
    this.endsAt = Date.now() + this.SEGUNDOS * 1000;
    this.emit('pregunta', this.pubQ());
    this.emitirEstadoControl();
    console.log(`[RONDA ${this.rondaIdx + 1}/${this.rondas.length} | PREGUNTA ${this.idx + 1}/${lista.length}] ${this.actual.texto} (Correcta: ${this.actual.correcta})`);
    this.timer = setTimeout(() => this.revelar(), this.SEGUNDOS * 1000);
  }

  finRonda() {
    clearTimeout(this.timer);
    this.fase = 'fin_ronda';
    this.faseAntesPausa = null;
    this.restanteMs = 0;
    this.accionPendiente = null;

    const podio = this.rankingService.getTop(3);
    const rondaActualNum = this.rondaIdx + 1;
    const totalRondas = this.rondas.length;
    const siguienteRondaNum = ((this.rondaIdx + 1) % totalRondas) + 1;
    this.ultimoPodio = {
      podio,
      ronda: rondaActualNum,
      totalRondas,
      siguienteRonda: siguienteRondaNum,
      duracion: this.PAUSA_FIN_RONDA
    };
    this.emit('fin_ronda', this.ultimoPodio);
    this.emitirEstadoControl();
    console.log(`[FIN DE RONDA ${rondaActualNum}/${totalRondas}] Top 3:`, podio.map((j, i) => `${i + 1}. ${j.nombre} (${j.puntos} pts)`).join(' | ') || 'Sin ganadores');
    this.timer = setTimeout(() => this.siguiente({ reiniciarPuntajes: true, avanzarRonda: true }), this.PAUSA_FIN_RONDA);
  }

  revelar() {
    if (this.fase !== 'pregunta') return;
    clearTimeout(this.timer);
    this.fase = 'revelar';

    const conteos = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let aciertos = 0;

    for (const [id, r] of this.respuestas) {
      conteos[r.op]++;
      if (r.op !== this.actual.correcta) continue;
      aciertos++;
      this.rankingService.recordCorrectAnswer(id, r.nombre, r.pts);
    }

    const lista = this.preguntasActuales();
    const leaderboard = this.rankingService.getTop();
    const esUltima = lista.length > 0 && this.idx >= lista.length - 1;
    this.ultimo = {
      correcta: this.actual.correcta,
      dato: this.actual.dato || '',
      conteos,
      total: this.respuestas.size,
      aciertos,
      ranking: leaderboard,
      esUltima
    };
    this.emit('revelar', this.ultimo);
    this.emitirEstadoControl();
    console.log('[RANKING]', leaderboard.map((j, i) => `${i + 1}. ${j.nombre}: ${j.puntos} pts (${j.aciertos} aciertos)`).join(' | ') || 'Sin puntos aún');

    this.timer = setTimeout(() => {
      if (esUltima) this.finRonda();
      else this.siguiente();
    }, this.PAUSA_REVELAR);
  }

  responder(id, nombre, texto) {
    if (this.fase !== 'pregunta') return;
    if (!id || this.respuestas.has(id)) return;

    const m = String(texto || '').trim().match(/^(?:opci[oó]n\s*)?([1-4])\s*[).:!]?$/i);
    if (!m) return;

    const op = m[1];
    const restanteMs = this.endsAt - Date.now();
    const duracionMs = this.SEGUNDOS * 1000;
    const pts = this.scoringService.calculatePoints(op === this.actual.correcta, restanteMs, duracionMs);
    const ptsSiAcierta = op === this.actual.correcta
      ? pts
      : this.scoringService.calculatePoints(true, restanteMs, duracionMs);

    this.respuestas.set(id, { op, nombre, pts });
    console.log(`[VOTO] ${nombre} (${id}) -> opción ${op} (+${ptsSiAcierta} pts si acierta)`);

    if (Date.now() - this.ultimoConteo > 600) {
      this.ultimoConteo = Date.now();
      this.emit('conteo', this.respuestas.size);
    }
  }
}

module.exports = GameEngine;
