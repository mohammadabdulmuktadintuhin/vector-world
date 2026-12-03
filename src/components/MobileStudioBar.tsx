import React from 'react';
import { Layers, SlidersHorizontal, Wrench, Maximize2, X } from 'lucide-react';
import { ToolType } from '../types/vector';
import { SHAPE_TOOL_IDS, ShapeToolId, TOOLS } from './MinimalToolbar';

export type MobileSheetTab = 'none' | 'tools' | 'layers' | 'properties';

interface MobileStudioBarProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  activeSheet: MobileSheetTab;
  onToggleSheet: (tab: MobileSheetTab) => void;
  onZoomFit: () => void;
  layersContent: React.ReactNode;
  propertiesContent: React.ReactNode;
}

export const MobileStudioBar: React.FC<MobileStudioBarProps> = ({
  activeTool,
  onSelectTool,
  activeSheet,
  onToggleSheet,
  onZoomFit,
  layersContent,
  propertiesContent,
}) => {
  const activeToolInfo = TOOLS.find((t) => t.id === activeTool) ?? TOOLS[0];
  const ActiveToolIcon = activeToolInfo.icon;

  return (
    <>
      {/* Slide-up Bottom Sheet for Tools / Layers / Properties */}
      {activeSheet !== 'none' && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/45 backdrop-blur-xs flex flex-col justify-end"
          onClick={() => onToggleSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[72vh] rounded-t-2xl bg-white dark:bg-[#17191D] border-t border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 pt-2.5 pb-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
              <div className="w-8" />
              <div className="flex flex-col items-center gap-1.5">
                <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {activeSheet === 'tools'
                    ? 'Vector Tools'
                    : activeSheet === 'layers'
                    ? 'Layer Stack'
                    : 'Inspector & Blending'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onToggleSheet('none')}
                aria-label="Close panel"
                className="w-9 h-9 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeSheet === 'tools' && (
              <div className="p-3 space-y-3 overflow-y-auto">
                <div className="grid grid-cols-3 gap-2">
                  {TOOLS.filter((t) => !SHAPE_TOOL_IDS.includes(t.id as ShapeToolId)).map((tool) => {
                    const Icon = tool.icon;
                    const active = activeTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          onSelectTool(tool.id);
                          onToggleSheet('none');
                        }}
                        className={`min-h-[52px] px-2.5 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-zinc-50 dark:bg-[#1E2127] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px]" />
                        <span className="truncate max-w-full">{tool.label.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-2 px-0.5">
                    Shapes
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {TOOLS.filter((t) => SHAPE_TOOL_IDS.includes(t.id as ShapeToolId)).map((tool) => {
                      const Icon = tool.icon;
                      const active = activeTool === tool.id;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => {
                            onSelectTool(tool.id);
                            onToggleSheet('none');
                          }}
                          className={`min-h-[50px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-zinc-50 dark:bg-[#1E2127] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
                          }`}
                        >
                          <Icon className="w-[18px] h-[18px]" />
                          <span className="truncate max-w-full">{tool.label.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeSheet === 'layers' && (
              <div className="flex-1 min-h-[300px] overflow-y-auto">{layersContent}</div>
            )}

            {activeSheet === 'properties' && (
              <div className="flex-1 min-h-[300px] overflow-y-auto">{propertiesContent}</div>
            )}
          </div>
        </div>
      )}

      {/* Compact Mobile Thumb Dock (56px height) */}
      <nav
        aria-label="Mobile studio dock"
        className="md:hidden h-14 px-2 bg-white/95 dark:bg-[#17191D]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-4 items-center shrink-0 z-30 select-none"
      >
        <button
          type="button"
          onClick={() => onToggleSheet(activeSheet === 'tools' ? 'none' : 'tools')}
          className={`h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeSheet === 'tools'
              ? 'text-blue-600 dark:text-blue-400 bg-blue-500/10'
              : 'text-zinc-700 dark:text-zinc-300'
          }`}
        >
          <ActiveToolIcon className="w-4 h-4" />
          <span className="text-[10px] font-medium flex items-center gap-0.5">
            <Wrench className="w-2.5 h-2.5 opacity-60" />
            {activeToolInfo.label.split(' ')[0]}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSheet(activeSheet === 'layers' ? 'none' : 'layers')}
          className={`h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeSheet === 'layers'
              ? 'text-blue-600 dark:text-blue-400 bg-blue-500/10'
              : 'text-zinc-700 dark:text-zinc-300'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span className="text-[10px] font-medium">Layers</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSheet(activeSheet === 'properties' ? 'none' : 'properties')}
          className={`h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeSheet === 'properties'
              ? 'text-blue-600 dark:text-blue-400 bg-blue-500/10'
              : 'text-zinc-700 dark:text-zinc-300'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span className="text-[10px] font-medium">Style</span>
        </button>

        <button
          type="button"
          onClick={onZoomFit}
          className="h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 text-zinc-700 dark:text-zinc-300 active:bg-zinc-100 dark:active:bg-zinc-800"
        >
          <Maximize2 className="w-4 h-4" />
          <span className="text-[10px] font-medium">Fit View</span>
        </button>
      </nav>
    </>
  );
};
