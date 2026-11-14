import { continueRender, delayRender, staticFile } from "remotion";

// Load the house fonts once per render tab, and hold the render until they are ready.
const faces: Array<[string, string, string]> = [
  ["Jolly Lodger", "fonts/jolly-lodger-400.woff2", "400"],
  ["Nunito", "fonts/nunito-400.woff2", "400"],
  ["Nunito", "fonts/nunito-700.woff2", "700"],
  ["Nunito", "fonts/nunito-800.woff2", "800"],
];

let loaded = false;
export function ensureFonts() {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const handle = delayRender("fonts");
  Promise.all(
    faces.map(([family, file, weight]) => {
      const f = new FontFace(family, `url(${staticFile(file)}) format('woff2')`, { weight });
      document.fonts.add(f);
      return f.load();
    }),
  )
    .then(() => continueRender(handle))
    .catch((e) => {
      console.error("font load failed", e);
      continueRender(handle);
    });
}
