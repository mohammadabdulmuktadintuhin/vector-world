import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArtboardConfig,
  BlendMode,
  Layer,
  PathfinderOp,
  ToolType,
  Vec2,
  VectorDocument,
  VectorShape,
  WorkspaceConfig,
} from './types/vector';
import {
  DEFAULT_WORKSPACE,
  LAYER_COLORS,
  WORKSPACE_PRESETS,
  createBlankDocument,
  createStarterDocument,
} from './data/starterDocument';
import {
  convertShapeToPath,
  flipShape,
  getSelectionBounds,
  getShapeBounds,
  parseSvgToLayer,
  pathfinderOpShapes,
  resizeShapeToBounds,
  splitCompoundShape,
  translateShape,
  uid,
} from './utils/pathMath';
import { TopBar } from './components/TopBar';
import { MinimalToolbar, TOOLS } from './components/MinimalToolbar';
import { CanvasViewport } from './components/CanvasViewport';
import { LayersPanel } from './components/LayersPanel';
import { PropertiesPanel } from './components/PropertiesPanel';
import { WorkspaceModal } from './components/WorkspaceModal';
import { CommandPalette, PaletteCommand } from './components/CommandPalette';
import { ExportModal } from './components/ExportModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { MobileSheetTab, MobileStudioBar } from './components/MobileStudioBar';

const STORAGE_DOC_KEY = 'vector_world_doc_v1';
const STORAGE_WS_KEY = 'vector_world_workspace_v1';

