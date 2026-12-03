import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import polygonClipping from 'polygon-clipping';
import {
  BoundingBox,
  KnifeMode,
  Layer,
  PathPoint,
  PathfinderOp,
  RulerGuide,
  ShapeBuilderMode,
  ToolType,
  Vec2,
  VectorDocument,
  VectorShape,
  WorkspaceConfig,
} from '../types/vector';
import {
  ShapeRegion,
  booleanOpShapes,
  convertShapeToPath,
  createDefaultMeshGrid,
  decomposeShapesToRegions,
  defaultFill,
  defaultStroke,
  findClosestSegmentOnPath,
  getCornerBisectorPoint,
  getSelectionBounds,
  getShapeBounds,
  multiPolygonToVectorShape,
  pointsToSvgD,
  pointInMultiPolygon,
  polygonToSvgPoints,
  renderMeshToDataUrl,
  resizeMeshGrid,
  resizeShapeToBounds,
  resolveLinearGradientCoords,
  round2,
  roundPathCorner,
  sliceShapeWithKnife,
  smoothPolylineToPath,
  translateShape,
  uid,
} from '../utils/pathMath';
import { formatCmyk } from '../utils/colorMath';

interface CanvasViewportProps {
  document: VectorDocument;
  activeLayerId: string;
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  selectedShapeIds: string[];
  onSelectShapes: (ids: string[]) => void;
  selectedMeshNodeIndex: number | null;
  onSelectMeshNodeIndex: (idx: number | null) => void;
  activeFillColor: string;
  activeStrokeColor: string;
  activeStrokeEnabled: boolean;
  workspace: WorkspaceConfig;
  pan: Vec2;
  zoom: number;
  onPanZoomChange: (pan: Vec2, zoom: number) => void;
  onCommitDocument: (nextDoc: VectorDocument) => void;
  onLiveUpdateDocument: (nextDoc: VectorDocument) => void;
  onSampleColor: (hex: string) => void;
  onQuickDuplicate?: () => void;
  onQuickDelete?: () => void;
  onQuickBooleanOp?: (op: PathfinderOp) => void;
  onToggleSnap?: () => void;
  onZoomFit?: () => void;
  viewportRef: React.RefObject<HTMLDivElement | null>;
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startClient: Vec2; startPan: Vec2 }
  | { kind: 'marquee'; startDoc: Vec2; currentDoc: Vec2 }
  | {
      kind: 'move';
      startDoc: Vec2;
      initialDoc: VectorDocument;
      targetIds: string[];
    }
  | {
      kind: 'resize';
      handle: string;
      startBox: BoundingBox;
      startDoc: Vec2;
      initialDoc: VectorDocument;
      targetIds: string[];
    }
  | {
      kind: 'rotate';
      center: Vec2;
      startAngle: number;
      initialRotation: number;
      initialDoc: VectorDocument;
      targetId: string;
    }
  | {
      kind: 'draw-shape';
      tool: 'rect' | 'ellipse' | 'polygon' | 'line';
      startDoc: Vec2;
      currentDoc: Vec2;
    }
  | {
      kind: 'draw-pencil';
      points: Vec2[];
    }
  | {
      kind: 'draw-knife';
      points: Vec2[];
    }
  | {
      kind: 'pen-drag-handle';
      pointIndex: number;
    }
  | {
      kind: 'node-point';
      shapeId: string;
      pointIndex: number;
      initialDoc: VectorDocument;
      startPt: PathPoint;
    }
  | {
      kind: 'node-handle';
      shapeId: string;
      pointIndex: number;
      handleType: 'in' | 'out';
      initialDoc: VectorDocument;
    }
  | {
      kind: 'corner-fillet';
      shapeId: string;
      pointIndex: number;
      initialDoc: VectorDocument;
      basePoints: PathPoint[];
      closed: boolean;
      vertex: Vec2;
      dir: Vec2;
      maxRadius: number;
      lastRadius: number;
    }
  | {
      kind: 'shape-builder';
      points: Vec2[];
      touchedIds: string[];
      touchedRegionIds: string[];
    }
  | {
      kind: 'gradient-draw';
      shapeId: string;
      startDoc: Vec2;
      initialDoc: VectorDocument;
    }
  | {
      kind: 'gradient-handle';
      shapeId: string;
      endpoint: 'start' | 'end';
      initialDoc: VectorDocument;
    }
  | {
      kind: 'gradient-stop';
      shapeId: string;
      stopIndex: number;
      initialDoc: VectorDocument;
    }
  | {
      kind: 'mesh-node';
      shapeId: string;
      nodeIndex: number;
      initialDoc: VectorDocument;
    }
  | {
      kind: 'guide-drag';
      guideId: string;
      axis: 'x' | 'y';
      initialDoc: VectorDocument;
    };

