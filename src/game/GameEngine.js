const {
  ARCHIVO,
  SEGUNDOS,
  PAUSA_REVELAR,
  GRACIA_RESPUESTA_MS,
  PAUSA_FIN_RONDA,
  TOP_LIMIT,
  TITULO_JUEGO_PREDETERMINADO,
  DURACIONES_PREGUNTA
} = require('../config');
const path = require('node:path');
const QuestionRepository = require('../questions/QuestionRepository');
const ScoringService = require('../scoring/ScoringService');
const RankingService = require('../ranking/RankingService');

class GameEngine {
  constructor({
    emit = () => {},
    questionRepository = new QuestionRepository(ARCHIVO),
    segundos = SEGUNDOS,
    pausaRevelar = PAUSA_REVELAR,
    graciaRespuestaMs = GRACIA_RESPUESTA_MS,
    pausaFinRonda = PAUSA_FIN_RONDA,
    topLimit = TOP_LIMIT,
    setNumber = 1,
    tituloJuego = TITULO_JUEGO_PREDETERMINADO
  } = {}) {
    this.emit = emit;
    this.questionRepository = questionRepository;
    this.scoringService = new ScoringService();
    this.rankingService = new RankingService(topLimit);
    this.SEGUNDOS = segundos;
    this.tituloJuego = tituloJuego;
    this.PAUSA_REVELAR = pausaRevelar;
    this.GRACIA_RESPUESTA_MS = Math.max(0, Number(graciaRespuestaMs) || 0);
    this.PAUSA_FIN_RONDA = pausaFinRonda;
    this.setNumber = setNumber;

    this.rondas = [];
    this.rondaIdx = -1;
    this.idx = -1;
    this.fase = 'espera';
    this.faseAntesPausa = null;
    this.restanteMs = 0;
    this.accionPendiente = null;
    this.actual = null;
    this.endsAt = 0;
    this.graciaActiva = false;
    this.graciaHasta = null;
    this.graciaRestanteMs = 0;
    this.respuestas = new Map();
    this.timer = null;
    this.ultimo = null;
    this.ultimoPodio = null;
    this.ultimoConteo = 0;
    this.victoriasRonda = new Map();
    this.resultadoSet = null;
    this.celebracionTerminada = false;
    this.modoSiguienteSet = 'manual';
    this.siguienteSetDisponible = false;
    this.mensajeSet = null;
    this.iniciandoSet = false;
    this.rondasPrecargadas = null;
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
      faseAntesPausa: this.faseAntesPausa,
      restanteMs: this.fase === 'pausa' ? this.restanteMs : 0,
      pregunta: this.pubQ(),
      reveal: this.ultimo,
      podio: this.ultimoPodio,
      resultadoSet: this.resultadoSet,
      celebracionTerminada: this.celebracionTerminada,
      configuracion: this.getConfiguracionJuego(),
      ranking: this.rankingService.getTop(),
      n: this.respuestas.size
    };
  }

  getConfiguracionJuego() {
    return {
      tituloJuego: this.tituloJuego,
      segundosPregunta: this.SEGUNDOS,
      duracionesPregunta: DURACIONES_PREGUNTA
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
      tema: this.actual.tema || 'General',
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
      totalRondas: this.rondas.length,
      set: this.setNumber,
      modoSiguienteSet: this.modoSiguienteSet,
      setCompletado: this.fase === 'set_completado',
      siguienteSet: this.setNumber + 1,
      siguienteSetDisponible: this.siguienteSetDisponible,
      mensajeSet: this.mensajeSet,
      resultadoSet: this.resultadoSet,
      celebracionTerminada: this.celebracionTerminada,
      ...this.getConfiguracionJuego()
    });
  }

  actualizarTituloJuego(titulo) {
    if (typeof titulo !== 'string') return false;
    this.tituloJuego = Array.from(titulo).slice(0, 35).join('');
    this.emit('configuracion_juego', this.getConfiguracionJuego());
    this.emitirEstadoControl();
    return true;
  }

  actualizarDuracionPregunta(segundos) {
    const duracion = Number(segundos);
    if (!DURACIONES_PREGUNTA.includes(duracion)) return false;

    const cambio = duracion !== this.SEGUNDOS;
    this.SEGUNDOS = duracion;

    if (cambio && this.fase === 'pregunta') {
      clearTimeout(this.timer);
      this.graciaActiva = false;
      this.graciaHasta = null;
      this.graciaRestanteMs = 0;
      this.endsAt = Date.now() + duracion * 1000;
      this.timer = setTimeout(() => this.iniciarGraciaRespuestas(), duracion * 1000);
      this.emit('reanudar_pregunta', {
        endsAt: this.endsAt,
        ahora: Date.now(),
        segundos: duracion
      });
    } else if (cambio && this.fase === 'pausa' && this.faseAntesPausa === 'pregunta') {
      this.restanteMs = duracion * 1000;
      this.endsAt = Date.now() + this.restanteMs;
      this.graciaActiva = false;
      this.graciaHasta = null;
      this.graciaRestanteMs = 0;
      this.emit('reanudar_pregunta', {
        endsAt: this.endsAt,
        ahora: Date.now(),
        segundos: duracion
      });
    }

    this.emit('configuracion_juego', this.getConfiguracionJuego());
    this.emitirEstadoControl();
    return true;
  }

  esUltimaRonda() {
    return this.rondas.length > 0 && this.rondaIdx === this.rondas.length - 1;
  }

  registrarVictoriaRonda() {
    const ranking = this.rankingService.getTop(Number.MAX_SAFE_INTEGER);
    if (!ranking.length) return;
    const maxPuntos = ranking[0].puntos;
    for (const jugador of ranking) {
      if (jugador.puntos !== maxPuntos) break;
      const registro = this.victoriasRonda.get(jugador.id) || {
        id: jugador.id,
        nombre: jugador.nombre,
        avatar: jugador.avatar,
        victorias: 0
      };
      registro.nombre = jugador.nombre;
      if (jugador.avatar) registro.avatar = jugador.avatar;
      registro.victorias += 1;
      this.victoriasRonda.set(jugador.id, registro);
    }
  }

  completarSet() {
    clearTimeout(this.timer);
    this.timer = null;
    this.fase = 'set_completado';
    this.faseAntesPausa = null;
    this.restanteMs = 0;
    this.accionPendiente = null;

    const tabla = [...this.victoriasRonda.values()]
      .sort((a, b) => b.victorias - a.victorias);
    const maxVictorias = tabla.length ? tabla[0].victorias : 0;
    const campeones = tabla.filter(jugador => jugador.victorias === maxVictorias);
    this.resultadoSet = {
      set: this.setNumber,
      totalRondas: this.rondas.length,
      campeones: maxVictorias > 0 ? campeones : [],
      victorias: maxVictorias,
      tabla
    };
    this.celebracionTerminada = false;
    const siguienteSet = this.setNumber + 1;
    this.siguienteSetDisponible = this.questionRepository.hasSet(siguienteSet);
    this.mensajeSet = this.siguienteSetDisponible
      ? null
      : `No se encontró ${this.nombreArchivoSet(siguienteSet)}. No hay otro set disponible.`;
    this.emit('set_completado', {
      ...this.resultadoSet,
      siguienteSet,
      siguienteSetDisponible: this.siguienteSetDisponible
    });
    this.emitirEstadoControl();
    console.log(`[SET ${this.setNumber} COMPLETADO] Campeones:`, this.resultadoSet.campeones.map(j => `${j.nombre} (${j.victorias} victorias)`).join(' | ') || 'Sin participantes');
  }

  finalizarCelebracionSet() {
    if (this.fase !== 'set_completado' || this.celebracionTerminada) return false;
    this.celebracionTerminada = true;
    this.emitirEstadoControl();
    if (this.modoSiguienteSet === 'automatico' && this.siguienteSetDisponible) {
      return this.iniciarSiguienteSet();
    }
    return true;
  }

  setModoSiguienteSet(modo) {
    if (modo !== 'automatico' && modo !== 'manual') return false;
    this.modoSiguienteSet = modo;
    if (this.fase === 'set_completado') {
      this.siguienteSetDisponible = this.questionRepository.hasSet(this.setNumber + 1);
      this.mensajeSet = this.siguienteSetDisponible
        ? null
        : `No se encontró ${this.nombreArchivoSet(this.setNumber + 1)}. No hay otro set disponible.`;
      if (modo === 'automatico' && this.celebracionTerminada && this.siguienteSetDisponible) {
        return this.iniciarSiguienteSet();
      }
    }
    this.emitirEstadoControl();
    return true;
  }

  iniciarSiguienteSetManual() {
    if (this.modoSiguienteSet !== 'manual' || !this.celebracionTerminada) return false;
    return this.iniciarSiguienteSet();
  }

  nombreArchivoSet(setNumber) {
    return path.basename(this.questionRepository.getSetPath(setNumber));
  }

  iniciarSiguienteSet() {
    if (this.fase !== 'set_completado' || !this.celebracionTerminada || this.iniciandoSet) return false;
    this.iniciandoSet = true;
    const nextSet = this.setNumber + 1;
    let rondas;
    try {
      if (!this.questionRepository.hasSet(nextSet)) {
        this.siguienteSetDisponible = false;
        this.mensajeSet = `No se encontró ${this.nombreArchivoSet(nextSet)}. No hay otro set disponible.`;
        this.emitirEstadoControl();
        return false;
      }
      rondas = this.questionRepository.load(nextSet);
      if (!rondas.length) {
        this.mensajeSet = `${this.nombreArchivoSet(nextSet)} no contiene preguntas válidas.`;
        this.emitirEstadoControl();
        return false;
      }
    } catch (error) {
      this.siguienteSetDisponible = false;
      this.mensajeSet = `No se pudo cargar ${this.nombreArchivoSet(nextSet)}: ${error.message}`;
      console.error('[SET] No se pudo cargar el siguiente set:', error.message || error);
      this.emitirEstadoControl();
      return false;
    } finally {
      this.iniciandoSet = false;
    }

    clearTimeout(this.timer);
    this.setNumber = nextSet;
    this.rondas = rondas;
    this.rondaIdx = -1;
    this.idx = -1;
    this.fase = 'espera';
    this.faseAntesPausa = null;
    this.restanteMs = 0;
    this.accionPendiente = null;
    this.actual = null;
    this.endsAt = 0;
    this.respuestas.clear();
    this.rankingService.clear();
    this.victoriasRonda.clear();
    this.resultadoSet = null;
    this.celebracionTerminada = false;
    this.ultimo = null;
    this.ultimoPodio = null;
    this.ultimoConteo = 0;
    this.siguienteSetDisponible = false;
    this.mensajeSet = null;
    this.rondasPrecargadas = { setNumber: nextSet, rondas };
    this.emit('ranking', []);
    this.siguiente();
    return true;
  }

  avanzarDespuesDeRonda() {
    if (this.esUltimaRonda()) this.completarSet();
    else this.siguiente({ reiniciarPuntajes: true, avanzarRonda: true });
  }

  start() {
    this.siguiente();
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  reiniciarJuego() {
    let rondas;
    try {
      rondas = this.questionRepository.load(1);
      if (!rondas.length) {
        this.mensajeSet = 'preguntas.txt no contiene preguntas válidas.';
        this.emitirEstadoControl();
        return false;
      }
    } catch (error) {
      this.mensajeSet = `No se pudo cargar preguntas.txt: ${error.message}`;
      this.emitirEstadoControl();
      return false;
    }

    clearTimeout(this.timer);
    this.timer = null;
    this.setNumber = 1;
    this.rondas = rondas;
    this.rondaIdx = -1;
    this.idx = -1;
    this.fase = 'espera';
    this.faseAntesPausa = null;
    this.restanteMs = 0;
    this.accionPendiente = null;
    this.actual = null;
    this.endsAt = 0;
    this.respuestas.clear();
    this.rankingService.clear();
    this.ultimo = null;
    this.ultimoPodio = null;
    this.ultimoConteo = 0;
    this.victoriasRonda.clear();
    this.resultadoSet = null;
    this.celebracionTerminada = false;
    this.modoSiguienteSet = 'manual';
    this.siguienteSetDisponible = false;
    this.mensajeSet = null;
    this.iniciandoSet = false;
    this.rondasPrecargadas = { setNumber: 1, rondas };

    this.emit('pausa', { pausado: false });
    this.emit('ranking', []);
    this.siguiente();
    return true;
  }

  pausar() {
    if (this.fase === 'pausa' || this.fase === 'set_completado') return;
    clearTimeout(this.timer);
    this.timer = null;
    this.faseAntesPausa = this.fase;
    this.restanteMs = 0;
    this.accionPendiente = null;

    if (this.fase === 'pregunta') {
      if (this.graciaActiva || Date.now() >= this.endsAt) {
        this.graciaActiva = true;
        this.graciaHasta ??= this.endsAt + this.GRACIA_RESPUESTA_MS;
        this.graciaRestanteMs = Math.max(0, this.graciaHasta - Date.now());
      } else {
        this.restanteMs = Math.max(0, this.endsAt - Date.now());
      }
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
      if (this.graciaActiva) {
        this.graciaHasta = Date.now() + this.graciaRestanteMs;
        this.graciaRestanteMs = 0;
        this.restanteMs = 0;
        this.emit('reanudar_pregunta', {
          endsAt: this.endsAt,
          ahora: Date.now(),
          segundos: this.SEGUNDOS
        });
        this.emit('pausa', { pausado: false });
        this.timer = setTimeout(() => this.revelar(), Math.max(0, this.graciaHasta - Date.now()));
      } else {
        const espera = this.restanteMs > 0 ? this.restanteMs : this.SEGUNDOS * 1000;
        this.endsAt = Date.now() + espera;
        this.graciaActiva = false;
        this.graciaHasta = null;
        this.restanteMs = 0;
        this.emit('reanudar_pregunta', {
          endsAt: this.endsAt,
          ahora: Date.now(),
          segundos: this.SEGUNDOS
        });
        this.emit('pausa', { pausado: false });
        this.timer = setTimeout(() => this.iniciarGraciaRespuestas(), espera);
      }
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
      this.timer = setTimeout(() => this.avanzarDespuesDeRonda(), 1500);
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
    if (this.fase === 'set_completado') return;
    const lista = this.preguntasActuales();
    if (this.fase === 'pausa') this.reanudar();
    else if (this.fase === 'pregunta') this.revelar({ saltar: true });
    else if (this.fase === 'revelar' && lista.length > 0 && this.idx >= lista.length - 1) this.finRonda();
    else if (this.fase === 'fin_ronda') this.avanzarDespuesDeRonda();
    else this.siguiente();
  }

  siguiente({ reiniciarPuntajes = false, avanzarRonda = false } = {}) {
    if (this.fase === 'set_completado') return;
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
      if (this.rondasPrecargadas && this.rondasPrecargadas.setNumber === this.setNumber) {
        this.rondas = this.rondasPrecargadas.rondas;
        this.rondasPrecargadas = null;
      } else {
        this.rondas = this.questionRepository.load(this.setNumber);
      }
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
    this.graciaActiva = false;
    this.graciaHasta = null;
    this.graciaRestanteMs = 0;
    this.endsAt = Date.now() + this.SEGUNDOS * 1000;
    this.emit('pregunta', this.pubQ());
    this.emitirEstadoControl();
    console.log(`[RONDA ${this.rondaIdx + 1}/${this.rondas.length} | PREGUNTA ${this.idx + 1}/${lista.length}] ${this.actual.texto} (Correcta: ${this.actual.correcta})`);
    this.timer = setTimeout(() => this.iniciarGraciaRespuestas(), this.SEGUNDOS * 1000);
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
    this.registrarVictoriaRonda();
    this.timer = setTimeout(() => this.avanzarDespuesDeRonda(), this.PAUSA_FIN_RONDA);
  }

  iniciarGraciaRespuestas() {
    if (this.fase !== 'pregunta') return;
    this.graciaActiva = true;
    this.graciaHasta = this.endsAt + this.GRACIA_RESPUESTA_MS;
    const restante = Math.max(0, this.graciaHasta - Date.now());
    this.timer = setTimeout(() => this.revelar(), restante);
  }

  revelar({ saltar = false } = {}) {
    if (this.fase !== 'pregunta') return;
    clearTimeout(this.timer);
    this.graciaActiva = false;
    this.fase = 'revelar';

    const conteos = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let aciertos = 0;

    for (const [id, r] of this.respuestas) {
      conteos[r.op]++;
      if (r.op !== this.actual.correcta) continue;
      aciertos++;
      this.rankingService.recordCorrectAnswer(id, r.nombre, r.pts, r.avatar);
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
    this.emit('conteo', this.respuestas.size);
    this.emit('revelar', this.ultimo);
    this.emitirEstadoControl();
    console.log('[RANKING]', leaderboard.map((j, i) => `${i + 1}. ${j.nombre}: ${j.puntos} pts (${j.aciertos} aciertos)`).join(' | ') || 'Sin puntos aún');

    const esperaRevelado = saltar ? Math.min(this.PAUSA_REVELAR, 1500) : this.PAUSA_REVELAR;
    this.timer = setTimeout(() => {
      if (esUltima) this.finRonda();
      else this.siguiente();
    }, esperaRevelado);
  }

  responder(id, nombre, texto, avatar) {
    if (this.fase !== 'pregunta') return;
    const limiteRespuesta = this.graciaHasta ?? this.endsAt + this.GRACIA_RESPUESTA_MS;
    if (Date.now() > limiteRespuesta) {
      this.revelar();
      return;
    }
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

    this.respuestas.set(id, { op, nombre, pts, avatar });
    console.log(`[VOTO] ${nombre} (${id}) -> opción ${op} (+${ptsSiAcierta} pts si acierta)`);

    if (Date.now() - this.ultimoConteo > 600) {
      this.ultimoConteo = Date.now();
      this.emit('conteo', this.respuestas.size);
    }
  }
}

module.exports = GameEngine;
