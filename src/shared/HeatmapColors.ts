export type HeatmapTheme = 'green-red' | 'blue-orange' | 'rainbow' | 'ice' | 'fire' | 'viridis';

export function getHeatmapColor(valuePercent: number, theme: HeatmapTheme = 'green-red'): string {
  const norm = Math.max(0, Math.min(100, valuePercent)) / 100; // 0 to 1

  switch (theme) {
    case 'green-red':
      // 100% = Green (#22c55e), 50% = Yellow (#eab308), 0% = Red (#ef4444)
      if (norm >= 0.5) {
        const factor = (norm - 0.5) * 2;
        return interpolateColor([234, 179, 8], [34, 197, 94], factor);
      } else {
        const factor = norm * 2;
        return interpolateColor([239, 68, 68], [234, 179, 8], factor);
      }

    case 'blue-orange':
      // 100% = Deep Blue (#2563eb), 0% = Vivid Orange (#f97316)
      return interpolateColor([249, 115, 22], [37, 99, 235], norm);

    case 'rainbow':
      // Red -> Yellow -> Green -> Cyan -> Blue
      if (norm < 0.25) return interpolateColor([239, 68, 68], [245, 158, 11], norm * 4);
      if (norm < 0.50) return interpolateColor([245, 158, 11], [34, 197, 94], (norm - 0.25) * 4);
      if (norm < 0.75) return interpolateColor([34, 197, 94], [6, 182, 212], (norm - 0.50) * 4);
      return interpolateColor([6, 182, 212], [59, 130, 246], (norm - 0.75) * 4);

    case 'ice':
      // Dark Blue (#0f172a) -> Light Cyan (#a5f3fc) -> Pure White (#ffffff)
      return interpolateColor([15, 23, 42], [165, 243, 252], norm);

    case 'fire':
      // Black (#09090b) -> Dark Red (#991b1b) -> Orange (#f97316) -> Yellow (#fef08a)
      if (norm < 0.33) return interpolateColor([9, 9, 11], [153, 27, 27], norm * 3);
      if (norm < 0.66) return interpolateColor([153, 27, 27], [249, 115, 22], (norm - 0.33) * 3);
      return interpolateColor([249, 115, 22], [254, 240, 138], (norm - 0.66) * 3);

    case 'viridis':
      // Dark Purple -> Teal -> Bright Green/Yellow
      if (norm < 0.5) return interpolateColor([68, 1, 84], [33, 145, 140], norm * 2);
      return interpolateColor([33, 145, 140], [253, 231, 37], (norm - 0.5) * 2);

    default:
      return '#22c55e';
  }
}

function interpolateColor(color1: [number, number, number], color2: [number, number, number], factor: number): string {
  const r = Math.round(color1[0] + factor * (color2[0] - color1[0]));
  const g = Math.round(color1[1] + factor * (color2[1] - color1[1]));
  const b = Math.round(color1[2] + factor * (color2[2] - color1[2]));
  return `rgb(${r}, ${g}, ${b})`;
}
