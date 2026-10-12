import { snapshots, type ClipSample, type RoundSnapshot } from "./model";

export const candidateColor = "#c7cfda";
export const darkCandidateColor = "#586b85";
export const roundColors = [
  { color: "#3563f5", halo: "#a8bcff" },
  { color: "#00a88f", halo: "#8ae0cd" },
  { color: "#8954f6", halo: "#c9adff" },
  { color: "#f2a01c", halo: "#ffdaa0" },
  { color: "#ef5a8a", halo: "#ffb6d0" },
  { color: "#08a9d1", halo: "#95e0f2" },
] as const;
const selectedRound = new Map(
  snapshots.flatMap((snapshot) =>
    snapshot.newlySelectedIds.map((id) => [id, snapshot.round] as const),
  ),
);
/** 当前快照未入选的一律灰色，避免提前泄露未来轮次；历史样本保留首次入选色。 */
export function pointColor(
  sample: ClipSample,
  snapshot: RoundSnapshot,
): string {
  const round = selectedRound.get(sample.id);
  return snapshot.samples[sample.id]?.status === "annotated" &&
    round !== undefined
    ? roundColors[round]!.color
    : candidateColor;
}
