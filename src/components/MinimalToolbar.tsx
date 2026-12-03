import React, { useEffect, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { ToolType } from '../types/vector';
import { STUDIO_SWATCHES } from '../data/starterDocument';

interface MinimalToolbarProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  mode: 'left-rail' | 'floating-dock';
  fillColor: string;
  strokeColor: string;
  strokeEnabled: boolean;
  onChangeFillColor: (hex: string) => void;
  onChangeStrokeColor: (hex: string) => void;
  onToggleStroke: () => void;
}

type IconProps = { className?: string };

const SelectGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 3L15.5 10.5L10.3 11.7L8 16.5L4.5 3Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

const NodeGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 3.5L12.5 9L8.3 10.2L6.5 14L4.5 3.5Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M10.5 14.5Q13.5 11.5 15.5 14.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    <rect x="13.5" y="13" width="3.5" height="3.5" rx="0.6" fill="currentColor" />
  </svg>
);

const PenGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 3L15.5 10.5L13 15H7L4.5 10.5L10 3Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M10 3V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="10" cy="10.2" r="1.3" fill="currentColor" />
    <path d="M6.5 17H13.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

const PencilGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M13.5 3.5L16.5 6.5L7 16H4V13L13.5 3.5Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M11.5 5.5L14.5 8.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

const KnifeGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M14.5 3L17 5.5L8.5 14L4 15.5L5.5 11L14.5 3Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M10.5 7L13 9.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M3 17H8M11 17H17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 2" />
  </svg>
);

const BuilderGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="8" cy="11.5" r="4.5" stroke="currentColor" strokeWidth="1.6" />
    <rect x="8" y="4" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
    <path d="M11.5 6.5V9.5M10 8H13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const RectGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="4.5" width="13" height="11" rx="2" stroke="currentColor" strokeWidth="1.75" />
  </svg>
);

const EllipseGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="6.25" stroke="currentColor" strokeWidth="1.75" />
  </svg>
);

const PolygonGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 3L12.1 7.4L17 8.1L13.5 11.5L14.3 16.4L10 14.1L5.7 16.4L6.5 11.5L3 8.1L7.9 7.4L10 3Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

const LineGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 15.5L15.5 4.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="4.5" cy="15.5" r="1.5" fill="currentColor" />
    <circle cx="15.5" cy="4.5" r="1.5" fill="currentColor" />
  </svg>
);

const TypeGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 5H15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <path d="M10 5V15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <path d="M7.5 15.5H12.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

const GradientGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="3.5" width="13" height="13" rx="2" stroke="currentColor" strokeWidth="1.6" />
    <path d="M6.5 3.5V16.5" stroke="currentColor" strokeWidth="1.4" opacity="0.95" />
    <path d="M10 3.5V16.5" stroke="currentColor" strokeWidth="1.4" opacity="0.6" />
    <path d="M13.5 3.5V16.5" stroke="currentColor" strokeWidth="1.4" opacity="0.3" />
  </svg>
);

const MeshGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="3.5" width="13" height="13" rx="2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M3.5 10Q10 8 16.5 10" stroke="currentColor" strokeWidth="1.4" />
    <path d="M10 3.5Q12 10 10 16.5" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="10" cy="9.2" r="1.4" fill="currentColor" />
  </svg>
);

const EyedropperGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 5L15 8L7.5 15.5H4.5V12.5L12 5Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M13 4L14.5 2.5L17.5 5.5L16 7" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M10.5 6.5L13.5 9.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