function loadInitialDocument(): VectorDocument {
  try {
    const raw =
      localStorage.getItem(STORAGE_DOC_KEY) ?? localStorage.getItem('kroma_studio_doc_v2');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VectorDocument>;
      if (parsed && Array.isArray(parsed.layers) && parsed.layers.length > 0 && parsed.artboard) {
        return {
          id: parsed.id ?? uid('doc'),
          name: parsed.name ?? 'Untitled Artwork',
          colorMode: parsed.colorMode ?? 'rgb',
          artboard: parsed.artboard,
          guides: parsed.guides ?? [],
          layers: parsed.layers,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createStarterDocument();
}

function loadInitialWorkspace(): WorkspaceConfig {
  try {
    const raw =
      localStorage.getItem(STORAGE_WS_KEY) ?? localStorage.getItem('kroma_studio_workspace_v2');
    if (raw) {
      return { ...DEFAULT_WORKSPACE, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  return DEFAULT_WORKSPACE;
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceConfig>(loadInitialWorkspace);
  const [history, setHistory] = useState<VectorDocument[]>(() => [loadInitialDocument()]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [liveDoc, setLiveDoc] = useState<VectorDocument>(() => history[0]);

  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [activeLayerId, setActiveLayerId] = useState<string>(
    () => history[0].layers[history[0].layers.length - 1]?.id ?? ''
  );
  const [selectedShapeIds, setSelectedShapeIds] = useState<string[]>([]);
  const [selectedMeshNodeIndex, setSelectedMeshNodeIndex] = useState<number | null>(0);

  const [activeFillColor, setActiveFillColor] = useState('#3b82f6');
  const [activeStrokeColor, setActiveStrokeColor] = useState('#0f172a');
  const [activeStrokeEnabled, setActiveStrokeEnabled] = useState(false);

  const [zoom, setZoom] = useState(0.68);
  const [pan, setPan] = useState<Vec2>({ x: 60, y: 40 });

  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<MobileSheetTab>('none');
  const [inspectorTab, setInspectorTab] = useState<'both' | 'layers' | 'properties'>('properties');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const root = window.document.documentElement;
    if (workspace.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_WS_KEY, JSON.stringify(workspace));
    } catch {
      // ignore
    }
  }, [workspace]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DOC_KEY, JSON.stringify(liveDoc));
    } catch {
      // ignore
    }
  }, [liveDoc]);

  const zoomToFit = useCallback(
    (docTarget?: VectorDocument) => {
      const target = docTarget ?? liveDoc;
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pad = rect.width < 640 ? 28 : 64;
      const availW = Math.max(120, rect.width - pad * 2);
      const availH = Math.max(120, rect.height - pad * 2);
      const fitZoom = Math.max(
        0.15,
        Math.min(1.5, Math.min(availW / target.artboard.width, availH / target.artboard.height))
      );
      const cx = (rect.width - target.artboard.width * fitZoom) / 2;
      const cy = (rect.height - target.artboard.height * fitZoom) / 2;
      setZoom(fitZoom);
      setPan({ x: cx, y: cy });
    },
    [liveDoc]
  );

  useEffect(() => {
    const timer = setTimeout(() => zoomToFit(), 30);
    return () => clearTimeout(timer);
  }, []);

  const commitDocument = useCallback(
    (nextDoc: VectorDocument) => {
      setLiveDoc(nextDoc);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const updated = [...sliced, nextDoc].slice(-60);
        setHistoryIndex(updated.length - 1);
        return updated;
      });
    },
    [historyIndex]
  );

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setLiveDoc(history[nextIdx]);
  }, [canUndo, history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setLiveDoc(history[nextIdx]);
  }, [canRedo, history, historyIndex]);

  const updateWorkspace = useCallback((patch: Partial<WorkspaceConfig>) => {
    setWorkspace((prev) => ({ ...prev, ...patch }));
  }, []);

  const selectedShapes = useMemo(() => {
    const list: VectorShape[] = [];
    for (const l of liveDoc.layers) {
      for (const s of l.shapes) {
        if (selectedShapeIds.includes(s.id)) list.push(s);
      }
    }
    return list;
  }, [liveDoc.layers, selectedShapeIds]);

  const updateSelectedShapes = useCallback(
    (patch: Partial<VectorShape>) => {
      if (selectedShapeIds.length === 0) return;
      const nextLayers = liveDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) =>
          selectedShapeIds.includes(s.id) ? { ...s, ...patch } : s
        ),
      }));
      commitDocument({ ...liveDoc, layers: nextLayers });
    },
    [liveDoc, selectedShapeIds, commitDocument]
  );

  const handleTransformSelected = useCallback(
    (action: { x?: number; y?: number; width?: number; height?: number; rotation?: number }) => {
      if (selectedShapeIds.length === 0) return;
      const nextLayers = liveDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) => {
          if (!selectedShapeIds.includes(s.id)) return s;
          if (action.rotation !== undefined) {
            return { ...s, rotation: action.rotation };
          }
          const b = getShapeBounds(s);
          const newBox = {
            x: action.x ?? b.x,
            y: action.y ?? b.y,
            width: action.width ?? b.width,
            height: action.height ?? b.height,
          };
          return resizeShapeToBounds(s, b, newBox);
        }),
      }));
      commitDocument({ ...liveDoc, layers: nextLayers });
    },
    [liveDoc, selectedShapeIds, commitDocument]
  );

  const handleAlignSelected = useCallback(
    (alignment: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom') => {
      if (selectedShapes.length === 0) return;
      const refBox =
        selectedShapes.length === 1
          ? { x: 0, y: 0, width: liveDoc.artboard.width, height: liveDoc.artboard.height }
          : getSelectionBounds(selectedShapes)!;

      const nextLayers = liveDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) => {
          if (!selectedShapeIds.includes(s.id)) return s;
          const b = getShapeBounds(s);
          let dx = 0;
          let dy = 0;
          if (alignment === 'left') dx = refBox.x - b.x;
          if (alignment === 'center-h')
            dx = refBox.x + refBox.width / 2 - (b.x + b.width / 2);
          if (alignment === 'right') dx = refBox.x + refBox.width - (b.x + b.width);
          if (alignment === 'top') dy = refBox.y - b.y;
          if (alignment === 'center-v')
            dy = refBox.y + refBox.height / 2 - (b.y + b.height / 2);
          if (alignment === 'bottom') dy = refBox.y + refBox.height - (b.y + b.height);
          return translateShape(s, dx, dy);
        }),
      }));
      commitDocument({ ...liveDoc, layers: nextLayers });
    },
    [liveDoc, selectedShapes, selectedShapeIds, commitDocument]
  );

  const handleFlipSelected = useCallback(
    (axis: 'horizontal' | 'vertical') => {
      const box = getSelectionBounds(selectedShapes);
      if (!box) return;
      const nextLayers = liveDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) =>
          selectedShapeIds.includes(s.id) ? flipShape(s, axis, box) : s
        ),
      }));
      commitDocument({ ...liveDoc, layers: nextLayers });
    },
    [liveDoc, selectedShapes, selectedShapeIds, commitDocument]
  );

  const handleArrangeSelected = useCallback(
    (action: 'front' | 'back') => {
      if (selectedShapeIds.length === 0) return;
      const nextLayers = liveDoc.layers.map((layer) => {
        const picked = layer.shapes.filter((s) => selectedShapeIds.includes(s.id));
        const rest = layer.shapes.filter((s) => !selectedShapeIds.includes(s.id));
        return {
          ...layer,
          shapes: action === 'front' ? [...rest, ...picked] : [...picked, ...rest],
        };
      });
      commitDocument({ ...liveDoc, layers: nextLayers });
    },
    [liveDoc, selectedShapeIds, commitDocument]
  );

  const handleBooleanOp = useCallback(
    (op: PathfinderOp) => {
      if (selectedShapes.length < 2) return;
      const results = pathfinderOpShapes(selectedShapes, op);
      if (results.length === 0) return;
      const removeIds = new Set(selectedShapes.map((s) => s.id));
      let inserted = false;
      const nextLayers = liveDoc.layers.map((layer) => {
        const hadTarget = layer.shapes.some((s) => removeIds.has(s.id));
        const filtered = layer.shapes.filter((s) => !removeIds.has(s.id));
        if (hadTarget && !inserted) {
          inserted = true;
          return { ...layer, shapes: [...filtered, ...results] };
        }
        return { ...layer, shapes: filtered };
      });
      commitDocument({ ...liveDoc, layers: nextLayers });
      setSelectedShapeIds(results.map((r) => r.id));
    },
    [liveDoc, selectedShapes, commitDocument]
  );

  const handleSplitCompound = useCallback(() => {
    if (selectedShapes.length !== 1) return;
    const target = selectedShapes[0];
    if (!target.subPaths || target.subPaths.length === 0) return;
    const pieces = splitCompoundShape(target);
    const nextLayers = liveDoc.layers.map((layer) => {
      const idx = layer.shapes.findIndex((s) => s.id === target.id);
      if (idx === -1) return layer;
      const nextShapes = [...layer.shapes];
      nextShapes.splice(idx, 1, ...pieces);
      return { ...layer, shapes: nextShapes };
    });
    commitDocument({ ...liveDoc, layers: nextLayers });
    setSelectedShapeIds(pieces.map((p) => p.id));
  }, [liveDoc, selectedShapes, commitDocument]);

  const handleConvertToPath = useCallback(() => {
    if (selectedShapeIds.length !== 1) return;
    const targetId = selectedShapeIds[0];
    const nextLayers = liveDoc.layers.map((layer) => ({
      ...layer,
      shapes: layer.shapes.map((s) => (s.id === targetId ? convertShapeToPath(s) : s)),
    }));
    commitDocument({ ...liveDoc, layers: nextLayers });
    setActiveTool('node');
  }, [liveDoc, selectedShapeIds, commitDocument]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedShapeIds.length === 0) return;
    const newIds: string[] = [];
    const nextLayers = liveDoc.layers.map((layer) => {
      const extras: VectorShape[] = [];
      for (const s of layer.shapes) {
        if (selectedShapeIds.includes(s.id)) {
          const clone = translateShape({ ...s, id: uid('shape'), name: `${s.name} Copy` }, 24, 24);
          newIds.push(clone.id);
          extras.push(clone);
        }
      }
      return extras.length > 0 ? { ...layer, shapes: [...layer.shapes, ...extras] } : layer;
    });
    commitDocument({ ...liveDoc, layers: nextLayers });
    setSelectedShapeIds(newIds);
  }, [liveDoc, selectedShapeIds, commitDocument]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedShapeIds.length === 0) return;
    const nextLayers = liveDoc.layers.map((layer) => ({
      ...layer,
      shapes: layer.shapes.filter((s) => !selectedShapeIds.includes(s.id)),
    }));
    commitDocument({ ...liveDoc, layers: nextLayers });
    setSelectedShapeIds([]);
  }, [liveDoc, selectedShapeIds, commitDocument]);

  // Layer actions
  const handleAddLayer = () => {
    const newLayer: Layer = {
      id: uid('layer'),
      name: `Layer ${liveDoc.layers.length + 1}`,
      color: LAYER_COLORS[liveDoc.layers.length % LAYER_COLORS.length],
      visible: true,
      locked: false,
      expanded: true,
      opacity: 1,
      blendMode: 'normal',
      shapes: [],
    };
    commitDocument({ ...liveDoc, layers: [...liveDoc.layers, newLayer] });
    setActiveLayerId(newLayer.id);
  };

  const handleDuplicateLayer = (layerId: string) => {
    const idx = liveDoc.layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return;
    const src = liveDoc.layers[idx];
    const cloned: Layer = {
      ...src,
      id: uid('layer'),
      name: `${src.name} Copy`,
      shapes: src.shapes.map((s) => ({ ...s, id: uid('shape') })),
    };
    const next = [...liveDoc.layers];
    next.splice(idx + 1, 0, cloned);
    commitDocument({ ...liveDoc, layers: next });
    setActiveLayerId(cloned.id);
  };

  const handleDeleteLayer = (layerId: string) => {
    if (liveDoc.layers.length <= 1) return;
    const next = liveDoc.layers.filter((l) => l.id !== layerId);
    commitDocument({ ...liveDoc, layers: next });
    if (activeLayerId === layerId) {
      setActiveLayerId(next[next.length - 1].id);
    }
    setSelectedShapeIds([]);
  };

  const handleMergeLayerDown = (layerId: string) => {
    const idx = liveDoc.layers.findIndex((l) => l.id === layerId);
    if (idx <= 0) return;
    const top = liveDoc.layers[idx];
    const bottom = liveDoc.layers[idx - 1];
    const merged: Layer = {
      ...bottom,
      expanded: true,
      shapes: [...bottom.shapes, ...top.shapes],
    };
    const next = liveDoc.layers
      .filter((l) => l.id !== layerId)
      .map((l) => (l.id === bottom.id ? merged : l));
    commitDocument({ ...liveDoc, layers: next });
    setActiveLayerId(merged.id);
  };

  const handleMoveLayer = (layerId: string, direction: 'up' | 'down') => {
    const idx = liveDoc.layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= liveDoc.layers.length) return;
    const next = [...liveDoc.layers];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    commitDocument({ ...liveDoc, layers: next });
  };

  const handleUpdateLayer = (layerId: string, patch: Partial<Layer>) => {
    commitDocument({
      ...liveDoc,
      layers: liveDoc.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
    });
  };

  const handleUpdateShapeInLayer = (
    layerId: string,
    shapeId: string,
    patch: Partial<VectorShape>
  ) => {
    commitDocument({
      ...liveDoc,
      layers: liveDoc.layers.map((l) =>
        l.id === layerId
          ? { ...l, shapes: l.shapes.map((s) => (s.id === shapeId ? { ...s, ...patch } : s)) }
          : l
      ),
    });
  };

  const handleMoveShapeInLayer = (
    layerId: string,
    shapeId: string,
    direction: 'up' | 'down'
  ) => {
    commitDocument({
      ...liveDoc,
      layers: liveDoc.layers.map((l) => {
        if (l.id !== layerId) return l;
        const idx = l.shapes.findIndex((s) => s.id === shapeId);
        const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
        if (idx === -1 || targetIdx < 0 || targetIdx >= l.shapes.length) return l;
        const nextShapes = [...l.shapes];
        const [moved] = nextShapes.splice(idx, 1);
        nextShapes.splice(targetIdx, 0, moved);
        return { ...l, shapes: nextShapes };
      }),
    });
  };

  const handleDeleteShapeInLayer = (layerId: string, shapeId: string) => {
    commitDocument({
      ...liveDoc,
      layers: liveDoc.layers.map((l) =>
        l.id === layerId ? { ...l, shapes: l.shapes.filter((s) => s.id !== shapeId) } : l
      ),
    });
    setSelectedShapeIds((prev) => prev.filter((id) => id !== shapeId));
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      if (file.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(content) as VectorDocument;
          if (parsed && parsed.layers && parsed.artboard) {
            commitDocument({
              ...parsed,
              colorMode: parsed.colorMode ?? 'rgb',
              guides: parsed.guides ?? [],
            });
            setActiveLayerId(parsed.layers[parsed.layers.length - 1]?.id ?? '');
            setSelectedShapeIds([]);
            zoomToFit(parsed);
          }
        } catch {
          // ignore
        }
      } else if (file.name.endsWith('.svg') || content.includes('<svg')) {
        const importedLayer = parseSvgToLayer(content);
        if (importedLayer) {
          commitDocument({
            ...liveDoc,
            layers: [...liveDoc.layers, importedLayer],
          });
          setActiveLayerId(importedLayer.id);
          setSelectedShapeIds(importedLayer.shapes.map((s) => s.id));
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = window.document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const meta = e.metaKey || e.ctrlKey;

      if (meta && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }
      if (meta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (meta && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (meta && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (meta && e.key === '0') {
        e.preventDefault();
        zoomToFit();
        return;
      }
      if (meta && e.key === '1') {
        e.preventDefault();
        setZoom(1);
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && activeTool !== 'node') {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }

      if (
        selectedShapeIds.length > 0 &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const nextLayers = liveDoc.layers.map((l) => ({
          ...l,
          shapes: l.shapes.map((s) =>
            selectedShapeIds.includes(s.id) ? translateShape(s, dx, dy) : s
          ),
        }));
        commitDocument({ ...liveDoc, layers: nextLayers });
        return;
      }

      if (e.key === 'Escape') {
        if (commandPaletteOpen) setCommandPaletteOpen(false);
        else if (shortcutsModalOpen) setShortcutsModalOpen(false);
        else if (workspaceModalOpen) setWorkspaceModalOpen(false);
        else if (exportModalOpen) setExportModalOpen(false);
        else setSelectedShapeIds([]);
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsModalOpen((v) => !v);
        return;
      }

      if (meta || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "'") {
        updateWorkspace({ showGrid: !workspace.showGrid });
        return;
      }

      const matchedTool = TOOLS.find((t) => t.shortcut.toLowerCase() === key);
      if (matchedTool) {
        setActiveTool(matchedTool.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTool,
    commitDocument,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleRedo,
    handleUndo,
    liveDoc,
    selectedShapeIds,
    updateWorkspace,
    workspace.showGrid,
    zoomToFit,
  ]);

  const paletteCommands: PaletteCommand[] = useMemo(() => {
    const toolCmds: PaletteCommand[] = TOOLS.map((t) => ({
      id: `tool_${t.id}`,
      label: `Tool: ${t.label}`,
      category: 'Tools',
      shortcut: t.shortcut,
      action: () => setActiveTool(t.id),
    }));

    const blendCmds: PaletteCommand[] = (
      ['normal', 'multiply', 'screen', 'overlay', 'color-dodge', 'difference'] as BlendMode[]
    ).map((m) => ({
      id: `blend_${m}`,
      label: `Set Blend Mode → ${m}`,
      category: 'Blending',
      action: () => updateSelectedShapes({ blendMode: m }),
    }));

    const wsCmds: PaletteCommand[] = (
      Object.keys(WORKSPACE_PRESETS) as Array<keyof typeof WORKSPACE_PRESETS>
    ).map((k) => ({
      id: `ws_${k}`,
      label: `Workspace: ${WORKSPACE_PRESETS[k].label}`,
      category: 'Workspace',
      action: () => updateWorkspace(WORKSPACE_PRESETS[k].patch),
    }));

    return [
      ...toolCmds,
      ...blendCmds,
      ...wsCmds,
      {
        id: 'act_cmyk',
        label: `Switch Color Space → ${liveDoc.colorMode === 'rgb' ? 'CMYK' : 'RGB'}`,
        category: 'Color',
        action: () =>
          commitDocument({
            ...liveDoc,
            colorMode: liveDoc.colorMode === 'rgb' ? 'cmyk' : 'rgb',
          }),
      },
      {
        id: 'act_proof',
        label: 'Toggle CMYK Soft Proofing',
        category: 'View',
        action: () => updateWorkspace({ cmykProofing: !workspace.cmykProofing }),
      },
      {
        id: 'act_union',
        label: 'Pathfinder: Unite Selected Shapes',
        category: 'Pathfinder',
        action: () => handleBooleanOp('union'),
      },
      {
        id: 'act_sub',
        label: 'Pathfinder: Minus Front',
        category: 'Pathfinder',
        action: () => handleBooleanOp('subtract'),
      },
      {
        id: 'act_minus_back',
        label: 'Pathfinder: Minus Back',
        category: 'Pathfinder',
        action: () => handleBooleanOp('minus-back'),
      },
      {
        id: 'act_intersect',
        label: 'Pathfinder: Intersect',
        category: 'Pathfinder',
        action: () => handleBooleanOp('intersect'),
      },
      {
        id: 'act_exclude',
        label: 'Pathfinder: Exclude',
        category: 'Pathfinder',
        action: () => handleBooleanOp('exclude'),
      },
      {
        id: 'act_divide',
        label: 'Pathfinder: Divide All Overlaps',
        category: 'Pathfinder',
        action: () => handleBooleanOp('divide'),
      },
      {
        id: 'act_trim',
        label: 'Pathfinder: Trim Overlapping Regions',
        category: 'Pathfinder',
        action: () => handleBooleanOp('trim'),
      },
      {
        id: 'act_layer',
        label: 'New Layer',
        category: 'Layers',
        action: handleAddLayer,
      },
      {
        id: 'act_fit',
        label: 'Fit Artboard to Screen',
        category: 'View',
        shortcut: '⌘0',
        action: () => zoomToFit(),
      },
      {
        id: 'act_export',
        label: 'Export SVG / PNG',
        category: 'File',
        action: () => setExportModalOpen(true),
      },
      {
        id: 'act_shortcuts',
        label: 'Show Keyboard Shortcuts',
        category: 'View',
        shortcut: '?',
        action: () => setShortcutsModalOpen(true),
      },
      {
        id: 'act_theme',
        label: `Switch to ${workspace.theme === 'dark' ? 'Light' : 'Dark'} Studio`,
        category: 'View',
        action: () =>
          updateWorkspace({ theme: workspace.theme === 'dark' ? 'light' : 'dark' }),
      },
    ];
  }, [
    commitDocument,
    handleBooleanOp,
    liveDoc,
    updateSelectedShapes,
    updateWorkspace,
    workspace.cmykProofing,
    workspace.theme,
    zoomToFit,
  ]);

  const layersPanelNode = (
    <LayersPanel
      layers={liveDoc.layers}
      activeLayerId={activeLayerId}
      selectedShapeIds={selectedShapeIds}
      onSelectLayer={setActiveLayerId}
      onSelectShape={(shapeId, additive) => {
        if (additive) {
          setSelectedShapeIds((prev) =>
            prev.includes(shapeId) ? prev.filter((id) => id !== shapeId) : [...prev, shapeId]
          );
        } else {
          setSelectedShapeIds([shapeId]);
        }
      }}
      onAddLayer={handleAddLayer}
      onDuplicateLayer={handleDuplicateLayer}
      onDeleteLayer={handleDeleteLayer}
      onMergeLayerDown={handleMergeLayerDown}
      onMoveLayer={handleMoveLayer}
      onUpdateLayer={handleUpdateLayer}
      onUpdateShape={handleUpdateShapeInLayer}
      onMoveShape={handleMoveShapeInLayer}
      onDeleteShape={handleDeleteShapeInLayer}
    />
  );

  const propertiesPanelNode = (
    <PropertiesPanel
      selectedShapes={selectedShapes}
      artboard={liveDoc.artboard}
      colorMode={liveDoc.colorMode}
      selectedMeshNodeIndex={selectedMeshNodeIndex}
      onSelectMeshNodeIndex={setSelectedMeshNodeIndex}
      onUpdateColorMode={(mode) => commitDocument({ ...liveDoc, colorMode: mode })}
      onUpdateArtboard={(patch: Partial<ArtboardConfig>) =>
        commitDocument({ ...liveDoc, artboard: { ...liveDoc.artboard, ...patch } })
      }
      onUpdateSelectedShapes={updateSelectedShapes}
      onTransformSelected={handleTransformSelected}
      onAlignSelected={handleAlignSelected}
      onFlipSelected={handleFlipSelected}
      onArrangeSelected={handleArrangeSelected}
      onBooleanOp={handleBooleanOp}
      onSplitCompound={handleSplitCompound}
      onOpenShapeBuilder={() => setActiveTool('shape-builder')}
      onConvertToPath={handleConvertToPath}
      onDuplicateSelected={handleDuplicateSelected}
      onDeleteSelected={handleDeleteSelected}
    />
  );

  const handleFocusInspector = useCallback(
    (tab: 'properties' | 'layers') => {
      if (!workspace.showPropertiesPanel && !workspace.showLayersPanel) {
        updateWorkspace({ preset: 'custom', showPropertiesPanel: true, showLayersPanel: true });
        setInspectorTab(tab);
        return;
      }
      if (workspace.showPropertiesPanel && workspace.showLayersPanel) {
        if (inspectorTab === tab) {
          updateWorkspace({ preset: 'custom', showPropertiesPanel: false, showLayersPanel: false });
        } else {
          setInspectorTab(tab);
        }
        return;
      }
      const currentOpen = workspace.showPropertiesPanel ? 'properties' : 'layers';
      if (currentOpen === tab) {
        updateWorkspace({ preset: 'custom', showPropertiesPanel: false, showLayersPanel: false });
      } else {
        updateWorkspace({
          preset: 'custom',
          showPropertiesPanel: tab === 'properties',
          showLayersPanel: tab === 'layers',
        });
        setInspectorTab(tab);
      }
    },
    [inspectorTab, updateWorkspace, workspace.showLayersPanel, workspace.showPropertiesPanel]
  );

  const showInspectorSidebar =
    workspace.showLayersPanel || workspace.showPropertiesPanel;

  const inspectorSidebar = showInspectorSidebar ? (
    <aside
      className={`hidden md:flex flex-col w-72 xl:w-[308px] h-full bg-white dark:bg-[#17191D] shrink-0 z-20 ${
        workspace.inspectorSide === 'left'
          ? 'border-r border-zinc-200 dark:border-zinc-800/90'
          : 'border-l border-zinc-200 dark:border-zinc-800/90'
      }`}
    >
      {workspace.showLayersPanel && workspace.showPropertiesPanel && (
        <div className="px-2 py-1.5 border-b border-zinc-200 dark:border-zinc-800/90 flex items-center gap-1 bg-zinc-50 dark:bg-[#14161A] shrink-0">
          <div className="flex-1 grid grid-cols-2 gap-1">
            {(
              [
                { id: 'properties', label: 'Style' },
                { id: 'layers', label: 'Layers' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectorTab(tab.id)}
                className={`py-1 rounded text-[11px] font-medium transition-colors ${
                  inspectorTab === tab.id
                    ? 'bg-white dark:bg-[#23262D] text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setInspectorTab((t) => (t === 'both' ? 'properties' : 'both'))}
            title="Toggle Split View"
            className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
              inspectorTab === 'both'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            Split
          </button>
        </div>
      )}

      {workspace.showPropertiesPanel &&
        (!workspace.showLayersPanel || inspectorTab === 'properties') && (
          <div className="flex-1 min-h-0 overflow-hidden">{propertiesPanelNode}</div>
        )}

      {workspace.showLayersPanel &&
        (!workspace.showPropertiesPanel || inspectorTab === 'layers') && (
          <div className="flex-1 min-h-0 overflow-hidden">{layersPanelNode}</div>
        )}

      {workspace.showLayersPanel &&
        workspace.showPropertiesPanel &&
        inspectorTab === 'both' && (
          <>
            <div className="h-[55%] min-h-0 overflow-hidden border-b border-zinc-200 dark:border-zinc-800/90">
              {propertiesPanelNode}
            </div>
            <div className="h-[45%] min-h-0 overflow-hidden">{layersPanelNode}</div>
          </>
        )}
    </aside>
  ) : null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#ECEEF2] dark:bg-[#111215] text-zinc-900 dark:text-zinc-100">
      <input
        ref={fileInputRef}
        type="file"
        accept=".svg,.json"
        onChange={handleFileImport}
        className="hidden"
      />

      <TopBar
        documentName={liveDoc.name}
        colorMode={liveDoc.colorMode}
        onToggleColorMode={() => {
          const nextMode = liveDoc.colorMode === 'rgb' ? 'cmyk' : 'rgb';
          commitDocument({ ...liveDoc, colorMode: nextMode });
          updateWorkspace({ cmykProofing: nextMode === 'cmyk' });
        }}
        onRenameDocument={(name) => commitDocument({ ...liveDoc, name })}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        zoom={zoom}
        onZoomIn={() => setZoom((z) => Math.min(8, z * 1.2))}
        onZoomOut={() => setZoom((z) => Math.max(0.1, z / 1.2))}
        onZoomFit={() => zoomToFit()}
        workspace={workspace}
        inspectorTab={inspectorTab}
        onFocusInspector={handleFocusInspector}
        onUpdateWorkspace={updateWorkspace}
        onOpenWorkspaceModal={() => setWorkspaceModalOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenShortcutsModal={() => setShortcutsModalOpen(true)}
        onOpenExportModal={() => setExportModalOpen(true)}
        onNewBlankDocument={() => {
          const blank = createBlankDocument();
          commitDocument(blank);
          setActiveLayerId(blank.layers[0].id);
          setSelectedShapeIds([]);
          zoomToFit(blank);
        }}
        onLoadStarterDocument={() => {
          const sample = createStarterDocument();
          commitDocument(sample);
          setActiveLayerId(sample.layers[sample.layers.length - 1].id);
          setSelectedShapeIds([]);
          zoomToFit(sample);
        }}
        onTriggerSvgImport={() => fileInputRef.current?.click()}
      />

      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {workspace.toolbarMode === 'left-rail' && (
          <MinimalToolbar
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            mode="left-rail"
            fillColor={activeFillColor}
            strokeColor={activeStrokeColor}
            strokeEnabled={activeStrokeEnabled}
            onChangeFillColor={setActiveFillColor}
            onChangeStrokeColor={setActiveStrokeColor}
            onToggleStroke={() => setActiveStrokeEnabled((v) => !v)}
          />
        )}

        {workspace.inspectorSide === 'left' && inspectorSidebar}

        <div className="flex-1 min-w-0 h-full relative flex">
          <CanvasViewport
            document={liveDoc}
            activeLayerId={activeLayerId}
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            selectedShapeIds={selectedShapeIds}
            onSelectShapes={setSelectedShapeIds}
            selectedMeshNodeIndex={selectedMeshNodeIndex}
            onSelectMeshNodeIndex={setSelectedMeshNodeIndex}
            activeFillColor={activeFillColor}
            activeStrokeColor={activeStrokeColor}
            activeStrokeEnabled={activeStrokeEnabled}
            workspace={workspace}
            pan={pan}
            zoom={zoom}
            onPanZoomChange={(nextPan, nextZoom) => {
              setPan(nextPan);
              setZoom(nextZoom);
            }}
            onCommitDocument={commitDocument}
            onLiveUpdateDocument={setLiveDoc}
            onQuickDuplicate={handleDuplicateSelected}
            onQuickDelete={handleDeleteSelected}
            onQuickBooleanOp={handleBooleanOp}
            onToggleSnap={() => updateWorkspace({ snapToGrid: !workspace.snapToGrid })}
            onZoomFit={() => zoomToFit()}
            onSampleColor={(hex) => {
              setActiveFillColor(hex);
              if (selectedShapeIds.length > 0) {
                updateSelectedShapes({
                  fill: {
                    type: 'solid',
                    color: hex,
                    gradientAngle: 135,
                    gradientStops: [
                      { offset: 0, color: hex, opacity: 1 },
                      { offset: 100, color: '#111827', opacity: 1 },
                    ],
                  },
                });
              }
            }}
            viewportRef={viewportRef}
          />

          {workspace.toolbarMode === 'floating-dock' && (
            <div className="hidden md:flex absolute bottom-4 left-1/2 -translate-x-1/2 z-30">
              <MinimalToolbar
                activeTool={activeTool}
                onSelectTool={setActiveTool}
                mode="floating-dock"
                fillColor={activeFillColor}
                strokeColor={activeStrokeColor}
                strokeEnabled={activeStrokeEnabled}
                onChangeFillColor={setActiveFillColor}
                onChangeStrokeColor={setActiveStrokeColor}
                onToggleStroke={() => setActiveStrokeEnabled((v) => !v)}
              />
            </div>
          )}
        </div>

        {workspace.inspectorSide === 'right' && inspectorSidebar}
      </div>

      <MobileStudioBar
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        activeSheet={mobileSheet}
        onToggleSheet={setMobileSheet}
        onZoomFit={() => zoomToFit()}
        layersContent={layersPanelNode}
        propertiesContent={propertiesPanelNode}
      />

      <WorkspaceModal
        open={workspaceModalOpen}
        onClose={() => setWorkspaceModalOpen(false)}
        workspace={workspace}
        onUpdateWorkspace={updateWorkspace}
        onClearGuides={() => commitDocument({ ...liveDoc, guides: [] })}
      />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        commands={paletteCommands}
      />

      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        document={liveDoc}
      />

      <ShortcutsModal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />
    </div>
  );
}
