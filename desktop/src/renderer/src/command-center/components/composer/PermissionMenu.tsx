import { useEffect, useState, type ReactElement } from 'react';
import { Eye, Hand, TriangleAlert, Wrench, type LucideIcon } from 'lucide-react';
import { FIXED_LIMITS, PERMISSION_LEVELS, permissionName, timeLeft, type PermissionLevel } from '../../../../../shared/permission';
import type { PermissionChoice } from '../../permissionLevel';
import { ComposerMenu, MenuItem } from './ComposerMenu';

/** A mark for each level, so none is told by its color alone. */
const MARKS: Record<PermissionLevel, LucideIcon> = { watch: Eye, ask: Hand, act: Wrench, free: TriangleAlert };

export function LevelMark({ level }: { level: PermissionLevel }): ReactElement {
  const Mark = MARKS[level];
  return <Mark size={14} aria-hidden="true" />;
}

/** The name of the level that holds, and the time left when it ends by itself. */
export function useLevelText({ permission, level }: PermissionChoice): string {
  const [now, setNow] = useState(() => Date.now());
  const until = level === 'free' ? permission?.freeUntil ?? null : null;
  useEffect(() => {
    if (!until) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [until]);
  if (!level) return 'Permissions';
  const left = timeLeft(until, now);
  return left ? `${permissionName(level)} · ${left}` : permissionName(level);
}

/** Why this level cannot be chosen now, in the place of what it does. */
function closed({ permission }: PermissionChoice, level: PermissionLevel, begun: boolean): string | null {
  if (!permission || permission.choices.includes(level)) return null;
  if (permission.noFence && (level === 'act' || level === 'free')) return 'Needs a computer that can close the chat in. On Linux, install bubblewrap.';
  if (level === 'free' && !begun && permission.choices.includes('act')) return 'Chosen in a conversation already begun.';
  return 'Your role does not allow it.';
}

interface Props {
  anchor: HTMLElement;
  choice: PermissionChoice;
  begun: boolean;
  onClose: () => void;
  onChoose: (level: PermissionLevel) => void;
}

export function PermissionMenu({ anchor, choice, begun, onClose, onChoose }: Props): ReactElement {
  const holds = useLevelText(choice);
  return (
    <ComposerMenu anchor={anchor} label="Permissions in this conversation" onClose={onClose}>
      <div className="kp-cm-head">Permissions in this conversation</div>
      {PERMISSION_LEVELS.map(({ code, name, detail }) => {
        const why = closed(choice, code, begun);
        return (
          <MenuItem
            key={code}
            icon={<LevelMark level={code} />}
            label={choice.level === code ? holds : name}
            detail={why ?? detail}
            disabled={!choice.permission || why !== null}
            checked={choice.level === code}
            onClick={() => { onClose(); onChoose(code); }}
          />
        );
      })}
      <p className="kp-cm-note">{FIXED_LIMITS}</p>
    </ComposerMenu>
  );
}
