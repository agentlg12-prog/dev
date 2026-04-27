// Deterministic 8-bit pixel art avatar generator.
// Returns a data URL SVG built from a seed string (e.g. display name).
// The sprite is 8x8, mirrored horizontally for symmetry, with a retro palette.

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Mulberry32 PRNG for deterministic pseudo-random sequence
function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Retro NES-ish palettes (fg, bg)
const PALETTES: Array<{ fg: string; bg: string; accent: string }> = [
  { fg: "#2A9D8F", bg: "#0F2A2E", accent: "#E9C46A" },
  { fg: "#E76F51", bg: "#2B1B17", accent: "#F4A261" },
  { fg: "#F4A261", bg: "#231A0F", accent: "#E9C46A" },
  { fg: "#264653", bg: "#0E1B22", accent: "#2A9D8F" },
  { fg: "#9B5DE5", bg: "#1A0E2A", accent: "#F15BB5" },
  { fg: "#00BBF9", bg: "#08243A", accent: "#FEE440" },
  { fg: "#FF006E", bg: "#2A0A1A", accent: "#FFBE0B" },
  { fg: "#06D6A0", bg: "#0A2A22", accent: "#FFD166" },
  { fg: "#EF476F", bg: "#2A0E1A", accent: "#FFD166" },
  { fg: "#FFBE0B", bg: "#2A1F08", accent: "#FB5607" },
];

/**
 * Generate a deterministic 8-bit pixel-art avatar SVG data URL.
 * Sprite grid: 8 rows x 8 cols, left half mirrored to right half (symmetry).
 */
export function generatePixelAvatarDataUrl(seed: string, size = 128): string {
  const safeSeed = (seed || "anon").trim() || "anon";
  const h = hashString(safeSeed);
  const rand = mulberry32(h);

  const palette = PALETTES[h % PALETTES.length];

  const cols = 8;
  const rows = 8;
  const half = Math.ceil(cols / 2); // 4

  // Build pixel grid (boolean + accent flag)
  // 0 = bg, 1 = fg, 2 = accent
  const grid: number[][] = [];
  for (let y = 0; y < rows; y++) {
    const row: number[] = [];
    for (let x = 0; x < half; x++) {
      // Edge rows/cols slightly less likely to be filled (gives a nicer silhouette)
      const edgeBias = y === 0 || y === rows - 1 ? 0.3 : 0.55;
      const r = rand();
      let v = 0;
      if (r < edgeBias) v = 1;
      // small chance of accent pixel for "eye"/highlight
      if (v === 1 && rand() < 0.1) v = 2;
      row.push(v);
    }
    // Mirror
    for (let x = half - 1; x >= 0; x--) {
      row.push(row[x]);
    }
    grid.push(row);
  }

  const cell = 16; // each pixel = 16 svg units
  const vb = cols * cell;

  let rects = "";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const v = grid[y][x];
      if (v === 0) continue;
      const color = v === 2 ? palette.accent : palette.fg;
      rects += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" fill="${color}"/>`;
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${vb}" height="${vb}" fill="${palette.bg}"/>${rects}</svg>`;

  // encodeURIComponent keeps it safe in src= attributes across browsers
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Generate a fresh pixel avatar by appending a random salt to the seed.
 * Useful for the "Regenerate" button.
 */
export function generateRandomPixelAvatarDataUrl(seed: string, size = 128): string {
  const salt = Math.random().toString(36).slice(2, 10);
  return generatePixelAvatarDataUrl(`${seed}-${salt}`, size);
}