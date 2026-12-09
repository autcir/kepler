import { useEffect, type ReactElement, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  hideCloseButton?: boolean;
  children: ReactNode;
}

export function SettingsDialog({
  open,
  onClose,
  hideCloseButton = false,
  children,
}: SettingsDialogProps): ReactElement | null {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="kp-settings-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Kepler Settings"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kp-settings-dialog">
        {!hideCloseButton && (
          <button
            type="button"
            className="ag-icon-btn"
            style={{
              position: 'absolute',
              top: 12,
              right: 12,
              zIndex: 5,
            }}
            aria-label="Close settings (Esc)"
            title="Close settings (Esc)"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
        {children}
      </div>
    </div>
  );
}
