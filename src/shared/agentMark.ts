export const MARK_LOOP = 2.4;

const SEGMENTS = [
  'M1 3h2.2l2.4 7.2H3.5Z',
  'M8 3h2.2l-3.8 10H4.2Z',
  'M10.8 3h1.7L10 9.5V5.3Z',
  'M13.2 3.2a5 5 0 0 1 2.8 4.5h-2a3.1 3.1 0 0 0-1.6-2.8Z',
  'M16 8.3a5 5 0 0 1-5 4.7H8.7l.8-2H11a3 3 0 0 0 3-2.7Z',
];

export const MARK_PETALS = SEGMENTS.map((d, i) => ({ i, d, phase: i / SEGMENTS.length }));
