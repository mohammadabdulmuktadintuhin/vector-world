export interface CMYKColor {
  c: number; // 0-100
  m: number; // 0-100
  y: number; // 0-100
  k: number; // 0-100
}

export interface RGBColor {
  r: number; // 0-255
  g: number; // 0-255
  b: number; // 0-255
}

export function hexToRgb(hex: string): RGBColor {
  const clean = hex.replace('#', '').trim();
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(expanded, 16);
  if (isNaN(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RGBColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function hexToCmyk(hex: string): CMYKColor {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.9999) {
    return { c: 0, m: 0, y: 0, k: 100 };
  }
  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);

  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100),
  };
}

export function cmykToHex({ c, m, y, k }: CMYKColor): string {
  const cn = Math.max(0, Math.min(100, c)) / 100;
  const mn = Math.max(0, Math.min(100, m)) / 100;
  const yn = Math.max(0, Math.min(100, y)) / 100;
  const kn = Math.max(0, Math.min(100, k)) / 100;

  const r = 255 * (1 - cn) * (1 - kn);
  const g = 255 * (1 - mn) * (1 - kn);
  const b = 255 * (1 - yn) * (1 - kn);
  return rgbToHex({ r, g, b });
}

export function formatCmyk(hex: string): string {
  const { c, m, y, k } = hexToCmyk(hex);
  return `C${c} M${m} Y${y} K${k}`;
}

export const CMYK_PROCESS_SWATCHES: { name: string; hex: string; cmyk: string }[] = [
  { name: 'Process Cyan', hex: '#00aeef', cmyk: 'C100 M0 Y0 K0' },
  { name: 'Process Magenta', hex: '#ec008c', cmyk: 'C0 M100 Y0 K0' },
  { name: 'Process Yellow', hex: '#fff200', cmyk: 'C0 M0 Y100 K0' },
  { name: 'Process Black', hex: '#231f20', cmyk: 'C0 M0 Y0 K100' },
  { name: 'Rich Registration', hex: '#0a0a0c', cmyk: 'C75 M68 Y67 K90' },
  { name: 'Warm Vermilion', hex: '#ed1c24', cmyk: 'C0 M99 Y100 K0' },
  { name: 'Cobalt Ink', hex: '#2e3192', cmyk: 'C100 M95 Y0 K0' },
  { name: 'Emerald Press', hex: '#00a651', cmyk: 'C90 M0 Y95 K0' },
  { name: 'Tangerine Spot', hex: '#f7941d', cmyk: 'C0 M50 Y100 K0' },
  { name: 'Violet Ink', hex: '#662d91', cmyk: 'C75 M100 Y0 K0' },
  { name: 'Slate Paper', hex: '#939598', cmyk: 'C0 M0 Y0 K50' },
  { name: 'Cream Stock', hex: '#f7f4eb', cmyk: 'C2 M3 Y8 K0' },
];
