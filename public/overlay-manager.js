(function exposeOverlayManager(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TriviaOverlayManager = api.TriviaOverlayManager;
})(typeof window === 'undefined' ? globalThis : window, function createOverlayManagerModule() {
  const DEFAULT_OVERLAYS = [
    { path: '/overlays/general.html', categories: ['General'] },
    { path: '/overlays/history.html', categories: ['History', 'Historia'] },
    {
      path: '/overlays/mathematics.html',
      categories: [
        'Mathematics', 'Matemáticas', 'Matemática', 'Math',
        'Physics', 'Física', 'Fisica',
        'Math and physics', 'Mathematics and physics', 'Matemáticas y física'
      ]
    },
    { path: '/overlays/football.html', categories: ['Football', 'Fútbol', 'Futbol', 'Soccer'] },
    {
      path: '/overlays/science-technology.html',
      categories: [
        'Science and technology', 'Ciencia y tecnología', 'Ciencia y tecnologia',
        'Science', 'Ciencia', 'Technology', 'Tecnología', 'Tecnologia'
      ]
    },
    { path: '/overlays/english.html', categories: ['English', 'Inglés', 'Ingles'] },
    {
      path: '/overlays/wildlife.html',
      categories: ['Wildlife', 'Vida salvaje', 'Vida silvestre', 'Fauna']
    },
    { path: '/overlays/human-body.html', categories: ['Human body', 'Cuerpo humano', 'Cuerpo'] },
    { path: '/overlays/countries-capitals.html', categories: ['Countries and capitals', 'Países y capitales', 'Paises y capitales'] }
  ];

  function normalizeCategory(value) {
    return String(value || 'General')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  function copyState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function initialState() {
    return {
      fase: 'espera',
      pausado: false,
      faseAntesPausa: null,
      restanteMs: 0,
      pregunta: null,
      reveal: null,
      podio: null,
      resultadoSet: null,
      celebracionTerminada: false,
      configuracion: null,
      ranking: [],
      n: 0
    };
  }

  function reduceState(previous, name, payload) {
    const current = previous || initialState();
    switch (name) {
      case 'estado':
        return { ...initialState(), ...payload, ranking: payload.ranking || [] };
      case 'pregunta':
        return {
          ...current,
          fase: 'pregunta', pausado: false, faseAntesPausa: null, restanteMs: 0,
          pregunta: payload, reveal: null, podio: null, resultadoSet: null,
          celebracionTerminada: false, n: 0
        };
      case 'reanudar_pregunta':
        return {
          ...current,
          fase: current.pausado ? current.faseAntesPausa || 'pregunta' : current.fase,
          pausado: false, faseAntesPausa: null, restanteMs: 0,
          pregunta: current.pregunta ? { ...current.pregunta, ...payload } : null
        };
      case 'configuracion_juego':
        return { ...current, configuracion: payload };
      case 'pausa': {
        if (payload.pausado) {
          return {
            ...current,
            faseAntesPausa: payload.faseAnterior || current.faseAntesPausa || current.fase,
            fase: 'pausa', pausado: true,
            restanteMs: Number.isFinite(payload.restanteMs) ? payload.restanteMs : current.restanteMs
          };
        }
        return {
          ...current,
          fase: current.faseAntesPausa || current.fase,
          pausado: false, faseAntesPausa: null, restanteMs: 0
        };
      }
      case 'revelar':
        return { ...current, fase: 'revelar', reveal: payload, ranking: payload.ranking || current.ranking };
      case 'fin_ronda':
        return { ...current, fase: 'fin_ronda', podio: payload };
      case 'set_completado':
        return { ...current, fase: 'set_completado', resultadoSet: payload, celebracionTerminada: false };
      case 'ranking':
        return { ...current, ranking: Array.isArray(payload) ? payload : [] };
      case 'conteo':
        return { ...current, n: Number(payload) || 0 };
      default:
        return current;
    }
  }

  class TriviaOverlayManager {
    constructor({
      frame,
      standbyFrame = null,
      socket,
      windowObject = window,
      locationObject = windowObject.location,
      overlays = DEFAULT_OVERLAYS,
      onError = () => {},
      loadTimeoutMs = 8000,
      exitTransitionMs = 650
    }) {
      if (!frame || !socket) throw new TypeError('Overlay manager needs an iframe and a Socket.IO client.');
      this.frame = frame;
      this.primaryFrame = frame;
      this.standbyFrame = standbyFrame;
      this.activeFrame = frame;
      this.loadingFrame = frame;
      this.nextFrame = standbyFrame || frame;
      this.socket = socket;
      this.window = windowObject;
      this.origin = locationObject.origin;
      this.overlays = overlays;
      this.onError = onError;
      this.loadTimeoutMs = loadTimeoutMs;
      this.exitTransitionMs = exitTransitionMs;
      this.state = initialState();
      this.currentCategory = null;
      this.currentPath = null;
      this.session = null;
      this.ready = false;
      this.initialized = false;
      this.initSent = false;
      this.stateVersion = 0;
      this.sentVersion = 0;
      this.loadTimer = null;
      this.pendingSwitchTimer = null;
      this.destroyed = false;

      this.handleMessage = this.handleMessage.bind(this);
      this.handleLoad = this.handleLoad.bind(this);
      this.window.addEventListener('message', this.handleMessage);
      this.frame.addEventListener('load', this.handleLoad);
      if (this.standbyFrame) this.standbyFrame.addEventListener('load', this.handleLoad);
      this.socketHandlers = new Map();
      this.bindSocketEvents();
      const general = this.resolve('General');
      this.loadOverlay(general.key, general.path);
    }

    resolve(category) {
      const requested = normalizeCategory(category);
      for (const overlay of this.overlays) {
        if (overlay.categories.some(value => normalizeCategory(value) === requested)) {
          return { key: normalizeCategory(overlay.categories[0]), path: overlay.path };
        }
      }
      const fallback = this.overlays.find(overlay =>
        overlay.categories.some(value => normalizeCategory(value) === 'general'));
      return fallback
        ? { key: 'general', path: fallback.path }
        : { key: normalizeCategory(this.overlays[0].categories[0]), path: this.overlays[0].path };
    }

    bindSocketEvents() {
      const names = [
        'estado', 'pregunta', 'reanudar_pregunta', 'configuracion_juego', 'pausa',
        'revelar', 'fin_ronda', 'set_completado', 'ranking', 'conteo', 'bienvenida'
      ];
      for (const name of names) {
        const handler = payload => this.handleGameEvent(name, payload);
        this.socketHandlers.set(name, handler);
        this.socket.on(name, handler);
      }
    }

    handleGameEvent(name, payload) {
      if (this.destroyed) return;
      const hadQuestion = Boolean(this.state && this.state.pregunta);
      if (name !== 'bienvenida') {
        this.state = reduceState(this.state, name, payload || {});
        this.stateVersion++;
      }
      const requested = this.state.pregunta && this.state.pregunta.tema || 'General';
      const resolved = this.resolve(requested);
      if (resolved.key !== this.currentCategory || resolved.path !== this.currentPath) {
        if (name === 'pregunta' && hadQuestion && this.ready && this.initialized && this.exitTransitionMs > 0) {
          this.scheduleOverlaySwitch();
          return;
        }
        this.loadOverlay(resolved.key, resolved.path);
        return;
      }
      this.clearPendingSwitch();
      if (this.ready) this.postUpdate(name, payload);
    }

    scheduleOverlaySwitch() {
      this.clearPendingSwitch();
      this.postUpdate('pregunta_salida', null);
      this.pendingSwitchTimer = setTimeout(() => {
        this.pendingSwitchTimer = null;
        if (this.destroyed) return;
        const requested = this.state.pregunta && this.state.pregunta.tema || 'General';
        const resolved = this.resolve(requested);
        if (resolved.key !== this.currentCategory || resolved.path !== this.currentPath) {
          this.loadOverlay(resolved.key, resolved.path);
        }
      }, this.exitTransitionMs);
    }

    loadOverlay(category, path) {
      if (this.destroyed) return;
      const isFirstLoad = !this.session;
      this.clearPendingSwitch();
      this.clearLoadTimer();
      this.currentCategory = category;
      this.currentPath = path;
      this.loadingFrame = this.standbyFrame && !isFirstLoad
        ? (this.activeFrame === this.primaryFrame ? this.standbyFrame : this.primaryFrame)
        : this.activeFrame;
      this.session = this.createSession();
      this.ready = false;
      this.initialized = false;
      this.initSent = false;
      const url = new URL(path, this.origin);
      url.searchParams.set('overlaySession', this.session);
      this.loadingFrame.src = url.href;
      this.loadTimer = setTimeout(() => {
        if (!this.ready) this.handleLoadFailure(category, path);
      }, this.loadTimeoutMs);
    }

    createSession() {
      if (this.window.crypto && typeof this.window.crypto.randomUUID === 'function') {
        return this.window.crypto.randomUUID();
      }
      return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    }

    handleLoad() {
      if (!this.session) return;
      try {
        const loaded = new URL(this.loadingFrame.contentWindow.location.href);
        if (loaded.searchParams.get('overlaySession') !== this.session) return;
      } catch (_error) {
        return;
      }
      this.sendInitIfReady();
    }

    handleMessage(event) {
      if (this.destroyed || event.origin !== this.origin || event.source !== this.loadingFrame.contentWindow) return;
      const message = event.data;
      if (!message || typeof message !== 'object' || message.session !== this.session) return;
      if (message.type === 'trivia-overlay:ready') {
        this.ready = true;
        this.sendInitIfReady();
        return;
      }
      if (message.type === 'trivia-overlay:initialized' && this.initSent) {
        this.initialized = true;
        this.clearLoadTimer();
        if (this.standbyFrame && this.loadingFrame !== this.activeFrame) {
          const oldFrame = this.activeFrame;
          this.activeFrame = this.loadingFrame;
          this.frame = this.activeFrame;
          this.loadingFrame.classList.add('overlay-active');
          this.loadingFrame.classList.remove('overlay-inactive');
          oldFrame.classList.add('overlay-inactive');
          oldFrame.classList.remove('overlay-active');
        }
        if (this.stateVersion > this.sentVersion) this.postUpdate('estado', null);
        return;
      }
      if (message.type === 'trivia-overlay:error') {
        this.handleLoadFailure(this.currentCategory, this.currentPath);
        return;
      }
      if (this.initialized && message.type === 'trivia-overlay:control' && message.action === 'set_celebracion_finalizada') {
        this.socket.emit('ctl', { accion: 'set_celebracion_finalizada' });
      }
    }

    sendInitIfReady() {
      if (!this.ready || this.initSent || this.destroyed) return;
      this.post({ type: 'trivia-overlay:init', state: copyState(this.state) });
      this.initSent = true;
      this.sentVersion = this.stateVersion;
      this.loadTimer = setTimeout(() => {
        if (!this.initialized) this.handleLoadFailure(this.currentCategory, this.currentPath);
      }, this.loadTimeoutMs);
    }

    postUpdate(name, payload) {
      if (!this.initialized || !this.ready) return;
      this.post({
        type: 'trivia-overlay:update',
        state: copyState(this.state),
        event: { name, payload: payload == null ? null : payload }
      });
      this.sentVersion = this.stateVersion;
    }

    post(message) {
      const target = message.type === 'trivia-overlay:init' ? this.loadingFrame : this.activeFrame;
      target.contentWindow.postMessage({ ...message, session: this.session }, this.origin);
    }

    handleLoadFailure(category, path) {
      this.clearLoadTimer();
      const general = this.resolve('General');
      if (path !== general.path || category !== general.key) {
        this.loadOverlay(general.key, general.path);
        return;
      }
      this.onError(new Error(`Could not initialize the ${category} overlay at ${path}.`));
    }

    clearLoadTimer() {
      if (this.loadTimer) clearTimeout(this.loadTimer);
      this.loadTimer = null;
    }

    clearPendingSwitch() {
      if (this.pendingSwitchTimer) clearTimeout(this.pendingSwitchTimer);
      this.pendingSwitchTimer = null;
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      this.clearPendingSwitch();
      this.clearLoadTimer();
      this.window.removeEventListener('message', this.handleMessage);
      this.primaryFrame.removeEventListener('load', this.handleLoad);
      if (this.standbyFrame) this.standbyFrame.removeEventListener('load', this.handleLoad);
      for (const [name, handler] of this.socketHandlers) {
        if (typeof this.socket.off === 'function') this.socket.off(name, handler);
      }
      this.socketHandlers.clear();
    }
  }

  return { TriviaOverlayManager, normalizeCategory, reduceState, DEFAULT_OVERLAYS };
});
