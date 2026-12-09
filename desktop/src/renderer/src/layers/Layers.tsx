// The overlay stack (the mockup's #layer): modals get a scrim that closes them.
import { Fragment, useEffect, type ReactElement } from 'react';
import { closeTop, useUI } from '../store';
import { AccountMenu } from './AccountMenu';
import { BlockPop } from './BlockPop';
import { ContextMenu } from './ContextMenu';
import { DisplayPop } from './Display';
import { Keys } from './Keys';
import { Menu } from './Menu';
import { QuickAdd } from './QuickAdd';
import { TaskPanel } from './TaskPanel';

export function Layers(): ReactElement {
  const { layers } = useUI();
  useEffect(() => {
    document.documentElement.classList.toggle('layer-open', layers.length > 0);
  }, [layers.length]);
  return (
    <div id="layer">
      {layers.map((l) => (
        <Fragment key={l.key}>
          {l.kind === 'modal' ? (
            <div
              className={`scrim ${l.type === 'menu' && l.spec.anchor ? 'clear' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                closeTop();
              }}
            />
          ) : null}
          {l.type === 'menu' ? <Menu spec={l.spec} /> : null}
          {l.type === 'keys' ? <Keys /> : null}
          {l.type === 'task' ? <TaskPanel id={l.id} /> : null}
          {l.type === 'quick' ? <QuickAdd status={l.status} draft={l.draft} project={l.project} onClose={closeTop} /> : null}
          {l.type === 'ctx' ? <ContextMenu x={l.x} y={l.y} /> : null}
          {l.type === 'account' ? <AccountMenu left={l.left} bottom={l.bottom} /> : null}
          {l.type === 'display' ? <DisplayPop right={l.right} top={l.top} /> : null}
          {l.type === 'bpop' ? <BlockPop id={l.id} focus={l.focus} layerKey={l.key} /> : null}
        </Fragment>
      ))}
    </div>
  );
}
