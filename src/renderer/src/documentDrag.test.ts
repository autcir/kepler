// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { caretAfterDrag, documentExtensions } from './documentEditor';

const editors: Editor[] = [];
afterEach(() => {
  while (editors.length) editors.pop()?.destroy();
  document.body.innerHTML = '';
});

function mount() {
  const page = document.createElement('div');
  page.className = 'docs-page';
  document.body.append(page);
  const editor = new Editor({
    element: page,
    extensions: documentExtensions(() => {}, { blockHandles: true }),
    content: { type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Pack the tent' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Buy oat milk' }] },
      { type: 'horizontalRule' },
    ] },
  });
  editors.push(editor);
  const lines = [...editor.view.dom.children] as HTMLElement[];
  lines.forEach((line, i) => { line.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: i * 24, width: 600, height: 24 }); });
  const grip = page.querySelector('.docs-handle-grip') as HTMLButtonElement;
  const drag = (type: 'dragstart' | 'dragend') => {
    if (type === 'dragstart') page.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientY: 4 }));
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, 'dataTransfer', { value: { clearData() {}, setData() {}, setDragImage() {}, effectAllowed: 'none' } });
    grip.dispatchEvent(event);
  };
  const selected = () => editor.view.dom.querySelector('.ProseMirror-selectednode');
  return { editor, drag, selected };
}

describe('dragging a block by its grip', () => {
  it('selects the block while it drags and leaves a caret at its end when the drag is cancelled', () => {
    const { editor, drag, selected } = mount();
    drag('dragstart');
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(selected()?.textContent).toBe('Pack the tent');
    drag('dragend');
    expect(selected()).toBeNull();
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.selection.empty).toBe(true);
    expect(editor.state.selection.from).toBe(1 + 'Pack the tent'.length);
  });

  it('leaves a caret at the end of the dropped block, not the block selected', () => {
    const { editor, drag, selected } = mount();
    drag('dragstart');
    const { state } = editor;
    const moved = state.doc.child(0), at = moved.nodeSize + state.doc.child(1).nodeSize;
    const tr = state.tr.insert(at, moved).delete(0, moved.nodeSize);
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, at - moved.nodeSize)).setMeta('uiEvent', 'drop'));
    expect(selected()?.textContent).toBe('Pack the tent');
    drag('dragend');
    expect(selected()).toBeNull();
    expect(editor.state.doc.child(1).textContent).toBe('Pack the tent');
    expect(editor.state.selection.empty).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe('Pack the tent');
    expect(editor.state.selection.$from.parentOffset).toBe('Pack the tent'.length);
  });

  it('keeps an atom such as a divider selected', () => {
    const { editor } = mount();
    const rule = editor.state.doc.child(0).nodeSize + editor.state.doc.child(1).nodeSize;
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, rule)));
    expect(caretAfterDrag(editor.state)).toBeNull();
  });
});
