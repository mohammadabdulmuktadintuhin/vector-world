import React, { useMemo, useState } from 'react';
import {
  X,
  Download,
  Copy,
  Check,
  FileCode,
  Image as ImageIcon,
  FileJson,
} from 'lucide-react';
import { VectorDocument } from '../types/vector';
import { exportDocumentToPng, exportDocumentToSvg } from '../utils/pathMath';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  document: VectorDocument;
}

export const ExportModal: React.FC<ExportModalProps> = ({ open, onClose, document: doc }) => {
  const [pngScale, setPngScale] = useState<1 | 2 | 4>(2);
  const [copied, setCopied] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  const svgMarkup = useMemo(() => (open ? exportDocumentToSvg(doc) : ''), [doc, open]);

  if (!open) return null;

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement('a');
    a.href = url;
    a.download = filename;
    window.document.body.appendChild(a);
    a.click();
    window.document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const slug =
    doc.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'artwork';

  const handleDownloadSvg = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${slug}.svg`);
  };

  const handleCopySvg = async () => {
    await navigator.clipboard.writeText(svgMarkup);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPng = async () => {
    try {
      setExportingPng(true);
      const blob = await exportDocumentToPng(doc, pngScale);
      triggerDownload(blob, `${slug}-${pngScale}x.png`);
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${slug}.vectorworld.json`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#191B20] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Export Artwork
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono mt-0.5 tabular-nums">
              {doc.artboard.width} × {doc.artboard.height} px · {doc.colorMode.toUpperCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs max-h-[78vh] overflow-y-auto">
          {/* Vector SVG Export */}
          <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCode className="w-4 h-4 text-blue-500" />
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Scalable Vector (SVG)
                </span>
              </div>
              <span className="text-[11px] text-zinc-400">Paths, mesh & blend modes</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopySvg}
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium flex items-center justify-center gap-1.5"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? 'Copied SVG' : 'Copy SVG'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="h-9 px-3 rounded-lg bg-blue-600 text-white hover:bg-blue-500 font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download SVG</span>
              </button>
            </div>
          </div>

          {/* Raster PNG Export */}
          <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-emerald-500" />
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  High-Res Raster (PNG)
                </span>
              </div>
              <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-md">
                {([1, 2, 4] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setPngScale(s)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                      pngScale === s
                        ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              disabled={exportingPng}
              onClick={handleDownloadPng}
              className="w-full h-9 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exportingPng
                  ? 'Rendering...'
                  : `Download PNG (${doc.artboard.width * pngScale} × ${doc.artboard.height * pngScale})`}
              </span>
            </button>
          </div>

          {/* Native Project File */}
          <button
            type="button"
            onClick={handleDownloadJson}
            className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 font-medium flex items-center justify-center gap-2"
          >
            <FileJson className="w-4 h-4 text-zinc-400" />
            <span>Save Project File (.vectorworld.json)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
