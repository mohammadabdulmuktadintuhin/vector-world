import polygonClipping, { MultiPolygon, Ring } from 'polygon-clipping';
import {
  BoundingBox,
  FillStyle,
  Layer,
  MeshGradientConfig,
  MeshPoint,
  PathPoint,
  PathfinderOp,
  StrokeStyle,
  Vec2,
  VectorDocument,
  VectorShape,
} from '../types/vector';
import { hexToRgb } from './colorMath';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}

export function defaultFill(color = '#3b82f6'): FillStyle {
  return {
    type: 'solid',
    color,
    gradientAngle: 135,
    gradientStart: { x: 0.15, y: 0.15 },
    gradientEnd: { x: 0.85, y: 0.85 },
    gradientStops: [
      { offset: 0, color: '#3b82f6', opacity: 1 },
      { offset: 100, color: '#a855f7', opacity: 1 },
    ],
  };
}

export function defaultStroke(enabled = false, color = '#111827', width = 2): StrokeStyle {
  return {
    enabled,
    color,
    width,
    cap: 'round',
    join: 'round',
    dashArray: '',
  };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Creates a default 2D Mesh Gradient grid derived from a base color.
 */
export function createDefaultMeshGrid(
  baseColor = '#3b82f6',
  rows = 3,
  cols = 3
): MeshGradientConfig {
  const base = hexToRgb(baseColor);
  const points: MeshPoint[] = [];

  const shiftHex = (dr: number, dg: number, db: number) => {
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    return (
      '#' +
      [clamp(base.r + dr), clamp(base.g + dg), clamp(base.b + db)]
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')
    );
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u = cols === 1 ? 0.5 : c / (cols - 1);
      const v = rows === 1 ? 0.5 : r / (rows - 1);
      // Natural studio lighting falloff across mesh nodes
      const light = (1 - (u + v) * 0.5) * 90 - 30;
      const warm = (1 - v) * 35 - 15;
      const cool = u * 45 - 15;
      points.push({
        u,
        v,
        color: shiftHex(light + warm, light + 8, light + cool),
      });
    }
  }
  return { rows, cols, points };
}

/**
 * Resizes an existing mesh gradient to a new row/col count while interpolating colors.
 */
export function resizeMeshGrid(
  mesh: MeshGradientConfig,
  newRows: number,
  newCols: number
): MeshGradientConfig {
  const points: MeshPoint[] = [];
  for (let r = 0; r < newRows; r++) {
    for (let c = 0; c < newCols; c++) {
      const u = newCols === 1 ? 0.5 : c / (newCols - 1);
      const v = newRows === 1 ? 0.5 : r / (newRows - 1);
      // Sample nearest point from old grid
      const oldR = Math.min(mesh.rows - 1, Math.round(v * (mesh.rows - 1)));
      const oldC = Math.min(mesh.cols - 1, Math.round(u * (mesh.cols - 1)));
      const src = mesh.points[oldR * mesh.cols + oldC];
      points.push({ u, v, color: src?.color ?? '#3b82f6' });
    }
  }
  return { rows: newRows, cols: newCols, points };
}

const meshCache = new Map<string, string>();

/**
 * Renders a warped 2D MeshGradientConfig into a smooth PNG Data URL using 4-triangle quad rasterization.
 */
export function renderMeshToDataUrl(mesh: MeshGradientConfig, size = 128): string {
  const key = JSON.stringify(mesh) + ':' + size;
  const cached = meshCache.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Fill background with average of all mesh points first so outside-warped margins never look blank
  const parsedPts = mesh.points.map((pt) => {
    const rgb = hexToRgb(pt.color);
    return { x: pt.u * (size - 1), y: pt.v * (size - 1), r: rgb.r, g: rgb.g, b: rgb.b };
  });

  const avg = parsedPts.reduce(
    (acc, p) => ({ r: acc.r + p.r, g: acc.g + p.g, b: acc.b + p.b }),
    { r: 0, g: 0, b: 0 }
  );
  const count = Math.max(1, parsedPts.length);
  const bgR = Math.round(avg.r / count);
  const bgG = Math.round(avg.g / count);
  const bgB = Math.round(avg.b / count);

  for (let i = 0; i < data.length; i += 4) {
    data[i] = bgR;
    data[i + 1] = bgG;
    data[i + 2] = bgB;
    data[i + 3] = 255;
  }

  // Also do an inverse-distance fallback pass at coarse grid for edge safety, then rasterize exact mesh triangles
  type Vertex = { x: number; y: number; r: number; g: number; b: number };

  const drawTriangle = (v0: Vertex, v1: Vertex, v2: Vertex) => {
    const minX = Math.max(0, Math.floor(Math.min(v0.x, v1.x, v2.x)));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(v0.x, v1.x, v2.x)));
    const minY = Math.max(0, Math.floor(Math.min(v0.y, v1.y, v2.y)));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(v0.y, v1.y, v2.y)));

    const denom = (v1.y - v2.y) * (v0.x - v2.x) + (v2.x - v1.x) * (v0.y - v2.y);
    if (Math.abs(denom) < 0.001) return;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = ((v1.y - v2.y) * (x - v2.x) + (v2.x - v1.x) * (y - v2.y)) / denom;
        const w1 = ((v2.y - v0.y) * (x - v2.x) + (v0.x - v2.x) * (y - v2.y)) / denom;
        const w2 = 1 - w0 - w1;
        if (w0 >= -0.002 && w1 >= -0.002 && w2 >= -0.002) {
          const idx = (y * size + x) * 4;
          data[idx] = Math.max(0, Math.min(255, Math.round(w0 * v0.r + w1 * v1.r + w2 * v2.r)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(w0 * v0.g + w1 * v1.g + w2 * v2.g)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round(w0 * v0.b + w1 * v1.b + w2 * v2.b)));
          data[idx + 3] = 255;
        }
      }
    }
  };

  for (let r = 0; r < mesh.rows - 1; r++) {
    for (let c = 0; c < mesh.cols - 1; c++) {
      const p00 = parsedPts[r * mesh.cols + c];
      const p10 = parsedPts[r * mesh.cols + (c + 1)];
      const p01 = parsedPts[(r + 1) * mesh.cols + c];
      const p11 = parsedPts[(r + 1) * mesh.cols + (c + 1)];
      if (!p00 || !p10 || !p01 || !p11) continue;

      const center: Vertex = {
        x: (p00.x + p10.x + p01.x + p11.x) / 4,
        y: (p00.y + p10.y + p01.y + p11.y) / 4,
        r: (p00.r + p10.r + p01.r + p11.r) / 4,
        g: (p00.g + p10.g + p01.g + p11.g) / 4,
        b: (p00.b + p10.b + p01.b + p11.b) / 4,
      };

      drawTriangle(p00, p10, center);
      drawTriangle(p10, p11, center);
      drawTriangle(p11, p01, center);
      drawTriangle(p01, p00, center);
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  if (meshCache.size > 120) meshCache.clear();
  meshCache.set(key, url);
  return url;
}

/**
 * Serializes PathPoint[] (and optional subPaths) into an SVG `d` string.
 */
export function pointsToSvgD(
  points: PathPoint[],
  closed = false,
  subPaths?: { points: PathPoint[]; closed: boolean }[]
): string {
  const serializeSingle = (pts: PathPoint[], isClosed: boolean): string => {
    if (!pts || pts.length === 0) return '';
    const first = pts[0];
    let d = `M ${round2(first.x)} ${round2(first.y)}`;

    for (let i = 1; i < pts.length; i++) {
      d += segmentCommand(pts[i - 1], pts[i]);
    }

    if (isClosed && pts.length > 1) {
      d += segmentCommand(pts[pts.length - 1], first);
      d += ' Z';
    }
    return d;
  };

  let out = serializeSingle(points, closed);
  if (subPaths && subPaths.length > 0) {
    for (const sp of subPaths) {
      out += ' ' + serializeSingle(sp.points, sp.closed);
    }
  }
  return out.trim();
}

function segmentCommand(a: PathPoint, b: PathPoint): string {
  const c1 = a.outHandle;
  const c2 = b.inHandle;
  if (!c1 && !c2) {
    return ` L ${round2(b.x)} ${round2(b.y)}`;
  }
  const p1 = c1 ?? { x: a.x, y: a.y };
  const p2 = c2 ?? { x: b.x, y: b.y };
  return ` C ${round2(p1.x)} ${round2(p1.y)}, ${round2(p2.x)} ${round2(p2.y)}, ${round2(b.x)} ${round2(b.y)}`;
}

/**
 * Generates vertices for a regular polygon or star inside (x, y, width, height).
 */
export function getPolygonVertices(shape: VectorShape): Vec2[] {
  const sides = Math.max(3, Math.round(shape.sides ?? 5));
  const innerRatio = shape.innerRadiusRatio ?? 1;
  const cx = shape.x + shape.width / 2;
  const cy = shape.y + shape.height / 2;
  const rx = shape.width / 2;
  const ry = shape.height / 2;
  const isStar = innerRatio < 0.99;
  const count = isStar ? sides * 2 : sides;
  const pts: Vec2[] = [];

  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count - Math.PI / 2;
    const rScale = isStar && i % 2 === 1 ? innerRatio : 1;
    pts.push({
      x: cx + Math.cos(angle) * rx * rScale,
      y: cy + Math.sin(angle) * ry * rScale,
    });
  }
  return pts;
}

