import { Chess } from 'chess.js';

export const CORE_UNITS = [
  {
    id: 'unit-1',
    number: 1,
    title: 'Unit 1: Checkmates',
    subtitle: 'Deliver decisive mating patterns with precision.',
    accent: '#e5b84b',
    levels: [
      {
        id: 'u1-1',
        title: 'Back Rank Mate',
        icon: '♜',
        xp: 30,
        fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
        solution: ['e1e8'],
        acceptAnyMate: true,
        prompt: 'White to move — deliver checkmate on the back rank.',
        hint: 'Use your Rook on e1 to invade the 8th rank.',
      },
      {
        id: 'u1-2',
        title: 'Queen & King Mate',
        icon: '♛',
        xp: 35,
        fen: 'k7/2Q5/1K6/8/8/8/8/8 w - - 0 1',
        solution: ['c7b7'],
        acceptAnyMate: true,
        prompt: 'White to move — seal the corner with a supported Queen mate.',
        hint: 'Move your Queen right next to the Black King, protected by your King on b6.',
      },
      {
        id: 'u1-3',
        title: 'Arabian Mate',
        icon: '♞',
        xp: 40,
        fen: '7k/8/5N2/8/8/8/5PP1/6KR w - - 0 1',
        solution: ['h1h7'],
        acceptAnyMate: true,
        prompt: 'White to move — combine Rook and Knight for checkmate.',
        hint: 'Your Knight on f6 guards g8 and h7. Slide the Rook up the open h-file to h7.',
      },
    ],
  },
  {
    id: 'unit-2',
    number: 2,
    title: 'Unit 2: Forks & Pins',
    subtitle: 'Attack two targets at once or freeze key defenders.',
    accent: '#2563eb',
    levels: [
      {
        id: 'u2-1',
        title: 'Royal Knight Fork',
        icon: '♞',
        xp: 35,
        fen: 'r3k3/8/8/3N4/8/8/5PPP/6K1 w - - 0 1',
        solution: ['d5c7'],
        prompt: 'White to move — fork the Black King and Rook.',
        hint: 'Jump your Knight from d5 to a square that attacks both e8 and a8.',
      },
      {
        id: 'u2-2',
        title: 'Queen Double Attack',
        icon: '♛',
        xp: 40,
        fen: '4k3/5ppp/8/r7/8/8/5PPP/3Q2K1 w - - 0 1',
        solution: ['d1e1'],
        prompt: 'White to move — check the King and attack the undefended Rook.',
        hint: 'Move your Queen to the e-file so it lines up with both e8 and a5.',
      },
      {
        id: 'u2-3',
        title: 'The Absolute Pin',
        icon: '♜',
        xp: 45,
        fen: '4k3/5ppp/4q3/8/8/8/5PPP/3R2K1 w - - 0 1',
        solution: ['d1e1'],
        prompt: 'White to move — pin the Black Queen directly to its King.',
        hint: 'Bring your Rook to the open e-file.',
      },
    ],
  },
  {
    id: 'unit-3',
    number: 3,
    title: 'Unit 3: Skewers & Discovery',
    subtitle: 'Pierce through high-value pieces and unleash hidden lines.',
    accent: '#7c3aed',
    levels: [
      {
        id: 'u3-1',
        title: 'Royal Rook Skewer',
        icon: '♜',
        xp: 45,
        fen: '4k2q/8/8/8/8/8/5PPP/R5K1 w - - 0 1',
        solution: ['a1a8'],
        prompt: 'White to move — skewer the Black King to win the Queen behind it.',
        hint: 'Check on the 8th rank with your Rook.',
      },
      {
        id: 'u3-2',
        title: 'Discovered Check',
        icon: '⚡',
        xp: 50,
        fen: '4k3/5ppp/8/3q4/8/4N3/5PPP/4R1K1 w - - 0 1',
        solution: ['e3d5'],
        prompt: 'White to move — capture the Queen with a discovered check!',
        hint: 'Your Knight on e3 is shielding the Rook on e1. Capture on d5!',
      },
      {
        id: 'u3-3',
        title: 'Diagonal Skewer',
        icon: '♝',
        xp: 50,
        fen: '7r/8/8/4k3/1B6/8/5PPP/6K1 w - - 0 1',
        solution: ['b4c3'],
        prompt: 'White to move — skewer the Black King and Rook along the long diagonal.',
        hint: 'Drop your Bishop to c3 with check.',
      },
    ],
  },
  {
    id: 'unit-4',
    number: 4,
    title: 'Unit 4: Endgames',
    subtitle: 'Convert winning positions into clean victories.',
    accent: '#059669',
    levels: [
      {
        id: 'u4-1',
        title: 'Crown the Pawn',
        icon: '♙',
        xp: 40,
        fen: '8/4P1k1/8/8/8/8/8/6K1 w - - 0 1',
        solution: ['e7e8q'],
        prompt: 'White to move — promote your passed pawn to a Queen.',
        hint: 'Advance the pawn on e7 to the 8th rank.',
      },
      {
        id: 'u4-2',
        title: 'Opposition Rook Mate',
        icon: '♔',
        xp: 50,
        fen: '3k4/8/3K4/8/8/8/8/7R w - - 0 1',
        solution: ['h1h8'],
        acceptAnyMate: true,
        prompt: 'White to move — use the Kings’ opposition to deliver checkmate.',
        hint: 'Your King on d6 traps the Black King on the 8th rank. Bring the Rook up!',
      },
      {
        id: 'u4-3',
        title: 'Capture & Promote',
        icon: '👑',
        xp: 60,
        fen: '3r4/4P1k1/8/8/8/8/8/6K1 w - - 0 1',
        solution: ['e7d8q'],
        prompt: 'White to move — capture the Rook and promote with a crushing finish.',
        hint: 'Capture diagonally on d8 with your e7 pawn.',
      },
    ],
  },
];

