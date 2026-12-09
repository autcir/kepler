import { MARK_PETALS } from '../src/shared/agentMark';

export const FLOWER = `<svg class="mark" viewBox="0 0 16 16" width="16.45" height="15" aria-hidden="true">${MARK_PETALS.map((p) => `<path d="${p.d}"/>`).join('')}</svg>`;
