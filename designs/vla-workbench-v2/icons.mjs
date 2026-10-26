/** Outline icons share the existing workbench's compact button language. */
const paths = {
  "chevron-down": "m6 9 6 6 6-6",
  "chevron-left": "m14 6-6 6 6 6",
  "chevron-right": "m9 6 6 6-6 6",
  "arrow-up-right": "M7 17 17 7M7 7h10v10",
  "arrow-right": "M4 12h16m-6-6 6 6-6 6",
  undo: "M9 5 4 10l5 5M4 10h9a6 6 0 0 1 0 12",
  redo: "m15 5 5 5-5 5m5-5h-9a6 6 0 0 0 0 12",
  save: "M5 3h12l4 4v14H3V3h2m2 0v6h10V3M7 21v-8h10v8",
  "check-list": "M9 6h11M9 12h11M9 18h11M3 5l1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2",
  check: "m5 12 4 4L19 6",
  close: "m6 6 12 12M6 18 18 6",
  help: "M9.2 8.5a3 3 0 1 1 5 2.2c-1.5 1-2.2 1.3-2.2 3M12 17h.01",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  layers: "m3 7 9-5 9 5-9 5-9-5m0 5 9 5 9-5M3 17l9 5 9-5",
  monitor: "M3 4h18v13H3zM8 21h8m-4-4v4",
  grid: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
  pointer: "m5 3 14 10-7 1-4 7-3-18Z",
  rectangle: "M4 4h16v16H4z",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  previous: "M5 5v14m13-14-9 7 9 7V5Z",
  next: "M19 5v14M6 5l9 7-9 7V5Z",
  play: "m8 4 12 8-12 8V4Z",
  pause: "M8 4v16m8-16v16",
  repeat: "M3 9a8 8 0 0 1 14-3l3 3m0-6v6h-6m7 6a8 8 0 0 1-14 3l-3-3m0 6v-6h6",
  clock: "M12 7v5l3 2",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  "bracket-left": "M8 4H4v16h4m10-8H8m4-4-4 4 4 4",
  "bracket-right": "M16 4h4v16h-4M6 12h10m-4-4 4 4-4 4",
  target: "M12 2v4m0 12v4M2 12h4m12 0h4",
  link: "m9 15 6-6m-7 7-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 1 2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0",
  file: "M6 2h9l5 5v15H4V2h2m9 0v6h5M8 12h8m-8 4h8",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z",
  alert: "m12 3 10 18H2L12 3Zm0 6v5m0 3h.01",
  camera: "M3 6h5l2-3h4l2 3h5v14H3V6Z",
  download: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
};
const circles = {
  help: [12, 12, 10],
  sun: [12, 12, 4],
  clock: [12, 12, 9],
  target: [12, 12, 6],
  eye: [12, 12, 3],
  camera: [12, 13, 4],
};
export function icon(name) {
  const c = circles[name];
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.file}"/>${c ? `<circle cx="${c[0]}" cy="${c[1]}" r="${c[2]}"/>` : ""}</svg>`;
}
export function fillIcons(root = document) {
  root
    .querySelectorAll("[data-icon]")
    .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
}
