import { describe, expect, it } from 'vitest';
import { chatLink } from './chatLink';

describe('chatLink', () => {
  const url = 'https://agents.example.com/canvas/?board=c1&chat=k2';

  it('links the name to the URL, with the name and URL as plain text', () => {
    expect(chatLink('Recreation: x.com/adasketch', url)).toEqual({
      text: `Recreation: x.com/adasketch ${url}`,
      html: '<a href="https://agents.example.com/canvas/?board=c1&amp;chat=k2">Recreation: x.com/adasketch</a>',
    });
  });

  it('escapes the name', () => {
    expect(chatLink('<b>"A & B"</b>', url).html).toBe('<a href="https://agents.example.com/canvas/?board=c1&amp;chat=k2">&lt;b&gt;&quot;A &amp; B&quot;&lt;/b&gt;</a>');
  });

  it('falls back to the URL when the chat has no name', () => {
    expect(chatLink('  ', url)).toEqual({ text: url, html: '<a href="https://agents.example.com/canvas/?board=c1&amp;chat=k2">https://agents.example.com/canvas/?board=c1&amp;chat=k2</a>' });
  });
});
