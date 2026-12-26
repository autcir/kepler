import type { ReactElement } from 'react';
import { FIXED_LIMITS, PERMISSION_LEVELS, type PermissionLevel } from '../../../../shared/permission';
import { usePermission } from '../permissionLevel';
import { api } from '../apiClient';
import { useState } from 'react';
import { Surface } from './Surface';

/** The level a new conversation of this person starts from. */
export function PermissionSetting({ onToast }: { onToast: (message: string) => void }): ReactElement | null {
  const { permission } = usePermission(null, onToast);
  const [saved, setSaved] = useState<PermissionLevel | null>(null);
  if (!permission) return null;
  const change = (level: PermissionLevel): void => {
    api.choosePermission({ level }).then(
      (next) => setSaved(next.starting),
      (cause) => onToast(cause instanceof Error ? cause.message : 'The permission level did not change.'),
    );
  };
  return (
    <Surface
      title="Permissions"
      note={`What a new conversation starts from. Each one can be changed with /permissions. ${FIXED_LIMITS}`}
      side={(
        <select
          className="cc-select kp-language"
          aria-label="Permissions of a new conversation"
          value={saved ?? permission.starting}
          onChange={(event) => change(event.target.value as PermissionLevel)}
        >
          {PERMISSION_LEVELS.filter(({ code }) => permission.choices.includes(code)).map(({ code, name }) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </select>
      )}
    />
  );
}
