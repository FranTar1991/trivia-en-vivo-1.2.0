const assert = require('node:assert/strict');
const { test } = require('node:test');
const SocketManager = require('../src/realtime/SocketManager');

test('manual test votes use stable player identities and numeric answers', () => {
  const votes = [];
  const manager = new SocketManager(null, {
    responder: (...vote) => votes.push(vote)
  });

  manager.handleControl({ accion: 'simular_respuesta', jugador: '1', respuesta: '4' });
  manager.handleControl({ accion: 'simular_respuesta', jugador: '2', respuesta: '2' });
  manager.handleControl({ accion: 'simular_respuesta', jugador: '3', respuesta: '1' });
  manager.handleControl({ accion: 'simular_respuesta', jugador: '1', respuesta: 'A' });

  assert.deepEqual(votes, [
    ['test_player_1', 'Jugador de prueba 1', '4', '/test-avatar.svg'],
    ['test_player_2', 'Jugador de prueba con un nombre de gran longitud 2', '2', undefined]
  ]);
});

test('control commands update next-set mode and request manual progression', () => {
  const calls = [];
  const manager = new SocketManager(null, {
    setModoSiguienteSet: mode => calls.push(['mode', mode]),
    iniciarSiguienteSetManual: () => calls.push(['start-next-set']),
    finalizarCelebracionSet: () => calls.push(['celebration-finished']),
    reiniciarJuego: () => calls.push(['reset-game']),
    actualizarTituloJuego: title => calls.push(['title', title]),
    actualizarDuracionPregunta: seconds => calls.push(['duration', seconds])
  });

  manager.handleControl({ accion: 'modo_siguiente_set', modo: 'automatico' });
  manager.handleControl({ accion: 'iniciar_siguiente_set' });
  manager.handleControl({ accion: 'set_celebracion_finalizada' });
  manager.handleControl({ accion: 'reiniciar_juego' });
  manager.handleControl({ accion: 'actualizar_titulo', titulo: 'Trivia nueva' });
  manager.handleControl({ accion: 'actualizar_duracion', segundos: 30 });

  assert.deepEqual(calls, [
    ['mode', 'automatico'],
    ['start-next-set'],
    ['celebration-finished'],
    ['reset-game'],
    ['title', 'Trivia nueva'],
    ['duration', 30]
  ]);
});
