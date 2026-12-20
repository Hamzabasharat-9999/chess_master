// src/themes.js

export const DEFAULT_SITE_THEME = 'white-yellow';

export const SITE_THEMES = {
  'white-yellow': {
    id: 'white-yellow',
    name: 'White & Yellow',
    description: 'Crisp ivory surfaces with warm championship gold',
    bg: '#f8f7f3',
    surface: '#ffffff',
    accent: '#eab308',
    themeColor: '#f8f7f3',
  },
  'white-maroon': {
    id: 'white-maroon',
    name: 'White & Maroon',
    description: 'Clean porcelain surfaces with royal burgundy accents',
    bg: '#faf6f7',
    surface: '#ffffff',
    accent: '#881337',
    themeColor: '#faf6f7',
  },
  'white-blue': {
    id: 'white-blue',
    name: 'White & Blue',
    description: 'Bright slate-white layout with tournament cobalt blue',
    bg: '#f4f7fb',
    surface: '#ffffff',
    accent: '#2563eb',
    themeColor: '#f4f7fb',
  },
  'white-emerald': {
    id: 'white-emerald',
    name: 'White & Emerald',
    description: 'Fresh mint-ivory workspace with emerald green highlights',
    bg: '#f4faf7',
    surface: '#ffffff',
    accent: '#059669',
    themeColor: '#f4faf7',
  },
  'white-indigo': {
    id: 'white-indigo',
    name: 'White & Indigo',
    description: 'Pure studio white paired with modern electric indigo',
    bg: '#f5f5fc',
    surface: '#ffffff',
    accent: '#4f46e5',
    themeColor: '#f5f5fc',
  },
};

const PIECE_CODES = [
  'wK', 'wQ', 'wR', 'wB', 'wN', 'wP',
  'bK', 'bQ', 'bR', 'bB', 'bN', 'bP',
];

function buildLichessSet(slug) {
  return Object.fromEntries(
    PIECE_CODES.map((code) => [
      code,
      `https://lichess1.org/assets/piece/${slug}/${code}.svg`,
    ])
  );
}

export const PIECE_THEMES = {
  Classic: {
    name: 'Classic',
    description: 'Traditional Staunton tournament pieces',
    preview: 'https://lichess1.org/assets/piece/cburnett/wK.svg',
    filter: 'drop-shadow(0 3px 3px rgba(0, 0, 0, 0.42))',
    pieces: buildLichessSet('cburnett'),
  },
  Neo: {
    name: 'Neo',
    description: 'Clean, sharp modern silhouettes',
    preview: 'https://lichess1.org/assets/piece/alpha/wK.svg',
    filter: 'drop-shadow(0 2px 3px rgba(0, 0, 0, 0.45))',
    pieces: buildLichessSet('alpha'),
  },
  Woodcut: {
    name: 'Woodcut',
    description: 'Warm carved club-house aesthetic',
    preview: 'https://lichess1.org/assets/piece/merida/wK.svg',
    filter: 'sepia(22%) contrast(106%) drop-shadow(0 3px 3px rgba(0, 0, 0, 0.48))',
    pieces: buildLichessSet('merida'),
  },
  Minimal: {
    name: 'Minimal',
    description: 'Crisp flat geometric precision',
    preview: 'https://lichess1.org/assets/piece/staunty/wK.svg',
    filter: 'drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35))',
    pieces: buildLichessSet('staunty'),
  },
  Glass: {
    name: 'Glass',
    description: 'Translucent frosted obsidian & crystal',
    preview: 'https://lichess1.org/assets/piece/maestro/wK.svg',
    filter: 'saturate(85%) brightness(108%) drop-shadow(0 4px 6px rgba(148, 197, 255, 0.35))',
    pieces: buildLichessSet('maestro'),
  },
  'Royal Gold': {
    name: 'Royal Gold',
    description: 'Gilded championship luxury finish',
    preview: 'https://lichess1.org/assets/piece/california/wK.svg',
    filter: 'sepia(48%) saturate(175%) hue-rotate(5deg) drop-shadow(0 3px 5px rgba(229, 184, 75, 0.45))',
    pieces: buildLichessSet('california'),
  },
};

export const BOARD_THEMES = {
  Sage: {
    name: 'Sage',
    light: '#EEEED2',
    dark: '#769656',
    highlight: 'rgba(246, 246, 105, 0.55)',
  },
  Brown: {
    name: 'Brown',
    light: '#F0D9B5',
    dark: '#B58863',
    highlight: 'rgba(235, 196, 84, 0.52)',
  },
  Ocean: {
    name: 'Ocean',
    light: '#DEEAF2',
    dark: '#527D9B',
    highlight: 'rgba(96, 195, 255, 0.45)',
  },
  Purple: {
    name: 'Purple',
    light: '#E8DDF2',
    dark: '#8869B0',
    highlight: 'rgba(216, 180, 254, 0.5)',
  },
  'Obsidian Gold': {
    name: 'Obsidian Gold',
    light: '#D9C7A3',
    dark: '#2A2F3D',
    highlight: 'rgba(229, 184, 75, 0.55)',
  },
  Emerald: {
    name: 'Emerald',
    light: '#DCEFE6',
    dark: '#2F6F5E',
    highlight: 'rgba(74, 222, 128, 0.45)',
  },
  'Midnight Slate': {
    name: 'Midnight Slate',
    light: '#C5CEDB',
    dark: '#38465B',
    highlight: 'rgba(229, 184, 75, 0.48)',
  },
  Marble: {
    name: 'Marble',
    light: '#F3F1EC',
    dark: '#7E848E',
    highlight: 'rgba(229, 184, 75, 0.48)',
  },
  'Tournament Green': {
    name: 'Tournament Green',
    light: '#F2F0E4',
    dark: '#3D7A52',
    highlight: 'rgba(250, 204, 21, 0.5)',
  },
  Coral: {
    name: 'Coral',
    light: '#F6E4DF',
    dark: '#B85C52',
    highlight: 'rgba(253, 224, 71, 0.48)',
  },
};
