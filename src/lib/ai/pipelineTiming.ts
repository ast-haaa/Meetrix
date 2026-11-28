export type PipelineTimings = Record<string, number>;

export function recordTiming(timings: PipelineTimings, stage: string, start: number) {
  timings[stage] = Math.round((performance.now() - start) * 100) / 100;
}

export function serverTiming(timings: PipelineTimings) {
  return Object.entries(timings).map(([stage, duration]) => `${stage};dur=${duration}`).join(', ');
}
