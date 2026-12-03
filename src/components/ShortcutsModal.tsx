import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string[]; label: string }[];
}[] = [
  {
    title: 'Drawing & Vector Tools',
    items: [
      { keys: ['V'], label: 'Select & Transform' },
      { keys: ['A'], label: 'Node & Corner Edit (Click edge to add corner)' },
      { keys: ['P'], label: 'Bezier Pen Tool' },
      { keys: ['N'], label: 'Freehand Pencil' },
      { keys: ['K'], label: 'Knife Slice Tool (Shift = straight)' },
      { keys: ['B'], label: 'Shape Builder (Merge / Erase / Extract / Intersect)' },
      { keys: ['G'], label: 'On-Canvas Gradient Tool' },
      { keys: ['U'], label: 'Mesh Gradient Tool' },
      { keys: ['R', 'E', 'Y', 'L'], label: 'Shapes: Rectangle / Ellipse / Polygon / Line' },
      { keys: ['T', 'I', 'H'], label: 'Type / Eyedropper / Pan' },
    ],
  },
  {
    title: 'Workflow & Navigation',
    items: [
      { keys: ['⌘K'], label: 'Open Command Palette' },
      { keys: ['⌘Z'], label: 'Undo' },
      { keys: ['⌘⇧Z'], label: 'Redo' },
      { keys: ['⌘D'], label: 'Duplicate Selection' },
      { keys: ['Space'], label: 'Hold to Pan Canvas' },
      { keys: ['⌘0', '⌘1'], label: 'Fit Artboard / 100% Zoom' },
      { keys: ["'"], label: 'Toggle Canvas Grid' },
      { keys: ['↑↓←→'], label: 'Nudge 1px (Shift = 10px)' },
      { keys: ['Esc'], label: 'Deselect / Close Dialog' },
      { keys: ['?'], label: 'Toggle Shortcuts Help' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#191B20] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Keyboard Shortcuts
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Single-key tool switching and precision editing controls.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid sm:grid-cols-2 gap-6 max-h-[75vh] overflow-y-auto text-xs">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <h3 className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                {group.title}
              </h3>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 py-1 border-b border-zinc-100 dark:border-zinc-800/60 last:border-b-0"
                  >
                    <span className="text-zinc-700 dark:text-zinc-300">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-mono text-[10px] text-zinc-700 dark:text-zinc-200"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
