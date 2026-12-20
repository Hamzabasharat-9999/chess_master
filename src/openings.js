import OPENINGS from './openings.json';

export function detectOpening(sanHistory = []) {
  if (!Array.isArray(sanHistory) || sanHistory.length === 0) {
    return null;
  }

  let bestMatch = null;
  for (const opening of OPENINGS) {
    if (opening.moves.length > sanHistory.length) continue;
    let matched = true;
    for (let i = 0; i < opening.moves.length; i += 1) {
      if (sanHistory[i] !== opening.moves[i]) {
        matched = false;
        break;
      }
    }
    if (matched && (!bestMatch || opening.moves.length > bestMatch.moves.length)) {
      bestMatch = opening;
    }
  }

  return bestMatch ? { eco: bestMatch.eco, name: bestMatch.name } : null;
}
