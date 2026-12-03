export type ToolType =
  | 'select'
  | 'node'
  | 'pen'
  | 'pencil'
  | 'knife'
  | 'shape-builder'
  | 'rect'
  | 'ellipse'
  | 'polygon'
  | 'line'
  | 'text'
  | 'gradient'
  | 'mesh'
  | 'eyedropper'
  | 'hand';

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export const BLEND_MODE_GROUPS: { label: string; modes: { value: BlendMode; label: string }[] }[] = [
  {
    label: 'Standard',
    modes: [{ value: 'normal', label: 'Normal' }],
  },
  {
    label: 'Darken',
    modes: [
      { value: 'multiply', label: 'Multiply' },
      { value: 'darken', label: 'Darken' },
      { value: 'color-burn', label: 'Color Burn' },
    ],
  },
  {
    label: 'Lighten',
    modes: [
      { value: 'screen', label: 'Screen' },
      { value: 'lighten', label: 'Lighten' },
      { value: 'color-dodge', label: 'Color Dodge' },
    ],
  },
  {
    label: 'Contrast',
    modes: [
      { value: 'overlay', label: 'Overlay' },
      { value: 'soft-light', label: 'Soft Light' },
      { value: 'hard-light', label: 'Hard Light' },
    ],
  },
  {
    label: 'Inversion',
    modes: [
      { value: 'difference', label: 'Difference' },
      { value: 'exclusion', label: 'Exclusion' },
    ],
  },
  {
    label: 'Component',
    modes: [
      { value: 'hue', label: 'Hue' },
      { value: 'saturation', label: 'Saturation' },
      { value: 'color', label: 'Color' },
      { value: 'luminosity', label: 'Luminosity' },
    ],
  },
];

export interface Vec2 {
  x: number;
  y: number;
}

export interface GradientStop {
  offset: number; // 0 to 100
  color: string;
  opacity?: number;
}

export interface MeshPoint {
  u: number; // normalized 0..1 across shape width
  v: number; // normalized 0..1 across shape height
  color: string;
}

export interface MeshGradientConfig {
  rows: number;
  cols: number;
  points: MeshPoint[]; // length = rows * cols
}

export interface FillStyle {
  type: 'none' | 'solid' | 'linear' | 'radial' | 'mesh';
  color: string;
  gradientAngle: number; // degrees 0-360
  gradientStart?: Vec2; // normalized 0..1 relative to shape bounds
  gradientEnd?: Vec2; // normalized 0..1 relative to shape bounds
  gradientStops: GradientStop[];
  mesh?: MeshGradientConfig;
}

export type StrokeCap = 'butt' | 'round' | 'square';
export type StrokeJoin = 'miter' | 'round' | 'bevel';

export interface StrokeStyle {
  enabled: boolean;
  color: string;
  width: number;
  cap: StrokeCap;
  join: StrokeJoin;
  dashArray: string;
}

export interface PathPoint {
  id: string;
  x: number;
  y: number;
  inHandle: Vec2 | null;
  outHandle: Vec2 | null;
  type: 'corner' | 'smooth';
}

export type ShapeKind = 'rect' | 'ellipse' | 'polygon' | 'line' | 'path' | 'text';

export interface VectorShape {
  id: string;
  name: string;
  kind: ShapeKind;
  visible: boolean;
  locked: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  blendMode: BlendMode;
  fill: FillStyle;
  stroke: StrokeStyle;
  cornerRadius?: number;
  sides?: number;
  innerRadiusRatio?: number;
  lineStart?: Vec2;
  lineEnd?: Vec2;
  points?: PathPoint[];
  closed?: boolean;
  // Support compound holes/sub-contours from boolean subtract/exclude
  subPaths?: { points: PathPoint[]; closed: boolean }[];
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: '400' | '500' | '600' | '700';
  letterSpacing?: number;
  textAlign?: 'left' | 'center' | 'right';
}

export interface Layer {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  locked: boolean;
  expanded: boolean;
  opacity: number;
  blendMode: BlendMode;
  shapes: VectorShape[];
}

export interface ArtboardConfig {
  width: number;
  height: number;
  background: string;
}

export interface RulerGuide {
  id: string;
  axis: 'x' | 'y';
  position: number;
}

export interface VectorDocument {
  id: string;
  name: string;
  colorMode: 'rgb' | 'cmyk';
  artboard: ArtboardConfig;
  guides: RulerGuide[];
  layers: Layer[];
}

export type WorkspacePresetId = 'illustration' | 'minimal' | 'layout' | 'touch' | 'custom';

export interface WorkspaceConfig {
  preset: WorkspacePresetId;
  theme: 'dark' | 'light';
  toolbarMode: 'left-rail' | 'floating-dock';
  inspectorSide: 'right' | 'left';
  showLayersPanel: boolean;
  showPropertiesPanel: boolean;
  showGrid: boolean;
  snapToGrid: boolean;
  snapToGuides: boolean;
  snapToObjects: boolean;
  showRulers: boolean;
  showGuides: boolean;
  gridSize: number;
  cmykProofing: boolean;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PathfinderOp =
  | 'union'
  | 'subtract'
  | 'minus-back'
  | 'intersect'
  | 'exclude'
  | 'divide'
  | 'trim';

export type ShapeBuilderMode = 'merge' | 'subtract' | 'extract' | 'intersect';

export type KnifeMode = 'freehand' | 'straight';


