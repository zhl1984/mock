// @vitest-environment node
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type ViteDevServer } from "vite";
import { medicalDesignerPlugin } from "./medical-designer-server";

describe("medical designer same-origin routing", () => {
  let directory: string;
  let server: ViteDevServer;
  let origin: string;

  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), "ct-designer-routes-"));
    const medical = path.join(directory, "public/ct-designer");
    await mkdir(medical, { recursive: true });
    await writeFile(path.join(medical, "index.html"), "<h1>Medical app</h1>");
    await writeFile(
      path.join(medical, "worker.js"),
      "self.onmessage = () => {};",
    );
    server = await createServer({
      configFile: false,
      root: directory,
      publicDir: path.join(directory, "public"),
      plugins: [medicalDesignerPlugin()],
      server: { host: "127.0.0.1", port: 0 },
    });
    await server.listen();
    origin = server.resolvedUrls!.local[0];
  });

  afterAll(async () => {
    await server?.close();
    // Only remove the test-owned temporary directory allocated above.
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it("serves the medical shell for a direct viewer link and a refresh", async () => {
    const response = await fetch(
      `${origin}ct-designer/chest-ct?StudyInstanceUIDs=1.2.3`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toBe("<h1>Medical app</h1>");
  });

  it("preserves study queries when normalizing the base URL", async () => {
    const response = await fetch(
      `${origin}ct-designer?datasources=testDcm4chee`,
      { redirect: "manual" },
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "/ct-designer/?datasources=testDcm4chee",
    );
  });

  it("serves actual JavaScript and returns 404 for missing workers", async () => {
    const asset = await fetch(`${origin}ct-designer/worker.js`);
    expect(asset.status).toBe(200);
    expect(await asset.text()).toContain("self.onmessage");
    const missing = await fetch(`${origin}ct-designer/missing-worker.js`);
    expect(missing.status).toBe(404);
    expect(await missing.text()).not.toContain("Medical app");
  });

  it("leaves management routes outside the medical middleware", async () => {
    const response = await fetch(`${origin}missing-management-file.js`);
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("CT designer resource");
  });
});
