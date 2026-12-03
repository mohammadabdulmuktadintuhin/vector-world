import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  Layers as LayersIcon,
  Combine,
  Square,
  Circle,
  Star,
  Spline,
  Minus,
  Type,
} from 'lucide-react';
import { BLEND_MODE_GROUPS, BlendMode, Layer, ShapeKind, VectorShape } from '../types/vector';

interface LayersPanelProps {
  layers: Layer[];
  activeLayerId: string;
  selectedShapeIds: string[];
  onSelectLayer: (layerId: string) => void;
  onSelectShape: (shapeId: string, additive: boolean) => void;
  onAddLayer: () => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onMergeLayerDown: (layerId: string) => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onUpdateLayer: (layerId: string, patch: Partial<Layer>) => void;
  onUpdateShape: (layerId: string, shapeId: string, patch: Partial<VectorShape>) => void;
  onMoveShape: (layerId: string, shapeId: string, direction: 'up' | 'down') => void;
  onDeleteShape: (layerId: string, shapeId: string) => void;
}

function ShapeIcon({ kind }: { kind: ShapeKind }) {
  switch (kind) {
    case 'rect':
      return <Square className="w-3.5 h-3.5 shrink-0" />;
    case 'ellipse':
      return <Circle className="w-3.5 h-3.5 shrink-0" />;
    case 'polygon':
      return <Star className="w-3.5 h-3.5 shrink-0" />;
    case 'line':
      return <Minus className="w-3.5 h-3.5 shrink-0" />;
    case 'text':
      return <Type className="w-3.5 h-3.5 shrink-0" />;
    default:
      return <Spline className="w-3.5 h-3.5 shrink-0" />;
  }
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  layers,
  activeLayerId,
  selectedShapeIds,
  onSelectLayer,
  onSelectShape,
  onAddLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMergeLayerDown,
  onMoveLayer,
  onUpdateLayer,
  onUpdateShape,
  onMoveShape,
  onDeleteShape,
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Render layers top-to-bottom (topmost layer first in UI, matching Illustrator/Photoshop)
  const reversedLayers = [...layers].reverse();
  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[layers.length - 1];

  const startRename = (id: string, currentName: string) => {
    setRenamingId(id);
    setRenameDraft(currentName);
  };

  const commitLayerRename = (layerId: string) => {
    const t = renameDraft.trim();
    if (t) onUpdateLayer(layerId, { name: t });
    setRenamingId(null);
  };

  const commitShapeRename = (layerId: string, shapeId: string) => {
    const t = renameDraft.trim();
    if (t) onUpdateShape(layerId, shapeId, { name: t });
    setRenamingId(null);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#17191D] select-none">
      {/* Header + Actions */}
      <div className="px-3 py-2.5 border-b border-zinc-200 dark:border-zinc-800/90 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <LayersIcon className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 tracking-tight">
            Layers
          </span>
          <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
            {layers.length}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onAddLayer}
            title="New Layer"
            aria-label="New Layer"
            className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
          {activeLayer && (
            <>
              <button
                type="button"
                onClick={() => onDuplicateLayer(activeLayer.id)}
                title="Duplicate Active Layer"
                aria-label="Duplicate Active Layer"
                className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMergeLayerDown(activeLayer.id)}
                disabled={layers.findIndex((l) => l.id === activeLayer.id) === 0}
                title="Merge Layer Down"
                aria-label="Merge Layer Down"
                className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Combine className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteLayer(activeLayer.id)}
                disabled={layers.length <= 1}
                title="Delete Active Layer"
                aria-label="Delete Active Layer"
                className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-red-500/10 hover:text-red-500 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Active Layer Blending & Opacity Bar */}
      {activeLayer && (
        <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800/90 flex items-center gap-2 shrink-0 bg-zinc-50/70 dark:bg-[#1C1E23]/70">
          <select
            aria-label="Active layer blend mode"
            value={activeLayer.blendMode}
            onChange={(e) =>
              onUpdateLayer(activeLayer.id, { blendMode: e.target.value as BlendMode })
            }
            className="flex-1 min-w-0 h-7 px-2 rounded-md text-xs font-medium bg-white dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none focus:border-blue-500"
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

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Op</span>
            <input
              type="number"
              min={0}
              max={100}
              value={Math.round(activeLayer.opacity * 100)}
              onChange={(e) => {
                const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                onUpdateLayer(activeLayer.id, { opacity: v / 100 });
              }}
              aria-label="Active layer opacity"
              className="w-12 h-7 px-1.5 rounded-md text-xs font-mono text-right bg-white dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none focus:border-blue-500"
            />
            <span className="text-[11px] font-mono text-zinc-400">%</span>
          </div>
        </div>
      )}

      {/* Layer Tree */}
      <div className="flex-1 overflow-y-auto py-1">
        {reversedLayers.map((layer) => {
          const isActive = layer.id === activeLayerId;
          const reversedShapes = [...layer.shapes].reverse();
          const layerIdx = layers.findIndex((l) => l.id === layer.id);
          const isTop = layerIdx === layers.length - 1;
          const isBottom = layerIdx === 0;

          return (
            <div key={layer.id} className="border-b border-zinc-100 dark:border-zinc-800/50 last:border-b-0">
              {/* Layer Row */}
              <div
                onClick={() => onSelectLayer(layer.id)}
                className={`group flex items-center gap-1.5 px-2 min-h-[40px] md:min-h-[34px] cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-blue-500/10 dark:bg-blue-500/15 text-zinc-900 dark:text-white'
                    : 'hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span
                  className="w-1 h-4 rounded-xs shrink-0"
                  style={{ backgroundColor: layer.color }}
                />

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateLayer(layer.id, { expanded: !layer.expanded });
                  }}
                  aria-label={layer.expanded ? 'Collapse layer' : 'Expand layer'}
                  className="w-5 h-5 flex items-center justify-center rounded hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60 text-zinc-500"
                >
                  {layer.expanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>

                <div className="flex-1 min-w-0 flex items-center gap-1.5">
                  {renamingId === layer.id ? (
                    <input
                      autoFocus
                      value={renameDraft}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => commitLayerRename(layer.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitLayerRename(layer.id);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="w-full px-1.5 py-0.5 text-xs bg-white dark:bg-zinc-900 border border-blue-500 rounded outline-none"
                    />
                  ) : (
                    <span
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        startRename(layer.id, layer.name);
                      }}
                      className="text-xs font-medium truncate"
                    >
                      {layer.name}
                    </span>
                  )}
                  {layer.blendMode !== 'normal' && (
                    <span className="text-[10px] font-mono text-blue-600 dark:text-blue-400 shrink-0">
                      {layer.blendMode}
                    </span>
                  )}
                </div>

                {/* Quick Layer Controls */}
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveLayer(layer.id, 'up');
                    }}
                    disabled={isTop}
                    title="Move Layer Up"
                    className="w-6 h-6 hidden group-hover:flex items-center justify-center rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500 disabled:opacity-25"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveLayer(layer.id, 'down');
                    }}
                    disabled={isBottom}
                    title="Move Layer Down"
                    className="w-6 h-6 hidden group-hover:flex items-center justify-center rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500 disabled:opacity-25"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateLayer(layer.id, { locked: !layer.locked });
                    }}
                    title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                    aria-label={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                    className={`w-6 h-6 flex items-center justify-center rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 ${
                      layer.locked ? 'text-amber-500' : 'text-zinc-400 opacity-60 group-hover:opacity-100'
                    }`}
                  >
                    {layer.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateLayer(layer.id, { visible: !layer.visible });
                    }}
                    title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                    aria-label={layer.visible ? 'Hide Layer' : 'Show Layer'}
                    className={`w-6 h-6 flex items-center justify-center rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 ${
                      layer.visible ? 'text-zinc-500 dark:text-zinc-400' : 'text-zinc-400 opacity-40'
                    }`}
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Nested Vector Objects */}
              {layer.expanded && (
                <div className="bg-zinc-50/50 dark:bg-[#14161A]/60">
                  {reversedShapes.length === 0 ? (
                    <div className="pl-9 pr-3 py-2 text-[11px] text-zinc-400">
                      Empty layer
                    </div>
                  ) : (
                    reversedShapes.map((shape) => {
                      const selected = selectedShapeIds.includes(shape.id);
                      const shapeIdx = layer.shapes.findIndex((s) => s.id === shape.id);
                      const isShapeTop = shapeIdx === layer.shapes.length - 1;
                      const isShapeBottom = shapeIdx === 0;

                      return (
                        <div
                          key={shape.id}
                          onClick={(e) => onSelectShape(shape.id, e.shiftKey)}
                          className={`group flex items-center gap-2 pl-7 pr-2 min-h-[36px] md:min-h-[30px] cursor-pointer transition-colors ${
                            selected
                              ? 'bg-blue-600/15 text-blue-700 dark:text-blue-300'
                              : 'hover:bg-zinc-100 dark:hover:bg-zinc-800/40 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          <ShapeIcon kind={shape.kind} />

                          <div className="flex-1 min-w-0 flex items-center gap-1.5">
                            {renamingId === shape.id ? (
                              <input
                                autoFocus
                                value={renameDraft}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onBlur={() => commitShapeRename(layer.id, shape.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitShapeRename(layer.id, shape.id);
                                  if (e.key === 'Escape') setRenamingId(null);
                                }}
                                className="w-full px-1 py-0.5 text-[11px] bg-white dark:bg-zinc-900 border border-blue-500 rounded outline-none"
                              />
                            ) : (
                              <span
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  startRename(shape.id, shape.name);
                                }}
                                className="text-[11px] font-medium truncate"
                              >
                                {shape.name}
                              </span>
                            )}
                            {shape.blendMode !== 'normal' && (
                              <span className="text-[10px] font-mono opacity-70 shrink-0">
                                {shape.blendMode}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveShape(layer.id, shape.id, 'up');
                              }}
                              disabled={isShapeTop}
                              title="Bring Forward"
                              className="w-5 h-5 hidden group-hover:flex items-center justify-center rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-25"
                            >
                              <ArrowUp className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveShape(layer.id, shape.id, 'down');
                              }}
                              disabled={isShapeBottom}
                              title="Send Backward"
                              className="w-5 h-5 hidden group-hover:flex items-center justify-center rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-25"
                            >
                              <ArrowDown className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateShape(layer.id, shape.id, { locked: !shape.locked });
                              }}
                              title={shape.locked ? 'Unlock' : 'Lock'}
                              className={`w-5 h-5 flex items-center justify-center rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 ${
                                shape.locked ? 'text-amber-500' : 'opacity-0 group-hover:opacity-70'
                              }`}
                            >
                              {shape.locked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateShape(layer.id, shape.id, { visible: !shape.visible });
                              }}
                              title={shape.visible ? 'Hide' : 'Show'}
                              className={`w-5 h-5 flex items-center justify-center rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 ${
                                shape.visible ? 'opacity-60 group-hover:opacity-100' : 'opacity-30'
                              }`}
                            >
                              {shape.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteShape(layer.id, shape.id);
                              }}
                              title="Delete Object"
                              className="w-5 h-5 hidden group-hover:flex items-center justify-center rounded hover:bg-red-500/15 hover:text-red-500"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
