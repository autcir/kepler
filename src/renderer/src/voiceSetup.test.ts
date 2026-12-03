// The mic when no speech service is set up: it offers Settings › Integrations instead of recording.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MicButton, VoiceStrip, type Voice } from './voice';

const voice = (over: Partial<Voice>): Voice => ({ state: { phase: 'idle' }, level: { current: 0 }, start: () => undefined, accept: () => undefined, retry: () => undefined, discard: () => undefined, setUp: true, ...over });

describe('voice input without a speech key', () => {
  it('draws the mic as not set up, and the usual mic once a service answers or while status loads', () => {
    expect(renderToStaticMarkup(createElement(MicButton, { voice: voice({ setUp: false }), onListen: () => undefined }))).toContain('aria-label="Voice input isn’t set up"');
    for (const setUp of [true, undefined]) expect(renderToStaticMarkup(createElement(MicButton, { voice: voice({ setUp }), onListen: () => undefined }))).toContain('aria-label="Voice input"');
  });

  it('says what voice needs and links to Integrations after a tap', () => {
    const html = renderToStaticMarkup(createElement(VoiceStrip, { voice: voice({ setUp: false, state: { phase: 'error', code: 'not_set_up' } }) }));
    expect(html).toContain('Voice input needs a speech key.');
    expect(html).toContain('>Set up voice</button>');
    expect(renderToStaticMarkup(createElement(VoiceStrip, { voice: voice({}) }))).toBe('');
  });
});
