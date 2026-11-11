import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// Reuse the designer's existing math package; this does not add a build step.
const project = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(
  new URL("../point-cloud-designer/package.json", import.meta.url),
);
const { Matrix4, Quaternion, Vector3 } = require("three");
assert.ok(process.argv[2], "Pass the source nuScenes dataset directory");
const source = path.resolve(process.argv[2]);
const channels = [
  "CAM_FRONT",
  "CAM_FRONT_RIGHT",
  "CAM_FRONT_LEFT",
  "CAM_BACK_LEFT",
  "CAM_BACK_RIGHT",
  "CAM_BACK",
];
// Optional inclusive, one-based source range: node script.mjs <source> 36 55.
const firstFrame = Number(process.argv[3] ?? 1);
const lastFrame = Number(process.argv[4] ?? firstFrame + 19);
assert.ok(
  Number.isSafeInteger(firstFrame) &&
    Number.isSafeInteger(lastFrame) &&
    firstFrame >= 1 &&
    lastFrame >= firstFrame,
  "Pass a valid inclusive source frame range, starting from 1",
);
const startIndex = firstFrame - 1;
const count = lastFrame - firstFrame + 1;

/** Read metadata without modifying the original dataset. */
function table(name) {
  return JSON.parse(
    fs.readFileSync(path.join(source, "v1.0-mini", `${name}.json`), "utf8"),
  );
}
/** Index records by their original stable token. */
function byToken(rows) {
  return new Map(rows.map((row) => [row.token, row]));
}
const samples = table("sample"),
  sampleMap = byToken(samples);
const data = table("sample_data"),
  dataMap = byToken(data);
const calibration = table("calibrated_sensor"),
  calibrationMap = byToken(calibration);
const poses = table("ego_pose"),
  poseMap = byToken(poses);
const scene = table("scene")[0];

// Follow temporal links, not opaque filenames; never skip a missing frame in the subset.
const selected = [];
let token = scene.first_sample_token;
for (let sourceIndex = 0; sourceIndex < lastFrame; sourceIndex++) {
  const sample = sampleMap.get(token);
  assert.ok(
    sample && sample.scene_token === scene.token,
    "Incomplete scene chain",
  );
  token = sample.next;
  // Walk from the scene's first sample so frame numbers refer to the original scene.
  if (sourceIndex < startIndex) continue;
  if (selected.length) assert.ok(sample.timestamp > selected.at(-1).timestamp);
  for (const channel of ["LIDAR_TOP", ...channels]) {
    const item = dataMap.get(sample.data[channel]);
    assert.ok(item && item.sample_token === sample.token, `Missing ${channel}`);
    const file = path.resolve(source, item.filename);
    assert.ok(!path.relative(source, file).startsWith(".."));
    assert.ok(fs.statSync(file).size > 0, `Empty resource ${file}`);
    assert.ok(
      calibrationMap.has(item.calibrated_sensor_token) &&
        poseMap.has(item.ego_pose_token),
    );
  }
  selected.push(sample);
}

/** nuScenes transforms use [w,x,y,z] rotations and sensor-to-ego/ego-to-world translation. */
function matrix(record) {
  const [w, x, y, z] = record.rotation;
  assert.ok([...record.rotation, ...record.translation].every(Number.isFinite));
  return new Matrix4().compose(
    new Vector3(...record.translation),
    new Quaternion(x, y, z, w).normalize(),
    new Vector3(1, 1, 1),
  );
}
/** Include each sensor's ego pose so asynchronous camera and lidar timestamps remain aligned. */
function worldFromSensor(item) {
  return matrix(poseMap.get(item.ego_pose_token)).multiply(
    matrix(calibrationMap.get(item.calibrated_sensor_token)),
  );
}
/** Convert lidar points into camera optical coordinates, in the renderer's row-major layout. */
function cameraConfig(sample, channel) {
  const lidar = dataMap.get(sample.data.LIDAR_TOP),
    camera = dataMap.get(sample.data[channel]);
  const cal = calibrationMap.get(camera.calibrated_sensor_token),
    k = cal.camera_intrinsic;
  assert.equal(k.length, 3);
  assert.ok(camera.width > 0 && camera.height > 0);
  const transform = worldFromSensor(camera)
    .invert()
    .multiply(worldFromSensor(lidar));
  assert.ok(transform.elements.every(Number.isFinite));
  return {
    channel,
    camera_internal: { fx: k[0][0], fy: k[1][1], cx: k[0][2], cy: k[1][2] },
    camera_intrinsic: k,
    camera_external: transform.transpose().toArray(),
    rowMajor: true,
    width: camera.width,
    height: camera.height,
  };
}

// Finish validation/conversion before replacing either of the existing resource directories.
const frames = selected.map((sample, index) => ({
  id: String(index).padStart(2, "0"),
  sourceFrameNumber: firstFrame + index,
  sampleToken: sample.token,
  timestamp: sample.timestamp,
  cameras: channels.map((channel) => cameraConfig(sample, channel)),
}));
for (const sample of selected) {
  const item = dataMap.get(sample.data.LIDAR_TOP),
    file = fs.openSync(path.join(source, item.filename), "r");
  const header = Buffer.alloc(512);
  fs.readSync(file, header, 0, 512, 0);
  fs.closeSync(file);
  assert.match(header.toString("ascii"), /FIELDS x y z intensity\r?\n/);
  assert.match(header.toString("ascii"), /DATA binary\r?\n/);
}
const staging = path.join(project, ".temp/point-cloud-sequence-import");
// Only this fixed staging path is cleared; the user's original dataset stays read-only.
assert.equal(
  path.relative(project, staging),
  path.join(".temp", "point-cloud-sequence-import"),
);
fs.rmSync(staging, { recursive: true, force: true });

