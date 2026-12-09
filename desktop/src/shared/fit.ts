/** Where a picture of `content` px sits when fitted whole and centred in a `box` (the lightbox page), so its edge can be drawn. */
export function containRect(content: { width: number; height: number }, box: { width: number; height: number }): { x: number; y: number; width: number; height: number } | null {
  if (!(content.width > 0 && content.height > 0 && box.width > 0 && box.height > 0)) return null;
  const k = Math.min(box.width / content.width, box.height / content.height);
  const width = content.width * k, height = content.height * k;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}
