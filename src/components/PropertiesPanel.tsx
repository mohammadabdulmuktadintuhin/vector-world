import React, { useState } from 'react';
import {
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  FlipHorizontal2,
  FlipVertical2,
  Spline,
  Copy,
  Trash2,
  Plus,
  Minus,
  BringToFront,
  SendToBack,
  ArrowLeftRight,
  ChevronDown,
  Combine,
} from 'lucide-react';
import {
  ArtboardConfig,
  BLEND_MODE_GROUPS,
  BlendMode,
  FillStyle,
  GradientStop,
  PathfinderOp,
  StrokeCap,
  StrokeJoin,
  StrokeStyle,
  VectorShape,
} from '../types/vector';
import { ARTBOARD_PRESETS } from '../data/starterDocument';
import {
  createDefaultMeshGrid,
  getShapeBounds,
  resizeMeshGrid,
  round2,
} from '../utils/pathMath';
import { ColorControl } from './ColorControl';

interface PropertiesPanelProps {
  selectedShapes: VectorShape[];
  artboard: ArtboardConfig;
  colorMode: 'rgb' | 'cmyk';
  selectedMeshNodeIndex: number | null;
  onSelectMeshNodeIndex: (idx: number | null) => void;
  onUpdateColorMode: (mode: 'rgb' | 'cmyk') => void;
  onUpdateArtboard: (patch: Partial<ArtboardConfig>) => void;
  onUpdateSelectedShapes: (patch: Partial<VectorShape>) => void;
  onTransformSelected: (action: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    rotation?: number;
  }) => void;
  onAlignSelected: (
    alignment: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom'
  ) => void;
  onFlipSelected: (axis: 'horizontal' | 'vertical') => void;
  onArrangeSelected: (action: 'front' | 'back') => void;
  onBooleanOp: (op: PathfinderOp) => void;
  onSplitCompound?: () => void;
  onOpenShapeBuilder?: () => void;
  onConvertToPath: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  selectedShapes,
  artboard,
  colorMode,
  selectedMeshNodeIndex,
  onSelectMeshNodeIndex,
  onUpdateColorMode,
  onUpdateArtboard,
  onUpdateSelectedShapes,
  onTransformSelected,
  onAlignSelected,
  onFlipSelected,
  onArrangeSelected,
  onBooleanOp,
  onSplitCompound,
  onOpenShapeBuilder,
  onConvertToPath,
  onDuplicateSelected,
  onDeleteSelected,
}) => {
  const [strokeDetailsOpen, setStrokeDetailsOpen] = useState(false);
  const primary = selectedShapes[0];

  if (!primary) {
    return (
      <div className="p-3.5 space-y-5 text-xs select-none overflow-y-auto h-full bg-white dark:bg-[#17191D]">
        <div>
          <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
            Artboard & Color Space
          </h3>
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                Document Color Mode
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#22252C]">
                {(['rgb', 'cmyk'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateColorMode(m)}
                    className={`py-1.5 rounded-md text-[11px] font-semibold uppercase transition-colors ${
                      colorMode === m
                        ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {m === 'rgb' ? 'RGB Digital' : 'CMYK Print'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                Preset Size
              </label>
              <select
                value={`${artboard.width}x${artboard.height}`}
                onChange={(e) => {
                  const [w, h] = e.target.value.split('x').map(Number);
                  if (w && h) onUpdateArtboard({ width: w, height: h });
                }}
                className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none focus:border-blue-500"
              >
                <option value={`${artboard.width}x${artboard.height}`}>
                  Custom ({artboard.width} × {artboard.height})
                </option>
                {ARTBOARD_PRESETS.map((p) => (
                  <option key={p.name} value={`${p.width}x${p.height}`}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                  Width (px)
                </label>
                <input
                  type="number"
                  min={100}
                  max={8000}
                  value={artboard.width}
                  onChange={(e) =>
                    onUpdateArtboard({ width: Math.max(100, Number(e.target.value) || 1200) })
                  }
                  className="w-full h-8 px-2 rounded-lg font-mono bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                  Height (px)
                </label>
                <input
                  type="number"
                  min={100}
                  max={8000}
                  value={artboard.height}
                  onChange={(e) =>
                    onUpdateArtboard({ height: Math.max(100, Number(e.target.value) || 800) })
                  }
                  className="w-full h-8 px-2 rounded-lg font-mono bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1.5">
                Canvas Background
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={artboard.background === 'transparent' ? '#ffffff' : artboard.background}
                  onChange={(e) => onUpdateArtboard({ background: e.target.value })}
                  className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-700 cursor-pointer bg-transparent p-0.5"
                />
                <input
                  type="text"
                  value={artboard.background}
                  onChange={(e) => onUpdateArtboard({ background: e.target.value })}
                  className="flex-1 h-8 px-2 rounded-lg font-mono text-xs bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateArtboard({
                      background: artboard.background === 'transparent' ? '#ffffff' : 'transparent',
                    })
                  }
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                    artboard.background === 'transparent'
                      ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400'
                      : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[
                  { label: 'White', val: '#ffffff' },
                  { label: 'Paper', val: '#f7f5f0' },
                  { label: 'Midnight', val: '#0f172a' },
                  { label: 'Ink', val: '#111215' },
                ].map((bg) => (
                  <button
                    key={bg.label}
                    type="button"
                    onClick={() => onUpdateArtboard({ background: bg.val })}
                    className={`h-7 rounded-md border text-[10px] font-medium transition-colors ${
                      artboard.background.toLowerCase() === bg.val
                        ? 'border-blue-500 ring-1 ring-blue-500/40'
                        : 'border-zinc-200 dark:border-zinc-700/80'
                    }`}
                    style={{
                      backgroundColor: bg.val,
                      color: bg.val === '#0f172a' || bg.val === '#111215' ? '#f4f4f5' : '#18181b',
                    }}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800/90 space-y-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          <p className="font-semibold text-zinc-700 dark:text-zinc-300">Canvas Tips</p>
          <p>Select any object to style its fill, stroke, blend mode, or geometry.</p>
          <p>Drag from top or left rulers to place alignment guides.</p>
        </div>
      </div>
    );
  }

  const bounds = getShapeBounds(primary);
  const fill = primary.fill;
  const stroke = primary.stroke;

  const updateFill = (patch: Partial<FillStyle>) => {
    const next: FillStyle = { ...fill, ...patch };
    if (patch.type === 'mesh' && !next.mesh) {
      next.mesh = createDefaultMeshGrid(fill.color || '#3b82f6', 3, 3);
    }
    onUpdateSelectedShapes({ fill: next });
  };

  const updateStroke = (patch: Partial<StrokeStyle>) => {
    onUpdateSelectedShapes({ stroke: { ...stroke, ...patch } });
  };

  const updateGradientStop = (index: number, patch: Partial<GradientStop>) => {
    const nextStops = fill.gradientStops.map((s, i) => (i === index ? { ...s, ...patch } : s));
    updateFill({ gradientStops: nextStops });
  };

  const addGradientStop = () => {
    const nextStops = [
      ...fill.gradientStops,
      { offset: 50, color: '#10b981', opacity: 1 },
    ].sort((a, b) => a.offset - b.offset);
    updateFill({ gradientStops: nextStops });
  };

  const removeGradientStop = (idx: number) => {
    if (fill.gradientStops.length <= 2) return;
    updateFill({ gradientStops: fill.gradientStops.filter((_, i) => i !== idx) });
  };

  const canConvertToPath =
    selectedShapes.length === 1 &&
    (primary.kind === 'rect' ||
      primary.kind === 'ellipse' ||
      primary.kind === 'polygon' ||
      primary.kind === 'line');

  const activeMeshIdx =
    selectedMeshNodeIndex !== null &&
    fill.mesh &&
    selectedMeshNodeIndex < fill.mesh.points.length
      ? selectedMeshNodeIndex
      : 0;

  return (
    <div className="p-3.5 space-y-4 text-xs select-none overflow-y-auto h-full bg-white dark:bg-[#17191D]">
      {/* Selection Header & Quick Actions */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-200 dark:border-zinc-800/90">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {selectedShapes.length > 1 ? `${selectedShapes.length} Objects Selected` : primary.name}
          </p>
          <p className="text-[11px] text-zinc-400 capitalize">{primary.kind}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onDuplicateSelected}
            title="Duplicate (Ctrl+D)"
            className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            title="Delete (Backspace)"
            className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-red-500/10 hover:text-red-500"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Pathfinder Boolean & Compound Operations */}
      {selectedShapes.length >= 2 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
              Pathfinder
            </span>
            {onOpenShapeBuilder && (
              <button
                type="button"
                onClick={onOpenShapeBuilder}
                className="flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Combine className="w-3 h-3" />
                <span>Shape Builder</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { op: 'union' as const, label: 'Unite', title: 'Unite all selected shapes' },
                { op: 'subtract' as const, label: 'Minus', title: 'Minus Front (subtract top shapes from bottom)' },
                { op: 'intersect' as const, label: 'Intersect', title: 'Keep overlapping intersection' },
                { op: 'exclude' as const, label: 'Exclude', title: 'XOR — punch out overlapping regions' },
                { op: 'minus-back' as const, label: 'Minus Back', title: 'Subtract bottom shapes from top shape' },
                { op: 'divide' as const, label: 'Divide', title: 'Split every overlapping region into pieces' },
                { op: 'trim' as const, label: 'Trim', title: 'Trim hidden portions beneath top shapes' },
              ] as const
            ).map((item) => (
              <button
                key={item.op}
                type="button"
                title={item.title}
                onClick={() => onBooleanOp(item.op)}
                className="h-7 px-1 rounded-md bg-zinc-100 dark:bg-[#22252C] hover:bg-blue-600 hover:text-white text-[10px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors truncate"
              >
                {item.label}
              </button>
            ))}
            {onOpenShapeBuilder && (
              <button
                type="button"
                title="Interactive Shape Builder (B)"
                onClick={onOpenShapeBuilder}
                className="h-7 px-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white text-[10px] font-semibold transition-colors truncate"
              >
                Builder
              </button>
            )}
          </div>
        </div>
      )}

      {selectedShapes.length === 1 &&
        primary.subPaths &&
        primary.subPaths.length > 0 &&
        onSplitCompound && (
          <button
            type="button"
            onClick={onSplitCompound}
            className="w-full h-7 px-2.5 rounded-lg bg-zinc-100 dark:bg-[#22252C] hover:bg-blue-600 hover:text-white text-[11px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors flex items-center justify-center gap-1.5"
          >
            <Combine className="w-3.5 h-3.5" />
            <span>Release Compound ({primary.subPaths.length + 1} paths)</span>
          </button>
        )}

      {/* Alignment & Arrange */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Align & Order
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onArrangeSelected('front')}
              title="Bring to Front"
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
            >
              <BringToFront className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onArrangeSelected('back')}
              title="Send to Back"
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
            >
              <SendToBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onFlipSelected('horizontal')}
              title="Flip Horizontal"
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onFlipSelected('vertical')}
              title="Flip Vertical"
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-1 bg-zinc-100 dark:bg-[#22252C] p-1 rounded-lg">
          <button
            type="button"
            onClick={() => onAlignSelected('left')}
            title="Align Left"
            className="h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
          >
            <AlignStartVertical className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAlignSelected('center-h')}
            title="Align Horizontal Center"
            className="h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
          >
            <AlignCenterVertical className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAlignSelected('right')}
            title="Align Right"
            className="h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
          >
            <AlignEndVertical className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAlignSelected('top')}
            title="Align Top"
            className="h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
          >
            <AlignStartHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAlignSelected('center-v')}
            title="Align Vertical Middle"
            className="h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
          >
            <AlignCenterHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAlignSelected('bottom')}
            title="Align Bottom"
            className="h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
          >
            <AlignEndHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Blend Mode & Opacity */}
      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/90 space-y-2.5">
        <span className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
          Blending & Opacity
        </span>

        <div className="grid grid-cols-5 gap-2 items-center">
          <div className="col-span-3">
            <select
              aria-label="Object blend mode"
              value={primary.blendMode}
              onChange={(e) => onUpdateSelectedShapes({ blendMode: e.target.value as BlendMode })}
              className="w-full h-8 px-2 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none focus:border-blue-500"
            >
              {BLEND_MODE_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.modes.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="col-span-2 flex items-center gap-1">
            <input
              type="number"
              min={0}
              max={100}
              value={Math.round(primary.opacity * 100)}
              onChange={(e) => {
                const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                onUpdateSelectedShapes({ opacity: v / 100 });
              }}
              aria-label="Object opacity percentage"
              className="w-full h-8 px-2 rounded-lg font-mono text-right bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none focus:border-blue-500"
            />
            <span className="text-[11px] font-mono text-zinc-400">%</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(primary.opacity * 100)}
            onChange={(e) => onUpdateSelectedShapes({ opacity: Number(e.target.value) / 100 })}
            className="flex-1 h-1.5 rounded-lg cursor-pointer"
          />
          <div className="flex items-center gap-0.5">
            {[25, 50, 75, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => onUpdateSelectedShapes({ opacity: pct / 100 })}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                  Math.round(primary.opacity * 100) === pct
                    ? 'bg-blue-600 text-white'
                    : 'bg-zinc-100 dark:bg-[#23262D] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {pct}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Geometry / Transform */}
      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/90 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            Transform
          </span>
          {canConvertToPath && (
            <button
              type="button"
              onClick={onConvertToPath}
              className="flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              <Spline className="w-3 h-3" />
              <span>Convert to Path</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center gap-1.5 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70">
            <span className="text-[11px] text-zinc-400 font-mono">X</span>
            <input
              type="number"
              value={Math.round(bounds.x)}
              onChange={(e) => onTransformSelected({ x: Number(e.target.value) || 0 })}
              className="w-full bg-transparent font-mono text-right text-zinc-800 dark:text-zinc-100 outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70">
            <span className="text-[11px] text-zinc-400 font-mono">Y</span>
            <input
              type="number"
              value={Math.round(bounds.y)}
              onChange={(e) => onTransformSelected({ y: Number(e.target.value) || 0 })}
              className="w-full bg-transparent font-mono text-right text-zinc-800 dark:text-zinc-100 outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70">
            <span className="text-[11px] text-zinc-400 font-mono">W</span>
            <input
              type="number"
              min={2}
              value={Math.round(bounds.width)}
              onChange={(e) =>
                onTransformSelected({ width: Math.max(2, Number(e.target.value) || 2) })
              }
              className="w-full bg-transparent font-mono text-right text-zinc-800 dark:text-zinc-100 outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70">
            <span className="text-[11px] text-zinc-400 font-mono">H</span>
            <input
              type="number"
              min={2}
              value={Math.round(bounds.height)}
              onChange={(e) =>
                onTransformSelected({ height: Math.max(2, Number(e.target.value) || 2) })
              }
              className="w-full bg-transparent font-mono text-right text-zinc-800 dark:text-zinc-100 outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70">
            <span className="text-[11px] text-zinc-400 font-mono">°</span>
            <input
              type="number"
              value={Math.round(primary.rotation)}
              onChange={(e) => onTransformSelected({ rotation: Number(e.target.value) || 0 })}
              className="w-full bg-transparent font-mono text-right text-zinc-800 dark:text-zinc-100 outline-none"
            />
          </label>

          {primary.kind === 'rect' && (
            <label className="flex items-center gap-1.5 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70">
              <span className="text-[11px] text-zinc-400 font-mono">R</span>
              <input
                type="number"
                min={0}
                value={Math.round(primary.cornerRadius ?? 0)}
                onChange={(e) =>
                  onUpdateSelectedShapes({ cornerRadius: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full bg-transparent font-mono text-right text-zinc-800 dark:text-zinc-100 outline-none"
              />
            </label>
          )}
        </div>

        {primary.kind === 'polygon' && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <span className="block text-[11px] text-zinc-400 mb-1">Sides</span>
              <input
                type="number"
                min={3}
                max={24}
                value={primary.sides ?? 5}
                onChange={(e) =>
                  onUpdateSelectedShapes({
                    sides: Math.max(3, Math.min(24, Number(e.target.value) || 5)),
                  })
                }
                className="w-full h-8 px-2 rounded-lg font-mono bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70 text-zinc-800 dark:text-zinc-100 outline-none"
              />
            </div>
            <div>
              <span className="block text-[11px] text-zinc-400 mb-1">
                Inner Ratio ({round2(primary.innerRadiusRatio ?? 1)})
              </span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={primary.innerRadiusRatio ?? 1}
                onChange={(e) =>
                  onUpdateSelectedShapes({ innerRadiusRatio: Number(e.target.value) })
                }
                className="w-full mt-2"
              />
            </div>
          </div>
        )}
      </div>

      {/* Typography (for Text shapes) */}
      {primary.kind === 'text' && (
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/90 space-y-2.5">
          <span className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            Typography
          </span>
          <input
            type="text"
            value={primary.text ?? ''}
            onChange={(e) => onUpdateSelectedShapes({ text: e.target.value })}
            placeholder="Text content"
            className="w-full h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={primary.fontFamily ?? 'Plus Jakarta Sans, sans-serif'}
              onChange={(e) => onUpdateSelectedShapes({ fontFamily: e.target.value })}
              className="h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none"
            >
              <option value="Plus Jakarta Sans, sans-serif">Plus Jakarta Sans</option>
              <option value="JetBrains Mono, monospace">JetBrains Mono</option>
              <option value="Georgia, serif">Georgia Serif</option>
              <option value="system-ui, sans-serif">System Sans</option>
            </select>
            <label className="flex items-center gap-1.5 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70">
              <span className="text-[11px] text-zinc-400">Size</span>
              <input
                type="number"
                min={8}
                max={300}
                value={Math.round(primary.fontSize ?? 48)}
                onChange={(e) =>
                  onUpdateSelectedShapes({ fontSize: Math.max(8, Number(e.target.value) || 16) })
                }
                className="w-full bg-transparent font-mono text-right text-zinc-800 dark:text-zinc-100 outline-none"
              />
            </label>
          </div>
        </div>
      )}

      {/* Fill Section (Solid, Linear, Radial, Mesh, CMYK) */}
      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/90 space-y-2.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">Fill</span>
          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-[#22252C] p-0.5 rounded-md">
            {(['none', 'solid', 'linear', 'radial', 'mesh'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => updateFill({ type: t })}
                className={`px-1.5 py-1 rounded text-[10px] font-medium capitalize transition-colors ${
                  fill.type === t
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {fill.type === 'solid' && (
          <ColorControl
            color={fill.color}
            onChange={(hex) => updateFill({ color: hex })}
            defaultMode={colorMode}
          />
        )}

        {(fill.type === 'linear' || fill.type === 'radial') && (
          <div className="space-y-2">
            {fill.type === 'linear' && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-zinc-400 w-12">Angle</span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={fill.gradientAngle}
                  onChange={(e) =>
                    updateFill({
                      gradientAngle: Number(e.target.value),
                      gradientStart: undefined,
                      gradientEnd: undefined,
                    })
                  }
                  className="flex-1"
                />
                <span className="text-[11px] font-mono w-9 text-right text-zinc-500">
                  {fill.gradientAngle}°
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-zinc-400">Gradient Stops</span>
                <button
                  type="button"
                  onClick={addGradientStop}
                  className="flex items-center gap-0.5 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Plus className="w-3 h-3" /> Add Stop
                </button>
              </div>
              {fill.gradientStops.map((stop, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={stop.color}
                    onChange={(e) => updateGradientStop(idx, { color: e.target.value })}
                    className="w-7 h-7 rounded border border-zinc-200 dark:border-zinc-700 cursor-pointer bg-transparent p-0.5 shrink-0"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={stop.offset}
                    onChange={(e) =>
                      updateGradientStop(idx, {
                        offset: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-12 h-7 px-1 rounded font-mono text-right bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none"
                  />
                  <span className="text-[10px] font-mono text-zinc-400">%</span>
                  <input
                    type="text"
                    value={stop.color}
                    onChange={(e) => updateGradientStop(idx, { color: e.target.value })}
                    className="flex-1 min-w-0 h-7 px-1.5 rounded font-mono text-[11px] bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none"
                  />
                  {fill.gradientStops.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeGradientStop(idx)}
                      className="w-6 h-6 flex items-center justify-center rounded text-zinc-400 hover:text-red-500"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {fill.type === 'mesh' && fill.mesh && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-400">Mesh Grid</span>
              <div className="flex items-center gap-1">
                {[2, 3, 4].map((dim) => (
                  <button
                    key={dim}
                    type="button"
                    onClick={() => {
                      updateFill({ mesh: resizeMeshGrid(fill.mesh!, dim, dim) });
                      onSelectMeshNodeIndex(0);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-mono ${
                      fill.mesh?.rows === dim && fill.mesh?.cols === dim
                        ? 'bg-blue-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {dim}×{dim}
                  </button>
                ))}
              </div>
            </div>

            {/* Mesh Node Selector Matrix */}
            <div
              className="grid gap-1.5 p-2 rounded-lg bg-zinc-100 dark:bg-[#22252C]"
              style={{
                gridTemplateColumns: `repeat(${fill.mesh.cols}, minmax(0, 1fr))`,
              }}
            >
              {fill.mesh.points.map((pt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectMeshNodeIndex(idx)}
                  title={`Mesh Node ${idx + 1} (${pt.color})`}
                  className={`h-6 rounded border transition-transform ${
                    activeMeshIdx === idx
                      ? 'border-blue-500 ring-2 ring-blue-500/60 scale-105'
                      : 'border-zinc-300/60 dark:border-zinc-700'
                  }`}
                  style={{ backgroundColor: pt.color }}
                />
              ))}
            </div>

            {fill.mesh.points[activeMeshIdx] && (
              <div className="space-y-1.5">
                <span className="block text-[11px] text-zinc-400">
                  Node {activeMeshIdx + 1} Color
                </span>
                <ColorControl
                  color={fill.mesh.points[activeMeshIdx].color}
                  defaultMode={colorMode}
                  compact
                  onChange={(hex) => {
                    const nextPts = fill.mesh!.points.map((p, i) =>
                      i === activeMeshIdx ? { ...p, color: hex } : p
                    );
                    updateFill({ mesh: { ...fill.mesh!, points: nextPts } });
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Stroke Section */}
      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/90 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            Stroke
          </span>
          <div className="flex items-center gap-1">
            {fill.type === 'solid' && (
              <button
                type="button"
                title="Swap Fill & Stroke Colors"
                onClick={() => {
                  const nextFillColor = stroke.color;
                  const nextStrokeColor = fill.color;
                  onUpdateSelectedShapes({
                    fill: { ...fill, color: nextFillColor },
                    stroke: { ...stroke, enabled: true, color: nextStrokeColor },
                  });
                }}
                className="w-6 h-6 flex items-center justify-center rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <ArrowLeftRight className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => updateStroke({ enabled: !stroke.enabled })}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                stroke.enabled
                  ? 'bg-blue-600 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {stroke.enabled ? 'Enabled' : 'None'}
            </button>
          </div>
        </div>

        {stroke.enabled && (
          <div className="space-y-2.5">
            <ColorControl
              color={stroke.color}
              defaultMode={colorMode}
              compact
              onChange={(hex) => updateStroke({ color: hex })}
            />

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-400">Weight</span>
              <input
                type="range"
                min={0.5}
                max={48}
                step={0.5}
                value={Math.min(48, stroke.width)}
                onChange={(e) => updateStroke({ width: Number(e.target.value) })}
                className="flex-1"
              />
              <label className="flex items-center gap-1 h-7 px-2 rounded-lg bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70 w-18">
                <input
                  type="number"
                  min={0.5}
                  max={200}
                  step={0.5}
                  value={stroke.width}
                  onChange={(e) =>
                    updateStroke({ width: Math.max(0.5, Number(e.target.value) || 1) })
                  }
                  className="w-full bg-transparent font-mono text-right text-zinc-800 dark:text-zinc-100 outline-none"
                />
                <span className="text-[10px] text-zinc-400">px</span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => setStrokeDetailsOpen((v) => !v)}
              className="flex items-center justify-between w-full text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 pt-0.5"
            >
              <span>Cap, Join & Dash</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${strokeDetailsOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {(strokeDetailsOpen || stroke.dashArray !== '') && (
              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={stroke.cap}
                  onChange={(e) => updateStroke({ cap: e.target.value as StrokeCap })}
                  title="Stroke Cap"
                  className="h-7 px-1.5 rounded bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-[11px] text-zinc-800 dark:text-zinc-100 outline-none"
                >
                  <option value="round">Cap: Round</option>
                  <option value="butt">Cap: Butt</option>
                  <option value="square">Cap: Square</option>
                </select>
                <select
                  value={stroke.join}
                  onChange={(e) => updateStroke({ join: e.target.value as StrokeJoin })}
                  title="Stroke Join"
                  className="h-7 px-1.5 rounded bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-[11px] text-zinc-800 dark:text-zinc-100 outline-none"
                >
                  <option value="round">Join: Round</option>
                  <option value="miter">Join: Miter</option>
                  <option value="bevel">Join: Bevel</option>
                </select>
                <select
                  value={stroke.dashArray}
                  onChange={(e) => updateStroke({ dashArray: e.target.value })}
                  title="Dash Pattern"
                  className="h-7 px-1.5 rounded bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-[11px] text-zinc-800 dark:text-zinc-100 outline-none"
                >
                  <option value="">Solid</option>
                  <option value="8 6">Dashed</option>
                  <option value="2 6">Dotted</option>
                  <option value="14 5 3 5">Dash-Dot</option>
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
