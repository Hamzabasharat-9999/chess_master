export const INITIAL_ELO = 1200;

export const BOT_RATINGS = {
  novice: 600,
  easy: 800,
  club: 1200,
  medium: 1400,
  master: 1800,
  hard: 2000,
  grandmaster: 2200,
};

export function getExpectedScore(playerRating, opponentRating) {
  return 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
}

export function calculateElo(playerRating, opponentRating, actualScore, kFactor = 32) {
  const expectedScore = getExpectedScore(playerRating, opponentRating);
  return Math.round(playerRating + kFactor * (actualScore - expectedScore));
}
