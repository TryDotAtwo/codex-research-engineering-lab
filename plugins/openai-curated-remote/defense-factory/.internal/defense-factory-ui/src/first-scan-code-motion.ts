// The Daybreak hero shares these seeded cells between its spherical projection
// and its CSS fallback. Row order also determines phases and glyph sizes.
export const daybreakGlyphs = ".:-=+*#%@<>/\\[]{}01";

export type DaybreakCell = {
  x: number;
  rimOffset: number;
  glyphIndex: number;
  alternateGlyphIndex: number;
  tone: 0 | 1 | 2; // amber, ember, gold
  delayMs: number;
  shimmerDurationMs: number;
  orbitDurationMs: number;
  orbitDelayMs: number;
  travelX: number;
  travelY: number;
};

function noise(column: number, row: number, seed: number) {
  let hash = Math.imul(column + 31 * seed, 0x466f45d);
  hash ^= Math.imul(row + 17 * seed, 0x127409f);
  hash = Math.imul(hash ^ (hash >>> 13), 0x4bf19f61);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0xffffffff;
}

function horizonFraction(x: number) {
  return 0.835 + 0.125 * (2 * x - 1) ** 2;
}

function seedCells() {
  const cells: DaybreakCell[] = [];
  for (let row = 0; row < 9; row++) {
    for (let column = 0; column < 88; column++) {
      const sample = (seed: number) => noise(column, row, seed);
      const x = (column + 0.5 + (sample(21) - 0.5) * 0.72) / 88;
      const offset = (row - 3.35 + (sample(22) - 0.5) * 0.72) * 0.009;
      const y = horizonFraction(x) + offset;
      const density =
        Math.exp(-46 * Math.abs(offset)) *
        (0.2 + 0.21 * Math.exp(-2.8 * (2 * x - 1) ** 2));
      if (y > 0.975 || sample(23) > density) continue;

      const glyphIndex = Math.floor(sample(24) * daybreakGlyphs.length);
      const alternateOffset = 1 + Math.floor(8 * sample(28));
      const tone = sample(32);
      const roundedX = Math.round(x * 10000) / 10000;
      cells.push({
        x: roundedX,
        rimOffset: Math.round(y * 10000) / 10000 - horizonFraction(roundedX),
        glyphIndex,
        alternateGlyphIndex:
          (glyphIndex + alternateOffset) % daybreakGlyphs.length,
        tone: tone < 0.34 ? 2 : tone < 0.72 ? 0 : 1,
        delayMs: Math.round(3400 * sample(26)),
        shimmerDurationMs: 4400 + Math.round(3800 * sample(27)),
        orbitDurationMs: 18000 + Math.round(14000 * sample(30)),
        orbitDelayMs: -Math.round(22000 * sample(29)),
        travelX: Math.round((2 * x - 1) * (4 + 7 * sample(31)) * 10) / 10,
        travelY: Math.round((4 + 7 * sample(33)) * 10) / 10,
      });
    }
  }
  return cells;
}

export const daybreakCells = seedCells();

// The particle index counts the cells actually drawn at this quality level.
export function particleForCell(cell: DaybreakCell, index: number) {
  return {
    phase:
      (Math.abs(cell.orbitDelayMs) / cell.orbitDurationMs + 0.013 * index) % 1,
    duration: cell.orbitDurationMs / 2300,
    lift: 6 + ((0.013 * cell.delayMs + 2.7 * index) % 14),
    size: 0.84 + ((17 * index + cell.delayMs) % 29) / 100,
    glyphIndex: cell.glyphIndex,
    tone: cell.tone,
  };
}

function bezierCoordinate(t: number, a: number, b: number) {
  const u = 1 - t;
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
}

// A CSS easing curve specifies y at a given x. Solve the x component first.
function ease(x: number, x1: number, y1: number, x2: number, y2: number) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 12; step++) {
    const t = (low + high) / 2;
    if (bezierCoordinate(t, x1, x2) < x) low = t;
    else high = t;
  }
  return bezierCoordinate((low + high) / 2, y1, y2);
}

const shimmerStops = [
  [0, 0.58],
  [0.28, 0.86],
  [0.56, 0.48],
  [0.76, 1],
  [1, 0.58],
] as const;

function shimmerOpacity(phase: number) {
  for (let i = 1; i < shimmerStops.length; i++) {
    const [end, to] = shimmerStops[i];
    if (phase > end) continue;
    const [start, from] = shimmerStops[i - 1];
    return (
      from +
      (to - from) * ease((phase - start) / (end - start), 0.42, 0, 0.58, 1)
    );
  }
  return shimmerStops[0][1];
}

export function fallbackPose(
  cell: DaybreakCell,
  elapsedSeconds: number,
  index: number,
  reducedMotion: boolean,
) {
  if (reducedMotion) {
    return {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 0.78,
      glyphIndex: cell.glyphIndex,
      progress: 0,
    };
  }
  const time = elapsedSeconds * 1000;
  const duration = Math.round(cell.orbitDurationMs / 2.07);
  const progress = ((time - cell.orbitDelayMs) % duration) / duration;
  let turnOpacity;
  if (progress < 0.18) turnOpacity = (0.94 * progress) / 0.18;
  else if (progress < 0.56)
    turnOpacity = 0.94 - (0.12 * (progress - 0.18)) / 0.38;
  else turnOpacity = (0.82 * (1 - progress)) / 0.44;

  const entrance = ease(
    (time - 80 - cell.delayMs * 0.08) / 300,
    0.2,
    0.8,
    0.2,
    1,
  );
  const layer = ease((time - 1150) / 800, 0.33, 1, 0.68, 1);
  let opacity = 0.78 * entrance * layer * turnOpacity;
  let glyphIndex = cell.glyphIndex;
  if (index % 5 === 0 && time >= cell.delayMs) {
    const phase =
      ((time - cell.delayMs) % cell.shimmerDurationMs) / cell.shimmerDurationMs;
    opacity *= shimmerOpacity(phase);
    if (phase >= 0.42 && phase < 0.79) glyphIndex = cell.alternateGlyphIndex;
  }

  return {
    x: cell.travelX * (-0.32 + 2.07 * progress),
    y: cell.travelY * (-0.32 + 2.92 * progress),
    scale: 0.76 + 0.76 * progress,
    opacity,
    glyphIndex,
    progress,
  };
}
