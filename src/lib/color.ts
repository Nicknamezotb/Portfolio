// Couleurs : lisibilité du texte sur une bande, partagée par le site et le back-office.
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isHex = (c: string) => HEX.test(c);

export const rgb = (hex: string): [number, number, number] => {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((x) => x + x).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};
export const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

const lum = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

export const INK = '#131417';
export const LIGHT = '#f3f3f1';
/** Texte noir ou blanc : celui qui se lit le mieux sur ce fond. */
export const inkOn = (bg: string) => (isHex(bg) && contrast(bg, LIGHT) > contrast(bg, INK) ? LIGHT : INK);

/** Couleurs proposées dans le back-office pour les bandes. */
export const PALETTE = ['#cdc5df', '#1d1838', '#c3d0b1', '#e9b592', '#6f2818', '#d8dadc', '#d9b88c', '#2c3a2a', '#e6b9ae', '#b9c6cf', '#16201d', '#0f3540'];