/** Write newline-terminated JSON alongside the copied resources. */
function json(root, relative, value) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}
const exported = [];
selected.forEach((sample, index) => {
  const frame = frames[index];
  ["LIDAR_TOP", ...channels].forEach((channel, cameraIndex) => {
    const original = dataMap.get(sample.data[channel]);
    const relative =
      cameraIndex === 0
        ? `lidar_point_cloud_0/${frame.id}.pcd`
        : `camera_image_${cameraIndex - 1}/${frame.id}.jpg`;
    const file = path.join(staging, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(path.join(source, original.filename), file);
    exported.push({
      ...original,
      source_filename: original.filename,
      filename: relative,
    });
  });
  json(staging, `camera_config/${frame.id}.json`, frame.cameras);
});

/** Trim prev/next references to the selected set instead of leaving dangling links. */
function crop(rows) {
  const tokens = new Set(rows.map((row) => row.token));
  return rows.map((row) => ({
    ...row,
    ...(Object.hasOwn(row, "prev")
      ? { prev: tokens.has(row.prev) ? row.prev : "" }
      : {}),
    ...(Object.hasOwn(row, "next")
      ? { next: tokens.has(row.next) ? row.next : "" }
      : {}),
  }));
}
const selectedTokens = new Set(selected.map((item) => item.token));
const annotations = table("sample_annotation").filter((item) =>
  selectedTokens.has(item.sample_token),
);
const instanceTokens = new Set(annotations.map((item) => item.instance_token));
const calibrationTokens = new Set(
  exported.map((item) => item.calibrated_sensor_token),
);
const poseTokens = new Set(exported.map((item) => item.ego_pose_token));
const calibrations = calibration.filter((item) =>
  calibrationTokens.has(item.token),
);
const sensorTokens = new Set(calibrations.map((item) => item.sensor_token));
const tables = {
  sample: crop(selected),
  sample_data: crop(exported),
  sample_annotation: crop(annotations),
  calibrated_sensor: calibrations,
  ego_pose: poses.filter((item) => poseTokens.has(item.token)),
  sensor: table("sensor").filter((item) => sensorTokens.has(item.token)),
  instance: table("instance")
    .filter((item) => instanceTokens.has(item.token))
    .map((item) => {
      const rows = annotations.filter(
        (ann) => ann.instance_token === item.token,
      );
      return {
        ...item,
        nbr_annotations: rows.length,
        first_annotation_token: rows[0].token,
        last_annotation_token: rows.at(-1).token,
      };
    }),
  category: table("category"),
  attribute: table("attribute"),
  visibility: table("visibility"),
  log: table("log").filter((item) => item.token === scene.log_token),
  scene: [
    {
      ...scene,
      nbr_samples: count,
      first_sample_token: selected[0].token,
      last_sample_token: selected.at(-1).token,
    },
  ],
};
for (const [name, rows] of Object.entries(tables))
  json(staging, `metadata/v1.0-mini/${name}.json`, rows);
// Keep source annotations as metadata; do not seed this scene with the old scene's fake trajectories.
json(staging, "result/00.json", { objects: [] });
const manifest = {
  datasetId: `${scene.name}-frames${firstFrame}-${lastFrame}`,
  scene: scene.name,
  sourceFrameCount: samples.length,
  startIndex,
  firstFrame,
  lastFrame,
  frameCount: count,
  cameraChannels: channels,
  frameIds: frames.map((frame) => frame.id),
  timestamps: frames.map((frame) => frame.timestamp),
  frames: frames.map(({ id, sourceFrameNumber, sampleToken, timestamp }) => ({
    id,
    sourceFrameNumber,
    sampleToken,
    timestamp,
  })),
};
json(staging, "sequence.json", manifest);
fs.writeFileSync(
  path.join(staging, "README.md"),
  `# ${scene.name}: continuous ${count} frames\n\nSource frames ${firstFrame}-${lastFrame} (one-based, inclusive), following sample.next. Original scene: ${scene.token}.\nLocal files 00-${frames.at(-1).id} correspond to source frames ${firstFrame}-${lastFrame}.\nCamera order: ${channels.join(", ")}.\nPCD/photos are unchanged. camera_config uses row-major lidar-to-camera optical transforms.\nOriginal cropped JSON: metadata/v1.0-mini. sample_data.filename resolves from this directory.\nSource annotations are metadata only; the workbench starts with empty annotations.\n`,
);

const destinations = [
  path.join(project, "point-cloud-designer/xtreme1-lidar-fusion-trial"),
  path.join(project, "public/point-cloud-designer/trial"),
];
for (const destination of destinations) {
  // Check resolved absolute targets before removing the old dataset; never traverse a symlink.
  assert.ok(
    !path.relative(project, destination).startsWith("..") &&
      destination !== project &&
      !source.startsWith(destination),
  );
  if (fs.existsSync(destination))
    assert.equal(
      fs.realpathSync(destination).toLowerCase(),
      destination.toLowerCase(),
    );
  fs.rmSync(destination, { recursive: true, force: true });
  fs.cpSync(staging, destination, { recursive: true });
}
json(project, "point-cloud-designer/src/common/trialSequence.json", manifest);
// Both published copies are ready; release the temporary copy of the photos and PCDs.
fs.rmSync(staging, { recursive: true, force: true });
console.log(
  JSON.stringify(
    {
      scene: scene.name,
      sourceFrames: samples.length,
      sourceRange: [firstFrame, lastFrame],
      frames: count,
      photos: count * channels.length,
      destinations,
    },
    null,
    2,
  ),
);