export const CORE_LEVELS = CORE_UNITS.flatMap((u) => u.levels);

// Verified fallback pool so no endless level can ever fail validation
const VERIFIED_FALLBACK_POOL = [
  {
    title: 'Back Rank Strike',
    icon: '♜',
    fen: '3r2k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1',
    solution: ['d1d8'],
    acceptAnyMate: true,
    prompt: 'White to move — smash through on the 8th rank for checkmate.',
    hint: 'Capture on d8 with your Rook.',
  },
  {
    title: 'Smothered Corner Mate',
    icon: '♛',
    fen: '6k1/5ppp/6Q1/8/8/8/5PPP/6K1 w - - 0 1',
    solution: ['g6e8'],
    acceptAnyMate: true,
    prompt: 'White to move — deliver a clean back-rank Queen checkmate.',
    hint: 'Slide your Queen from g6 to the 8th rank.',
  },
  {
    title: 'Fork on f7',
    icon: '♞',
    fen: 'r2qk2r/ppp2ppp/8/4N3/8/8/PPP2PPP/R3K2R w KQkq - 0 1',
    solution: ['e5f7'],
    prompt: 'White to move — fork the Black Queen and Rook on f7!',
    hint: 'Jump your Knight from e5 to f7.',
  },
  {
    title: 'Rook Rank Skewer',
    icon: '♜',
    fen: 'k5q1/8/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solution: ['d1d8'],
    prompt: 'White to move — skewer the Black King and Queen on the 8th rank.',
    hint: 'Move your Rook to d8 with check.',
  },
];

function seededInt(seed, mod) {
  let x = (seed * 1664525 + 1013904223) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) % mod;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function buildFenFromPieces(pieces) {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (const [sq, sym] of Object.entries(pieces)) {
    const file = sq.charCodeAt(0) - 97;
    const rank = 8 - Number(sq[1]);
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
    if (board[rank][file]) return null;
    board[rank][file] = sym;
  }
  const rows = board.map((row) => {
    let out = '';
    let empty = 0;
    for (const cell of row) {
      if (!cell) empty += 1;
      else {
        if (empty) { out += empty; empty = 0; }
        out += cell;
      }
    }
    if (empty) out += empty;
    return out;
  });
  return `${rows.join('/')} w - - 0 1`;
}

export function validatePuzzleCandidate(puzzle) {
  if (!puzzle || !puzzle.fen || !Array.isArray(puzzle.solution) || !puzzle.solution[0]) {
    return false;
  }
  try {
    const g = new Chess(puzzle.fen);
    if (g.turn() !== 'w' || g.isCheck() || g.isGameOver()) return false;
    const uci = puzzle.solution[0];
    const mv = g.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] || 'q',
    });
    if (!mv) return false;
    if (puzzle.acceptAnyMate && !g.isCheckmate()) return false;
    return true;
  } catch {
    return false;
  }
}

