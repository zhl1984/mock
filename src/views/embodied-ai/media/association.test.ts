import { expect, it } from "vitest";
import { snapshot } from "../domain/fixtures.test-helper";
import { assertMediaAssociation } from "./association";

it("allows renamed identical content but rejects same-name different content", () => {
  const saved = snapshot().episodes[0]!.media;
  const renamed = {
    ...structuredClone(saved),
    fileName: "renamed.mp4",
    lastModified: 999,
  };
  expect(() => assertMediaAssociation(saved, renamed)).not.toThrow();
  expect(() =>
    assertMediaAssociation(saved, { ...saved, fingerprint: "b".repeat(64) }),
  ).toThrow(/content/);
});
it("does not trust matching hashes when imported frame times disagree", () => {
  const saved = snapshot().episodes[0]!.media;
  const changed = structuredClone(saved);
  changed.frameTable.timescale = 2000;
  expect(() => assertMediaAssociation(saved, changed)).toThrow(/presentation/);
  const shifted = structuredClone(saved);
  shifted.frameTable.frames.at(-1)!.durationTicks++;
  expect(() => assertMediaAssociation(saved, shifted)).toThrow(/index/);
});
