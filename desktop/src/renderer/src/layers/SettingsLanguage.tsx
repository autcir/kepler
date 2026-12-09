// Settings › Language: a pill naming the language in use that opens the list (System, then each language by its own
// name), in the model picker's style. A pick here holds on every device through the backend (integrationsData).
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LANGUAGE_NAMES, LANGUAGES, matchLanguage, type LanguagePref } from '../../../shared/i18n';
import { useT } from '../../../shared/i18n/react';
import { I } from '../icons';
import { setLanguagePref } from '../integrationsData';
import { useUI } from '../store';
import '../ModelPicker.css';

const WIDTH = 240;
const CHOICES: LanguagePref[] = ['system', ...LANGUAGES];

/** A translated sentence with elements in its {slots}, such as a command in <code>. */
export function Rich({ text, parts }: { text: string; parts: Record<string, ReactNode> }): ReactElement {
  return <>{text.split(/\{(\w+)\}/).map((piece, i) => <Fragment key={i}>{i % 2 ? (parts[piece] ?? `{${piece}}`) : piece}</Fragment>)}</>;
}

export function LanguagePicker(): ReactElement {
  const { language } = useUI();
  const t = useT();
  const [open, setOpen] = useState(false);
  const pill = useRef<HTMLButtonElement>(null);
  const shown = matchLanguage(navigator.languages);
  const label = (pref: LanguagePref) => (pref === 'system' ? t('settings.language.system') : LANGUAGE_NAMES[pref]);
  return (
    <>
      <button ref={pill} type="button" className={`mpk-pill ${open ? 'on' : ''}`} aria-haspopup="listbox" aria-expanded={open} aria-label={`${t('settings.language')}: ${label(language)}`} onClick={() => setOpen((o) => !o)}>
        <span className="mpk-pill-lab">{language === 'system' ? t('settings.language.systemIs', { language: LANGUAGE_NAMES[shown] }) : LANGUAGE_NAMES[language]}</span>
        {I.chev}
      </button>
      {open ? (
        <LanguageList
          anchor={pill.current}
          value={language}
          system={LANGUAGE_NAMES[shown]}
          label={label}
          caption={t('settings.language')}
          close={(refocus) => {
            setOpen(false);
            if (refocus) pill.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

function LanguageList({ anchor, value, system, label, caption, close }: { anchor: HTMLElement | null; value: LanguagePref; system: string; label: (pref: LanguagePref) => string; caption: string; close: (refocus: boolean) => void }): ReactElement {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(() => Math.max(0, CHOICES.indexOf(value)));
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: -9999, top: 0 });
  useLayoutEffect(() => {
    const r = anchor?.getBoundingClientRect();
    if (r) setPos({ left: Math.max(8, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - 8)), top: r.bottom + 6 });
  }, [anchor]);
  useEffect(() => {
    root.current?.focus();
    const down = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!root.current?.contains(target) && !anchor?.contains(target)) close(false);
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [anchor]);
  const pick = (pref: LanguagePref) => {
    setLanguagePref(pref);
    close(true);
  };
  return createPortal(
    <div
      ref={root}
      className="pop mpk"
      role="listbox"
      aria-label={caption}
      tabIndex={-1}
      style={{ width: WIDTH, ...pos }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') return e.preventDefault(), close(true);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') return e.preventDefault(), setAt(Math.max(0, Math.min(CHOICES.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))));
        if (e.key === 'Enter') return e.preventDefault(), pick(CHOICES[at]!);
      }}
    >
      <div className="mpk-list">
        {CHOICES.map((pref, i) => (
          <div key={pref} role="option" aria-selected={pref === value} className={`mpk-opt ${i === at ? 'at' : ''}`} onMouseMove={() => i !== at && setAt(i)} onClick={() => pick(pref)}>
            <span className="mpk-name" lang={pref === 'system' ? undefined : pref}>
              {label(pref)}
            </span>
            {pref === 'system' ? <span className="mpk-via lang-via">{system}</span> : null}
            <span className="mpk-tick">{pref === value ? I.check : null}</span>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
