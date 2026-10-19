export type EpisodeStatus = "completed" | "annotating" | "pending";

export interface EmbodiedEpisodeMvp {
  videoUrl?: string;
  id: string;
  episodeName: string;
  taskName: string;
  taskDescription: string;
  duration: number;
  fps: number;
  resolution: string;
  status: EpisodeStatus;
  completedClips: number;
  totalClips: number;
}

export type ClipStatus = "completed" | "incomplete";

export interface ActionTarget {
  keyframe: number;
  className: string;
  name: string;
  bbox: [number, number, number, number];
}

export interface ActionClip {
  id: string;
  label: string;
  start: number;
  end: number;
  status: ClipStatus;
  target?: ActionTarget;
  reasoning: string;
}
