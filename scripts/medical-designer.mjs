import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cp,
  mkdir,
  readFile,
  readdir,
  stat,
  writeFile,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const medicalRoot = path.join(root, "medical-designer");
const output = path.join(root, "public/ct-designer");
const marker = path.join(output, ".source-hash");
// Dependency installations and generated files must not invalidate source builds.
const ignored = new Set([
  "node_modules",
  "dist",
  ".git",
  ".claude",
  ".codex-backups",
  "CLAUDE.md",
  "pluginImports.js",
  "version.js",
  "INTEGRATION.md",
]);

/** Hash source contents instead of mtimes so fresh checkouts share the same cache key. */
async function sourceHash() {
  const hash = createHash("sha256");
  hash.update(await readFile(fileURLToPath(import.meta.url)));
  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (ignored.has(entry.name) || entry.isSymbolicLink()) continue;
      const filename = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(filename);
      else {
        hash.update(path.relative(medicalRoot, filename).replaceAll("\\", "/"));
        hash.update(await readFile(filename));
      }
    }
  }
  await visit(medicalRoot);
  return hash.digest("hex");
}

/** Only fixed commands enter a shell; source/output paths travel separately via cwd/env. */
function run(command, cwd, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else
        reject(
          new Error(`Medical designer command failed (${code}): ${command}`),
        );
    });
  });
}

/** Prepare a self-contained medical build, with no references to an external checkout. */
export async function prepareMedicalDesigner(force = false) {
  const fingerprint = await sourceHash();
  const cached = await readFile(marker, "utf8").catch(() => "");
  const hasIndex = await stat(path.join(output, "index.html")).then(
    () => true,
    () => false,
  );
  if (!force && cached === fingerprint && hasIndex) {
    console.log("CT designer: using prepared local build.");
    return;
  }
  if (Number(process.versions.node.split(".")[0]) < 24) {
    throw new Error("CT designer requires Node.js 24 or later.");
  }
  // Corepack selects the medical package's own pinned pnpm version.
  console.log("CT designer: installing workspace dependencies...");
  await run("corepack pnpm install --frozen-lockfile", medicalRoot, {
    CYPRESS_INSTALL_BINARY: "0",
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: "1",
  });
  console.log("CT designer: building local source...");
  await run(
    "corepack pnpm exec rspack build --config .webpack/webpack.pwa.js",
    path.join(medicalRoot, "platform/app"),
    {
      NODE_ENV: "production",
      PUBLIC_URL: "/ct-designer/",
      APP_CONFIG: "config/default.js",
      NODE_OPTIONS: "--max-old-space-size=8192",
    },
  );
  const built = path.join(medicalRoot, "platform/app/dist");
  // The build config controls asset URLs; the runtime config separately controls React routes.
  const config = await readFile(path.join(built, "app-config.js"), "utf8");
  await writeFile(
    path.join(built, "app-config.js"),
    `${config}\nwindow.config.routerBasename = '/ct-designer';\n`,
  );
  await mkdir(output, { recursive: true });
  await cp(built, output, { recursive: true, force: true });
  // Write the marker last so failed installations/builds are retried next startup.
  await writeFile(marker, fingerprint);
  console.log("CT designer ready: /ct-designer/");
}

// Importing from the startup wrapper must not execute preparation twice.
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    await prepareMedicalDesigner(process.argv.includes("--force"));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