function pickRulerStep(zoom: number): number {
  const targetPx = 75;
  const raw = targetPx / Math.max(0.05, zoom);
  const steps = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  return steps.find((s) => s >= raw) ?? 1000;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  document,
  activeLayerId,
  activeTool,
  onSelectTool,
  selectedShapeIds,
  onSelectShapes,
  selectedMeshNodeIndex,
  onSelectMeshNodeIndex,
  activeFillColor,
  activeStrokeColor,
  activeStrokeEnabled,
  workspace,
  pan,
  zoom,
  onPanZoomChange,
  onCommitDocument,
  onLiveUpdateDocument,
  onSampleColor,
  onQuickDuplicate,
  onQuickDelete,
  onQuickBooleanOp,
  onToggleSnap,
  onZoomFit,
  viewportRef,
}) => {
  const [dragMode, setDragMode] = useState<DragMode>({ kind: 'none' });
  const [spacePressed, setSpacePressed] = useState(false);
  const [shiftPressed, setShiftPressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const [penPoints, setPenPoints] = useState<PathPoint[]>([]);
  const [cursorDoc, setCursorDoc] = useState<Vec2>({ x: 0, y: 0 });
  const [smartGuides, setSmartGuides] = useState<{
    x: number[];
    y: number[];
  }>({ x: [], y: [] });
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [selectedNodeIdx, setSelectedNodeIdx] = useState<number | null>(null);
  const [shapeBuilderMode, setShapeBuilderMode] = useState<ShapeBuilderMode>('merge');
  const [sbPaintFill, setSbPaintFill] = useState(false);
  const [knifeMode, setKnifeMode] = useState<KnifeMode>('freehand');
  const [cornerRadiusDraft, setCornerRadiusDraft] = useState<number>(16);
  const [gradientTypeDraft, setGradientTypeDraft] = useState<'linear' | 'radial'>('linear');
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 1200, h: 800 });

  const activeTouchesRef = useRef<Map<number, Vec2>>(new Map());
  const pinchStartRef = useRef<{ dist: number; mid: Vec2; zoom: number; pan: Vec2 } | null>(null);

  // Track viewport size for adaptive ruler tick generation
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      setViewportSize({ w: r.width, h: r.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewportRef]);

  const isInputFocused = () => {
    const tag = window.document.activeElement?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isInputFocused()) {
        e.preventDefault();
        setSpacePressed(true);
      }
      if (e.key === 'Shift') setShiftPressed(true);
      if (e.key === 'Alt') setAltPressed(true);
      if (e.key === 'Escape' && penPoints.length > 0) {
        setPenPoints([]);
      }
      if (e.key === 'Enter' && penPoints.length >= 2) {
        finalizePenPath(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Shift') setShiftPressed(false);
      if (e.key === 'Alt') setAltPressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  useEffect(() => {
    if (activeTool !== 'pen' && penPoints.length > 0) {
      setPenPoints([]);
    }
    if (activeTool !== 'node') {
      setSelectedNodeIdx(null);
    }
  }, [activeTool]);

  const clientToDoc = useCallback(
    (clientX: number, clientY: number): Vec2 => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom, viewportRef]
  );

  const allShapesWithLayer = useMemo(() => {
    const list: { shape: VectorShape; layer: Layer }[] = [];
    for (const layer of document.layers) {
      for (const shape of layer.shapes) {
        list.push({ shape, layer });
      }
    }
    return list;
  }, [document.layers]);

  const selectedShapes = useMemo(
    () =>
      allShapesWithLayer
        .filter((item) => selectedShapeIds.includes(item.shape.id))
        .map((item) => item.shape),
    [allShapesWithLayer, selectedShapeIds]
  );

  const selectionBounds = useMemo(() => getSelectionBounds(selectedShapes), [selectedShapes]);

  const activeLayerColor = useMemo(() => {
    if (selectedShapeIds.length === 1) {
      const found = allShapesWithLayer.find((x) => x.shape.id === selectedShapeIds[0]);
      if (found) return found.layer.color;
    }
    return '#3b82f6';
  }, [allShapesWithLayer, selectedShapeIds]);

  const shapeBuilderCandidates = useMemo(() => {
    if (activeTool !== 'shape-builder') return [];
    const editable = allShapesWithLayer
      .filter(
        ({ shape, layer }) =>
          layer.visible &&
          !layer.locked &&
          shape.visible &&
          !shape.locked &&
          shape.kind !== 'line' &&
          shape.kind !== 'text'
      )
      .map((x) => x.shape);
    if (selectedShapeIds.length >= 2) {
      const scoped = editable.filter((s) => selectedShapeIds.includes(s.id));
      if (scoped.length >= 2) return scoped;
    }
    return editable;
  }, [activeTool, allShapesWithLayer, selectedShapeIds]);

  const shapeBuilderRegions: ShapeRegion[] = useMemo(() => {
    if (activeTool !== 'shape-builder' || shapeBuilderCandidates.length === 0) return [];
    return decomposeShapesToRegions(shapeBuilderCandidates);
  }, [activeTool, shapeBuilderCandidates]);

  const findRegionAtPoint = useCallback(
    (pt: Vec2): ShapeRegion | null => {
      for (let i = shapeBuilderRegions.length - 1; i >= 0; i--) {
        const reg = shapeBuilderRegions[i];
        if (
          pt.x >= reg.bounds.x &&
          pt.x <= reg.bounds.x + reg.bounds.width &&
          pt.y >= reg.bounds.y &&
          pt.y <= reg.bounds.y + reg.bounds.height &&
          pointInMultiPolygon(pt, reg.poly)
        ) {
          return reg;
        }
      }
      return null;
    },
    [shapeBuilderRegions]
  );

  const hoveredSbRegion = useMemo(() => {
    if (activeTool !== 'shape-builder' || dragMode.kind !== 'none') return null;
    return findRegionAtPoint(cursorDoc);
  }, [activeTool, cursorDoc, dragMode.kind, findRegionAtPoint]);

  // Multi-target point snapping (Grid -> Ruler Guides -> Artboard -> Sibling Objects)
  const snapPoint = useCallback(
    (pt: Vec2, excludeIds: string[] = []): Vec2 => {
      let sx = pt.x;
      let sy = pt.y;
      const thresh = 7 / zoom;
      let snappedX = false;
      let snappedY = false;

      if (workspace.snapToGuides && document.guides.length > 0) {
        for (const g of document.guides) {
          if (g.axis === 'x' && !snappedX && Math.abs(pt.x - g.position) <= thresh) {
            sx = g.position;
            snappedX = true;
          }
          if (g.axis === 'y' && !snappedY && Math.abs(pt.y - g.position) <= thresh) {
            sy = g.position;
            snappedY = true;
          }
        }
      }

      if (workspace.snapToObjects) {
        const candX = [0, document.artboard.width / 2, document.artboard.width];
        const candY = [0, document.artboard.height / 2, document.artboard.height];
        for (const { shape, layer } of allShapesWithLayer) {
          if (!layer.visible || !shape.visible || excludeIds.includes(shape.id)) continue;
          const b = getShapeBounds(shape);
          candX.push(b.x, b.x + b.width / 2, b.x + b.width);
          candY.push(b.y, b.y + b.height / 2, b.y + b.height);
        }
        if (!snappedX) {
          for (const cx of candX) {
            if (Math.abs(pt.x - cx) <= thresh) {
              sx = cx;
              snappedX = true;
              break;
            }
          }
        }
        if (!snappedY) {
          for (const cy of candY) {
            if (Math.abs(pt.y - cy) <= thresh) {
              sy = cy;
              snappedY = true;
              break;
            }
          }
        }
      }

      if (workspace.snapToGrid) {
        const g = Math.max(4, workspace.gridSize);
        if (!snappedX) sx = Math.round(pt.x / g) * g;
        if (!snappedY) sy = Math.round(pt.y / g) * g;
      }

      return { x: sx, y: sy };
    },
    [
      allShapesWithLayer,
      document.artboard.height,
      document.artboard.width,
      document.guides,
      workspace.gridSize,
      workspace.snapToGrid,
      workspace.snapToGuides,
      workspace.snapToObjects,
      zoom,
    ]
  );

  const appendShapeToActiveLayer = useCallback(
    (shape: VectorShape, selectIt = true) => {
      const nextLayers = document.layers.map((layer) =>
        layer.id === activeLayerId
          ? { ...layer, visible: true, expanded: true, shapes: [...layer.shapes, shape] }
          : layer
      );
      onCommitDocument({ ...document, layers: nextLayers });
      if (selectIt) {
        onSelectShapes([shape.id]);
      }
    },
    [document, activeLayerId, onCommitDocument, onSelectShapes]
  );

  const finalizePenPath = (closed: boolean, overridePoints?: PathPoint[]) => {
    const pts = overridePoints ?? penPoints;
    if (pts.length < 2) {
      setPenPoints([]);
      return;
    }
    const temp: VectorShape = {
      id: uid('shape'),
      name: closed ? 'Closed Path' : 'Bezier Path',
      kind: 'path',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      blendMode: 'normal',
      fill: closed ? defaultFill(activeFillColor) : { ...defaultFill(activeFillColor), type: 'none' },
      stroke: defaultStroke(closed ? activeStrokeEnabled : true, activeStrokeColor, 3),
      points: pts,
      closed,
    };
    const b = getShapeBounds(temp);
    appendShapeToActiveLayer({ ...temp, x: b.x, y: b.y, width: b.width, height: b.height });
    setPenPoints([]);
  };

  const findTopShapeAt = (pt: Vec2): { shape: VectorShape; layer: Layer } | null => {
    for (let li = document.layers.length - 1; li >= 0; li--) {
      const layer = document.layers[li];
      if (!layer.visible || layer.locked) continue;
      for (let si = layer.shapes.length - 1; si >= 0; si--) {
        const shape = layer.shapes[si];
        if (!shape.visible || shape.locked) continue;
        const b = getShapeBounds(shape);
        const pad = Math.max(6 / zoom, (shape.stroke.enabled ? shape.stroke.width : 0) / 2);
        if (
          pt.x >= b.x - pad &&
          pt.x <= b.x + b.width + pad &&
          pt.y >= b.y - pad &&
          pt.y <= b.y + b.height + pad
        ) {
          return { shape, layer };
        }
      }
    }
    return null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.09 : 0.91;
      const nextZoom = Math.max(0.1, Math.min(8, zoom * factor));
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const nextPan = {
        x: mx - ((mx - pan.x) / zoom) * nextZoom,
        y: my - ((my - pan.y) / zoom) * nextZoom,
      };
      onPanZoomChange(nextPan, nextZoom);
    }
  };

  // Pull a new guide from Top or Left ruler
  const startNewGuideFromRuler = (e: React.PointerEvent, axis: 'x' | 'y') => {
    e.stopPropagation();
    const docPt = clientToDoc(e.clientX, e.clientY);
    const newGuide: RulerGuide = {
      id: uid('guide'),
      axis,
      position: round2(axis === 'x' ? docPt.x : docPt.y),
    };
    const nextDoc: VectorDocument = {
      ...document,
      guides: [...document.guides, newGuide],
    };
    onLiveUpdateDocument(nextDoc);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragMode({
      kind: 'guide-drag',
      guideId: newGuide.id,
      axis,
      initialDoc: nextDoc,
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        pinchStartRef.current = { dist, mid, zoom, pan };
        setDragMode({ kind: 'none' });
        return;
      }
    }

    if (editingTextId) {
      setEditingTextId(null);
    }

    const docPt = clientToDoc(e.clientX, e.clientY);
    const snappedPt = snapPoint(docPt);

    if (e.button === 1 || spacePressed || activeTool === 'hand') {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setDragMode({
        kind: 'pan',
        startClient: { x: e.clientX, y: e.clientY },
        startPan: pan,
      });
      return;
    }

    if (activeTool === 'eyedropper') {
      const hit = findTopShapeAt(docPt);
      if (hit) {
        const sampled =
          hit.shape.fill.type === 'solid'
            ? hit.shape.fill.color
            : hit.shape.fill.type === 'linear' || hit.shape.fill.type === 'radial'
            ? hit.shape.fill.gradientStops[0]?.color ?? activeFillColor
            : hit.shape.fill.type === 'mesh' && hit.shape.fill.mesh
            ? hit.shape.fill.mesh.points[0]?.color ?? activeFillColor
            : hit.shape.stroke.color;
        onSampleColor(sampled);
      }
      return;
    }

    // Shape Builder Tool
    if (activeTool === 'shape-builder') {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      const hitReg = findRegionAtPoint(docPt);
      const hitShape = findTopShapeAt(docPt);
      setDragMode({
        kind: 'shape-builder',
        points: [docPt],
        touchedIds: hitReg
          ? [...hitReg.sourceShapeIds]
          : hitShape
          ? [hitShape.shape.id]
          : [],
        touchedRegionIds: hitReg ? [hitReg.id] : [],
      });
      return;
    }

    // Gradient Tool
    if (activeTool === 'gradient') {
      const hit = findTopShapeAt(docPt);
      const target =
        selectedShapes.length === 1
          ? selectedShapes[0]
          : hit?.shape ?? null;
      if (target) {
        if (!selectedShapeIds.includes(target.id)) {
          onSelectShapes([target.id]);
        }
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        setDragMode({
          kind: 'gradient-draw',
          shapeId: target.id,
          startDoc: docPt,
          initialDoc: document,
        });
      }
      return;
    }

    // Mesh Gradient Tool
    if (activeTool === 'mesh') {
      const hit = findTopShapeAt(docPt);
      if (hit) {
        if (!selectedShapeIds.includes(hit.shape.id)) {
          onSelectShapes([hit.shape.id]);
        }
        if (hit.shape.fill.type !== 'mesh' || !hit.shape.fill.mesh) {
          const mesh = createDefaultMeshGrid(hit.shape.fill.color || activeFillColor, 3, 3);
          onCommitDocument({
            ...document,
            layers: document.layers.map((l) => ({
              ...l,
              shapes: l.shapes.map((s) =>
                s.id === hit.shape.id
                  ? { ...s, fill: { ...s.fill, type: 'mesh', mesh } }
                  : s
              ),
            })),
          });
          onSelectMeshNodeIndex(4); // center node
        }
      } else {
        onSelectShapes([]);
        onSelectMeshNodeIndex(null);
      }
      return;
    }

    if (activeTool === 'text') {
      const newText: VectorShape = {
        id: uid('shape'),
        name: 'Vector Type',
        kind: 'text',
        visible: true,
        locked: false,
        x: snappedPt.x,
        y: snappedPt.y,
        width: 220,
        height: 54,
        rotation: 0,
        opacity: 1,
        blendMode: 'normal',
        text: 'Vector Type',
        fontSize: 42,
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontWeight: '600',
        letterSpacing: 0,
        textAlign: 'left',
        fill: defaultFill(activeFillColor),
        stroke: defaultStroke(false),
      };
      appendShapeToActiveLayer(newText);
      setEditingTextId(newText.id);
      onSelectTool('select');
      return;
    }

    if (activeTool === 'pen') {
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(docPt.x - first.x, docPt.y - first.y) <= 14 / zoom) {
          finalizePenPath(true);
          return;
        }
      }
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      const newPt: PathPoint = {
        id: uid('pt'),
        x: snappedPt.x,
        y: snappedPt.y,
        inHandle: null,
        outHandle: null,
        type: 'corner',
      };
      const nextPts = [...penPoints, newPt];
      setPenPoints(nextPts);
      setDragMode({ kind: 'pen-drag-handle', pointIndex: nextPts.length - 1 });
      return;
    }

    if (activeTool === 'pencil') {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setDragMode({ kind: 'draw-pencil', points: [docPt] });
      return;
    }

    if (activeTool === 'knife') {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setDragMode({ kind: 'draw-knife', points: [docPt] });
      return;
    }

    if (
      activeTool === 'rect' ||
      activeTool === 'ellipse' ||
      activeTool === 'polygon' ||
      activeTool === 'line'
    ) {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setDragMode({
        kind: 'draw-shape',
        tool: activeTool,
        startDoc: snappedPt,
        currentDoc: snappedPt,
      });
      return;
    }

    if (activeTool === 'node') {
      const currentNodeShape =
        selectedShapes.length === 1 && selectedShapes[0].kind === 'path' ? selectedShapes[0] : null;
      if (currentNodeShape && currentNodeShape.points && currentNodeShape.points.length >= 2) {
        const edgeHit = findClosestSegmentOnPath(
          currentNodeShape.points,
          currentNodeShape.closed ?? true,
          docPt,
          10 / zoom
        );
        if (edgeHit) {
          const newCorner: PathPoint = {
            id: uid('pt'),
            x: edgeHit.point.x,
            y: edgeHit.point.y,
            inHandle: null,
            outHandle: null,
            type: 'corner',
          };
          const nextPts = [
            ...currentNodeShape.points.slice(0, edgeHit.insertIndex),
            newCorner,
            ...currentNodeShape.points.slice(edgeHit.insertIndex),
          ];
          const b = getShapeBounds({ ...currentNodeShape, points: nextPts });
          onCommitDocument({
            ...document,
            layers: document.layers.map((l) => ({
              ...l,
              shapes: l.shapes.map((s) =>
                s.id === currentNodeShape.id
                  ? { ...s, points: nextPts, x: b.x, y: b.y, width: b.width, height: b.height }
                  : s
              ),
            })),
          });
          setSelectedNodeIdx(edgeHit.insertIndex);
          return;
        }
      }

      const hit = findTopShapeAt(docPt);
      if (hit && !selectedShapeIds.includes(hit.shape.id)) {
        onSelectShapes([hit.shape.id]);
        setSelectedNodeIdx(null);
      } else if (!hit) {
        onSelectShapes([]);
        setSelectedNodeIdx(null);
      }
      return;
    }

    if (activeTool === 'select') {
      const hit = findTopShapeAt(docPt);
      if (hit) {
        let nextSelection = selectedShapeIds;
        if (e.shiftKey) {
          nextSelection = selectedShapeIds.includes(hit.shape.id)
            ? selectedShapeIds.filter((id) => id !== hit.shape.id)
            : [...selectedShapeIds, hit.shape.id];
          onSelectShapes(nextSelection);
        } else if (!selectedShapeIds.includes(hit.shape.id)) {
          nextSelection = [hit.shape.id];
          onSelectShapes(nextSelection);
        }

        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        setDragMode({
          kind: 'move',
          startDoc: docPt,
          initialDoc: document,
          targetIds: nextSelection,
        });
      } else {
        if (!e.shiftKey) onSelectShapes([]);
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        setDragMode({
          kind: 'marquee',
          startDoc: docPt,
          currentDoc: docPt,
        });
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2 && pinchStartRef.current) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const rect = viewportRef.current?.getBoundingClientRect();
        if (rect) {
          const scaleRatio = dist / Math.max(10, pinchStartRef.current.dist);
          const nextZoom = Math.max(0.1, Math.min(8, pinchStartRef.current.zoom * scaleRatio));
          const dxMid = mid.x - pinchStartRef.current.mid.x;
          const dyMid = mid.y - pinchStartRef.current.mid.y;
          const localMidX = pinchStartRef.current.mid.x - rect.left;
          const localMidY = pinchStartRef.current.mid.y - rect.top;
          const nextPan = {
            x:
              localMidX -
              ((localMidX - pinchStartRef.current.pan.x) / pinchStartRef.current.zoom) * nextZoom +
              dxMid,
            y:
              localMidY -
              ((localMidY - pinchStartRef.current.pan.y) / pinchStartRef.current.zoom) * nextZoom +
              dyMid,
          };
          onPanZoomChange(nextPan, nextZoom);
        }
        return;
      }
    }

    const docPt = clientToDoc(e.clientX, e.clientY);
    setCursorDoc(docPt);

    if (dragMode.kind === 'none') return;

    if (dragMode.kind === 'pan') {
      onPanZoomChange(
        {
          x: dragMode.startPan.x + (e.clientX - dragMode.startClient.x),
          y: dragMode.startPan.y + (e.clientY - dragMode.startClient.y),
        },
        zoom
      );
      return;
    }

    if (dragMode.kind === 'guide-drag') {
      const val = snapPoint(docPt, []).x;
      const pos =
        dragMode.axis === 'x'
          ? workspace.snapToGrid
            ? Math.round(docPt.x / workspace.gridSize) * workspace.gridSize
            : round2(docPt.x)
          : workspace.snapToGrid
          ? Math.round(docPt.y / workspace.gridSize) * workspace.gridSize
          : round2(docPt.y);
      void val;
      onLiveUpdateDocument({
        ...document,
        guides: document.guides.map((g) =>
          g.id === dragMode.guideId ? { ...g, position: pos } : g
        ),
      });
      return;
    }

    if (dragMode.kind === 'marquee') {
      setDragMode({ ...dragMode, currentDoc: docPt });
      return;
    }

    if (dragMode.kind === 'draw-shape') {
      const snapped = snapPoint(docPt);
      setDragMode({ ...dragMode, currentDoc: snapped });
      return;
    }

    if (dragMode.kind === 'draw-pencil') {
      const last = dragMode.points[dragMode.points.length - 1];
      if (!last || Math.hypot(docPt.x - last.x, docPt.y - last.y) >= 3 / zoom) {
        setDragMode({ ...dragMode, points: [...dragMode.points, docPt] });
      }
      return;
    }

    if (dragMode.kind === 'draw-knife') {
      if (knifeMode === 'straight' || shiftPressed || e.shiftKey) {
        setDragMode({ ...dragMode, points: [dragMode.points[0], docPt] });
      } else {
        const last = dragMode.points[dragMode.points.length - 1];
        if (!last || Math.hypot(docPt.x - last.x, docPt.y - last.y) >= 3 / zoom) {
          setDragMode({ ...dragMode, points: [...dragMode.points, docPt] });
        }
      }
      return;
    }

    if (dragMode.kind === 'shape-builder') {
      const hitReg = findRegionAtPoint(docPt);
      const hitShape = findTopShapeAt(docPt);
      let nextTouchedIds = dragMode.touchedIds;
      if (hitReg) {
        for (const sid of hitReg.sourceShapeIds) {
          if (!nextTouchedIds.includes(sid)) nextTouchedIds = [...nextTouchedIds, sid];
        }
      } else if (hitShape && !nextTouchedIds.includes(hitShape.shape.id)) {
        nextTouchedIds = [...nextTouchedIds, hitShape.shape.id];
      }
      const nextRegIds =
        hitReg && !dragMode.touchedRegionIds.includes(hitReg.id)
          ? [...dragMode.touchedRegionIds, hitReg.id]
          : dragMode.touchedRegionIds;
      setDragMode({
        ...dragMode,
        points: [...dragMode.points, docPt],
        touchedIds: nextTouchedIds,
        touchedRegionIds: nextRegIds,
      });
      return;
    }

    if (dragMode.kind === 'gradient-draw') {
      const target = dragMode.initialDoc.layers
        .flatMap((l) => l.shapes)
        .find((s) => s.id === dragMode.shapeId);
      if (!target) return;
      const b = getShapeBounds(target);
      const startNorm = {
        x: (dragMode.startDoc.x - b.x) / Math.max(1, b.width),
        y: (dragMode.startDoc.y - b.y) / Math.max(1, b.height),
      };
      const endNorm = {
        x: (docPt.x - b.x) / Math.max(1, b.width),
        y: (docPt.y - b.y) / Math.max(1, b.height),
      };
      const angle = Math.round(
        ((Math.atan2(docPt.y - dragMode.startDoc.y, docPt.x - dragMode.startDoc.x) * 180) /
          Math.PI +
          90 +
          360) %
          360
      );

      onLiveUpdateDocument({
        ...dragMode.initialDoc,
        layers: dragMode.initialDoc.layers.map((l) => ({
          ...l,
          shapes: l.shapes.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  fill: {
                    ...s.fill,
                    type: gradientTypeDraft,
                    gradientAngle: angle,
                    gradientStart: startNorm,
                    gradientEnd: endNorm,
                    gradientStops:
                      s.fill.gradientStops.length >= 2
                        ? s.fill.gradientStops
                        : [
                            { offset: 0, color: s.fill.color || activeFillColor, opacity: 1 },
                            { offset: 100, color: '#1e1b4b', opacity: 1 },
                          ],
                  },
                }
              : s
          ),
        })),
      });
      return;
    }

    if (dragMode.kind === 'gradient-handle') {
      const target = dragMode.initialDoc.layers
        .flatMap((l) => l.shapes)
        .find((s) => s.id === dragMode.shapeId);
      if (!target) return;
      const b = getShapeBounds(target);
      const norm = {
        x: (docPt.x - b.x) / Math.max(1, b.width),
        y: (docPt.y - b.y) / Math.max(1, b.height),
      };
      onLiveUpdateDocument({
        ...dragMode.initialDoc,
        layers: dragMode.initialDoc.layers.map((l) => ({
          ...l,
          shapes: l.shapes.map((s) => {
            if (s.id !== target.id) return s;
            return {
              ...s,
              fill: {
                ...s.fill,
                gradientStart:
                  dragMode.endpoint === 'start' ? norm : s.fill.gradientStart ?? { x: 0.15, y: 0.15 },
                gradientEnd:
                  dragMode.endpoint === 'end' ? norm : s.fill.gradientEnd ?? { x: 0.85, y: 0.85 },
              },
            };
          }),
        })),
      });
      return;
    }

    if (dragMode.kind === 'gradient-stop') {
      const target = dragMode.initialDoc.layers
        .flatMap((l) => l.shapes)
        .find((s) => s.id === dragMode.shapeId);
      if (!target) return;
      const b = getShapeBounds(target);
      const gs = target.fill.gradientStart ?? { x: 0.15, y: 0.15 };
      const ge = target.fill.gradientEnd ?? { x: 0.85, y: 0.85 };
      const ax = b.x + gs.x * b.width;
      const ay = b.y + gs.y * b.height;
      const bx = b.x + ge.x * b.width;
      const by = b.y + ge.y * b.height;
      const vx = bx - ax;
      const vy = by - ay;
      const lenSq = Math.max(1, vx * vx + vy * vy);
      const t = Math.max(0, Math.min(1, ((docPt.x - ax) * vx + (docPt.y - ay) * vy) / lenSq));
      const pct = Math.round(t * 100);

      onLiveUpdateDocument({
        ...dragMode.initialDoc,
        layers: dragMode.initialDoc.layers.map((l) => ({
          ...l,
          shapes: l.shapes.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  fill: {
                    ...s.fill,
                    gradientStops: s.fill.gradientStops.map((st, idx) =>
                      idx === dragMode.stopIndex ? { ...st, offset: pct } : st
                    ),
                  },
                }
              : s
          ),
        })),
      });
      return;
    }

    if (dragMode.kind === 'mesh-node') {
      const target = dragMode.initialDoc.layers
        .flatMap((l) => l.shapes)
        .find((s) => s.id === dragMode.shapeId);
      if (!target || !target.fill.mesh) return;
      const b = getShapeBounds(target);
      const u = Math.max(-0.15, Math.min(1.15, (docPt.x - b.x) / Math.max(1, b.width)));
      const v = Math.max(-0.15, Math.min(1.15, (docPt.y - b.y) / Math.max(1, b.height)));

      onLiveUpdateDocument({
        ...dragMode.initialDoc,
        layers: dragMode.initialDoc.layers.map((l) => ({
          ...l,
          shapes: l.shapes.map((s) => {
            if (s.id !== target.id || !s.fill.mesh) return s;
            return {
              ...s,
              fill: {
                ...s.fill,
                mesh: {
                  ...s.fill.mesh,
                  points: s.fill.mesh.points.map((mp, idx) =>
                    idx === dragMode.nodeIndex ? { ...mp, u: round2(u), v: round2(v) } : mp
                  ),
                },
              },
            };
          }),
        })),
      });
      return;
    }

    if (dragMode.kind === 'pen-drag-handle') {
      setPenPoints((prev) =>
        prev.map((pt, idx) => {
          if (idx !== dragMode.pointIndex) return pt;
          const dx = docPt.x - pt.x;
          const dy = docPt.y - pt.y;
          if (Math.hypot(dx, dy) < 4 / zoom) return pt;
          return {
            ...pt,
            type: 'smooth',
            outHandle: { x: docPt.x, y: docPt.y },
            inHandle: { x: pt.x - dx, y: pt.y - dy },
          };
        })
      );
      return;
    }

    if (dragMode.kind === 'move') {
      let dx = docPt.x - dragMode.startDoc.x;
      let dy = docPt.y - dragMode.startDoc.y;

      const initialTargets = dragMode.initialDoc.layers
        .flatMap((l) => l.shapes)
        .filter((s) => dragMode.targetIds.includes(s.id));
      const initBox = getSelectionBounds(initialTargets);

      const guidesX: number[] = [];
      const guidesY: number[] = [];

      if (initBox) {
        const thresh = 7 / zoom;
        const candX: number[] = [];
        const candY: number[] = [];

        if (workspace.snapToGuides) {
          for (const g of document.guides) {
            if (g.axis === 'x') candX.push(g.position);
            else candY.push(g.position);
          }
        }
        if (workspace.snapToObjects) {
          candX.push(0, document.artboard.width / 2, document.artboard.width);
          candY.push(0, document.artboard.height / 2, document.artboard.height);
          for (const { shape, layer } of allShapesWithLayer) {
            if (!layer.visible || !shape.visible || dragMode.targetIds.includes(shape.id)) continue;
            const b = getShapeBounds(shape);
            candX.push(b.x, b.x + b.width / 2, b.x + b.width);
            candY.push(b.y, b.y + b.height / 2, b.y + b.height);
          }
        }

        const boxXPoints = [
          initBox.x + dx,
          initBox.x + dx + initBox.width / 2,
          initBox.x + dx + initBox.width,
        ];
        const boxYPoints = [
          initBox.y + dy,
          initBox.y + dy + initBox.height / 2,
          initBox.y + dy + initBox.height,
        ];

        let snappedX = false;
        let snappedY = false;

        for (const bx of boxXPoints) {
          if (snappedX) break;
          for (const cx of candX) {
            if (Math.abs(bx - cx) <= thresh) {
              dx += cx - bx;
              guidesX.push(cx);
              snappedX = true;
              break;
            }
          }
        }

        for (const by of boxYPoints) {
          if (snappedY) break;
          for (const cy of candY) {
            if (Math.abs(by - cy) <= thresh) {
              dy += cy - by;
              guidesY.push(cy);
              snappedY = true;
              break;
            }
          }
        }

        if (workspace.snapToGrid) {
          const g = Math.max(4, workspace.gridSize);
          if (!snappedX) dx = Math.round((initBox.x + dx) / g) * g - initBox.x;
          if (!snappedY) dy = Math.round((initBox.y + dy) / g) * g - initBox.y;
        }
      }

      setSmartGuides({ x: guidesX, y: guidesY });

      const nextLayers = dragMode.initialDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) =>
          dragMode.targetIds.includes(s.id) ? translateShape(s, dx, dy) : s
        ),
      }));
      onLiveUpdateDocument({ ...dragMode.initialDoc, layers: nextLayers });
      return;
    }

    if (dragMode.kind === 'resize') {
      const snappedDoc = snapPoint(docPt, dragMode.targetIds);
      const dx = snappedDoc.x - dragMode.startDoc.x;
      const dy = snappedDoc.y - dragMode.startDoc.y;
      const sb = dragMode.startBox;
      let x = sb.x;
      let y = sb.y;
      let w = sb.width;
      let h = sb.height;

      const handle = dragMode.handle;
      if (handle.includes('e')) w = Math.max(6, sb.width + dx);
      if (handle.includes('s')) h = Math.max(6, sb.height + dy);
      if (handle.includes('w')) {
        const nw = Math.max(6, sb.width - dx);
        x = sb.x + (sb.width - nw);
        w = nw;
      }
      if (handle.includes('n')) {
        const nh = Math.max(6, sb.height - dy);
        y = sb.y + (sb.height - nh);
        h = nh;
      }

      if (shiftPressed || e.shiftKey) {
        const aspect = sb.width / Math.max(1, sb.height);
        if (Math.abs(dx) > Math.abs(dy)) h = w / aspect;
        else w = h * aspect;
      }

      const newBox: BoundingBox = { x, y, width: w, height: h };
      const nextLayers = dragMode.initialDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) =>
          dragMode.targetIds.includes(s.id) ? resizeShapeToBounds(s, sb, newBox) : s
        ),
      }));
      onLiveUpdateDocument({ ...dragMode.initialDoc, layers: nextLayers });
      return;
    }

    if (dragMode.kind === 'rotate') {
      const angle =
        (Math.atan2(docPt.y - dragMode.center.y, docPt.x - dragMode.center.x) * 180) / Math.PI;
      let nextRot = dragMode.initialRotation + (angle - dragMode.startAngle);
      if (shiftPressed || e.shiftKey) {
        nextRot = Math.round(nextRot / 15) * 15;
      }
      const nextLayers = dragMode.initialDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) =>
          s.id === dragMode.targetId ? { ...s, rotation: Math.round(nextRot) } : s
        ),
      }));
      onLiveUpdateDocument({ ...dragMode.initialDoc, layers: nextLayers });
      return;
    }

    if (dragMode.kind === 'node-point') {
      const snapped = snapPoint(docPt, [dragMode.shapeId]);
      const dx = snapped.x - dragMode.startPt.x;
      const dy = snapped.y - dragMode.startPt.y;
      const nextLayers = dragMode.initialDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) => {
          if (s.id !== dragMode.shapeId || !s.points) return s;
          const pts = s.points.map((pt, i) => {
            if (i !== dragMode.pointIndex) return pt;
            return {
              ...pt,
              x: dragMode.startPt.x + dx,
              y: dragMode.startPt.y + dy,
              inHandle: dragMode.startPt.inHandle
                ? {
                    x: dragMode.startPt.inHandle.x + dx,
                    y: dragMode.startPt.inHandle.y + dy,
                  }
                : null,
              outHandle: dragMode.startPt.outHandle
                ? {
                    x: dragMode.startPt.outHandle.x + dx,
                    y: dragMode.startPt.outHandle.y + dy,
                  }
                : null,
            };
          });
          const b = getShapeBounds({ ...s, points: pts });
          return { ...s, points: pts, x: b.x, y: b.y, width: b.width, height: b.height };
        }),
      }));
      onLiveUpdateDocument({ ...dragMode.initialDoc, layers: nextLayers });
      return;
    }

    if (dragMode.kind === 'node-handle') {
      const nextLayers = dragMode.initialDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) => {
          if (s.id !== dragMode.shapeId || !s.points) return s;
          const pts = s.points.map((pt, i) => {
            if (i !== dragMode.pointIndex) return pt;
            const dx = docPt.x - pt.x;
            const dy = docPt.y - pt.y;
            const mirror = pt.type === 'smooth' && !altPressed && !e.altKey;
            if (dragMode.handleType === 'in') {
              return {
                ...pt,
                inHandle: { x: docPt.x, y: docPt.y },
                outHandle: mirror ? { x: pt.x - dx, y: pt.y - dy } : pt.outHandle,
              };
            }
            return {
              ...pt,
              outHandle: { x: docPt.x, y: docPt.y },
              inHandle: mirror ? { x: pt.x - dx, y: pt.y - dy } : pt.inHandle,
            };
          });
          const b = getShapeBounds({ ...s, points: pts });
          return { ...s, points: pts, x: b.x, y: b.y, width: b.width, height: b.height };
        }),
      }));
      onLiveUpdateDocument({ ...dragMode.initialDoc, layers: nextLayers });
      return;
    }

    if (dragMode.kind === 'corner-fillet') {
      const proj =
        (docPt.x - dragMode.vertex.x) * dragMode.dir.x +
        (docPt.y - dragMode.vertex.y) * dragMode.dir.y;
      const radius = Math.max(0, Math.min(dragMode.maxRadius, proj));
      setCornerRadiusDraft(Math.round(radius));
      const nextPts =
        radius >= 1.5
          ? roundPathCorner(dragMode.basePoints, dragMode.pointIndex, radius, dragMode.closed)
          : dragMode.basePoints;
      const nextLayers = dragMode.initialDoc.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) => {
          if (s.id !== dragMode.shapeId) return s;
          const b = getShapeBounds({ ...s, points: nextPts });
          return { ...s, points: nextPts, x: b.x, y: b.y, width: b.width, height: b.height };
        }),
      }));
      onLiveUpdateDocument({ ...dragMode.initialDoc, layers: nextLayers });
      setDragMode({ ...dragMode, lastRadius: radius });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.delete(e.pointerId);
      if (activeTouchesRef.current.size < 2) {
        pinchStartRef.current = null;
      }
    }

    setSmartGuides({ x: [], y: [] });

    if (dragMode.kind === 'marquee') {
      const minX = Math.min(dragMode.startDoc.x, dragMode.currentDoc.x);
      const minY = Math.min(dragMode.startDoc.y, dragMode.currentDoc.y);
      const maxX = Math.max(dragMode.startDoc.x, dragMode.currentDoc.x);
      const maxY = Math.max(dragMode.startDoc.y, dragMode.currentDoc.y);
      if (maxX - minX > 4 && maxY - minY > 4) {
        const hitIds: string[] = [];
        for (const layer of document.layers) {
          if (!layer.visible || layer.locked) continue;
          for (const shape of layer.shapes) {
            if (!shape.visible || shape.locked) continue;
            const b = getShapeBounds(shape);
            if (
              b.x < maxX &&
              b.x + b.width > minX &&
              b.y < maxY &&
              b.y + b.height > minY
            ) {
              hitIds.push(shape.id);
            }
          }
        }
        onSelectShapes(hitIds);
      }
    } else if (dragMode.kind === 'shape-builder') {
      const effectiveMode: ShapeBuilderMode =
        altPressed || e.altKey ? 'subtract' : shapeBuilderMode;

      const touchedRegions = shapeBuilderRegions.filter((r) =>
        dragMode.touchedRegionIds.includes(r.id)
      );

      const applyClusterReplacement = (
        removeIds: Set<string>,
        addedShapes: VectorShape[],
        selectIds: string[]
      ) => {
        if (removeIds.size === 0) return;
        let inserted = false;
        const nextLayers = document.layers.map((layer) => {
          const hadTarget = layer.shapes.some((s) => removeIds.has(s.id));
          const filtered = layer.shapes.filter((s) => !removeIds.has(s.id));
          if (hadTarget && !inserted) {
            inserted = true;
            return { ...layer, shapes: [...filtered, ...addedShapes] };
          }
          return { ...layer, shapes: filtered };
        });
        onCommitDocument({ ...document, layers: nextLayers });
        onSelectShapes(selectIds);
      };

      const paintOverride = sbPaintFill ? defaultFill(activeFillColor) : undefined;

      if (touchedRegions.length > 0) {
        // Expand affected shape set across overlapping regions touching any touched shape
        const affectedIds = new Set<string>();
        touchedRegions.forEach((r) => r.sourceShapeIds.forEach((id) => affectedIds.add(id)));
        let grew = true;
        while (grew) {
          grew = false;
          for (const reg of shapeBuilderRegions) {
            if (reg.sourceShapeIds.some((id) => affectedIds.has(id))) {
              for (const id of reg.sourceShapeIds) {
                if (!affectedIds.has(id)) {
                  affectedIds.add(id);
                  grew = true;
                }
              }
            }
          }
        }

        const clusterRegions = shapeBuilderRegions.filter((r) =>
          r.sourceShapeIds.some((id) => affectedIds.has(id))
        );
        const touchedSet = new Set(touchedRegions.map((r) => r.id));
        const untouchedRegions = clusterRegions.filter((r) => !touchedSet.has(r.id));

        if (effectiveMode === 'subtract') {
          const keptShapes: VectorShape[] = [];
          untouchedRegions.forEach((reg, idx) => {
            const s = multiPolygonToVectorShape(reg.poly, reg.template, `Part ${idx + 1}`);
            if (s) keptShapes.push(s);
          });
          applyClusterReplacement(
            affectedIds,
            keptShapes,
            keptShapes.length > 0 ? [keptShapes[0].id] : []
          );
        } else if (effectiveMode === 'extract') {
          const keptShapes: VectorShape[] = [];
          untouchedRegions.forEach((reg, idx) => {
            const s = multiPolygonToVectorShape(reg.poly, reg.template, `Base ${idx + 1}`);
            if (s) keptShapes.push(s);
          });
          const extractedShapes: VectorShape[] = [];
          touchedRegions.forEach((reg, idx) => {
            const s = multiPolygonToVectorShape(
              reg.poly,
              reg.template,
              `Extracted ${idx + 1}`,
              paintOverride
            );
            if (s) extractedShapes.push(s);
          });
          applyClusterReplacement(
            affectedIds,
            [...keptShapes, ...extractedShapes],
            extractedShapes.map((s) => s.id)
          );
        } else if (effectiveMode === 'intersect') {
          const touchedShapes = allShapesWithLayer
            .filter((x) => dragMode.touchedIds.includes(x.shape.id))
            .map((x) => x.shape);
          if (touchedShapes.length >= 2) {
            const inter = booleanOpShapes(touchedShapes, 'intersect');
            if (inter) {
              const styled = paintOverride ? { ...inter, fill: { ...paintOverride } } : inter;
              applyClusterReplacement(
                new Set(touchedShapes.map((s) => s.id)),
                [styled],
                [styled.id]
              );
            }
          } else if (touchedRegions[0].sourceShapeIds.length >= 2) {
            const interShape = multiPolygonToVectorShape(
              touchedRegions[0].poly,
              touchedRegions[0].template,
              'Intersected Region',
              paintOverride
            );
            if (interShape) {
              applyClusterReplacement(affectedIds, [interShape], [interShape.id]);
            }
          }
        } else {
          // Merge mode (+)
          if (touchedRegions.length >= 2 || clusterRegions.length >= 2) {
            let mergedPoly = touchedRegions[0].poly;
            for (let i = 1; i < touchedRegions.length; i++) {
              try {
                mergedPoly = polygonClipping.union(mergedPoly, touchedRegions[i].poly);
              } catch {
                // fallback continue
              }
            }
            const mergedShape = multiPolygonToVectorShape(
              mergedPoly,
              touchedRegions[0].template,
              'Merged Shape',
              paintOverride
            );
            const keptShapes: VectorShape[] = [];
            untouchedRegions.forEach((reg, idx) => {
              const s = multiPolygonToVectorShape(reg.poly, reg.template, `Part ${idx + 1}`);
              if (s) keptShapes.push(s);
            });
            if (mergedShape) {
              applyClusterReplacement(
                affectedIds,
                [...keptShapes, mergedShape],
                [mergedShape.id]
              );
            }
          } else if (sbPaintFill) {
            const painted = multiPolygonToVectorShape(
              touchedRegions[0].poly,
              touchedRegions[0].template,
              touchedRegions[0].template.name,
              paintOverride
            );
            if (painted) {
              applyClusterReplacement(affectedIds, [painted], [painted.id]);
            }
          }
        }
      }
    } else if (dragMode.kind === 'draw-shape') {
      const { startDoc, currentDoc, tool } = dragMode;
      let x = Math.min(startDoc.x, currentDoc.x);
      let y = Math.min(startDoc.y, currentDoc.y);
      let w = Math.abs(currentDoc.x - startDoc.x);
      let h = Math.abs(currentDoc.y - startDoc.y);

      if (w < 6 && h < 6) {
        w = 140;
        h = 140;
        x = startDoc.x - w / 2;
        y = startDoc.y - h / 2;
      } else if (shiftPressed || e.shiftKey) {
        const size = Math.max(w, h);
        w = size;
        h = size;
      }

      if (tool === 'line') {
        const endPt =
          Math.hypot(currentDoc.x - startDoc.x, currentDoc.y - startDoc.y) < 6
            ? { x: startDoc.x + 160, y: startDoc.y }
            : currentDoc;
        appendShapeToActiveLayer({
          id: uid('shape'),
          name: 'Line Segment',
          kind: 'line',
          visible: true,
          locked: false,
          x: Math.min(startDoc.x, endPt.x),
          y: Math.min(startDoc.y, endPt.y),
          width: Math.max(1, Math.abs(endPt.x - startDoc.x)),
          height: Math.max(1, Math.abs(endPt.y - startDoc.y)),
          lineStart: startDoc,
          lineEnd: endPt,
          rotation: 0,
          opacity: 1,
          blendMode: 'normal',
          fill: { ...defaultFill(activeFillColor), type: 'none' },
          stroke: defaultStroke(true, activeStrokeColor, 4),
        });
      } else {
        const kindLabel =
          tool === 'rect' ? 'Rectangle' : tool === 'ellipse' ? 'Ellipse' : 'Polygon';
        appendShapeToActiveLayer({
          id: uid('shape'),
          name: kindLabel,
          kind: tool,
          visible: true,
          locked: false,
          x,
          y,
          width: w,
          height: h,
          rotation: 0,
          opacity: 1,
          blendMode: 'normal',
          cornerRadius: tool === 'rect' ? 8 : undefined,
          sides: tool === 'polygon' ? 5 : undefined,
          innerRadiusRatio: tool === 'polygon' ? 0.45 : undefined,
          fill: defaultFill(activeFillColor),
          stroke: defaultStroke(activeStrokeEnabled, activeStrokeColor, 2),
        });
      }
      onSelectTool('select');
    } else if (dragMode.kind === 'draw-pencil') {
      if (dragMode.points.length >= 2) {
        const pathPts = smoothPolylineToPath(dragMode.points, 3.2 / zoom);
        const temp: VectorShape = {
          id: uid('shape'),
          name: 'Freehand Path',
          kind: 'path',
          visible: true,
          locked: false,
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          points: pathPts,
          closed: false,
          rotation: 0,
          opacity: 1,
          blendMode: 'normal',
          fill: { ...defaultFill(activeFillColor), type: 'none' },
          stroke: defaultStroke(true, activeStrokeColor, 4),
        };
        const b = getShapeBounds(temp);
        appendShapeToActiveLayer({ ...temp, x: b.x, y: b.y, width: b.width, height: b.height });
      }
    } else if (dragMode.kind === 'draw-knife') {
      if (dragMode.points.length >= 2) {
        const slicedIds: string[] = [];
        let didSlice = false;
        const preferSelected = selectedShapeIds.length > 0;

        const runSlicePass = (onlySelected: boolean) => {
          const nextLayers = document.layers.map((layer) => {
            if (!layer.visible || layer.locked) return layer;
            const nextShapes: VectorShape[] = [];
            for (const s of layer.shapes) {
              if (!s.visible || s.locked || (onlySelected && !selectedShapeIds.includes(s.id))) {
                nextShapes.push(s);
                continue;
              }
              const pieces = sliceShapeWithKnife(s, dragMode.points);
              if (pieces && pieces.length > 0) {
                didSlice = true;
                nextShapes.push(...pieces);
                pieces.forEach((p) => slicedIds.push(p.id));
              } else {
                nextShapes.push(s);
              }
            }
            return { ...layer, shapes: nextShapes };
          });
          return nextLayers;
        };

        let finalLayers = runSlicePass(preferSelected);
        if (!didSlice && preferSelected) {
          finalLayers = runSlicePass(false);
        }

        if (didSlice) {
          onCommitDocument({ ...document, layers: finalLayers });
          onSelectShapes(slicedIds);
        }
      }
    } else if (dragMode.kind === 'corner-fillet') {
      if (dragMode.lastRadius >= 1.5) {
        onCommitDocument(document);
        setSelectedNodeIdx(null);
      } else {
        onLiveUpdateDocument(dragMode.initialDoc);
      }
    } else if (
      dragMode.kind === 'move' ||
      dragMode.kind === 'resize' ||
      dragMode.kind === 'rotate' ||
      dragMode.kind === 'node-point' ||
      dragMode.kind === 'node-handle' ||
      dragMode.kind === 'gradient-draw' ||
      dragMode.kind === 'gradient-handle' ||
      dragMode.kind === 'gradient-stop' ||
      dragMode.kind === 'mesh-node' ||
      dragMode.kind === 'guide-drag'
    ) {
      onCommitDocument(document);
    }

    setDragMode({ kind: 'none' });
  };

  const startResize = (e: React.PointerEvent, handle: string) => {
    e.stopPropagation();
    if (!selectionBounds) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragMode({
      kind: 'resize',
      handle,
      startBox: selectionBounds,
      startDoc: clientToDoc(e.clientX, e.clientY),
      initialDoc: document,
      targetIds: selectedShapeIds,
    });
  };

  const startRotate = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!selectionBounds || selectedShapes.length !== 1) return;
    const docPt = clientToDoc(e.clientX, e.clientY);
    const center = {
      x: selectionBounds.x + selectionBounds.width / 2,
      y: selectionBounds.y + selectionBounds.height / 2,
    };
    const startAngle = (Math.atan2(docPt.y - center.y, docPt.x - center.x) * 180) / Math.PI;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragMode({
      kind: 'rotate',
      center,
      startAngle,
      initialRotation: selectedShapes[0].rotation,
      initialDoc: document,
      targetId: selectedShapes[0].id,
    });
  };

  const toggleNodeType = (shapeId: string, ptIdx: number) => {
    const nextLayers = document.layers.map((layer) => ({
      ...layer,
      shapes: layer.shapes.map((s) => {
        if (s.id !== shapeId || !s.points) return s;
        const pts = s.points.map((pt, i) => {
          if (i !== ptIdx) return pt;
          if (pt.type === 'smooth') {
            return { ...pt, type: 'corner' as const, inHandle: null, outHandle: null };
          }
          const prev = s.points![(i - 1 + s.points!.length) % s.points!.length];
          const next = s.points![(i + 1) % s.points!.length];
          const vx = (next.x - prev.x) * 0.2;
          const vy = (next.y - prev.y) * 0.2;
          return {
            ...pt,
            type: 'smooth' as const,
            inHandle: { x: pt.x - vx, y: pt.y - vy },
            outHandle: { x: pt.x + vx, y: pt.y + vy },
          };
        });
        return { ...s, points: pts };
      }),
    }));
    onCommitDocument({ ...document, layers: nextLayers });
  };

  const deleteSelectedNode = () => {
    if (selectedShapes.length !== 1 || selectedNodeIdx === null) return;
    const target = selectedShapes[0];
    if (target.kind !== 'path' || !target.points || target.points.length <= 2) return;
    const nextPts = target.points.filter((_, i) => i !== selectedNodeIdx);
    const nextLayers = document.layers.map((layer) => ({
      ...layer,
      shapes: layer.shapes.map((s) => {
        if (s.id !== target.id) return s;
        const b = getShapeBounds({ ...s, points: nextPts });
        return { ...s, points: nextPts, x: b.x, y: b.y, width: b.width, height: b.height };
      }),
    }));
    onCommitDocument({ ...document, layers: nextLayers });
    setSelectedNodeIdx(null);
  };

  const addCornerOnSelectedSegment = () => {
    if (selectedShapes.length !== 1) return;
    const target = selectedShapes[0];
    if (target.kind !== 'path' || !target.points || target.points.length < 2) return;
    const idx = selectedNodeIdx ?? 0;
    const nextIdx = (idx + 1) % target.points.length;
    const p0 = target.points[idx];
    const p1 = target.points[nextIdx];
    const newCorner: PathPoint = {
      id: uid('pt'),
      x: round2((p0.x + p1.x) / 2),
      y: round2((p0.y + p1.y) / 2),
      inHandle: null,
      outHandle: null,
      type: 'corner',
    };
    const insertAt = idx + 1;
    const nextPts = [
      ...target.points.slice(0, insertAt),
      newCorner,
      ...target.points.slice(insertAt),
    ];
    onCommitDocument({
      ...document,
      layers: document.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) => {
          if (s.id !== target.id) return s;
          const b = getShapeBounds({ ...s, points: nextPts });
          return { ...s, points: nextPts, x: b.x, y: b.y, width: b.width, height: b.height };
        }),
      })),
    });
    setSelectedNodeIdx(insertAt);
  };

  const applyRoundCorner = (radius: number) => {
    if (selectedShapes.length !== 1 || selectedNodeIdx === null) return;
    const target = selectedShapes[0];
    if (target.kind !== 'path' || !target.points || target.points.length < 3) return;
    const roundedPts = roundPathCorner(
      target.points,
      selectedNodeIdx,
      radius,
      target.closed ?? true
    );
    if (roundedPts === target.points) return;
    onCommitDocument({
      ...document,
      layers: document.layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((s) => {
          if (s.id !== target.id) return s;
          const b = getShapeBounds({ ...s, points: roundedPts });
          return { ...s, points: roundedPts, x: b.x, y: b.y, width: b.width, height: b.height };
        }),
      })),
    });
    setSelectedNodeIdx(null);
  };

  // Adaptive ruler ticks computation
  const rulerStep = pickRulerStep(zoom);
  const xTicks = useMemo(() => {
    if (!workspace.showRulers) return [];
    const docStart = Math.floor((-pan.x / zoom) / rulerStep) * rulerStep - rulerStep;
    const docEnd = Math.ceil(((viewportSize.w - pan.x) / zoom) / rulerStep) * rulerStep + rulerStep;
    const list: number[] = [];
    for (let v = docStart; v <= docEnd && list.length < 80; v += rulerStep) {
      list.push(v);
    }
    return list;
  }, [workspace.showRulers, pan.x, zoom, rulerStep, viewportSize.w]);

  const yTicks = useMemo(() => {
    if (!workspace.showRulers) return [];
    const docStart = Math.floor((-pan.y / zoom) / rulerStep) * rulerStep - rulerStep;
    const docEnd = Math.ceil(((viewportSize.h - pan.y) / zoom) / rulerStep) * rulerStep + rulerStep;
    const list: number[] = [];
    for (let v = docStart; v <= docEnd && list.length < 80; v += rulerStep) {
      list.push(v);
    }
    return list;
  }, [workspace.showRulers, pan.y, zoom, rulerStep, viewportSize.h]);

  const cursorClass =
    spacePressed || activeTool === 'hand' || dragMode.kind === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'pen' ||
        activeTool === 'pencil' ||
        activeTool === 'knife' ||
        activeTool === 'rect' ||
        activeTool === 'ellipse' ||
        activeTool === 'polygon' ||
        activeTool === 'line' ||
        activeTool === 'shape-builder' ||
        activeTool === 'gradient' ||
        activeTool === 'eyedropper'
      ? 'cursor-crosshair'
      : activeTool === 'text'
      ? 'cursor-text'
      : 'cursor-default';

  const handleSize = 8 / zoom;
  const nodeShape =
    activeTool === 'node' && selectedShapes.length === 1 ? selectedShapes[0] : null;
  const gradientShape =
    activeTool === 'gradient' && selectedShapes.length === 1 ? selectedShapes[0] : null;
  const meshShape =
    activeTool === 'mesh' && selectedShapes.length === 1 ? selectedShapes[0] : null;

  const activeEffectiveSBMode: ShapeBuilderMode = altPressed ? 'subtract' : shapeBuilderMode;

  return (
    <div
      ref={viewportRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ touchAction: 'none' }}
      className={`relative flex-1 h-full overflow-hidden bg-[#ECEEF2] dark:bg-[#111215] select-none ${cursorClass}`}
    >
      {/* Adaptive Precision Rulers with Drag-Out Guides & Cursor Tracker */}
      {workspace.showRulers && (
        <>
          {/* Top Horizontal Ruler */}
          <div
            onPointerDown={(e) => startNewGuideFromRuler(e, 'y')}
            title="Drag down to add Horizontal Guide"
            className="absolute top-0 left-5 right-0 h-5 bg-white/95 dark:bg-[#17191D]/95 border-b border-zinc-200 dark:border-zinc-800 z-20 overflow-hidden cursor-row-resize"
          >
            {xTicks.map((val) => {
              const px = val * zoom + pan.x - 20;
              return (
                <div
                  key={val}
                  style={{ transform: `translateX(${px}px)` }}
                  className="absolute top-0 h-full pointer-events-none"
                >
                  <div className="h-full border-l border-zinc-300 dark:border-zinc-700 pl-1 text-[9px] font-mono text-zinc-500 dark:text-zinc-400 leading-4">
                    {val}
                  </div>
                  {/* Sub-ticks */}
                  {[0.25, 0.5, 0.75].map((frac) => (
                    <div
                      key={frac}
                      style={{ left: rulerStep * frac * zoom }}
                      className="absolute bottom-0 h-1.5 border-l border-zinc-300/60 dark:border-zinc-700/60"
                    />
                  ))}
                </div>
              );
            })}
            {/* Cursor Hairline */}
            <div
              style={{ transform: `translateX(${cursorDoc.x * zoom + pan.x - 20}px)` }}
              className="absolute top-0 bottom-0 w-px bg-blue-500 pointer-events-none"
            />
          </div>

          {/* Left Vertical Ruler */}
          <div
            onPointerDown={(e) => startNewGuideFromRuler(e, 'x')}
            title="Drag right to add Vertical Guide"
            className="absolute top-5 left-0 bottom-0 w-5 bg-white/95 dark:bg-[#17191D]/95 border-r border-zinc-200 dark:border-zinc-800 z-20 overflow-hidden cursor-col-resize"
          >
            {yTicks.map((val) => {
              const py = val * zoom + pan.y - 20;
              return (
                <div
                  key={val}
                  style={{ transform: `translateY(${py}px)` }}
                  className="absolute left-0 w-full pointer-events-none"
                >
                  <div className="w-full border-t border-zinc-300 dark:border-zinc-700 pt-0.5 text-[9px] font-mono text-zinc-500 dark:text-zinc-400 [writing-mode:vertical-rl] rotate-180 px-0.5">
                    {val}
                  </div>
                  {[0.25, 0.5, 0.75].map((frac) => (
                    <div
                      key={frac}
                      style={{ top: rulerStep * frac * zoom }}
                      className="absolute right-0 w-1.5 border-t border-zinc-300/60 dark:border-zinc-700/60"
                    />
                  ))}
                </div>
              );
            })}
            <div
              style={{ transform: `translateY(${cursorDoc.y * zoom + pan.y - 20}px)` }}
              className="absolute left-0 right-0 h-px bg-blue-500 pointer-events-none"
            />
          </div>

          {/* Ruler Corner */}
          <div className="absolute top-0 left-0 w-5 h-5 bg-white dark:bg-[#17191D] border-r border-b border-zinc-200 dark:border-zinc-800 z-20 flex items-center justify-center text-[8px] font-mono text-zinc-400">
            px
          </div>
        </>
      )}

      {/* Selection Quick-Action Bar */}
      {activeTool === 'select' && selectedShapes.length > 0 && dragMode.kind === 'none' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            workspace.showRulers ? 'top-7' : 'top-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1 rounded-xl bg-white/95 dark:bg-[#1E2026]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-700 shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto`}
        >
          <span className="text-[11px] font-mono text-zinc-500 px-1.5 whitespace-nowrap">
            {selectedShapes.length} selected
          </span>
          {selectedShapes.length >= 2 && onQuickBooleanOp && (
            <>
              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700" />
              <button
                type="button"
                onClick={() => onQuickBooleanOp('union')}
                className="px-2 py-1 rounded-md text-xs font-medium bg-blue-600 text-white hover:bg-blue-500 whitespace-nowrap"
              >
                Unite
              </button>
              <button
                type="button"
                onClick={() => onQuickBooleanOp('subtract')}
                className="px-2 py-1 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 whitespace-nowrap"
              >
                Subtract
              </button>
              <button
                type="button"
                onClick={() => onQuickBooleanOp('divide')}
                className="px-2 py-1 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 whitespace-nowrap"
              >
                Divide
              </button>
              <button
                type="button"
                onClick={() => onSelectTool('shape-builder')}
                className="px-2 py-1 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-blue-600 dark:text-blue-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 whitespace-nowrap"
              >
                Builder
              </button>
            </>
          )}
          {selectedShapes.length === 1 && selectedShapes[0].kind === 'path' && (
            <>
              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700" />
              <button
                type="button"
                onClick={() => onSelectTool('node')}
                className="px-2 py-1 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 whitespace-nowrap"
              >
                Edit Nodes
              </button>
            </>
          )}
          <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700" />
          {onQuickDuplicate && (
            <button
              type="button"
              onClick={onQuickDuplicate}
              className="px-2 py-1 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              Duplicate
            </button>
          )}
          {onQuickDelete && (
            <button
              type="button"
              onClick={onQuickDelete}
              className="px-2 py-1 rounded-md text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 whitespace-nowrap"
            >
              Delete
            </button>
          )}
        </div>
      )}

      {/* Contextual Floating Tool Action Bars */}
      {activeTool === 'shape-builder' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            workspace.showRulers ? 'top-7' : 'top-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#1E2026]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-700 shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto`}
        >
          <div className="flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 shrink-0">
            {(
              [
                { id: 'merge' as const, label: 'Merge (+)', activeCls: 'bg-blue-600 text-white' },
                { id: 'subtract' as const, label: 'Erase (−)', activeCls: 'bg-rose-600 text-white' },
                { id: 'extract' as const, label: 'Extract', activeCls: 'bg-emerald-600 text-white' },
                { id: 'intersect' as const, label: 'Intersect', activeCls: 'bg-violet-600 text-white' },
              ] as const
            ).map((modeBtn) => (
              <button
                key={modeBtn.id}
                type="button"
                onClick={() => setShapeBuilderMode(modeBtn.id)}
                className={`px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeEffectiveSBMode === modeBtn.id
                    ? modeBtn.activeCls
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {modeBtn.label}
              </button>
            ))}
          </div>

          <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700 shrink-0" />

          <button
            type="button"
            onClick={() => setSbPaintFill((v) => !v)}
            title="Paint newly built or extracted regions with active fill color"
            className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              sbPaintFill
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/40"
              style={{ backgroundColor: activeFillColor }}
            />
            <span>Paint</span>
          </button>

          {shapeBuilderRegions.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                if (selectedShapes.length >= 2 && onQuickBooleanOp) {
                  onQuickBooleanOp('divide');
                  return;
                }
                const targetIds = new Set(shapeBuilderCandidates.map((s) => s.id));
                const pieces: VectorShape[] = [];
                shapeBuilderRegions.forEach((reg, idx) => {
                  const s = multiPolygonToVectorShape(
                    reg.poly,
                    reg.template,
                    `Piece ${idx + 1}`
                  );
                  if (s) pieces.push(s);
                });
                if (pieces.length > 0) {
                  let inserted = false;
                  const nextLayers = document.layers.map((layer) => {
                    const had = layer.shapes.some((s) => targetIds.has(s.id));
                    const filtered = layer.shapes.filter((s) => !targetIds.has(s.id));
                    if (had && !inserted) {
                      inserted = true;
                      return { ...layer, shapes: [...filtered, ...pieces] };
                    }
                    return { ...layer, shapes: filtered };
                  });
                  onCommitDocument({ ...document, layers: nextLayers });
                  onSelectShapes(pieces.map((p) => p.id));
                }
              }}
              title="Divide all overlapping regions into separate shapes"
              className="px-2 py-1 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-blue-600 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Divide All
            </button>
          )}
        </div>
      )}

      {activeTool === 'gradient' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            workspace.showRulers ? 'top-7' : 'top-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-[#1E2026]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-700 shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto`}
        >
          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
            Gradient
          </span>
          <div className="flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
            {(['linear', 'radial'] as const).map((gt) => (
              <button
                key={gt}
                type="button"
                onClick={() => {
                  setGradientTypeDraft(gt);
                  if (gradientShape) {
                    onCommitDocument({
                      ...document,
                      layers: document.layers.map((l) => ({
                        ...l,
                        shapes: l.shapes.map((s) =>
                          s.id === gradientShape.id
                            ? { ...s, fill: { ...s.fill, type: gt } }
                            : s
                        ),
                      })),
                    });
                  }
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize ${
                  (gradientShape?.fill.type === 'radial' ||
                    gradientShape?.fill.type === 'linear'
                    ? gradientShape.fill.type
                    : gradientTypeDraft) === gt
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {gt}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-[11px] text-zinc-400">
            Drag across object or move handles
          </span>
        </div>
      )}

      {activeTool === 'mesh' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            workspace.showRulers ? 'top-7' : 'top-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-[#1E2026]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-700 shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto`}
        >
          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
            Mesh
          </span>
          {meshShape && meshShape.fill.type === 'mesh' && meshShape.fill.mesh ? (
            <>
              <div className="flex items-center gap-1">
                {[2, 3, 4].map((dim) => (
                  <button
                    key={dim}
                    type="button"
                    onClick={() => {
                      const nextMesh = resizeMeshGrid(meshShape.fill.mesh!, dim, dim);
                      onCommitDocument({
                        ...document,
                        layers: document.layers.map((l) => ({
                          ...l,
                          shapes: l.shapes.map((s) =>
                            s.id === meshShape.id
                              ? { ...s, fill: { ...s.fill, mesh: nextMesh } }
                              : s
                          ),
                        })),
                      });
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-mono ${
                      meshShape.fill.mesh?.rows === dim
                        ? 'bg-blue-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {dim}×{dim}
                  </button>
                ))}
              </div>
              {selectedMeshNodeIndex !== null &&
                meshShape.fill.mesh.points[selectedMeshNodeIndex] && (
                  <label className="flex items-center gap-1.5 pl-1 border-l border-zinc-200 dark:border-zinc-700 cursor-pointer">
                    <input
                      type="color"
                      value={meshShape.fill.mesh.points[selectedMeshNodeIndex].color}
                      onChange={(e) => {
                        const hex = e.target.value;
                        onCommitDocument({
                          ...document,
                          layers: document.layers.map((l) => ({
                            ...l,
                            shapes: l.shapes.map((s) => {
                              if (s.id !== meshShape.id || !s.fill.mesh) return s;
                              return {
                                ...s,
                                fill: {
                                  ...s.fill,
                                  mesh: {
                                    ...s.fill.mesh,
                                    points: s.fill.mesh.points.map((mp, idx) =>
                                      idx === selectedMeshNodeIndex ? { ...mp, color: hex } : mp
                                    ),
                                  },
                                },
                              };
                            }),
                          })),
                        });
                      }}
                      className="w-6 h-6 rounded border border-zinc-300 cursor-pointer bg-transparent p-0"
                    />
                    <span className="text-[10px] font-mono text-zinc-500">
                      {formatCmyk(meshShape.fill.mesh.points[selectedMeshNodeIndex].color)}
                    </span>
                  </label>
                )}
            </>
          ) : (
            <span className="text-[11px] text-zinc-400">
              Click any shape to initialize a 2D Mesh Gradient
            </span>
          )}
        </div>
      )}

      {activeTool === 'pen' && penPoints.length > 0 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            workspace.showRulers ? 'top-7' : 'top-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#1E2026]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-700 shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto`}
        >
          <span className="text-[11px] font-mono text-zinc-500 px-1.5">
            {penPoints.length} pts
          </span>
          {penPoints.length >= 3 && (
            <button
              type="button"
              onClick={() => finalizePenPath(true)}
              className="px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 text-white hover:bg-blue-500"
            >
              Close Path
            </button>
          )}
          {penPoints.length >= 2 && (
            <button
              type="button"
              onClick={() => finalizePenPath(false)}
              className="px-2.5 py-1 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              Finish Open
            </button>
          )}
          <button
            type="button"
            onClick={() => setPenPoints([])}
            className="px-2 py-1 rounded-md text-xs font-medium text-zinc-500 hover:text-red-500"
          >
            Cancel
          </button>
        </div>
      )}

      {activeTool === 'knife' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            workspace.showRulers ? 'top-7' : 'top-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#1E2026]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-700 shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto`}
        >
          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
            Knife
          </span>
          <div className="flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 shrink-0">
            {(['freehand', 'straight'] as const).map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setKnifeMode(km)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  knifeMode === km
                    ? 'bg-rose-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {km}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-[11px] text-zinc-400 whitespace-nowrap">
            Drag across shapes to slice · Shift for straight
          </span>
        </div>
      )}

      {nodeShape && nodeShape.kind !== 'path' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            workspace.showRulers ? 'top-7' : 'top-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-[#1E2026]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-700 shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto`}
        >
          <span className="text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
            Convert {nodeShape.kind} to editable corners & nodes?
          </span>
          <button
            type="button"
            onClick={() => {
              const converted = convertShapeToPath(nodeShape);
              onCommitDocument({
                ...document,
                layers: document.layers.map((l) => ({
                  ...l,
                  shapes: l.shapes.map((s) => (s.id === nodeShape.id ? converted : s)),
                })),
              });
            }}
            className="px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 text-white hover:bg-blue-500 whitespace-nowrap"
          >
            Convert to Path
          </button>
        </div>
      )}

      {nodeShape && nodeShape.kind === 'path' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            workspace.showRulers ? 'top-7' : 'top-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#1E2026]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-700 shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto`}
        >
          <button
            type="button"
            onClick={addCornerOnSelectedSegment}
            title="Insert a new corner point on the path"
            className="px-2 py-1 rounded-md text-xs font-medium bg-blue-600 text-white hover:bg-blue-500 whitespace-nowrap"
          >
            + Add Corner
          </button>
          {selectedNodeIdx !== null && nodeShape.points?.[selectedNodeIdx] ? (
            <>
              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700 shrink-0" />
              <button
                type="button"
                onClick={() => toggleNodeType(nodeShape.id, selectedNodeIdx)}
                className="px-2 py-1 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 whitespace-nowrap"
              >
                {nodeShape.points[selectedNodeIdx].type === 'smooth' ? 'Make Corner' : 'Make Smooth'}
              </button>
              {nodeShape.points.length >= 3 &&
                nodeShape.points[selectedNodeIdx].type === 'corner' && (
                  <div className="flex items-center gap-1.5 pl-1 border-l border-zinc-200 dark:border-zinc-700">
                    <span className="text-[11px] text-zinc-500 whitespace-nowrap">Radius</span>
                    <input
                      type="range"
                      min={4}
                      max={64}
                      value={cornerRadiusDraft}
                      onChange={(e) => setCornerRadiusDraft(Number(e.target.value))}
                      className="w-16 accent-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => applyRoundCorner(cornerRadiusDraft)}
                      className="px-2 py-1 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white whitespace-nowrap"
                    >
                      Round {cornerRadiusDraft}px
                    </button>
                  </div>
                )}
              {nodeShape.points.length > 2 && (
                <button
                  type="button"
                  onClick={deleteSelectedNode}
                  className="px-2 py-1 rounded-md text-xs font-medium text-red-500 hover:bg-red-500/10 whitespace-nowrap"
                >
                  Delete
                </button>
              )}
            </>
          ) : (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1 whitespace-nowrap">
              Click any edge to add corner · Select corner to round
            </span>
          )}
        </div>
      )}

      {/* Transformed Artboard + Vector SVG Stage */}
      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
          width: document.artboard.width,
          height: document.artboard.height,
          filter: workspace.cmykProofing ? 'saturate(0.86) contrast(0.96)' : undefined,
        }}
        className={`relative shadow-[0_12px_48px_rgba(0,0,0,0.28)] ${
          document.artboard.background === 'transparent' ? 'checkerboard-bg' : ''
        }`}
      >
        <svg
          width={document.artboard.width}
          height={document.artboard.height}
          viewBox={`0 0 ${document.artboard.width} ${document.artboard.height}`}
          style={{ isolation: 'isolate', overflow: 'visible' }}
          className="block"
        >
          <defs>
            {allShapesWithLayer.map(({ shape }) => {
              if (shape.fill.type === 'linear') {
                const { x1, y1, x2, y2 } = resolveLinearGradientCoords(shape.fill);
                return (
                  <linearGradient
                    key={`grad_${shape.id}`}
                    id={`canvas_grad_${shape.id}`}
                    x1={`${round2(x1)}%`}
                    y1={`${round2(y1)}%`}
                    x2={`${round2(x2)}%`}
                    y2={`${round2(y2)}%`}
                  >
                    {shape.fill.gradientStops.map((stop, idx) => (
                      <stop
                        key={idx}
                        offset={`${stop.offset}%`}
                        stopColor={stop.color}
                        stopOpacity={stop.opacity ?? 1}
                      />
                    ))}
                  </linearGradient>
                );
              }
              if (shape.fill.type === 'radial') {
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
                return (
                  <radialGradient
                    key={`grad_${shape.id}`}
                    id={`canvas_grad_${shape.id}`}
                    cx={`${round2(cxPct)}%`}
                    cy={`${round2(cyPct)}%`}
                    r={`${round2(rPct)}%`}
                  >
                    {shape.fill.gradientStops.map((stop, idx) => (
                      <stop
                        key={idx}
                        offset={`${stop.offset}%`}
                        stopColor={stop.color}
                        stopOpacity={stop.opacity ?? 1}
                      />
                    ))}
                  </radialGradient>
                );
              }
              if (shape.fill.type === 'mesh' && shape.fill.mesh) {
                const b = getShapeBounds(shape);
                const dataUrl = renderMeshToDataUrl(shape.fill.mesh, 128);
                return (
                  <pattern
                    key={`mesh_${shape.id}`}
                    id={`canvas_mesh_${shape.id}`}
                    patternUnits="objectBoundingBox"
                    width="1"
                    height="1"
                  >
                    <image
                      href={dataUrl}
                      width={Math.max(1, b.width)}
                      height={Math.max(1, b.height)}
                      preserveAspectRatio="none"
                    />
                  </pattern>
                );
              }
              return null;
            })}

            {workspace.showGrid && (
              <>
                <pattern
                  id="studio_grid_minor"
                  width={workspace.gridSize}
                  height={workspace.gridSize}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d={`M ${workspace.gridSize} 0 L 0 0 0 ${workspace.gridSize}`}
                    fill="none"
                    stroke="rgba(148,163,184,0.14)"
                    strokeWidth={0.9 / zoom}
                  />
                </pattern>
                <pattern
                  id="studio_grid_major"
                  width={workspace.gridSize * 4}
                  height={workspace.gridSize * 4}
                  patternUnits="userSpaceOnUse"
                >
                  <rect
                    width={workspace.gridSize * 4}
                    height={workspace.gridSize * 4}
                    fill="url(#studio_grid_minor)"
                  />
                  <path
                    d={`M ${workspace.gridSize * 4} 0 L 0 0 0 ${workspace.gridSize * 4}`}
                    fill="none"
                    stroke="rgba(148,163,184,0.28)"
                    strokeWidth={1.1 / zoom}
                  />
                </pattern>
              </>
            )}
          </defs>

          {/* Artboard Surface */}
          {document.artboard.background !== 'transparent' && (
            <rect
              x={0}
              y={0}
              width={document.artboard.width}
              height={document.artboard.height}
              fill={document.artboard.background}
            />
          )}

          {/* Rendered Layers & Shapes */}
          {document.layers.map((layer) => {
            if (!layer.visible) return null;
            return (
              <g
                key={layer.id}
                opacity={layer.opacity}
                style={{ mixBlendMode: layer.blendMode }}
              >
                {layer.shapes.map((shape) => {
                  if (!shape.visible) return null;
                  const fillAttr =
                    shape.fill.type === 'none'
                      ? 'none'
                      : shape.fill.type === 'solid'
                      ? shape.fill.color
                      : shape.fill.type === 'mesh'
                      ? `url(#canvas_mesh_${shape.id})`
                      : `url(#canvas_grad_${shape.id})`;

                  const strokeAttrs = shape.stroke.enabled
                    ? {
                        stroke: shape.stroke.color,
                        strokeWidth: shape.stroke.width,
                        strokeLinecap: shape.stroke.cap,
                        strokeLinejoin: shape.stroke.join,
                        strokeDasharray: shape.stroke.dashArray || undefined,
                      }
                    : { stroke: 'none' };

                  const b = getShapeBounds(shape);
                  const cx = b.x + b.width / 2;
                  const cy = b.y + b.height / 2;
                  const transform = shape.rotation
                    ? `rotate(${shape.rotation} ${cx} ${cy})`
                    : undefined;
                  const style: React.CSSProperties = { mixBlendMode: shape.blendMode };

                  const onShapeDoubleClick = (ev: React.MouseEvent) => {
                    ev.stopPropagation();
                    if (shape.kind === 'path') {
                      onSelectShapes([shape.id]);
                      onSelectTool('node');
                    } else if (shape.kind === 'text') {
                      onSelectShapes([shape.id]);
                      setEditingTextId(shape.id);
                    }
                  };

                  if (shape.kind === 'rect') {
                    return (
                      <rect
                        key={shape.id}
                        x={shape.x}
                        y={shape.y}
                        width={shape.width}
                        height={shape.height}
                        rx={shape.cornerRadius ?? 0}
                        fill={fillAttr}
                        opacity={shape.opacity}
                        transform={transform}
                        style={style}
                        onDoubleClick={onShapeDoubleClick}
                        {...strokeAttrs}
                      />
                    );
                  }
                  if (shape.kind === 'ellipse') {
                    return (
                      <ellipse
                        key={shape.id}
                        cx={shape.x + shape.width / 2}
                        cy={shape.y + shape.height / 2}
                        rx={shape.width / 2}
                        ry={shape.height / 2}
                        fill={fillAttr}
                        opacity={shape.opacity}
                        transform={transform}
                        style={style}
                        onDoubleClick={onShapeDoubleClick}
                        {...strokeAttrs}
                      />
                    );
                  }
                  if (shape.kind === 'polygon') {
                    return (
                      <polygon
                        key={shape.id}
                        points={polygonToSvgPoints(shape)}
                        fill={fillAttr}
                        opacity={shape.opacity}
                        transform={transform}
                        style={style}
                        onDoubleClick={onShapeDoubleClick}
                        {...strokeAttrs}
                      />
                    );
                  }
                  if (shape.kind === 'line' && shape.lineStart && shape.lineEnd) {
                    return (
                      <line
                        key={shape.id}
                        x1={shape.lineStart.x}
                        y1={shape.lineStart.y}
                        x2={shape.lineEnd.x}
                        y2={shape.lineEnd.y}
                        opacity={shape.opacity}
                        transform={transform}
                        style={style}
                        {...strokeAttrs}
                      />
                    );
                  }
                  if (shape.kind === 'path' && shape.points) {
                    return (
                      <path
                        key={shape.id}
                        d={pointsToSvgD(shape.points, shape.closed, shape.subPaths)}
                        fill={fillAttr}
                        fillRule="evenodd"
                        opacity={shape.opacity}
                        transform={transform}
                        style={style}
                        onDoubleClick={onShapeDoubleClick}
                        {...strokeAttrs}
                      />
                    );
                  }
                  if (shape.kind === 'text') {
                    const fs = shape.fontSize ?? 48;
                    const anchor =
                      shape.textAlign === 'center'
                        ? 'middle'
                        : shape.textAlign === 'right'
                        ? 'end'
                        : 'start';
                    const tx =
                      shape.textAlign === 'center'
                        ? shape.x + b.width / 2
                        : shape.textAlign === 'right'
                        ? shape.x + b.width
                        : shape.x;
                    return (
                      <text
                        key={shape.id}
                        x={tx}
                        y={shape.y + fs}
                        fontFamily={shape.fontFamily ?? 'Plus Jakarta Sans, sans-serif'}
                        fontSize={fs}
                        fontWeight={shape.fontWeight ?? '600'}
                        letterSpacing={shape.letterSpacing ?? 0}
                        textAnchor={anchor}
                        fill={fillAttr}
                        opacity={shape.opacity}
                        transform={transform}
                        style={style}
                        onDoubleClick={onShapeDoubleClick}
                        {...strokeAttrs}
                      >
                        {shape.text}
                      </text>
                    );
                  }
                  return null;
                })}
              </g>
            );
          })}

          {/* Major / Minor Grid Overlay */}
          {workspace.showGrid && (
            <rect
              x={0}
              y={0}
              width={document.artboard.width}
              height={document.artboard.height}
              fill="url(#studio_grid_major)"
              pointerEvents="none"
            />
          )}

          {/* Custom Ruler Guides */}
          {workspace.showGuides &&
            document.guides.map((g) => {
              const isX = g.axis === 'x';
              return (
                <g key={g.id}>
                  <line
                    x1={isX ? g.position : -400}
                    y1={isX ? -400 : g.position}
                    x2={isX ? g.position : document.artboard.width + 400}
                    y2={isX ? document.artboard.height + 400 : g.position}
                    stroke="#06b6d4"
                    strokeWidth={1.2 / zoom}
                    strokeDasharray={`${5 / zoom} ${4 / zoom}`}
                    pointerEvents="none"
                  />
                  {/* Interactive Guide Grab Target */}
                  <rect
                    x={isX ? g.position - 5 / zoom : 0}
                    y={isX ? 0 : g.position - 5 / zoom}
                    width={isX ? 10 / zoom : document.artboard.width}
                    height={isX ? document.artboard.height : 10 / zoom}
                    fill="transparent"
                    style={{ cursor: isX ? 'col-resize' : 'row-resize' }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onCommitDocument({
                        ...document,
                        guides: document.guides.filter((x) => x.id !== g.id),
                      });
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      setDragMode({
                        kind: 'guide-drag',
                        guideId: g.id,
                        axis: g.axis,
                        initialDoc: document,
                      });
                    }}
                  />
                </g>
              );
            })}

          {/* Smart Object Alignment Guides */}
          {smartGuides.x.map((gx, i) => (
            <line
              key={`sgx_${i}`}
              x1={gx}
              y1={0}
              x2={gx}
              y2={document.artboard.height}
              stroke="#ec4899"
              strokeWidth={1.2 / zoom}
              strokeDasharray={`${4 / zoom} ${3 / zoom}`}
              pointerEvents="none"
            />
          ))}
          {smartGuides.y.map((gy, i) => (
            <line
              key={`sgy_${i}`}
              x1={0}
              y1={gy}
              x2={document.artboard.width}
              y2={gy}
              stroke="#ec4899"
              strokeWidth={1.2 / zoom}
              strokeDasharray={`${4 / zoom} ${3 / zoom}`}
              pointerEvents="none"
            />
          ))}

          {/* Shape Builder Live Atomic Region & Scrub Previews */}
          {activeTool === 'shape-builder' && (() => {
            const sbColor =
              activeEffectiveSBMode === 'merge'
                ? '#3b82f6'
                : activeEffectiveSBMode === 'subtract'
                ? '#f43f5e'
                : activeEffectiveSBMode === 'extract'
                ? '#10b981'
                : '#8b5cf6';
            const sbFill =
              activeEffectiveSBMode === 'merge'
                ? 'rgba(59,130,246,0.24)'
                : activeEffectiveSBMode === 'subtract'
                ? 'rgba(244,63,94,0.24)'
                : activeEffectiveSBMode === 'extract'
                ? 'rgba(16,185,129,0.24)'
                : 'rgba(139,92,246,0.24)';

            const highlightedRegions =
              dragMode.kind === 'shape-builder'
                ? shapeBuilderRegions.filter((r) => dragMode.touchedRegionIds.includes(r.id))
                : hoveredSbRegion
                ? [hoveredSbRegion]
                : [];

            return (
              <g pointerEvents="none">
                {shapeBuilderRegions.map((reg) => (
                  <path
                    key={`sb_mesh_${reg.id}`}
                    d={reg.svgD}
                    fill="none"
                    stroke="rgba(148,163,184,0.45)"
                    strokeWidth={1 / zoom}
                    strokeDasharray={`${3 / zoom} ${3 / zoom}`}
                  />
                ))}
                {highlightedRegions.map((reg) => (
                  <path
                    key={`sb_hl_${reg.id}`}
                    d={reg.svgD}
                    fill={sbFill}
                    fillRule="evenodd"
                    stroke={sbColor}
                    strokeWidth={2 / zoom}
                  />
                ))}
                {dragMode.kind === 'shape-builder' && dragMode.points.length > 1 && (
                  <polyline
                    points={dragMode.points.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="none"
                    stroke={sbColor}
                    strokeWidth={3.5 / zoom}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </g>
            );
          })()}

          {/* On-Canvas Interactive Gradient Annotator */}
          {activeTool === 'gradient' &&
            gradientShape &&
            (gradientShape.fill.type === 'linear' || gradientShape.fill.type === 'radial') && (() => {
              const b = getShapeBounds(gradientShape);
              const gs = gradientShape.fill.gradientStart ?? { x: 0.15, y: 0.15 };
              const ge = gradientShape.fill.gradientEnd ?? { x: 0.85, y: 0.85 };
              const x1 = b.x + gs.x * b.width;
              const y1 = b.y + gs.y * b.height;
              const x2 = b.x + ge.x * b.width;
              const y2 = b.y + ge.y * b.height;

              return (
                <g>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#ffffff"
                    strokeWidth={3.5 / zoom}
                    pointerEvents="none"
                  />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#2563eb"
                    strokeWidth={1.6 / zoom}
                    pointerEvents="none"
                  />
                  {/* Stop Handles along the bar */}
                  {gradientShape.fill.gradientStops.map((stop, sIdx) => {
                    const t = stop.offset / 100;
                    const sx = x1 + (x2 - x1) * t;
                    const sy = y1 + (y2 - y1) * t;
                    return (
                      <circle
                        key={`gstop_${sIdx}`}
                        cx={sx}
                        cy={sy}
                        r={6 / zoom}
                        fill={stop.color}
                        stroke="#ffffff"
                        strokeWidth={2 / zoom}
                        className="cursor-ew-resize"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          (e.currentTarget as Element).setPointerCapture(e.pointerId);
                          setDragMode({
                            kind: 'gradient-stop',
                            shapeId: gradientShape.id,
                            stopIndex: sIdx,
                            initialDoc: document,
                          });
                        }}
                      />
                    );
                  })}
                  {/* Start Endpoint */}
                  <circle
                    cx={x1}
                    cy={y1}
                    r={7 / zoom}
                    fill="#ffffff"
                    stroke="#2563eb"
                    strokeWidth={2 / zoom}
                    className="cursor-move"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      setDragMode({
                        kind: 'gradient-handle',
                        shapeId: gradientShape.id,
                        endpoint: 'start',
                        initialDoc: document,
                      });
                    }}
                  />
                  {/* End Endpoint */}
                  <rect
                    x={x2 - 6 / zoom}
                    y={y2 - 6 / zoom}
                    width={12 / zoom}
                    height={12 / zoom}
                    fill="#2563eb"
                    stroke="#ffffff"
                    strokeWidth={2 / zoom}
                    className="cursor-move"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      setDragMode({
                        kind: 'gradient-handle',
                        shapeId: gradientShape.id,
                        endpoint: 'end',
                        initialDoc: document,
                      });
                    }}
                  />
                </g>
              );
            })()}

          {/* On-Canvas Interactive Mesh Gradient Grid & Draggable Color Nodes */}
          {activeTool === 'mesh' &&
            meshShape &&
            meshShape.fill.type === 'mesh' &&
            meshShape.fill.mesh && (() => {
              const b = getShapeBounds(meshShape);
              const mesh = meshShape.fill.mesh!;
              const ptXY = (idx: number) => {
                const mp = mesh.points[idx];
                return { x: b.x + mp.u * b.width, y: b.y + mp.v * b.height };
              };
              const lines: React.ReactNode[] = [];
              for (let r = 0; r < mesh.rows; r++) {
                for (let c = 0; c < mesh.cols; c++) {
                  const i = r * mesh.cols + c;
                  const p = ptXY(i);
                  if (c < mesh.cols - 1) {
                    const pr = ptXY(i + 1);
                    lines.push(
                      <line
                        key={`mh_${r}_${c}`}
                        x1={p.x}
                        y1={p.y}
                        x2={pr.x}
                        y2={pr.y}
                        stroke="rgba(37,99,235,0.75)"
                        strokeWidth={1.3 / zoom}
                        pointerEvents="none"
                      />
                    );
                  }
                  if (r < mesh.rows - 1) {
                    const pd = ptXY(i + mesh.cols);
                    lines.push(
                      <line
                        key={`mv_${r}_${c}`}
                        x1={p.x}
                        y1={p.y}
                        x2={pd.x}
                        y2={pd.y}
                        stroke="rgba(37,99,235,0.75)"
                        strokeWidth={1.3 / zoom}
                        pointerEvents="none"
                      />
                    );
                  }
                }
              }

              return (
                <g>
                  {lines}
                  {mesh.points.map((mp, idx) => {
                    const p = ptXY(idx);
                    const selected = selectedMeshNodeIndex === idx;
                    return (
                      <circle
                        key={`mnode_${idx}`}
                        cx={p.x}
                        cy={p.y}
                        r={(selected ? 8 : 6.5) / zoom}
                        fill={mp.color}
                        stroke={selected ? '#2563eb' : '#ffffff'}
                        strokeWidth={(selected ? 2.5 : 1.8) / zoom}
                        className="cursor-move"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          (e.currentTarget as Element).setPointerCapture(e.pointerId);
                          onSelectMeshNodeIndex(idx);
                          setDragMode({
                            kind: 'mesh-node',
                            shapeId: meshShape.id,
                            nodeIndex: idx,
                            initialDoc: document,
                          });
                        }}
                      />
                    );
                  })}
                </g>
              );
            })()}

          {/* Live Drawing Previews */}
          {dragMode.kind === 'draw-shape' && (() => {
            const { startDoc, currentDoc, tool } = dragMode;
            const x = Math.min(startDoc.x, currentDoc.x);
            const y = Math.min(startDoc.y, currentDoc.y);
            let w = Math.abs(currentDoc.x - startDoc.x);
            let h = Math.abs(currentDoc.y - startDoc.y);
            if (shiftPressed) {
              const s = Math.max(w, h);
              w = s;
              h = s;
            }
            if (tool === 'rect') {
              return (
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={activeFillColor}
                  fillOpacity={0.35}
                  stroke="#3b82f6"
                  strokeWidth={1.5 / zoom}
                />
              );
            }
            if (tool === 'ellipse') {
              return (
                <ellipse
                  cx={x + w / 2}
                  cy={y + h / 2}
                  rx={w / 2}
                  ry={h / 2}
                  fill={activeFillColor}
                  fillOpacity={0.35}
                  stroke="#3b82f6"
                  strokeWidth={1.5 / zoom}
                />
              );
            }
            if (tool === 'polygon') {
              return (
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={activeFillColor}
                  fillOpacity={0.25}
                  stroke="#3b82f6"
                  strokeWidth={1.5 / zoom}
                  strokeDasharray={`${4 / zoom} ${4 / zoom}`}
                />
              );
            }
            if (tool === 'line') {
              return (
                <line
                  x1={startDoc.x}
                  y1={startDoc.y}
                  x2={currentDoc.x}
                  y2={currentDoc.y}
                  stroke={activeStrokeColor}
                  strokeWidth={3}
                />
              );
            }
            return null;
          })()}

          {dragMode.kind === 'draw-pencil' && dragMode.points.length > 1 && (
            <polyline
              points={dragMode.points.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={activeStrokeColor}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {dragMode.kind === 'draw-knife' && dragMode.points.length > 1 && (
            <g pointerEvents="none">
              <polyline
                points={dragMode.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#ffffff"
                strokeWidth={3.6 / zoom}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={dragMode.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#e11d48"
                strokeWidth={2 / zoom}
                strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={dragMode.points[dragMode.points.length - 1].x}
                cy={dragMode.points[dragMode.points.length - 1].y}
                r={4 / zoom}
                fill="#e11d48"
                stroke="#ffffff"
                strokeWidth={1.5 / zoom}
              />
            </g>
          )}

          {/* Pen Tool Rubber-Band Preview & Nodes */}
          {activeTool === 'pen' && penPoints.length > 0 && (
            <g pointerEvents="none">
              <path
                d={pointsToSvgD(penPoints, false)}
                fill="none"
                stroke="#3b82f6"
                strokeWidth={2 / zoom}
              />
              {(() => {
                const last = penPoints[penPoints.length - 1];
                const d = last.outHandle
                  ? `M ${last.x} ${last.y} Q ${last.outHandle.x} ${last.outHandle.y} ${cursorDoc.x} ${cursorDoc.y}`
                  : `M ${last.x} ${last.y} L ${cursorDoc.x} ${cursorDoc.y}`;
                return (
                  <path
                    d={d}
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth={1.5 / zoom}
                    strokeDasharray={`${4 / zoom} ${4 / zoom}`}
                  />
                );
              })()}
              {penPoints.map((pt, idx) => (
                <g key={pt.id}>
                  {pt.inHandle && (
                    <>
                      <line
                        x1={pt.x}
                        y1={pt.y}
                        x2={pt.inHandle.x}
                        y2={pt.inHandle.y}
                        stroke="#3b82f6"
                        strokeWidth={1 / zoom}
                      />
                      <circle
                        cx={pt.inHandle.x}
                        cy={pt.inHandle.y}
                        r={3.5 / zoom}
                        fill="#ffffff"
                        stroke="#3b82f6"
                        strokeWidth={1.5 / zoom}
                      />
                    </>
                  )}
                  {pt.outHandle && (
                    <>
                      <line
                        x1={pt.x}
                        y1={pt.y}
                        x2={pt.outHandle.x}
                        y2={pt.outHandle.y}
                        stroke="#3b82f6"
                        strokeWidth={1 / zoom}
                      />
                      <circle
                        cx={pt.outHandle.x}
                        cy={pt.outHandle.y}
                        r={3.5 / zoom}
                        fill="#ffffff"
                        stroke="#3b82f6"
                        strokeWidth={1.5 / zoom}
                      />
                    </>
                  )}
                  <rect
                    x={pt.x - 4 / zoom}
                    y={pt.y - 4 / zoom}
                    width={8 / zoom}
                    height={8 / zoom}
                    fill={idx === 0 && penPoints.length >= 3 ? '#10b981' : '#ffffff'}
                    stroke="#3b82f6"
                    strokeWidth={1.5 / zoom}
                  />
                </g>
              ))}
            </g>
          )}

          {/* Marquee Selection Box */}
          {dragMode.kind === 'marquee' && (
            <rect
              x={Math.min(dragMode.startDoc.x, dragMode.currentDoc.x)}
              y={Math.min(dragMode.startDoc.y, dragMode.currentDoc.y)}
              width={Math.abs(dragMode.currentDoc.x - dragMode.startDoc.x)}
              height={Math.abs(dragMode.currentDoc.y - dragMode.startDoc.y)}
              fill="rgba(59,130,246,0.12)"
              stroke="#3b82f6"
              strokeWidth={1.2 / zoom}
              pointerEvents="none"
            />
          )}

          {/* Transform Bounding Box & 8 Resize Handles + Rotation Handle */}
          {activeTool === 'select' && selectionBounds && (
            <g>
              <rect
                x={selectionBounds.x}
                y={selectionBounds.y}
                width={selectionBounds.width}
                height={selectionBounds.height}
                fill="none"
                stroke={activeLayerColor}
                strokeWidth={1.5 / zoom}
                pointerEvents="none"
              />

              {selectedShapes.length === 1 && (
                <>
                  <line
                    x1={selectionBounds.x + selectionBounds.width / 2}
                    y1={selectionBounds.y}
                    x2={selectionBounds.x + selectionBounds.width / 2}
                    y2={selectionBounds.y - 24 / zoom}
                    stroke={activeLayerColor}
                    strokeWidth={1.2 / zoom}
                    pointerEvents="none"
                  />
                  <circle
                    cx={selectionBounds.x + selectionBounds.width / 2}
                    cy={selectionBounds.y - 24 / zoom}
                    r={5 / zoom}
                    fill="#ffffff"
                    stroke={activeLayerColor}
                    strokeWidth={1.5 / zoom}
                    className="cursor-grab"
                    onPointerDown={startRotate}
                  />
                </>
              )}

              {[
                { id: 'nw', x: selectionBounds.x, y: selectionBounds.y, cursor: 'nwse-resize' },
                {
                  id: 'n',
                  x: selectionBounds.x + selectionBounds.width / 2,
                  y: selectionBounds.y,
                  cursor: 'ns-resize',
                },
                {
                  id: 'ne',
                  x: selectionBounds.x + selectionBounds.width,
                  y: selectionBounds.y,
                  cursor: 'nesw-resize',
                },
                {
                  id: 'e',
                  x: selectionBounds.x + selectionBounds.width,
                  y: selectionBounds.y + selectionBounds.height / 2,
                  cursor: 'ew-resize',
                },
                {
                  id: 'se',
                  x: selectionBounds.x + selectionBounds.width,
                  y: selectionBounds.y + selectionBounds.height,
                  cursor: 'nwse-resize',
                },
                {
                  id: 's',
                  x: selectionBounds.x + selectionBounds.width / 2,
                  y: selectionBounds.y + selectionBounds.height,
                  cursor: 'ns-resize',
                },
                {
                  id: 'sw',
                  x: selectionBounds.x,
                  y: selectionBounds.y + selectionBounds.height,
                  cursor: 'nesw-resize',
                },
                {
                  id: 'w',
                  x: selectionBounds.x,
                  y: selectionBounds.y + selectionBounds.height / 2,
                  cursor: 'ew-resize',
                },
              ].map((h) => (
                <rect
                  key={h.id}
                  x={h.x - handleSize / 2}
                  y={h.y - handleSize / 2}
                  width={handleSize}
                  height={handleSize}
                  rx={1.5 / zoom}
                  fill="#ffffff"
                  stroke={activeLayerColor}
                  strokeWidth={1.5 / zoom}
                  style={{ cursor: h.cursor }}
                  onPointerDown={(e) => startResize(e, h.id)}
                />
              ))}
            </g>
          )}

          {/* Direct Node & Bezier Handle Overlay */}
          {activeTool === 'node' && nodeShape && nodeShape.kind === 'path' && nodeShape.points && (
            <g>
              <path
                d={pointsToSvgD(nodeShape.points, nodeShape.closed, nodeShape.subPaths)}
                fill="none"
                stroke="#3b82f6"
                strokeWidth={1.2 / zoom}
                pointerEvents="none"
              />
              {nodeShape.points.map((pt, idx) => {
                const isSelectedNode = selectedNodeIdx === idx;
                return (
                  <g key={pt.id}>
                    {pt.inHandle && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.inHandle.x}
                          y2={pt.inHandle.y}
                          stroke="#60a5fa"
                          strokeWidth={1 / zoom}
                          pointerEvents="none"
                        />
                        <circle
                          cx={pt.inHandle.x}
                          cy={pt.inHandle.y}
                          r={4 / zoom}
                          fill="#ffffff"
                          stroke="#2563eb"
                          strokeWidth={1.5 / zoom}
                          className="cursor-pointer"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            (e.currentTarget as Element).setPointerCapture(e.pointerId);
                            setSelectedNodeIdx(idx);
                            setDragMode({
                              kind: 'node-handle',
                              shapeId: nodeShape.id,
                              pointIndex: idx,
                              handleType: 'in',
                              initialDoc: document,
                            });
                          }}
                        />
                      </>
                    )}
                    {pt.outHandle && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.outHandle.x}
                          y2={pt.outHandle.y}
                          stroke="#60a5fa"
                          strokeWidth={1 / zoom}
                          pointerEvents="none"
                        />
                        <circle
                          cx={pt.outHandle.x}
                          cy={pt.outHandle.y}
                          r={4 / zoom}
                          fill="#ffffff"
                          stroke="#2563eb"
                          strokeWidth={1.5 / zoom}
                          className="cursor-pointer"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            (e.currentTarget as Element).setPointerCapture(e.pointerId);
                            setSelectedNodeIdx(idx);
                            setDragMode({
                              kind: 'node-handle',
                              shapeId: nodeShape.id,
                              pointIndex: idx,
                              handleType: 'out',
                              initialDoc: document,
                            });
                          }}
                        />
                      </>
                    )}
                    <rect
                      x={pt.x - (isSelectedNode ? 5.5 : 4.5) / zoom}
                      y={pt.y - (isSelectedNode ? 5.5 : 4.5) / zoom}
                      width={(isSelectedNode ? 11 : 9) / zoom}
                      height={(isSelectedNode ? 11 : 9) / zoom}
                      rx={pt.type === 'smooth' ? 5.5 / zoom : 0}
                      fill={isSelectedNode ? '#2563eb' : '#ffffff'}
                      stroke="#2563eb"
                      strokeWidth={1.5 / zoom}
                      className="cursor-move"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        toggleNodeType(nodeShape.id, idx);
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.currentTarget as Element).setPointerCapture(e.pointerId);
                        setSelectedNodeIdx(idx);
                        setDragMode({
                          kind: 'node-point',
                          shapeId: nodeShape.id,
                          pointIndex: idx,
                          initialDoc: document,
                          startPt: pt,
                        });
                      }}
                    />
                  </g>
                );
              })}

              {/* Interactive Live Corner Fillet Handle on Selected Corner Node */}
              {selectedNodeIdx !== null &&
                dragMode.kind !== 'corner-fillet' &&
                nodeShape.points[selectedNodeIdx]?.type === 'corner' && (() => {
                  const bisector = getCornerBisectorPoint(
                    nodeShape.points!,
                    selectedNodeIdx,
                    nodeShape.closed ?? true,
                    20 / zoom
                  );
                  if (!bisector) return null;
                  const vertex = nodeShape.points![selectedNodeIdx];
                  return (
                    <g>
                      <line
                        x1={vertex.x}
                        y1={vertex.y}
                        x2={bisector.point.x}
                        y2={bisector.point.y}
                        stroke="#2563eb"
                        strokeWidth={1 / zoom}
                        strokeDasharray={`${2 / zoom} ${2 / zoom}`}
                        pointerEvents="none"
                      />
                      <circle
                        cx={bisector.point.x}
                        cy={bisector.point.y}
                        r={4.5 / zoom}
                        fill="#ffffff"
                        stroke="#2563eb"
                        strokeWidth={2 / zoom}
                        className="cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          (e.currentTarget as Element).setPointerCapture(e.pointerId);
                          setDragMode({
                            kind: 'corner-fillet',
                            shapeId: nodeShape.id,
                            pointIndex: selectedNodeIdx,
                            initialDoc: document,
                            basePoints: nodeShape.points!,
                            closed: nodeShape.closed ?? true,
                            vertex: { x: vertex.x, y: vertex.y },
                            dir: bisector.dir,
                            maxRadius: bisector.maxRadius,
                            lastRadius: 0,
                          });
                        }}
                      />
                    </g>
                  );
                })()}
            </g>
          )}
        </svg>

        {/* Inline Text Editor Overlay */}
        {editingTextId && (() => {
          const tShape = allShapesWithLayer.find((x) => x.shape.id === editingTextId)?.shape;
          if (!tShape || tShape.kind !== 'text') return null;
          return (
            <input
              autoFocus
              value={tShape.text ?? ''}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => {
                const val = e.target.value;
                onLiveUpdateDocument({
                  ...document,
                  layers: document.layers.map((l) => ({
                    ...l,
                    shapes: l.shapes.map((s) => (s.id === tShape.id ? { ...s, text: val } : s)),
                  })),
                });
              }}
              onBlur={() => {
                onCommitDocument(document);
                setEditingTextId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  onCommitDocument(document);
                  setEditingTextId(null);
                }
              }}
              style={{
                left: tShape.x,
                top: tShape.y,
                fontSize: tShape.fontSize ?? 42,
                fontFamily: tShape.fontFamily ?? 'Plus Jakarta Sans, sans-serif',
                fontWeight: tShape.fontWeight ?? '600',
              }}
              className="absolute bg-white/90 dark:bg-zinc-900/90 text-zinc-900 dark:text-white px-2 py-0.5 rounded border-2 border-blue-500 outline-none min-w-[180px] z-40"
            />
          );
        })()}
      </div>

      {/* Clean Unboxed Interactive Status Readout (bottom-left) */}
      <div className="hidden md:flex items-center gap-2 absolute bottom-2.5 left-7 px-2 py-1 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums z-20">
        <span>X {Math.round(cursorDoc.x)}</span>
        <span aria-hidden="true">·</span>
        <span>Y {Math.round(cursorDoc.y)}</span>
        <span aria-hidden="true">·</span>
        <span>{Math.round(zoom * 100)}%</span>
        {onToggleSnap && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onToggleSnap}
              className={`hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors ${
                workspace.snapToGrid ? 'text-blue-600 dark:text-blue-400 font-medium' : ''
              }`}
            >
              Snap {workspace.snapToGrid ? 'On' : 'Off'}
            </button>
          </>
        )}
        {workspace.cmykProofing && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-cyan-600 dark:text-cyan-400 font-medium">CMYK Proof</span>
          </>
        )}
      </div>

      {/* Subtle Bottom-Right Quick Fit & Zoom Bar */}
      {onZoomFit && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="hidden md:flex items-center gap-1 absolute bottom-2.5 right-3 px-1.5 py-1 rounded-lg bg-white/85 dark:bg-[#17191D]/85 backdrop-blur-sm border border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-mono text-zinc-600 dark:text-zinc-300 z-20"
        >
          <button
            type="button"
            onClick={() => onPanZoomChange(pan, Math.max(0.1, zoom / 1.2))}
            title="Zoom Out"
            className="w-6 h-6 flex items-center justify-center rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            −
          </button>
          <button
            type="button"
            onClick={onZoomFit}
            title="Fit Artboard (Ctrl+0)"
            className="px-1.5 h-6 flex items-center justify-center rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Fit
          </button>
          <button
            type="button"
            onClick={() => onPanZoomChange(pan, Math.min(8, zoom * 1.2))}
            title="Zoom In"
            className="w-6 h-6 flex items-center justify-center rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            +
          </button>
        </div>
      )}
    </div>
  );
};
