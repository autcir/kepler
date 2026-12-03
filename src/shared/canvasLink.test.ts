import { describe, expect, it } from 'vitest';
import { chatKey, setAgentHome } from './agents';
import { canvasChatRef, canvasChatUrl, chatRefOf } from './canvasLink';
import { CANVAS } from './canvasAgent';

setAgentHome('https://brain.example/canvas/');

const ref = { canvasId: 'cv_123', chatId: 'chat-9f' };

describe('canvasChatRef', () => {
  it("reads the agent's chat_url", () => {
    expect(canvasChatRef('https://brain.example/canvas/?board=cv_123&chat=chat-9f')).toEqual(ref);
    expect(canvasChatRef('https://brain.example/canvas?chat=chat-9f&board=cv_123&utm=x#top')).toEqual(ref);
    expect(canvasChatRef('  https://BRAIN.example/canvas/?board=cv%5F123&chat=chat-9f ')).toEqual(ref);
  });

  it('reads the vdo:// link', () => {
    expect(canvasChatRef(`vdo://${CANVAS}?board=cv_123&chat=chat-9f`)).toEqual(ref);
    expect(canvasChatRef(`vdo://${CANVAS}/?board=cv_123&chat=chat-9f`)).toEqual(ref);
  });

  it('leaves every other link alone', () => {
    expect(canvasChatRef('https://brain.example/canvas/')).toBeNull();
    expect(canvasChatRef('https://brain.example/canvas/?board=cv_123')).toBeNull();
    expect(canvasChatRef('https://brain.example/canvas/?board=cv_123&chat=')).toBeNull();
    expect(canvasChatRef('https://brain.example/canvas/#canvas/cv_123')).toBeNull();
    expect(canvasChatRef('https://brain.example/other/?board=cv_123&chat=chat-9f')).toBeNull();
    expect(canvasChatRef('https://evil.example/canvas/?board=cv_123&chat=chat-9f')).toBeNull();
    expect(canvasChatRef('http://brain.example/canvas/?board=cv_123&chat=chat-9f')).toBeNull();
    expect(canvasChatRef('https://brain.example/canvas/?board=%E0%A4&chat=chat-9f')).toBeNull();
    expect(canvasChatRef('vdo://integrations?board=cv_123&chat=chat-9f')).toBeNull();
  });
});

describe('chat keys and web links', () => {
  it('round-trips a chat key', () => {
    expect(chatRefOf(chatKey(ref))).toEqual(ref);
    expect(chatRefOf('capy:abc')).toBeNull();
  });

  it('builds the web link it reads', () => {
    const url = canvasChatUrl({ canvasId: 'a b', chatId: 'c&d' });
    expect(url).toBe('https://brain.example/canvas/?board=a%20b&chat=c%26d');
    expect(canvasChatRef(url)).toEqual({ canvasId: 'a b', chatId: 'c&d' });
  });
});
