class ScoringService {
  calculatePoints(isCorrect, remainingMs, durationMs) {
    if (!isCorrect) return 0;
    const rapidez = Math.max(0, Math.min(1, remainingMs / durationMs));
    return 100 + Math.round(100 * rapidez);
  }
}

module.exports = ScoringService;