const HandGlyph: React.FC<IconProps> = ({ className }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 10V5.5C7 4.7 8.4 4.7 8.4 5.5V9.5M8.4 9.5V4.2C8.4 3.4 10 3.4 10 4.2V9.5M10 9.5V4.5C10 3.7 11.6 3.7 11.6 4.5V9.5M11.6 9.5V6C11.6 5.2 13.2 5.2 13.2 6V12.2C13.2 14.9 11.5 16.5 9.2 16.5C7.3 16.5 6 15.3 5.2 13.8L4 11.2C3.6 10.4 4.7 9.6 5.5 10.3L7 11.6V10Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export type ShapeToolId = 'rect' | 'ellipse' | 'polygon' | 'line';

export const SHAPE_TOOL_IDS: ShapeToolId[] = ['rect', 'ellipse', 'polygon', 'line'];

export const TOOLS: {
  id: ToolType;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'select', label: 'Select & Move', shortcut: 'V', icon: SelectGlyph },
  { id: 'node', label: 'Node & Corner', shortcut: 'A', icon: NodeGlyph },
  { id: 'pen', label: 'Pen Tool', shortcut: 'P', icon: PenGlyph },
  { id: 'pencil', label: 'Pencil', shortcut: 'N', icon: PencilGlyph },
  { id: 'knife', label: 'Knife Slice', shortcut: 'K', icon: KnifeGlyph },
  { id: 'shape-builder', label: 'Shape Builder', shortcut: 'B', icon: BuilderGlyph },
  { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: RectGlyph },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'E', icon: EllipseGlyph },
  { id: 'polygon', label: 'Polygon / Star', shortcut: 'Y', icon: PolygonGlyph },
  { id: 'line', label: 'Line Segment', shortcut: 'L', icon: LineGlyph },
  { id: 'text', label: 'Text', shortcut: 'T', icon: TypeGlyph },
  { id: 'gradient', label: 'Gradient', shortcut: 'G', icon: GradientGlyph },
  { id: 'mesh', label: 'Mesh Gradient', shortcut: 'U', icon: MeshGlyph },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I', icon: EyedropperGlyph },
  { id: 'hand', label: 'Pan Canvas', shortcut: 'H', icon: HandGlyph },
];

const SHAPE_TOOLS = TOOLS.filter((t) => SHAPE_TOOL_IDS.includes(t.id as ShapeToolId));

