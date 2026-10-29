import { readFile, writeFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { format, resolveConfig } from "prettier";

const directory = new URL("../designs/vla-workbench-v2/", import.meta.url);
/** Rebuild the existing standalone delivery from editable sources and offline prototype assets. */
async function buildWorkbench() {
  const images = {},
    points = {};
  for (const name of await readdir(new URL("assets/", directory))) {
    // Keep the original standalone example functional; task media ships in public/media separately.
    if (!/^(cam-.*\.jpg|points-.*\.bin|semantic-background\.bin)$/.test(name))
      continue;
    const bytes = await readFile(new URL(`assets/${name}`, directory));
    if (name.endsWith(".jpg"))
      images[`assets/${name}`] =
        `data:image/jpeg;base64,${bytes.toString("base64")}`;
    else points[`assets/${name}`] = bytes.toString("base64");
  }
  const result = await build({
    entryPoints: [fileURLToPath(new URL("app.mjs", directory))],
    bundle: true,
    write: false,
    format: "iife",
    minify: true,
    target: "es2020",
  });
  const css = await readFile(new URL("workbench.css", directory), "utf8");
  const scene = JSON.parse(
    await readFile(new URL("assets/scene-annotations.json", directory), "utf8"),
  );
  let html = await readFile(new URL("index.html", directory), "utf8");
  html = html.replace(
    '<link rel="stylesheet" href="workbench.css" />',
    `<style>${css}</style>`,
  );
  html = html.replace(
    'src="assets/cam-1-06.jpg"',
    `src="${images["assets/cam-1-06.jpg"]}"`,
  );
  const setup = `window.VLA_IMAGE_ASSETS=${JSON.stringify(images)};window.VLA_POINT_CLOUDS=${JSON.stringify(points)};window.VLA_SCENE_DATA=${JSON.stringify(scene)};`;
  html = html.replace(
    '<script type="module" src="app.mjs"></script>',
    () =>
      `<script>${setup}${result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>`,
  );
  await writeFile(
    new URL("workbench.html", directory),
    await format(html, {
      ...(await resolveConfig(fileURLToPath(directory))),
      parser: "html",
    }),
  );
  console.log("VLA workbench delivery rebuilt.");
}
await buildWorkbench();
