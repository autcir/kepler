// Your face: the photo from Settings → Profile, or your initials when there's none or it won't load.
import { useState, type ReactElement } from 'react';
import { initials } from '../../shared/profile';
import { useUI } from './store';

export function ProfileFace({ className }: { className: string }): ReactElement {
  const { name, photo } = useUI().profile;
  const [failed, setFailed] = useState('');
  if (photo && failed !== photo) return <img className={className} src={photo} alt="" draggable={false} onError={() => setFailed(photo)} />;
  return (
    <span className={`${className} face-init`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