export function polygonToSvgPoints(shape: VectorShape): string {
  return getPolygonVertices(shape)
    .map((p) => `${round2(p.x)},${round2(p.y)}`)
    .join(' ');
}

/**
 * Computes tight axis-aligned bounds for any shape.
 */
export function getShapeBounds(shape: VectorShape): BoundingBox {
  if (shape.kind === 'path' && shape.points && shape.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const scanPts = (pts: PathPoint[]) => {
      for (const pt of pts) {
        minX = Math.min(minX, pt.x);
        minY = Math.min(minY, pt.y);
        maxX = Math.max(maxX, pt.x);
        maxY = Math.max(maxY, pt.y);
        if (pt.inHandle) {
          minX = Math.min(minX, pt.inHandle.x);
          minY = Math.min(minY, pt.inHandle.y);
          maxX = Math.max(maxX, pt.inHandle.x);
          maxY = Math.max(maxY, pt.inHandle.y);
        }
        if (pt.outHandle) {
          minX = Math.min(minX, pt.outHandle.x);
          minY = Math.min(minY, pt.outHandle.y);
          maxX = Math.max(maxX, pt.outHandle.x);
          maxY = Math.max(maxY, pt.outHandle.y);
        }
      }
    };
    scanPts(shape.points);
    if (shape.subPaths) {
      for (const sp of shape.subPaths) scanPts(sp.points);
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
  }
  if (shape.kind === 'line' && shape.lineStart && shape.lineEnd) {
    const minX = Math.min(shape.lineStart.x, shape.lineEnd.x);
    const minY = Math.min(shape.lineStart.y, shape.lineEnd.y);
    const maxX = Math.max(shape.lineStart.x, shape.lineEnd.x);
    const maxY = Math.max(shape.lineStart.y, shape.lineEnd.y);
    return {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
  }
  if (shape.kind === 'text') {
    const fontSize = shape.fontSize ?? 48;
    const text = shape.text ?? 'Text';
    const estWidth = Math.max(40, text.length * fontSize * 0.56);
    const estHeight = fontSize * 1.25;
    return {
      x: shape.x,
      y: shape.y,
      width: shape.width || estWidth,
      height: shape.height || estHeight,
    };
  }
  return {
    x: shape.x,
    y: shape.y,
    width: Math.max(1, shape.width),
    height: Math.max(1, shape.height),
  };
}

export function getSelectionBounds(shapes: VectorShape[]): BoundingBox | null {
  if (shapes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of shapes) {
    const b = getShapeBounds(s);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function translateShape(shape: VectorShape, dx: number, dy: number): VectorShape {
  const next: VectorShape = {
    ...shape,
    x: shape.x + dx,
    y: shape.y + dy,
  };
  if (shape.kind === 'line' && shape.lineStart && shape.lineEnd) {
    next.lineStart = { x: shape.lineStart.x + dx, y: shape.lineStart.y + dy };
    next.lineEnd = { x: shape.lineEnd.x + dx, y: shape.lineEnd.y + dy };
  }
  if (shape.kind === 'path' && shape.points) {
    const shiftPts = (pts: PathPoint[]) =>
      pts.map((pt) => ({
        ...pt,
        x: pt.x + dx,
        y: pt.y + dy,
        inHandle: pt.inHandle ? { x: pt.inHandle.x + dx, y: pt.inHandle.y + dy } : null,
        outHandle: pt.outHandle ? { x: pt.outHandle.x + dx, y: pt.outHandle.y + dy } : null,
      }));
    next.points = shiftPts(shape.points);
    if (shape.subPaths) {
      next.subPaths = shape.subPaths.map((sp) => ({
        ...sp,
        points: shiftPts(sp.points),
      }));
    }
  }
  return next;
}

export function resizeShapeToBounds(
  shape: VectorShape,
  oldBox: BoundingBox,
  newBox: BoundingBox
): VectorShape {
  const sx = newBox.width / Math.max(1, oldBox.width);
  const sy = newBox.height / Math.max(1, oldBox.height);

  const mapPt = (p: Vec2): Vec2 => ({
    x: newBox.x + (p.x - oldBox.x) * sx,
    y: newBox.y + (p.y - oldBox.y) * sy,
  });

  const next: VectorShape = {
    ...shape,
    x: newBox.x,
    y: newBox.y,
    width: Math.max(2, newBox.width),
    height: Math.max(2, newBox.height),
  };

  if (shape.kind === 'line' && shape.lineStart && shape.lineEnd) {
    next.lineStart = mapPt(shape.lineStart);
    next.lineEnd = mapPt(shape.lineEnd);
  }
  if (shape.kind === 'path' && shape.points) {
    const mapPts = (pts: PathPoint[]) =>
      pts.map((pt) => {
        const m = mapPt(pt);
        return {
          ...pt,
          x: m.x,
          y: m.y,
          inHandle: pt.inHandle ? mapPt(pt.inHandle) : null,
          outHandle: pt.outHandle ? mapPt(pt.outHandle) : null,
        };
      });
    next.points = mapPts(shape.points);
    if (shape.subPaths) {
      next.subPaths = shape.subPaths.map((sp) => ({
        ...sp,
        points: mapPts(sp.points),
      }));
    }
  }
  if (shape.kind === 'text') {
    const avgScale = (sx + sy) / 2;
    next.fontSize = Math.max(8, Math.round((shape.fontSize ?? 48) * avgScale));
  }
  return next;
}

export function flipShape(
  shape: VectorShape,
  axis: 'horizontal' | 'vertical',
  anchorBox: BoundingBox
): VectorShape {
  const cx = anchorBox.x + anchorBox.width / 2;
  const cy = anchorBox.y + anchorBox.height / 2;

  const flipPt = (p: Vec2): Vec2 =>
    axis === 'horizontal' ? { x: 2 * cx - p.x, y: p.y } : { x: p.x, y: 2 * cy - p.y };

  if (shape.kind === 'path' && shape.points) {
    const flipList = (pts: PathPoint[]) =>
      pts.map((pt) => {
        const fp = flipPt(pt);
        return {
          ...pt,
          x: fp.x,
          y: fp.y,
          inHandle: pt.inHandle ? flipPt(pt.inHandle) : null,
          outHandle: pt.outHandle ? flipPt(pt.outHandle) : null,
        };
      });
    const next: VectorShape = {
      ...shape,
      points: flipList(shape.points),
      subPaths: shape.subPaths?.map((sp) => ({ ...sp, points: flipList(sp.points) })),
      rotation: -shape.rotation,
    };
    const b = getShapeBounds(next);
    return { ...next, x: b.x, y: b.y, width: b.width, height: b.height };
  }

  if (shape.kind === 'line' && shape.lineStart && shape.lineEnd) {
    const ls = flipPt(shape.lineStart);
    const le = flipPt(shape.lineEnd);
    return {
      ...shape,
      lineStart: ls,
      lineEnd: le,
      x: Math.min(ls.x, le.x),
      y: Math.min(ls.y, le.y),
      width: Math.max(1, Math.abs(le.x - ls.x)),
      height: Math.max(1, Math.abs(le.y - ls.y)),
    };
  }

  const b = getShapeBounds(shape);
  const newX = axis === 'horizontal' ? 2 * cx - (b.x + b.width) : b.x;
  const newY = axis === 'vertical' ? 2 * cy - (b.y + b.height) : b.y;
  return {
    ...shape,
    x: newX,
    y: newY,
    rotation: -shape.rotation,
  };
}

/**
 * Converts primitive shapes (rect, ellipse, polygon, line) into editable Bezier PathPoints.
 */
export function convertShapeToPath(shape: VectorShape): VectorShape {
  if (shape.kind === 'path') return shape;

  let points: PathPoint[] = [];
  let closed = true;

  if (shape.kind === 'rect') {
    const { x, y, width, height } = shape;
    points = [
      { id: uid('pt'), x, y, inHandle: null, outHandle: null, type: 'corner' },
      { id: uid('pt'), x: x + width, y, inHandle: null, outHandle: null, type: 'corner' },
      { id: uid('pt'), x: x + width, y: y + height, inHandle: null, outHandle: null, type: 'corner' },
      { id: uid('pt'), x, y: y + height, inHandle: null, outHandle: null, type: 'corner' },
    ];
  } else if (shape.kind === 'ellipse') {
    const rx = shape.width / 2;
    const ry = shape.height / 2;
    const cx = shape.x + rx;
    const cy = shape.y + ry;
    const k = 0.5522847498;
    const ox = rx * k;
    const oy = ry * k;
    points = [
      {
        id: uid('pt'),
        x: cx,
        y: cy - ry,
        inHandle: { x: cx - ox, y: cy - ry },
        outHandle: { x: cx + ox, y: cy - ry },
        type: 'smooth',
      },
      {
        id: uid('pt'),
        x: cx + rx,
        y: cy,
        inHandle: { x: cx + rx, y: cy - oy },
        outHandle: { x: cx + rx, y: cy + oy },
        type: 'smooth',
      },
      {
        id: uid('pt'),
        x: cx,
        y: cy + ry,
        inHandle: { x: cx + ox, y: cy + ry },
        outHandle: { x: cx - ox, y: cy + ry },
        type: 'smooth',
      },
      {
        id: uid('pt'),
        x: cx - rx,
        y: cy,
        inHandle: { x: cx - rx, y: cy + oy },
        outHandle: { x: cx - rx, y: cy - oy },
        type: 'smooth',
      },
    ];
  } else if (shape.kind === 'polygon') {
    const verts = getPolygonVertices(shape);
    points = verts.map((v) => ({
      id: uid('pt'),
      x: v.x,
      y: v.y,
      inHandle: null,
      outHandle: null,
      type: 'corner',
    }));
  } else if (shape.kind === 'line' && shape.lineStart && shape.lineEnd) {
    closed = false;
    points = [
      {
        id: uid('pt'),
        x: shape.lineStart.x,
        y: shape.lineStart.y,
        inHandle: null,
        outHandle: null,
        type: 'corner',
      },
      {
        id: uid('pt'),
        x: shape.lineEnd.x,
        y: shape.lineEnd.y,
        inHandle: null,
        outHandle: null,
        type: 'corner',
      },
    ];
  } else {
    return shape;
  }

  return {
    ...shape,
    kind: 'path',
    points,
    closed,
  };
}

/**
 * Samples a VectorShape into closed polygon rings (applying rotation) for 2D Boolean / Shape Builder operations.
 */
export function sampleShapeToMultiPolygon(shape: VectorShape): MultiPolygon {
  const b = getShapeBounds(shape);
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const rad = (shape.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotPt = (x: number, y: number): [number, number] => {
    if (!shape.rotation) return [x, y];
    const dx = x - cx;
    const dy = y - cy;
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
  };

  const sampleCubic = (p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, steps = 16): [number, number][] => {
    const pts: [number, number][] = [];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const x =
        mt * mt * mt * p0.x +
        3 * mt * mt * t * p1.x +
        3 * mt * t * t * p2.x +
        t * t * t * p3.x;
      const y =
        mt * mt * mt * p0.y +
        3 * mt * mt * t * p1.y +
        3 * mt * t * t * p2.y +
        t * t * t * p3.y;
      pts.push(rotPt(x, y));
    }
    return pts;
  };

  if (shape.kind === 'rect') {
    const r = Math.min(shape.cornerRadius ?? 0, shape.width / 2, shape.height / 2);
    const { x, y, width: w, height: h } = shape;
    if (r <= 0.5) {
      const ring: Ring = [
        rotPt(x, y),
        rotPt(x + w, y),
        rotPt(x + w, y + h),
        rotPt(x, y + h),
        rotPt(x, y),
      ];
      return [[ring]];
    }
    const ring: Ring = [];
    const arc = (acx: number, acy: number, startAngle: number, endAngle: number) => {
      for (let i = 0; i <= 6; i++) {
        const a = startAngle + ((endAngle - startAngle) * i) / 6;
        ring.push(rotPt(acx + Math.cos(a) * r, acy + Math.sin(a) * r));
      }
    };
    arc(x + w - r, y + r, -Math.PI / 2, 0);
    arc(x + w - r, y + h - r, 0, Math.PI / 2);
    arc(x + r, y + h - r, Math.PI / 2, Math.PI);
    arc(x + r, y + r, Math.PI, (3 * Math.PI) / 2);
    ring.push(ring[0]);
    return [[ring]];
  }

  if (shape.kind === 'ellipse') {
    const rx = shape.width / 2;
    const ry = shape.height / 2;
    const ecx = shape.x + rx;
    const ecy = shape.y + ry;
    const steps = 48;
    const ring: Ring = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      ring.push(rotPt(ecx + Math.cos(a) * rx, ecy + Math.sin(a) * ry));
    }
    ring.push(ring[0]);
    return [[ring]];
  }

  if (shape.kind === 'polygon') {
    const verts = getPolygonVertices(shape);
    const ring: Ring = verts.map((v) => rotPt(v.x, v.y));
    ring.push(ring[0]);
    return [[ring]];
  }

  if (shape.kind === 'path' && shape.points && shape.points.length >= 2) {
    const sampleContour = (pts: PathPoint[]): Ring => {
      const ring: Ring = [rotPt(pts[0].x, pts[0].y)];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        if (!a.outHandle && !b.inHandle) {
          ring.push(rotPt(b.x, b.y));
        } else {
          ring.push(
            ...sampleCubic(a, a.outHandle ?? a, b.inHandle ?? b, b, 14)
          );
        }
      }
      const last = pts[pts.length - 1];
      const first = pts[0];
      if (last.outHandle || first.inHandle) {
        ring.push(
          ...sampleCubic(last, last.outHandle ?? last, first.inHandle ?? first, first, 14)
        );
      } else {
        ring.push(ring[0]);
      }
      return ring;
    };

    const rings: Ring[] = [sampleContour(shape.points)];
    if (shape.subPaths) {
      for (const sp of shape.subPaths) {
        if (sp.points.length >= 2) rings.push(sampleContour(sp.points));
      }
    }
    return [rings];
  }

  // Fallback bounding rect
  const ring: Ring = [
    rotPt(b.x, b.y),
    rotPt(b.x + b.width, b.y),
    rotPt(b.x + b.width, b.y + b.height),
    rotPt(b.x, b.y + b.height),
    rotPt(b.x, b.y),
  ];
  return [[ring]];
}

function ringSignedArea(ring: Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function multiPolygonArea(mp: MultiPolygon): number {
  let total = 0;
  for (const poly of mp) {
    if (poly.length === 0) continue;
    total += Math.abs(ringSignedArea(poly[0]));
    for (let i = 1; i < poly.length; i++) {
      total -= Math.abs(ringSignedArea(poly[i]));
    }
  }
  return Math.max(0, total);
}

function multiPolygonBounds(mp: MultiPolygon): BoundingBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of mp) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  return {
    x: minX,
    y: minY,
    width: Math.max(0.5, maxX - minX),
    height: Math.max(0.5, maxY - minY),
  };
}

function boxesOverlap(a: BoundingBox, b: BoundingBox): boolean {
  return (
    a.x < b.x + b.width + 0.5 &&
    a.x + a.width + 0.5 > b.x &&
    a.y < b.y + b.height + 0.5 &&
    a.y + a.height + 0.5 > b.y
  );
}

function pointInRing(pt: Vec2, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInMultiPolygon(pt: Vec2, mp: MultiPolygon): boolean {
  for (const poly of mp) {
    if (poly.length === 0) continue;
    if (!pointInRing(pt, poly[0])) continue;
    let inHole = false;
    for (let i = 1; i < poly.length; i++) {
      if (pointInRing(pt, poly[i])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}

export function multiPolygonToSvgD(mp: MultiPolygon): string {
  const parts: string[] = [];
  for (const poly of mp) {
    for (const ring of poly) {
      if (ring.length < 3) continue;
      const cmds = ring.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${round2(x)} ${round2(y)}`);
      parts.push(`${cmds.join(' ')} Z`);
    }
  }
  return parts.join(' ');
}

function ringToPathPoints(ring: Ring): PathPoint[] {
  const clean =
    ring.length > 1 &&
    Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 0.01
      ? ring.slice(0, -1)
      : ring;
  return clean.map((coord) => ({
    id: uid('pt'),
    x: round2(coord[0]),
    y: round2(coord[1]),
    inHandle: null,
    outHandle: null,
    type: 'corner',
  }));
}

export function multiPolygonToVectorShape(
  mp: MultiPolygon,
  template: VectorShape,
  name: string,
  fillOverride?: FillStyle
): VectorShape | null {
  if (!mp || mp.length === 0 || multiPolygonArea(mp) < 1.5) return null;

  const allContours: { points: PathPoint[]; closed: boolean }[] = [];
  for (const poly of mp) {
    for (const ring of poly) {
      if (Math.abs(ringSignedArea(ring)) < 1) continue;
      const pts = ringToPathPoints(ring);
      if (pts.length >= 3) {
        allContours.push({ points: pts, closed: true });
      }
    }
  }

  if (allContours.length === 0) return null;

  const outShape: VectorShape = {
    id: uid('shape'),
    name,
    kind: 'path',
    visible: true,
    locked: false,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: template.opacity,
    blendMode: template.blendMode,
    fill: fillOverride ? { ...fillOverride } : { ...template.fill },
    stroke: { ...template.stroke },
    points: allContours[0].points,
    closed: true,
    subPaths: allContours.slice(1),
  };

  const b = getShapeBounds(outShape);
  return { ...outShape, x: b.x, y: b.y, width: b.width, height: b.height };
}

export interface ShapeRegion {
  id: string;
  poly: MultiPolygon;
  bounds: BoundingBox;
  svgD: string;
  sourceShapeIds: string[];
  template: VectorShape;
}

/**
 * Decomposes overlapping shapes into disjoint atomic planar regions (Venn decomposition)
 * so Shape Builder and Pathfinder Divide can act on exact intersections and slivers.
 */
export function decomposeShapesToRegions(shapes: VectorShape[]): ShapeRegion[] {
  const capped = shapes.slice(0, 14);
  interface RawReg {
    poly: MultiPolygon;
    bounds: BoundingBox;
    sourceShapeIds: string[];
    template: VectorShape;
  }

  let regions: RawReg[] = [];

  for (const shape of capped) {
    if (shape.kind === 'line' || shape.kind === 'text') continue;
    const shapePoly = sampleShapeToMultiPolygon(shape);
    if (multiPolygonArea(shapePoly) < 1.5) continue;

    let remaining: MultiPolygon = shapePoly;
    let remBounds = multiPolygonBounds(remaining);
    const nextRegions: RawReg[] = [];

    for (const reg of regions) {
      if (!boxesOverlap(reg.bounds, remBounds)) {
        nextRegions.push(reg);
        continue;
      }

      try {
        const inter = polygonClipping.intersection(reg.poly, remaining);
        if (inter && multiPolygonArea(inter) >= 1.5) {
          const diffReg = polygonClipping.difference(reg.poly, remaining);
          if (diffReg && multiPolygonArea(diffReg) >= 1.5) {
            nextRegions.push({
              poly: diffReg,
              bounds: multiPolygonBounds(diffReg),
              sourceShapeIds: reg.sourceShapeIds,
              template: reg.template,
            });
          }

          nextRegions.push({
            poly: inter,
            bounds: multiPolygonBounds(inter),
            sourceShapeIds: [...reg.sourceShapeIds, shape.id],
            template: shape,
          });

          remaining = polygonClipping.difference(remaining, reg.poly);
          remBounds = multiPolygonBounds(remaining);
        } else {
          nextRegions.push(reg);
        }
      } catch {
        nextRegions.push(reg);
      }
    }

    if (remaining && multiPolygonArea(remaining) >= 1.5) {
      nextRegions.push({
        poly: remaining,
        bounds: multiPolygonBounds(remaining),
        sourceShapeIds: [shape.id],
        template: shape,
      });
    }

    regions = nextRegions;
  }

  // Split disconnected islands inside each atomic region so each contiguous region can be targeted independently
  const out: ShapeRegion[] = [];
  let idx = 0;
  for (const reg of regions) {
    for (const singlePoly of reg.poly) {
      const mp: MultiPolygon = [singlePoly];
      if (multiPolygonArea(mp) < 2) continue;
      out.push({
        id: `reg_${idx++}`,
        poly: mp,
        bounds: multiPolygonBounds(mp),
        svgD: multiPolygonToSvgD(mp),
        sourceShapeIds: reg.sourceShapeIds,
        template: reg.template,
      });
    }
  }

  return out;
}

/**
 * Performs 2D geometric Boolean operations (Union, Subtract, Intersect, Exclude)
 * across 2+ VectorShapes for single-output operations.
 */
export function booleanOpShapes(
  shapes: VectorShape[],
  op: 'union' | 'subtract' | 'minus-back' | 'intersect' | 'exclude'
): VectorShape | null {
  if (shapes.length < 2) return null;

  const polys = shapes.map(sampleShapeToMultiPolygon);
  let result: MultiPolygon;

  try {
    if (op === 'union') {
      result = polygonClipping.union(polys[0], ...polys.slice(1));
    } else if (op === 'subtract') {
      result = polygonClipping.difference(polys[0], ...polys.slice(1));
    } else if (op === 'minus-back') {
      result = polygonClipping.difference(polys[polys.length - 1], ...polys.slice(0, -1));
    } else if (op === 'intersect') {
      result = polys.slice(1).reduce((acc, p) => polygonClipping.intersection(acc, p), polys[0]);
    } else {
      result = polygonClipping.xor(polys[0], ...polys.slice(1));
    }
  } catch {
    return null;
  }

  const base = op === 'minus-back' ? shapes[shapes.length - 1] : shapes[0];
  const opLabel =
    op === 'union'
      ? 'Merged Shape'
      : op === 'subtract' || op === 'minus-back'
      ? 'Subtracted Shape'
      : op === 'intersect'
      ? 'Intersected Shape'
      : 'Excluded Shape';

  return multiPolygonToVectorShape(result, base, opLabel);
}

/**
 * Full Illustrator-style Pathfinder suite supporting single and multi-shape outputs
 * (Unite, Minus Front, Minus Back, Intersect, Exclude, Divide, Trim).
 */
export function pathfinderOpShapes(shapes: VectorShape[], op: PathfinderOp): VectorShape[] {
  if (shapes.length < 2) return [];

  if (op === 'divide') {
    const regions = decomposeShapesToRegions(shapes);
    const out: VectorShape[] = [];
    regions.forEach((reg, idx) => {
      const s = multiPolygonToVectorShape(reg.poly, reg.template, `Piece ${idx + 1}`);
      if (s) out.push(s);
    });
    return out;
  }

  if (op === 'trim') {
    const polys = shapes.map(sampleShapeToMultiPolygon);
    const out: VectorShape[] = [];
    for (let i = 0; i < shapes.length; i++) {
      let current = polys[i];
      if (i < shapes.length - 1) {
        try {
          current = polygonClipping.difference(current, ...polys.slice(i + 1));
        } catch {
          // keep original if clipping fails
        }
      }
      const trimmed = multiPolygonToVectorShape(
        current,
        shapes[i],
        `${shapes[i].name}`
      );
      if (trimmed) out.push(trimmed);
    }
    return out;
  }

  const single = booleanOpShapes(shapes, op);
  return single ? [single] : [];
}

/**
 * Splits a compound path containing subPaths into independent VectorShapes.
 */
export function splitCompoundShape(shape: VectorShape): VectorShape[] {
  if (shape.kind !== 'path' || !shape.points || !shape.subPaths || shape.subPaths.length === 0) {
    return [shape];
  }
  const contours = [{ points: shape.points, closed: shape.closed ?? true }, ...shape.subPaths];
  return contours.map((c, idx) => {
    const s: VectorShape = {
      ...shape,
      id: uid('shape'),
      name: `${shape.name} ${idx + 1}`,
      points: c.points,
      closed: c.closed,
      subPaths: [],
    };
    const b = getShapeBounds(s);
    return { ...s, x: b.x, y: b.y, width: b.width, height: b.height };
  });
}

/**
 * Slices a VectorShape into independent pieces along a knife polyline using a thin ribbon difference.
 * Returns null if the cut does not intersect or split/carve the shape.
 */
export function sliceShapeWithKnife(shape: VectorShape, cutPts: Vec2[]): VectorShape[] | null {
  if (cutPts.length < 2 || shape.kind === 'line' || shape.kind === 'text') return null;

  const shapeBox = getShapeBounds(shape);
  let kMinX = Infinity;
  let kMinY = Infinity;
  let kMaxX = -Infinity;
  let kMaxY = -Infinity;
  for (const p of cutPts) {
    if (p.x < kMinX) kMinX = p.x;
    if (p.y < kMinY) kMinY = p.y;
    if (p.x > kMaxX) kMaxX = p.x;
    if (p.y > kMaxY) kMaxY = p.y;
  }
  const pad = 4;
  if (
    kMaxX + pad < shapeBox.x ||
    kMinX - pad > shapeBox.x + shapeBox.width ||
    kMaxY + pad < shapeBox.y ||
    kMinY - pad > shapeBox.y + shapeBox.height
  ) {
    return null;
  }

  const shapePoly = sampleShapeToMultiPolygon(shape);
  const origArea = multiPolygonArea(shapePoly);
  if (origArea < 2) return null;

  const halfW = 0.4;
  const segPolys: MultiPolygon[] = [];
  for (let i = 0; i < cutPts.length - 1; i++) {
    const a = cutPts[i];
    const b = cutPts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.2) continue;
    const nx = (-dy / len) * halfW;
    const ny = (dx / len) * halfW;
    // Slight cap extension so consecutive segments join cleanly without pinholes
    const ex = (dx / len) * halfW * 0.5;
    const ey = (dy / len) * halfW * 0.5;
    segPolys.push([
      [
        [
          [a.x - ex + nx, a.y - ey + ny],
          [b.x + ex + nx, b.y + ey + ny],
          [b.x + ex - nx, b.y + ey - ny],
          [a.x - ex - nx, a.y - ey - ny],
          [a.x - ex + nx, a.y - ey + ny],
        ],
      ],
    ]);
  }

  if (segPolys.length === 0) return null;

  let ribbon: MultiPolygon;
  let result: MultiPolygon;
  try {
    ribbon = segPolys.length === 1 ? segPolys[0] : polygonClipping.union(segPolys[0], ...segPolys.slice(1));
    const inter = polygonClipping.intersection(shapePoly, ribbon);
    if (!inter || multiPolygonArea(inter) < 0.05) return null;
    result = polygonClipping.difference(shapePoly, ribbon);
  } catch {
    return null;
  }

  if (!result || result.length === 0) return null;
  // Require either splitting into multiple pieces or slicing noticeably into the shape
  if (result.length === 1 && Math.abs(origArea - multiPolygonArea(result)) < 0.5) {
    return null;
  }

  const pieces: VectorShape[] = [];
  result.forEach((singlePoly, idx) => {
    const mp: MultiPolygon = [singlePoly];
    if (multiPolygonArea(mp) < 2) return;
    const piece = multiPolygonToVectorShape(
      mp,
      shape,
      result.length > 1 ? `${shape.name} ${idx + 1}` : shape.name
    );
    if (piece) pieces.push(piece);
  });

  return pieces.length > 0 ? pieces : null;
}

/**
 * Finds the closest point along any segment of a PathPoint array within maxDist.
 * Used by the Node tool to add a new corner anchor point directly on a path edge.
 */
export function findClosestSegmentOnPath(
  points: PathPoint[],
  closed: boolean,
  target: Vec2,
  maxDist: number
): { insertIndex: number; point: Vec2 } | null {
  if (points.length < 2) return null;
  const segCount = closed ? points.length : points.length - 1;
  let bestDist = maxDist;
  let bestResult: { insertIndex: number; point: Vec2 } | null = null;

  for (let i = 0; i < segCount; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % points.length];
    const hasHandles = Boolean(p0.outHandle || p1.inHandle);

    if (!hasHandles) {
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) continue;
      const t = Math.max(0.05, Math.min(0.95, ((target.x - p0.x) * dx + (target.y - p0.y) * dy) / lenSq));
      const proj = { x: p0.x + t * dx, y: p0.y + t * dy };
      const dist = Math.hypot(target.x - proj.x, target.y - proj.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestResult = { insertIndex: i + 1, point: { x: round2(proj.x), y: round2(proj.y) } };
      }
    } else {
      const c1 = p0.outHandle ?? { x: p0.x, y: p0.y };
      const c2 = p1.inHandle ?? { x: p1.x, y: p1.y };
      const steps = 20;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        const x =
          mt * mt * mt * p0.x +
          3 * mt * mt * t * c1.x +
          3 * mt * t * t * c2.x +
          t * t * t * p1.x;
        const y =
          mt * mt * mt * p0.y +
          3 * mt * mt * t * c1.y +
          3 * mt * t * t * c2.y +
          t * t * t * p1.y;
        const dist = Math.hypot(target.x - x, target.y - y);
        if (dist < bestDist) {
          bestDist = dist;
          bestResult = { insertIndex: i + 1, point: { x: round2(x), y: round2(y) } };
        }
      }
    }
  }

  return bestResult;
}

/**
 * Returns the inward bisector handle location for a sharp corner vertex so the user
 * can visually drag to round the corner on-canvas.
 */
export function getCornerBisectorPoint(
  points: PathPoint[],
  pointIndex: number,
  closed: boolean,
  offset = 18
): { point: Vec2; dir: Vec2; maxRadius: number } | null {
  if (points.length < 3) return null;
  if (!closed && (pointIndex <= 0 || pointIndex >= points.length - 1)) return null;

  const curr = points[pointIndex];
  const prev = points[(pointIndex - 1 + points.length) % points.length];
  const next = points[(pointIndex + 1) % points.length];

  const v1x = prev.x - curr.x;
  const v1y = prev.y - curr.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 < 2 || l2 < 2) return null;

  const u1x = v1x / l1;
  const u1y = v1y / l1;
  const u2x = v2x / l2;
  const u2y = v2y / l2;

  const bx = u1x + u2x;
  const by = u1y + u2y;
  const bLen = Math.hypot(bx, by);
  if (bLen < 0.01) return null;

  const dir = { x: bx / bLen, y: by / bLen };
  const maxRadius = Math.max(4, Math.min(l1, l2) * 0.45);
  const clampedOffset = Math.min(offset, maxRadius * 0.85);
  return {
    point: { x: curr.x + dir.x * clampedOffset, y: curr.y + dir.y * clampedOffset },
    dir,
    maxRadius,
  };
}

/**
 * Rounds a sharp corner anchor point into two smooth cubic-bezier corner fillet points.
 */
export function roundPathCorner(
  points: PathPoint[],
  pointIndex: number,
  radius: number,
  closed: boolean
): PathPoint[] {
  if (points.length < 3 || radius <= 0.5) return points;
  if (!closed && (pointIndex <= 0 || pointIndex >= points.length - 1)) return points;

  const curr = points[pointIndex];
  const prev = points[(pointIndex - 1 + points.length) % points.length];
  const next = points[(pointIndex + 1) % points.length];

  const v1x = prev.x - curr.x;
  const v1y = prev.y - curr.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 < 2 || l2 < 2) return points;

  const d = Math.min(radius, l1 * 0.45, l2 * 0.45);
  if (d < 0.5) return points;

  const u1x = v1x / l1;
  const u1y = v1y / l1;
  const u2x = v2x / l2;
  const u2y = v2y / l2;

  const q1 = { x: round2(curr.x + u1x * d), y: round2(curr.y + u1y * d) };
  const q2 = { x: round2(curr.x + u2x * d), y: round2(curr.y + u2y * d) };
  const k = 0.55228475;

  const pA: PathPoint = {
    id: uid('pt'),
    x: q1.x,
    y: q1.y,
    inHandle: null,
    outHandle: { x: round2(q1.x - u1x * d * k), y: round2(q1.y - u1y * d * k) },
    type: 'corner',
  };
  const pB: PathPoint = {
    id: uid('pt'),
    x: q2.x,
    y: q2.y,
    inHandle: { x: round2(q2.x - u2x * d * k), y: round2(q2.y - u2y * d * k) },
    outHandle: null,
    type: 'corner',
  };

  return [...points.slice(0, pointIndex), pA, pB, ...points.slice(pointIndex + 1)];
}

/**
 * Ramer-Douglas-Peucker simplification for freehand pencil strokes.
 */
export function simplifyPoints(pts: Vec2[], tolerance = 3.5): Vec2[] {
  if (pts.length <= 2) return pts;

  let maxDist = 0;
  let index = 0;
  const start = pts[0];
  const end = pts[pts.length - 1];

  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpendicularDistance(pts[i], start, end);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }

  if (maxDist > tolerance) {
    const left = simplifyPoints(pts.slice(0, index + 1), tolerance);
    const right = simplifyPoints(pts.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [start, end];
}

function perpendicularDistance(pt: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

export function smoothPolylineToPath(rawPts: Vec2[], tolerance = 3.5): PathPoint[] {
  const pts = simplifyPoints(rawPts, tolerance);
  if (pts.length === 0) return [];
  if (pts.length === 1) {
    return [{ id: uid('pt'), x: pts[0].x, y: pts[0].y, inHandle: null, outHandle: null, type: 'corner' }];
  }
  if (pts.length === 2) {
    return [
      { id: uid('pt'), x: pts[0].x, y: pts[0].y, inHandle: null, outHandle: null, type: 'corner' },
      { id: uid('pt'), x: pts[1].x, y: pts[1].y, inHandle: null, outHandle: null, type: 'corner' },
    ];
  }

  const tension = 0.22;
  return pts.map((p, i) => {
    const prev = pts[i - 1] ?? p;
    const next = pts[i + 1] ?? p;
    if (i === 0) {
      return {
        id: uid('pt'),
        x: p.x,
        y: p.y,
        inHandle: null,
        outHandle: { x: p.x + (next.x - p.x) * tension, y: p.y + (next.y - p.y) * tension },
        type: 'smooth',
      };
    }
    if (i === pts.length - 1) {
      return {
        id: uid('pt'),
        x: p.x,
        y: p.y,
        inHandle: { x: p.x - (p.x - prev.x) * tension, y: p.y - (p.y - prev.y) * tension },
        outHandle: null,
        type: 'smooth',
      };
    }
    const vx = next.x - prev.x;
    const vy = next.y - prev.y;
    return {
      id: uid('pt'),
      x: p.x,
      y: p.y,
      inHandle: { x: p.x - vx * tension, y: p.y - vy * tension },
      outHandle: { x: p.x + vx * tension, y: p.y + vy * tension },
      type: 'smooth',
    };
  });
}

/**
 * Helper to resolve normalized linear gradient endpoints.
 */
export function resolveLinearGradientCoords(fill: FillStyle): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
} {
  if (fill.gradientStart && fill.gradientEnd) {
    return {
      x1: fill.gradientStart.x * 100,
      y1: fill.gradientStart.y * 100,
      x2: fill.gradientEnd.x * 100,
      y2: fill.gradientEnd.y * 100,
    };
  }
  const rad = ((fill.gradientAngle - 90) * Math.PI) / 180;
  return {
    x1: 50 - Math.cos(rad) * 50,
    y1: 50 - Math.sin(rad) * 50,
    x2: 50 + Math.cos(rad) * 50,
    y2: 50 + Math.sin(rad) * 50,
  };
}

/**
 * Generates clean SVG markup for the entire document, preserving gradients, mesh gradients, and blend modes.
 */
export function exportDocumentToSvg(doc: VectorDocument): string {
  const { width, height, background } = doc.artboard;
  const defs: string[] = [];
  const layerGroups: string[] = [];

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const shapeEls: string[] = [];

    for (const shape of layer.shapes) {
      if (!shape.visible) continue;
      const b = getShapeBounds(shape);
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const transformAttr = shape.rotation
        ? ` transform="rotate(${round2(shape.rotation)} ${round2(cx)} ${round2(cy)})"`
        : '';
      const styleAttr = `style="mix-blend-mode: ${shape.blendMode};" opacity="${shape.opacity}"`;
      const strokeAttrs = shape.stroke.enabled
        ? `stroke="${shape.stroke.color}" stroke-width="${shape.stroke.width}" stroke-linecap="${shape.stroke.cap}" stroke-linejoin="${shape.stroke.join}"${
            shape.stroke.dashArray ? ` stroke-dasharray="${shape.stroke.dashArray}"` : ''
          }`
        : `stroke="none"`;

      let fillAttr = 'none';
      if (shape.fill.type === 'solid') {
        fillAttr = shape.fill.color;
      } else if (shape.fill.type === 'linear') {
        const gid = `grad_${shape.id}`;
        const { x1, y1, x2, y2 } = resolveLinearGradientCoords(shape.fill);
        const stops = shape.fill.gradientStops
          .map((s) => `<stop offset="${s.offset}%" stop-color="${s.color}" stop-opacity="${s.opacity ?? 1}" />`)
          .join('');
        defs.push(
          `<linearGradient id="${gid}" x1="${round2(x1)}%" y1="${round2(y1)}%" x2="${round2(x2)}%" y2="${round2(y2)}%">${stops}</linearGradient>`
        );
        fillAttr = `url(#${gid})`;
      } else if (shape.fill.type === 'radial') {
        const gid = `grad_${shape.id}`;
        const cxPct = (shape.fill.gradientStart?.x ?? 0.5) * 100;
        const cyPct = (shape.fill.gradientStart?.y ?? 0.5) * 100;
        const rPct =
          shape.fill.gradientStart && shape.fill.gradientEnd
            ? Math.max(
                10,
                Math.hypot(
                  shape.fill.gradientEnd.x - shape.fill.gradientStart.x,
                  shape.fill.gradientEnd.y - shape.fill.gradientStart.y
                ) * 100
              )
            : 50;
        const stops = shape.fill.gradientStops
          .map((s) => `<stop offset="${s.offset}%" stop-color="${s.color}" stop-opacity="${s.opacity ?? 1}" />`)
          .join('');
        defs.push(
          `<radialGradient id="${gid}" cx="${round2(cxPct)}%" cy="${round2(cyPct)}%" r="${round2(rPct)}%">${stops}</radialGradient>`
        );
        fillAttr = `url(#${gid})`;
      } else if (shape.fill.type === 'mesh' && shape.fill.mesh) {
        const pid = `mesh_${shape.id}`;
        const dataUrl = renderMeshToDataUrl(shape.fill.mesh, 140);
        defs.push(
          `<pattern id="${pid}" patternUnits="objectBoundingBox" width="1" height="1"><image href="${dataUrl}" width="${round2(b.width)}" height="${round2(b.height)}" preserveAspectRatio="none" /></pattern>`
        );
        fillAttr = `url(#${pid})`;
      }

      const common = `fill="${fillAttr}" fill-rule="evenodd" ${strokeAttrs} ${styleAttr}${transformAttr}`;

      if (shape.kind === 'rect') {
        const rx = shape.cornerRadius ? ` rx="${shape.cornerRadius}"` : '';
        shapeEls.push(
          `  <rect x="${round2(shape.x)}" y="${round2(shape.y)}" width="${round2(shape.width)}" height="${round2(shape.height)}"${rx} ${common} />`
        );
      } else if (shape.kind === 'ellipse') {
        shapeEls.push(
          `  <ellipse cx="${round2(shape.x + shape.width / 2)}" cy="${round2(shape.y + shape.height / 2)}" rx="${round2(
            shape.width / 2
          )}" ry="${round2(shape.height / 2)}" ${common} />`
        );
      } else if (shape.kind === 'polygon') {
        shapeEls.push(`  <polygon points="${polygonToSvgPoints(shape)}" ${common} />`);
      } else if (shape.kind === 'line' && shape.lineStart && shape.lineEnd) {
        shapeEls.push(
          `  <line x1="${round2(shape.lineStart.x)}" y1="${round2(shape.lineStart.y)}" x2="${round2(
            shape.lineEnd.x
          )}" y2="${round2(shape.lineEnd.y)}" ${common} />`
        );
      } else if (shape.kind === 'path' && shape.points) {
        const d = pointsToSvgD(shape.points, shape.closed, shape.subPaths);
        shapeEls.push(`  <path d="${d}" ${common} />`);
      } else if (shape.kind === 'text') {
        const escaped = (shape.text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const fs = shape.fontSize ?? 48;
        const anchor = shape.textAlign === 'center' ? 'middle' : shape.textAlign === 'right' ? 'end' : 'start';
        const tx =
          shape.textAlign === 'center'
            ? shape.x + b.width / 2
            : shape.textAlign === 'right'
            ? shape.x + b.width
            : shape.x;
        shapeEls.push(
          `  <text x="${round2(tx)}" y="${round2(shape.y + fs)}" font-family="${
            shape.fontFamily ?? 'Plus Jakarta Sans, sans-serif'
          }" font-size="${fs}" font-weight="${shape.fontWeight ?? '600'}" letter-spacing="${
            shape.letterSpacing ?? 0
          }" text-anchor="${anchor}" ${common}>${escaped}</text>`
        );
      }
    }

    layerGroups.push(
      `<g id="${layer.id}" data-name="${layer.name.replace(/"/g, '&quot;')}" opacity="${layer.opacity}" style="mix-blend-mode: ${
        layer.blendMode
      };">\n${shapeEls.join('\n')}\n</g>`
    );
  }

  const bgRect =
    background !== 'transparent' ? `<rect width="${width}" height="${height}" fill="${background}" />\n` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="isolation: isolate;">
  <defs>
    ${defs.join('\n    ')}
  </defs>
  ${bgRect}${layerGroups.join('\n  ')}
</svg>`;
}

export async function exportDocumentToPng(doc: VectorDocument, scale = 2): Promise<Blob> {
  const svgString = exportDocumentToSvg(doc);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(doc.artboard.width * scale);
      canvas.height = Math.round(doc.artboard.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to generate PNG blob'));
      }, 'image/png');
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function parseSvgToLayer(svgMarkup: string): Layer | null {
  const parser = new DOMParser();
  const xml = parser.parseFromString(svgMarkup, 'image/svg+xml');
  const svgEl = xml.querySelector('svg');
  if (!svgEl) return null;

  const shapes: VectorShape[] = [];

  const getColors = (el: Element) => {
    const fillVal = el.getAttribute('fill') || '#3b82f6';
    const strokeVal = el.getAttribute('stroke') || 'none';
    const strokeW = parseFloat(el.getAttribute('stroke-width') || '2') || 2;
    const op = parseFloat(el.getAttribute('opacity') || '1');
    return {
      fill:
        fillVal === 'none'
          ? { ...defaultFill('#3b82f6'), type: 'none' as const }
          : defaultFill(fillVal.startsWith('url(') ? '#6366f1' : fillVal),
      stroke: defaultStroke(strokeVal !== 'none', strokeVal === 'none' ? '#111827' : strokeVal, strokeW),
      opacity: isNaN(op) ? 1 : op,
    };
  };

  xml.querySelectorAll('rect, circle, ellipse, line, path').forEach((el, idx) => {
    const tag = el.tagName.toLowerCase();
    const { fill, stroke, opacity } = getColors(el);

    if (tag === 'rect') {
      const x = parseFloat(el.getAttribute('x') || '0');
      const y = parseFloat(el.getAttribute('y') || '0');
      const width = parseFloat(el.getAttribute('width') || '100');
      const height = parseFloat(el.getAttribute('height') || '100');
      const rx = parseFloat(el.getAttribute('rx') || '0');
      shapes.push({
        id: uid('shape'),
        name: `Rectangle ${idx + 1}`,
        kind: 'rect',
        visible: true,
        locked: false,
        x,
        y,
        width,
        height,
        rotation: 0,
        opacity,
        blendMode: 'normal',
        fill,
        stroke,
        cornerRadius: rx,
      });
    } else if (tag === 'circle') {
      const cx = parseFloat(el.getAttribute('cx') || '50');
      const cy = parseFloat(el.getAttribute('cy') || '50');
      const r = parseFloat(el.getAttribute('r') || '50');
      shapes.push({
        id: uid('shape'),
        name: `Circle ${idx + 1}`,
        kind: 'ellipse',
        visible: true,
        locked: false,
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
        rotation: 0,
        opacity,
        blendMode: 'normal',
        fill,
        stroke,
      });
    } else if (tag === 'ellipse') {
      const cx = parseFloat(el.getAttribute('cx') || '50');
      const cy = parseFloat(el.getAttribute('cy') || '50');
      const rx = parseFloat(el.getAttribute('rx') || '50');
      const ry = parseFloat(el.getAttribute('ry') || '40');
      shapes.push({
        id: uid('shape'),
        name: `Ellipse ${idx + 1}`,
        kind: 'ellipse',
        visible: true,
        locked: false,
        x: cx - rx,
        y: cy - ry,
        width: rx * 2,
        height: ry * 2,
        rotation: 0,
        opacity,
        blendMode: 'normal',
        fill,
        stroke,
      });
    } else if (tag === 'line') {
      const x1 = parseFloat(el.getAttribute('x1') || '0');
      const y1 = parseFloat(el.getAttribute('y1') || '0');
      const x2 = parseFloat(el.getAttribute('x2') || '100');
      const y2 = parseFloat(el.getAttribute('y2') || '100');
      shapes.push({
        id: uid('shape'),
        name: `Line ${idx + 1}`,
        kind: 'line',
        visible: true,
        locked: false,
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.max(1, Math.abs(x2 - x1)),
        height: Math.max(1, Math.abs(y2 - y1)),
        lineStart: { x: x1, y: y1 },
        lineEnd: { x: x2, y: y2 },
        rotation: 0,
        opacity,
        blendMode: 'normal',
        fill: { ...fill, type: 'none' },
        stroke: { ...stroke, enabled: true },
      });
    } else if (tag === 'path') {
      const d = el.getAttribute('d') || '';
      const pts = parseSimpleSvgPathD(d);
      if (pts.points.length >= 2) {
        const temp: VectorShape = {
          id: uid('shape'),
          name: `Path ${idx + 1}`,
          kind: 'path',
          visible: true,
          locked: false,
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          points: pts.points,
          closed: pts.closed,
          rotation: 0,
          opacity,
          blendMode: 'normal',
          fill,
          stroke,
        };
        const b = getShapeBounds(temp);
        shapes.push({ ...temp, x: b.x, y: b.y, width: b.width, height: b.height });
      }
    }
  });

  if (shapes.length === 0) return null;
  return {
    id: uid('layer'),
    name: 'Imported SVG',
    color: '#10b981',
    visible: true,
    locked: false,
    expanded: true,
    opacity: 1,
    blendMode: 'normal',
    shapes,
  };
}

function parseSimpleSvgPathD(d: string): { points: PathPoint[]; closed: boolean } {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const points: PathPoint[] = [];
  let closed = false;
  let i = 0;
  let cx = 0;
  let cy = 0;
  let cmd = 'M';

  while (i < tokens.length) {
    const t = tokens[i];
    if (/^[a-zA-Z]$/.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'Z' || cmd === 'z') {
        closed = true;
      }
      continue;
    }

    const num = () => parseFloat(tokens[i++] || '0');

    if (cmd === 'M' || cmd === 'L') {
      cx = num();
      cy = num();
      points.push({ id: uid('pt'), x: cx, y: cy, inHandle: null, outHandle: null, type: 'corner' });
      if (cmd === 'M') cmd = 'L';
    } else if (cmd === 'm' || cmd === 'l') {
      cx += num();
      cy += num();
      points.push({ id: uid('pt'), x: cx, y: cy, inHandle: null, outHandle: null, type: 'corner' });
      if (cmd === 'm') cmd = 'l';
    } else if (cmd === 'H') {
      cx = num();
      points.push({ id: uid('pt'), x: cx, y: cy, inHandle: null, outHandle: null, type: 'corner' });
    } else if (cmd === 'V') {
      cy = num();
      points.push({ id: uid('pt'), x: cx, y: cy, inHandle: null, outHandle: null, type: 'corner' });
    } else if (cmd === 'C') {
      const x1 = num();
      const y1 = num();
      const x2 = num();
      const y2 = num();
      const x = num();
      const y = num();
      if (points.length > 0) {
        points[points.length - 1].outHandle = { x: x1, y: y1 };
      }
      cx = x;
      cy = y;
      points.push({
        id: uid('pt'),
        x,
        y,
        inHandle: { x: x2, y: y2 },
        outHandle: null,
        type: 'smooth',
      });
    } else if (cmd === 'c') {
      const x1 = cx + num();
      const y1 = cy + num();
      const x2 = cx + num();
      const y2 = cy + num();
      const x = cx + num();
      const y = cy + num();
      if (points.length > 0) {
        points[points.length - 1].outHandle = { x: x1, y: y1 };
      }
      cx = x;
      cy = y;
      points.push({
        id: uid('pt'),
        x,
        y,
        inHandle: { x: x2, y: y2 },
        outHandle: null,
        type: 'smooth',
      });
    } else {
      i++;
    }
  }

  return { points, closed };
}