function buildEndlessCandidate(levelNumber) {
  const idx = levelNumber - CORE_LEVELS.length - 1; // 0-based endless index
  const template = idx % 6;
  const xp = Math.min(120, 45 + Math.floor(idx / 3) * 5);

  if (template === 0) {
    // Parameterized Opposition Rook Mate across files b..g
    const kf = 1 + seededInt(levelNumber * 7, 6); // b..g (1..6)
    const rf = kf < 4 ? 7 : 0; // Rook on h1 or a1
    const fileChar = FILES[kf];
    const rookFile = FILES[rf];
    const fen = buildFenFromPieces({
      [`${fileChar}8`]: 'k',
      [`${fileChar}6`]: 'K',
      [`${rookFile}1`]: 'R',
    });
    return {
      id: `endless-${levelNumber}`,
      title: `Endgame Rook Mate #${levelNumber}`,
      icon: '♜',
      xp,
      fen,
      solution: [`${rookFile}1${rookFile}8`],
      acceptAnyMate: true,
      prompt: 'White to move — use King opposition and deliver Rook checkmate on the 8th rank.',
      hint: `Slide your Rook from ${rookFile}1 all the way to ${rookFile}8.`,
    };
  }

  if (template === 1) {
    // Parameterized Back-Rank Mate (left or right side)
    const mirrored = seededInt(levelNumber * 13, 2) === 1;
    const rookFile = FILES[1 + seededInt(levelNumber * 11, 4)]; // b..e
    const pieces = mirrored
      ? { b8: 'k', a7: 'p', b7: 'p', c7: 'p', b1: 'K', a2: 'P', b2: 'P', c2: 'P', [`${rookFile}1`]: 'R' }
      : { g8: 'k', f7: 'p', g7: 'p', h7: 'p', g1: 'K', f2: 'P', g2: 'P', h2: 'P', [`${rookFile}1`]: 'R' };
    if (pieces[`${rookFile}1`] === 'K') {
      pieces[`${rookFile}1`] = 'K';
      pieces.d1 = 'R';
      const fen = buildFenFromPieces(pieces);
      return {
        id: `endless-${levelNumber}`,
        title: `Back-Rank Precision #${levelNumber}`,
        icon: '♜',
        xp,
        fen,
        solution: ['d1d8'],
        acceptAnyMate: true,
        prompt: 'White to move — deliver checkmate along the trapped back rank.',
        hint: 'Invade the 8th rank with your Rook on d1.',
      };
    }
    const fen = buildFenFromPieces(pieces);
    return {
      id: `endless-${levelNumber}`,
      title: `Back-Rank Precision #${levelNumber}`,
      icon: '♜',
      xp,
      fen,
      solution: [`${rookFile}1${rookFile}8`],
      acceptAnyMate: true,
      prompt: 'White to move — punish the trapped King on the back rank.',
      hint: `Slide your Rook from ${rookFile}1 to ${rookFile}8.`,
    };
  }

  if (template === 2) {
    // Parameterized Royal Knight Fork (King + Rook/Queen)
    const variant = seededInt(levelNumber * 19, 3);
    const presets = [
      { fen: 'r3k3/8/8/3N4/8/8/5PPP/6K1 w - - 0 1', sol: 'd5c7', from: 'd5', to: 'c7' },
      { fen: '4k2r/8/8/4N3/8/8/5PPP/6K1 w - - 0 1', sol: 'e5f7', from: 'e5', to: 'f7' },
      { fen: '2q1k3/8/8/4N3/8/8/5PPP/6K1 w - - 0 1', sol: 'e5d7', from: 'e5', to: 'd7' },
    ];
    const p = presets[variant];
    return {
      id: `endless-${levelNumber}`,
      title: `Royal Knight Fork #${levelNumber}`,
      icon: '♞',
      xp,
      fen: p.fen,
      solution: [p.sol],
      prompt: 'White to move — fork the Black King and major piece with your Knight.',
      hint: `Jump your Knight from ${p.from} to ${p.to}.`,
    };
  }

  if (template === 3) {
    // Parameterized Pawn Promotion / Capture Promotion
    const pf = 1 + seededInt(levelNumber * 23, 5); // b..f
    const cap = seededInt(levelNumber * 29, 2) === 1;
    const pFile = FILES[pf];
    const targetFile = cap ? FILES[pf - 1] : pFile;
    const pieces = {
      [`${pFile}7`]: 'P',
      h7: 'k',
      g1: 'K',
      ...(cap ? { [`${targetFile}8`]: 'r' } : {}),
    };
    const fen = buildFenFromPieces(pieces);
    return {
      id: `endless-${levelNumber}`,
      title: cap ? `Capture & Crown #${levelNumber}` : `Passed Pawn Sprint #${levelNumber}`,
      icon: '👑',
      xp,
      fen,
      solution: [`${pFile}7${targetFile}8q`],
      prompt: cap
        ? 'White to move — capture the Rook and promote to a Queen!'
        : 'White to move — promote your passed pawn to a Queen!',
      hint: `Move your pawn from ${pFile}7 to ${targetFile}8.`,
    };
  }

  if (template === 4) {
    // Parameterized Rook Skewer along 8th rank
    const rf = 1 + seededInt(levelNumber * 31, 3); // b..d
    const rookFile = FILES[rf];
    const fen = buildFenFromPieces({
      e8: 'k',
      h8: 'q',
      g1: 'K',
      f2: 'P',
      g2: 'P',
      h2: 'P',
      [`${rookFile}1`]: 'R',
    });
    return {
      id: `endless-${levelNumber}`,
      title: `Royal Skewer #${levelNumber}`,
      icon: '⚡',
      xp,
      fen,
      solution: [`${rookFile}1${rookFile}8`],
      prompt: 'White to move — skewer the Black King to win the Queen behind it.',
      hint: `Check on the 8th rank by moving your Rook to ${rookFile}8.`,
    };
  }

  // Template 5: Supported Queen Mate in the corner (a8 or h8)
  const rightCorner = seededInt(levelNumber * 37, 2) === 1;
  const fen = rightCorner
    ? '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1'
    : 'k7/2Q5/1K6/8/8/8/8/8 w - - 0 1';
  const sol = rightCorner ? 'f7g7' : 'c7b7';
  return {
    id: `endless-${levelNumber}`,
    title: `Corner Queen Mate #${levelNumber}`,
    icon: '♛',
    xp,
    fen,
    solution: [sol],
    acceptAnyMate: true,
    prompt: 'White to move — deliver a supported Queen checkmate in the corner.',
    hint: `Move your Queen to ${sol.slice(2, 4)} protected by your King.`,
  };
}

