export type TimelineTranslate = (
  key: `imageAnnotationTimeline.${string}`,
  values?: Record<string, string | number>,
) => string;

export interface TimelinePlayback {
  playing: boolean;
  speed: number;
  disabled: boolean;
  toggle: () => void;
  replay: () => void;
  changeSpeed: (direction: -1 | 1) => void;
}
