export interface DatumCell {
  index: number;
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface DatumGridOptions {
  width: number;
  height: number;
  cols: number;
  rows?: number;
  padding?: number;
  paddingX?: number;
  paddingY?: number;
  gap?: number;
  rowGap?: number;
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes deterministic orthographic cell bounds for parametric SVG drafting.
 */
export function createDatumGrid({
  width,
  height,
  cols,
  rows = 1,
  padding = 16,
  paddingX,
  paddingY,
  gap = 12,
  rowGap,
}: DatumGridOptions) {
  const px = paddingX ?? padding;
  const py = paddingY ?? padding;
  const rGap = rowGap ?? gap;

  const usableW = Math.max(0, width - px * 2 - gap * Math.max(0, cols - 1));
  const usableH = Math.max(0, height - py * 2 - rGap * Math.max(0, rows - 1));
  const cellW = cols > 0 ? usableW / cols : 0;
  const cellH = rows > 0 ? usableH / rows : 0;

  const getCell = (col: number, row = 0): DatumCell => {
    const x = px + col * (cellW + gap);
    const y = py + row * (cellH + rGap);
    return {
      index: row * cols + col,
      col,
      row,
      x: roundCoord(x),
      y: roundCoord(y),
      width: roundCoord(cellW),
      height: roundCoord(cellH),
      centerX: roundCoord(x + cellW / 2),
      centerY: roundCoord(y + cellH / 2),
    };
  };

  return {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    getCell,
  };
}

export interface RadialPoint {
  index: number;
  angleDeg: number;
  angleRad: number;
  x: number;
  y: number;
}

export interface RadialDatumOptions {
  cx: number;
  cy: number;
  radius: number;
  count: number;
  startAngleDeg?: number;
}

/**
 * Generates exact polar coordinates around a center datum using cos/sin trigonometry.
 */
export function createRadialDatum({
  cx,
  cy,
  radius,
  count,
  startAngleDeg = -90,
}: RadialDatumOptions): RadialPoint[] {
  if (count <= 0) return [];
  const step = 360 / count;
  return Array.from({ length: count }, (_, index) => {
    const angleDeg = startAngleDeg + index * step;
    const angleRad = (angleDeg * Math.PI) / 180;
    return {
      index,
      angleDeg,
      angleRad,
      x: roundCoord(cx + Math.cos(angleRad) * radius),
      y: roundCoord(cy + Math.sin(angleRad) * radius),
    };
  });
}

export interface TangentConnectorOptions {
  from: { x: number; y: number };
  to: { x: number; y: number };
  lift?: number;
  arrowHeadSize?: number;
}

/**
 * Builds a C1-smooth quadratic connector and closed arrowhead polygon points.
 */
export function createTangentConnector({
  from,
  to,
  lift = 0,
  arrowHeadSize = 5,
}: TangentConnectorOptions) {
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2 - lift;

  const pathD =
    lift === 0
      ? `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} L ${to.x.toFixed(2)} ${to.y.toFixed(2)}`
      : `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} Q ${midX.toFixed(2)} ${midY.toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}`;

  // Tangent vector at t=1 points from control point (midX, midY) toward destination (to.x, to.y)
  const dx = lift === 0 ? to.x - from.x : to.x - midX;
  const dy = lift === 0 ? to.y - from.y : to.y - midY;
  const angle = Math.atan2(dy, dx);

  const tipX = to.x;
  const tipY = to.y;
  const wingSpread = Math.PI / 6;
  const leftX = tipX - arrowHeadSize * Math.cos(angle - wingSpread);
  const leftY = tipY - arrowHeadSize * Math.sin(angle - wingSpread);
  const rightX = tipX - arrowHeadSize * Math.cos(angle + wingSpread);
  const rightY = tipY - arrowHeadSize * Math.sin(angle + wingSpread);

  const arrowPoints = `${tipX.toFixed(2)},${tipY.toFixed(2)} ${leftX.toFixed(2)},${leftY.toFixed(2)} ${rightX.toFixed(2)},${rightY.toFixed(2)}`;

  return {
    pathD,
    arrowPoints,
    midPoint: { x: midX, y: lift === 0 ? midY : 0.25 * from.y + 0.5 * midY + 0.25 * to.y },
  };
}