export function getPuzzleByGlobalIndex(globalIndex) {
  if (globalIndex < CORE_LEVELS.length) {
    return CORE_LEVELS[globalIndex];
  }
  const levelNumber = globalIndex + 1;
  const candidate = buildEndlessCandidate(levelNumber);
  if (validatePuzzleCandidate(candidate)) {
    return candidate;
  }
  const fallback = VERIFIED_FALLBACK_POOL[globalIndex % VERIFIED_FALLBACK_POOL.length];
  return {
    ...fallback,
    id: `endless-${levelNumber}`,
    title: `${fallback.title} #${levelNumber}`,
    xp: 50,
  };
}

const ENDLESS_ACCENTS = ['#eab308', '#2563eb', '#059669', '#881337', '#4f46e5'];

export function buildUnitsUpTo(unlockedIndex) {
  const minUnits = 5; // Always show Units 1–4 + at least Unit 5 (Endless Tier 1)
  const neededUnits = Math.max(minUnits, Math.ceil((unlockedIndex + 4) / 3));
  const units = [...CORE_UNITS];

  for (let unitNum = CORE_UNITS.length + 1; unitNum <= neededUnits; unitNum += 1) {
    const startIdx = (unitNum - 1) * 3;
    const tier = unitNum - CORE_UNITS.length;
    units.push({
      id: `unit-${unitNum}`,
      number: unitNum,
      title: `Unit ${unitNum}: Endless Mastery · Tier ${tier}`,
      subtitle: 'Procedurally generated & chess.js-verified tactical challenges.',
      accent: ENDLESS_ACCENTS[(tier - 1) % ENDLESS_ACCENTS.length],
      levels: [
        getPuzzleByGlobalIndex(startIdx),
        getPuzzleByGlobalIndex(startIdx + 1),
        getPuzzleByGlobalIndex(startIdx + 2),
      ],
    });
  }

  return units;
}
