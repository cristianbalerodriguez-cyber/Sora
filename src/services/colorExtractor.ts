const colorCache = new Map<string, string>();

export function extractDominantColor(imageUrl: string, fallback = '#1E3A2F'): Promise<string> {
  if (!imageUrl) return Promise.resolve(fallback);
  const cached = colorCache.get(imageUrl);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(fallback);
          return;
        }
        canvas.width = 24;
        canvas.height = 24;
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 0, 24, 24);
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const pr = data[i];
          const pg = data[i + 1];
          const pb = data[i + 2];
          const lum = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb;
          // Prefer rich mid-tone colors over pure black or pure white
          if (lum > 18 && lum < 220) {
            r += pr;
            g += pg;
            b += pb;
            count++;
          }
        }
        if (count === 0) {
          resolve(fallback);
          return;
        }
        const hex = `#${[Math.round(r / count), Math.round(g / count), Math.round(b / count)]
          .map((v) => Math.max(20, Math.min(210, v)).toString(16).padStart(2, '0'))
          .join('')}`;
        colorCache.set(imageUrl, hex);
        resolve(hex);
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = imageUrl;
  });
}
