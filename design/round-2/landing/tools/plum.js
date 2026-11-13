/* Browser helper for the image tools (make-props.mjs, make-anim.mjs): loaded into the tool's
   headless page with page.addScriptTag. Never shipped to the site.
   plum(data) pulls saturated violet (hue 250 to 312, saturation above 16%) toward dusky plum, in place,
   so no render sits near Kiro's violet. Pale lilac and the inner door orchid stay. Returns pixels changed.
   hueHist(data) counts saturated pixels per 15-degree hue bin. */
(() => {
  const hsl = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const M = Math.max(r, g, b), mn = Math.min(r, g, b), l = (M + mn) / 2;
    let h = 0, s = 0;
    if (M !== mn) {
      const d = M - mn;
      s = l > 0.5 ? d / (2 - M - mn) : d / (M + mn);
      h = M === r ? (g - b) / d + (g < b ? 6 : 0) : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  };
  const rgb = (h, s, l) => {
    const c = (1 - Math.abs(2 * l - 1)) * s, hp = h / 60, X = c * (1 - Math.abs((hp % 2) - 1)), m = l - c / 2;
    const [r, g, b] = hp < 1 ? [c, X, 0] : hp < 2 ? [X, c, 0] : hp < 3 ? [0, c, X] : hp < 4 ? [0, X, c] : hp < 5 ? [X, 0, c] : [c, 0, X];
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  };
  window.plum = (d) => {
    let changed = 0;
    for (let k = 0; k < d.length; k += 4) {
      if (d[k + 3] < 16) continue;
      const [h, s, l] = hsl(d[k], d[k + 1], d[k + 2]);
      // Full effect from hue 262 to 300 and saturation 26% up; fades out at the edges of the band.
      if (h > 250 && h < 312 && s > 0.16) {
        const w = Math.min(1, (h - 250) / 12, (312 - h) / 12) * Math.min(1, (s - 0.16) / 0.1);
        const [r, g, b] = rgb(h + (322 - h) * 0.85, Math.min(s, 0.2 + (s - 0.2) * 0.45), l * 0.96);
        d[k] += (r - d[k]) * w; d[k + 1] += (g - d[k + 1]) * w; d[k + 2] += (b - d[k + 2]) * w;
        changed++;
      }
    }
    return changed;
  };
  window.hueHist = (d) => {
    const hist = {};
    for (let k = 0; k < d.length; k += 4) {
      if (d[k + 3] < 16) continue;
      const [h, s] = hsl(d[k], d[k + 1], d[k + 2]);
      if (s > 0.25) { const bin = Math.floor(h / 15) * 15; hist[bin] = (hist[bin] || 0) + 1; }
    }
    return hist;
  };
})();
