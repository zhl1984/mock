import type { Dataset } from "@/api/dataset";

export type DatasetDisplayRow = Dataset & {
  projectReferenceCount: number;
  sampleCount: number;
  version: string;
};
