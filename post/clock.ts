// Freezes the clock at Wednesday 4 November 2026, 10:40 local time, so every relative time, "today" and the
// calendar's now-line render the same on every run. The clock and the sample events are local times, so any time zone works.
const RealDate = Date;
export const NOW = new RealDate(2026, 10, 4, 10, 40).getTime();

class FixedDate extends RealDate {
  constructor(...args: unknown[]) {
    if (args.length) super(...(args as [number]));
    else super(NOW);
  }
  static now(): number {
    return NOW;
  }
}
globalThis.Date = FixedDate as DateConstructor;
