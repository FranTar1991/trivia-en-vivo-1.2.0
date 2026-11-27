class SocketManager {
  constructor(io, gameEngine, { getTikTokState, connectTikTok, disconnectTikTok } = {}) {
    this.io = io;
    this.gameEngine = gameEngine;
    this.getTikTokState = getTikTokState || (() => ({}));
    this.connectTikTok = connectTikTok || (() => {});
    this.disconnectTikTok = disconnectTikTok || (() => {});
  }

  start() {
    this.io.on('connection', socket => this.handleConnection(socket));
  }

  handleConnection(socket) {
    socket.emit('estado', this.gameEngine.getInitialState());
    this.gameEngine.emitirEstadoControl();
    socket.emit('estado_tiktok', this.getTikTokState());

    socket.on('pausar', () => this.gameEngine.pausar());
    socket.on('reanudar', () => this.gameEngine.reanudar());
    socket.on('ctl', command => this.handleControl(command));
  }

  handleControl(command) {
    if (!command || !command.accion) return;
    if (command.accion === 'tiktok_conectar') this.connectTikTok(command.usuario);
    if (command.accion === 'tiktok_desconectar') this.disconnectTikTok();
    if (command.accion === 'pausar' || command.accion === 'detener') this.gameEngine.pausar();
    if (command.accion === 'reanudar' || command.accion === 'play') this.gameEngine.reanudar();
    if (command.accion === 'toggle_pausa') this.gameEngine.togglePausa();
    if (command.accion === 'saltar') this.gameEngine.saltar();
    if (command.accion === 'simular') this.simularVotos(command.n);
    if (command.accion === 'bienvenida') this.simularBienvenida(command.n);
  }

  simularVotos(n) {
    const cantidad = Math.max(1, Math.min(50, +(n || 10)));
    for (let i = 0; i < cantidad; i++) {
      const num = 1 + Math.floor(Math.random() * 40);
      this.gameEngine.responder(
        `sim_${i}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        `Prueba${num}`,
        String(1 + Math.floor(Math.random() * 4))
      );
    }
  }

  simularBienvenida(n) {
    const nombres = [
      'CarlosM', 'Valeria_23', 'MateoGT', 'SofiaReyes', 'DiegoNica',
      'Camila_ok', 'Andres99', 'Lucia_V', 'KevinP', 'Fernanda_m',
      'Jafet_CR', 'Mariana_sv', 'Sebas_07', 'AlejandraL', 'Bryan_t'
    ];
    const cantidad = Math.max(1, Math.min(20, +(n || 1)));
    for (let i = 0; i < cantidad; i++) {
      const base = nombres[Math.floor(Math.random() * nombres.length)];
      const sufijo = Math.random() < 0.5 ? '' : Math.floor(10 + Math.random() * 89);
      const nombre = `${base}${sufijo}`;
      console.log('[SIMULAR ENTRADA]', nombre);
      this.io.emit('bienvenida', { nombre });
    }
  }
}

module.exports = SocketManager;