export const MinimalToolbar: React.FC<MinimalToolbarProps> = ({
  activeTool,
  onSelectTool,
  mode,
  fillColor,
  strokeColor,
  strokeEnabled,
  onChangeFillColor,
  onChangeStrokeColor,
  onToggleStroke,
}) => {
  const [colorPopoverOpen, setColorPopoverOpen] = useState(false);
  const [shapesMenuOpen, setShapesMenuOpen] = useState(false);
  const [lastShapeTool, setLastShapeTool] = useState<ShapeToolId>('rect');

  useEffect(() => {
    if (SHAPE_TOOL_IDS.includes(activeTool as ShapeToolId)) {
      setLastShapeTool(activeTool as ShapeToolId);
    }
  }, [activeTool]);

  const isShapeActive = SHAPE_TOOL_IDS.includes(activeTool as ShapeToolId);
  const activeShapeMeta =
    SHAPE_TOOLS.find((t) => t.id === (isShapeActive ? activeTool : lastShapeTool)) ?? SHAPE_TOOLS[0];
  const ActiveShapeIcon = activeShapeMeta.icon;

  const swapFillStroke = () => {
    const prevFill = fillColor;
    onChangeFillColor(strokeColor);
    onChangeStrokeColor(prevFill);
    if (!strokeEnabled) onToggleStroke();
  };

  const shapesPopover = shapesMenuOpen ? (
    <>
      <div className="fixed inset-0 z-40" onClick={() => setShapesMenuOpen(false)} />
      <div
        className={`absolute z-50 w-52 p-2 rounded-xl bg-white dark:bg-[#1E2026] border border-zinc-200 dark:border-zinc-800 shadow-2xl space-y-1 text-xs ${
          mode === 'floating-dock' ? 'bottom-12 left-1/2 -translate-x-1/2' : 'top-0 left-12 ml-1.5'
        }`}
      >
        <div className="px-2 py-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
          Shapes
        </div>
        <div className="grid grid-cols-2 gap-1">
          {SHAPE_TOOLS.map((st) => {
            const Icon = st.icon;
            const active = activeTool === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setLastShapeTool(st.id as ShapeToolId);
                  onSelectTool(st.id);
                  setShapesMenuOpen(false);
                }}
                className={`flex items-center gap-2 px-2 py-2 rounded-lg text-left transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-zinc-50 dark:bg-[#23262D] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium truncate">{st.label.split(' ')[0]}</div>
                </div>
                <kbd
                  className={`font-mono text-[10px] ${
                    active ? 'text-blue-100' : 'text-zinc-400'
                  }`}
                >
                  {st.shortcut}
                </kbd>
              </button>
            );
          })}
        </div>
      </div>
    </>
  ) : null;

  const colorPopover = colorPopoverOpen ? (
    <>
      <div className="fixed inset-0 z-40" onClick={() => setColorPopoverOpen(false)} />
      <div
        className={`absolute z-50 w-56 p-3 rounded-xl bg-white dark:bg-[#1E2026] border border-zinc-200 dark:border-zinc-800 shadow-2xl space-y-3 text-xs ${
          mode === 'floating-dock' ? 'bottom-12 right-0' : 'bottom-2 left-13'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">Active Swatch</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={swapFillStroke}
              title="Swap Fill & Stroke"
              className="p-1 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              <ArrowLeftRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onToggleStroke}
              className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                strokeEnabled
                  ? 'bg-blue-600 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
              }`}
            >
              {strokeEnabled ? 'Stroke On' : 'Stroke Off'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center gap-1.5 p-1.5 rounded-lg bg-zinc-100 dark:bg-[#23262D] cursor-pointer">
            <input
              type="color"
              value={fillColor}
              onChange={(e) => onChangeFillColor(e.target.value)}
              className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
            />
            <span className="text-[11px] font-medium">Fill</span>
          </label>
          <label className="flex items-center gap-1.5 p-1.5 rounded-lg bg-zinc-100 dark:bg-[#23262D] cursor-pointer">
            <input
              type="color"
              value={strokeColor}
              onChange={(e) => onChangeStrokeColor(e.target.value)}
              className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
            />
            <span className="text-[11px] font-medium">Stroke</span>
          </label>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {STUDIO_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onChangeFillColor(hex)}
              className={`w-full aspect-square rounded border ${
                fillColor.toLowerCase() === hex.toLowerCase()
                  ? 'border-blue-500 ring-1 ring-blue-500'
                  : 'border-zinc-300/60 dark:border-zinc-700'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>
    </>
  ) : null;

  const nonShapeToolsBefore = TOOLS.slice(0, 6); // select, node, pen, pencil, knife, shape-builder
  const nonShapeToolsAfter = TOOLS.slice(10); // text, gradient, mesh, eyedropper, hand

  const renderShapesGroupButton = (isDock: boolean) => (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setColorPopoverOpen(false);
          setShapesMenuOpen((v) => !v);
        }}
        title={`Shapes (${activeShapeMeta.label} · ${activeShapeMeta.shortcut})`}
        aria-label="Shapes Group"
        aria-expanded={shapesMenuOpen}
        aria-pressed={isShapeActive}
        className={`group relative flex items-center justify-center w-8 h-8 rounded-lg shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isShapeActive || shapesMenuOpen
            ? 'bg-blue-600 text-white shadow-sm'
            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100'
        }`}
      >
        <ActiveShapeIcon className="w-[17px] h-[17px]" />
        <svg
          viewBox="0 0 6 6"
          className={`w-1.5 h-1.5 absolute bottom-1 right-1 ${
            isShapeActive || shapesMenuOpen ? 'text-blue-100' : 'text-zinc-400'
          }`}
          aria-hidden="true"
        >
          <path d="M6 0V6H0L6 0Z" fill="currentColor" />
        </svg>
        {!isDock && !shapesMenuOpen && (
          <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 fixed left-14 px-2 py-1 rounded-md bg-zinc-900 dark:bg-zinc-800 text-white text-[11px] font-medium whitespace-nowrap shadow-md border border-zinc-700/60 z-50 flex items-center gap-2">
            <span>Shapes ({activeShapeMeta.label})</span>
            <kbd className="font-mono text-[10px] text-zinc-400">{activeShapeMeta.shortcut}</kbd>
          </span>
        )}
      </button>
      {shapesPopover}
    </div>
  );

  if (mode === 'floating-dock') {
    return (
      <div
        className="relative hidden md:flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white/94 dark:bg-[#191B20]/94 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-lg z-30"
        role="toolbar"
        aria-label="Vector Tools"
      >
        {nonShapeToolsBefore.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => {
                setShapesMenuOpen(false);
                onSelectTool(tool.id);
              }}
              title={`${tool.label} (${tool.shortcut})`}
              aria-label={tool.label}
              aria-pressed={active}
              className={`relative flex items-center justify-center w-8 h-8 rounded-lg shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="w-[17px] h-[17px]" />
            </button>
          );
        })}

        {renderShapesGroupButton(true)}

        {nonShapeToolsAfter.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => {
                setShapesMenuOpen(false);
                onSelectTool(tool.id);
              }}
              title={`${tool.label} (${tool.shortcut})`}
              aria-label={tool.label}
              aria-pressed={active}
              className={`relative flex items-center justify-center w-8 h-8 rounded-lg shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="w-[17px] h-[17px]" />
            </button>
          );
        })}

        <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-1 shrink-0" />
        <button
          type="button"
          onClick={() => {
            setShapesMenuOpen(false);
            setColorPopoverOpen((v) => !v);
          }}
          title="Configure Active Fill & Stroke"
          className="relative w-8 h-8 flex items-center justify-center rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
        >
          <span
            className="w-4 h-4 rounded-sm border border-zinc-400/50 absolute top-1.5 left-1.5"
            style={{ backgroundColor: fillColor }}
          />
          <span
            className="w-3.5 h-3.5 rounded-sm border-2 bg-transparent absolute bottom-1.5 right-1.5"
            style={{ borderColor: strokeEnabled ? strokeColor : 'rgba(148,163,184,0.4)' }}
          />
        </button>
        {colorPopover}
      </div>
    );
  }

  return (
    <aside
      className="relative hidden md:flex flex-col items-center justify-between w-12 py-2 bg-white dark:bg-[#17191D] border-r border-zinc-200 dark:border-zinc-800/90 shrink-0 z-20 select-none"
      role="toolbar"
      aria-label="Vector Tools"
    >
      <div className="flex flex-col items-center gap-0.5 w-full px-1.5">
        {nonShapeToolsBefore.map((tool, idx) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          const showDivider = idx === 2;
          return (
            <React.Fragment key={tool.id}>
              {showDivider && <div className="w-6 h-px bg-zinc-200 dark:bg-zinc-800 my-1 shrink-0" />}
              <button
                type="button"
                onClick={() => {
                  setShapesMenuOpen(false);
                  onSelectTool(tool.id);
                }}
                title={`${tool.label} (${tool.shortcut})`}
                aria-label={tool.label}
                aria-pressed={active}
                className={`group relative flex items-center justify-center w-8 h-8 rounded-lg shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="w-[17px] h-[17px]" />
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 fixed left-14 px-2 py-1 rounded-md bg-zinc-900 dark:bg-zinc-800 text-white text-[11px] font-medium whitespace-nowrap shadow-md border border-zinc-700/60 z-50 flex items-center gap-2">
                  <span>{tool.label}</span>
                  <kbd className="font-mono text-[10px] text-zinc-400">{tool.shortcut}</kbd>
                </span>
              </button>
            </React.Fragment>
          );
        })}

        <div className="w-6 h-px bg-zinc-200 dark:bg-zinc-800 my-1 shrink-0" />
        {renderShapesGroupButton(false)}

        {nonShapeToolsAfter.map((tool, idx) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          const showDivider = idx === 1 || idx === 3;
          return (
            <React.Fragment key={tool.id}>
              {showDivider && <div className="w-6 h-px bg-zinc-200 dark:bg-zinc-800 my-1 shrink-0" />}
              <button
                type="button"
                onClick={() => {
                  setShapesMenuOpen(false);
                  onSelectTool(tool.id);
                }}
                title={`${tool.label} (${tool.shortcut})`}
                aria-label={tool.label}
                aria-pressed={active}
                className={`group relative flex items-center justify-center w-8 h-8 rounded-lg shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="w-[17px] h-[17px]" />
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 fixed left-14 px-2 py-1 rounded-md bg-zinc-900 dark:bg-zinc-800 text-white text-[11px] font-medium whitespace-nowrap shadow-md border border-zinc-700/60 z-50 flex items-center gap-2">
                  <span>{tool.label}</span>
                  <kbd className="font-mono text-[10px] text-zinc-400">{tool.shortcut}</kbd>
                </span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {/* Bottom Fill/Stroke Quick Swatch + Popover */}
      <div className="relative pt-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            setShapesMenuOpen(false);
            setColorPopoverOpen((v) => !v);
          }}
          title="Configure Active Fill & Stroke"
          className="relative w-9 h-9 flex items-center justify-center rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <span
            className="w-4 h-4 rounded-sm border border-zinc-400/60 absolute top-1.5 left-1.5 shadow-xs"
            style={{ backgroundColor: fillColor }}
          />
          <span
            className="w-4 h-4 rounded-sm border-2 bg-white/10 dark:bg-black/20 absolute bottom-1.5 right-1.5"
            style={{ borderColor: strokeEnabled ? strokeColor : 'rgba(148,163,184,0.45)' }}
          />
        </button>
        {colorPopover}
      </div>
    </aside>
  );
};
