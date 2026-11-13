/* Sell Your Soul: the blog. Small motion on top of felt.js (window.Felt).
   The index ghost is the shared felt ghost; hanging stars swing on their threads.
   Everything is still under prefers-reduced-motion (Felt handles that). No network, no keys. */
(function () {
  'use strict';
  var F = window.Felt;
  if (!F) return;
  var fig = document.getElementById('blog-ghost');
  if (fig && F.ghost) F.ghost(fig, { float: true, lift: 0.024 });
  document.querySelectorAll('.hang-star').forEach(function (s, i) {
    F.swing(s, { k: 1.3 + i * 0.5, period: 1.8 + i * 0.4 });
  });
})();
