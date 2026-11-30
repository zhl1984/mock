export type ReviewDecision = "pass" | "reject";

export interface SampleCompletion {
  submitted?: boolean;
  reviewDecision?: ReviewDecision | null;
}

/** Completion belongs to the active mode, independently of the other mode. */
export function isSampleComplete(reviewMode: boolean, completion: SampleCompletion): boolean {
  return reviewMode ? Boolean(completion.reviewDecision) : Boolean(completion.submitted);
}

/** Scan forward in display order. A failed read stops the scan so no sample is silently skipped. */
export async function findNextPendingSample(
  current: number,
  count: number,
  reviewMode: boolean,
  readCompletion: (index: number) => Promise<SampleCompletion>,
): Promise<number | undefined> {
  for (let index = current + 1; index < count; index++) {
    if (!isSampleComplete(reviewMode, await readCompletion(index))) return index;
  }
}
