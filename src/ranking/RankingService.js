const { TOP_LIMIT } = require('../config');

class RankingService {
  constructor(limit = TOP_LIMIT) {
    this.limit = limit;
    this.players = new Map();
  }

  get size() {
    return this.players.size;
  }

  recordCorrectAnswer(id, nombre, puntos, avatar) {
    const player = this.players.get(id) || { id, nombre, puntos: 0, aciertos: 0 };
    player.nombre = nombre;
    player.puntos += puntos;
    player.aciertos += 1;
    if (typeof avatar === 'string' && avatar.trim()) player.avatar = avatar.trim();
    this.players.set(id, player);
    return player;
  }

  getTop(limit = this.limit) {
    return [...this.players.values()]
      .sort((a, b) => b.puntos - a.puntos)
      .slice(0, limit);
  }

  clear() {
    this.players.clear();
  }
}

module.exports = RankingService;
