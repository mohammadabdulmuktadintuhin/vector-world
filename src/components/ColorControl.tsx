import React, { useState } from 'react';
import { cmykToHex, CMYK_PROCESS_SWATCHES, formatCmyk, hexToCmyk } from '../utils/colorMath';
import { STUDIO_SWATCHES } from '../data/starterDocument';

interface ColorControlProps {
  color: string;
  onChange: (hex: string) => void;
  defaultMode?: 'rgb' | 'cmyk';
  compact?: boolean;
}

export const ColorControl: React.FC<ColorControlProps> = ({
  color,
  onChange,
  defaultMode = 'rgb',
  compact = false,
}) => {
  const [mode, setMode] = useState<'rgb' | 'cmyk'>(defaultMode);
  const cmyk = hexToCmyk(color);

  const updateChannel = (channel: 'c' | 'm' | 'y' | 'k', val: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(val) || 0));
    const next = { ...cmyk, [channel]: clamped };
    onChange(cmykToHex(next));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={color}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-700 cursor-pointer bg-transparent p-0.5 shrink-0"
        />
        <input
          type="text"
          value={color}
          onChange={(e) => {
            const v = e.target.value;
            if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(v);
          }}
          className="flex-1 min-w-0 h-8 px-2 rounded-lg font-mono text-xs bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 outline-none focus:border-blue-500"
        />
        <div className="flex items-center p-0.5 rounded-md bg-zinc-100 dark:bg-[#22252C] shrink-0">
          {(['rgb', 'cmyk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2 py-1 rounded text-[10px] font-semibold uppercase transition-colors ${
                mode === m
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {mode === 'cmyk' ? (
        <div className="space-y-1.5 pt-0.5">
          {(
            [
              { key: 'c' as const, label: 'C', barColor: '#00aeef', val: cmyk.c },
              { key: 'm' as const, label: 'M', barColor: '#ec008c', val: cmyk.m },
              { key: 'y' as const, label: 'Y', barColor: '#eab308', val: cmyk.y },
              { key: 'k' as const, label: 'K', barColor: '#52525b', val: cmyk.k },
            ] as const
          ).map((ch) => (
            <div key={ch.key} className="flex items-center gap-2">
              <span
                className="w-4 text-[11px] font-mono font-semibold text-center"
                style={{ color: ch.barColor }}
              >
                {ch.label}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={ch.val}
                onChange={(e) => updateChannel(ch.key, Number(e.target.value))}
                style={{ accentColor: ch.barColor }}
                className="flex-1 h-1.5 cursor-pointer"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={ch.val}
                onChange={(e) => updateChannel(ch.key, Number(e.target.value))}
                className="w-11 h-6 px-1 rounded font-mono text-[11px] text-right bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700/70 text-zinc-800 dark:text-zinc-100 outline-none"
              />
            </div>
          ))}
          {!compact && (
            <div className="grid grid-cols-6 gap-1.5 pt-1">
              {CMYK_PROCESS_SWATCHES.map((sw) => (
                <button
                  key={sw.name}
                  type="button"
                  onClick={() => onChange(sw.hex)}
                  title={`${sw.name} (${sw.cmyk})`}
                  className={`w-full aspect-square rounded-md border transition-transform active:scale-90 ${
                    color.toLowerCase() === sw.hex.toLowerCase()
                      ? 'border-blue-500 ring-1 ring-blue-500'
                      : 'border-zinc-300/60 dark:border-zinc-700/70'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
            <span>CMYK Equivalent</span>
            <span>{formatCmyk(color)}</span>
          </div>
          {!compact && (
            <div className="grid grid-cols-7 gap-1.5">
              {STUDIO_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChange(hex)}
                  title={hex}
                  className={`w-full aspect-square rounded-md border transition-transform active:scale-90 ${
                    color.toLowerCase() === hex.toLowerCase()
                      ? 'border-blue-500 ring-1 ring-blue-500'
                      : 'border-zinc-300/60 dark:border-zinc-700/70'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
