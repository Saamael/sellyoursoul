/* 404: the house ghost looks around for the missing page. When the pointer or focus moves, it looks there instead. */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const g = F.ghost(document.getElementById('lost-ghost'), { float: true, lift: 0.03 });
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.2 + i * 0.4, period: 1.8 + i * 0.4 }));
  // Glance left, up, right, down: a slow search, paused while someone moves the pointer.
  const spots = [[0.08, 0.35], [0.5, 0.05], [0.92, 0.3], [0.6, 0.9], [0.2, 0.75]];
  let i = 0, at = 0;
  F.loop.add((now, dt, calm) => {
    if (calm) { g.gaze = null; return; }
    if (now - F.pointer.t < 2500) { g.gaze = null; return; }
    if (now - at > 1700) { at = now; i = (i + 1) % spots.length; g.gaze = { x: innerWidth * spots[i][0], y: innerHeight * spots[i][1] }; }
  });
})();
