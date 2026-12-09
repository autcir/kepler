export type BrowserPageAction =
  | { action: 'inspect' | 'screenshot' }
  | { action: 'click'; selector: string }
  | { action: 'fill'; selector: string; value: string };

export function parseBrowserPageAction(input: unknown): BrowserPageAction {
  if (!input || typeof input !== 'object') throw new Error('Expected a browser action object');
  const request = input as Record<string, unknown>;
  if (request.action === 'inspect' || request.action === 'screenshot') return { action: request.action };
  const { selector } = request;
  if (typeof selector !== 'string' || !selector || selector.length > 256) throw new Error('Invalid selector');
  if (request.action === 'click') return { action: 'click', selector };
  if (request.action === 'fill' && typeof request.value === 'string' && request.value.length <= 1000) {
    return { action: 'fill', selector, value: request.value };
  }
  throw new Error('Unsupported browser action');
}

export function browserPageActionSource(request: BrowserPageAction): string {
  return `(() => {
    const request = ${JSON.stringify(request)};
    if (request.action === 'inspect') {
      return {
        title: document.title.slice(0, 256),
        path: location.pathname,
        text: document.body?.innerText.slice(0, 8000) ?? '',
        controls: Array.from(document.querySelectorAll('button, a[href], input, textarea, [role="button"]'))
          .filter((element) => element.getClientRects().length)
          .slice(0, 50)
          .map((element) => ({
            tag: element.tagName.toLowerCase(),
            id: element.id.slice(0, 100),
            testId: (element.getAttribute('data-testid') ?? '').slice(0, 100),
            label: (element.getAttribute('aria-label') || element.innerText || element.labels?.[0]?.innerText || '').trim().slice(0, 140),
          })),
      };
    }
    const matches = document.querySelectorAll(request.selector);
    if (matches.length !== 1) throw new Error('Selector must match exactly one element');
    const target = matches[0];
    const rect = target.getBoundingClientRect();
    const style = getComputedStyle(target);
    if (!rect.width || !rect.height || style.visibility !== 'visible' ||
        target.closest('[inert], [aria-disabled="true"]') || target.matches(':disabled')) {
      throw new Error('Target is hidden or disabled');
    }
    if (request.action === 'click') {
      if (!target.matches('a[href], button, input[type="button"], input[type="submit"], [role="button"]:not(input, label, select, textarea)')) {
        throw new Error('Target must be a button or link');
      }
      if (target.closest('a[download]')) throw new Error('Downloads are unavailable');
      target.click();
      return { clicked: true };
    }
    const input = target instanceof HTMLInputElement && ['text', 'search', 'email', 'tel', 'url', 'number'].includes(target.type);
    if ((!input && !(target instanceof HTMLTextAreaElement)) || target.readOnly || target.autocomplete?.startsWith('cc-')) {
      throw new Error('Target must be a writable text field');
    }
    const type = input ? HTMLInputElement : HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(type.prototype, 'value').set.call(target, request.value);
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
    return { filled: true };
  })()`;
}
