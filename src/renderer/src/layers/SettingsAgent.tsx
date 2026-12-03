// Settings › yoji Agent: what shapes yoji Agent's answers: the standing instructions every
// run follows (workspace, then personal; src/shared/agentGuidance.ts has the order and the caps) and the skills it can
// load when a request matches. Its model is picked per chat and defaults in Settings › Chats, which this page links to.
import { useEffect, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { guidanceSet, skillDelete, skillEnable, skillSave, useAgentGuidance, type AgentConn, type AgentGuidanceSettings, type AgentSkill } from '../../../shared/agentClient';
import { INSTRUCTIONS_MAX, parseSkillMd, SKILL_BODY_MAX, SKILL_FILE_MAX, SKILL_FILE_TYPES, SKILL_FILES_MAX, skillMd, skillProblem, skillSlug, tokensOf, type InstructionScope, type SkillFile } from '../../../shared/agentGuidance';
import { agentModelLine } from '../../../shared/agentModels';
import { useAgentModels } from '../AgentModelPicker';
import { useAutoGrow } from '../autoGrow';
import { errorText, useAgentConn } from '../data';
import { I } from '../icons';
import { Markdown } from '../Markdown';
import { openSettings, toast } from '../store';
import { ConfirmDisconnect } from './SettingsIntegrations';
import { Switch } from './Switch';
import { t as translate, type Key, type Translate } from '../../../shared/i18n';
import { useT } from '../../../shared/i18n/react';
import './SettingsAgent.css';

const fail = (e: unknown) => toast(errorText(e), false, 'error');

const sizeText = (t: Translate, text: string, max = INSTRUCTIONS_MAX) => t('settings.agent.size', { count: text.length, max, tokens: tokensOf(text) });

export function SettingsAgent(): ReactElement {
  const conn = useAgentConn(), guidance = useAgentGuidance(conn), agent = useAgentModels();
  const t = useT();
  return (
    <>
      <header className="st-ph">
        <div>
          <h1>{t('settings.nav.agent')}</h1>
          <p>{t('settings.agent.desc')}</p>
        </div>
      </header>
      <div className="st-card">
        <div className="st-row">
          <div className="st-rt">
            <b>{t('settings.model')}</b>
            <span>{agent.note ?? agentModelLine(agent.status, agent.state) ?? t('settings.loading')}</span>
          </div>
          <div className="st-rc">
            <button type="button" className="btn" onClick={() => openSettings('chats')}>{t('settings.agent.changeInChats')}</button>
          </div>
        </div>
      </div>
      <h2 className="st-h2">{t('settings.agent.standing')}</h2>
      <p className="st-note sag-lead">{t('settings.agent.standingLead')}</p>
      {conn && guidance ? (
        <>
          <Instructions conn={conn} scope="workspace" level={guidance.workspace} fallback={guidance.defaultWorkspace} />
          <Instructions conn={conn} scope="personal" level={guidance.personal} fallback="" />
        </>
      ) : (
        <div className="st-card"><div className="st-row sm-skel" aria-label={t('settings.agent.loadingInstructions')}><i /><i /></div></div>
      )}
      <h2 className="st-h2">{t('settings.agent.skills')}</h2>
      <p className="st-note sag-lead">{t('settings.agent.skillsLead')}</p>
      {conn && guidance ? <Skills conn={conn} skills={guidance.skills} /> : <div className="st-card"><div className="st-row sm-skel" aria-label={t('settings.agent.loadingSkills')}><i /><i /></div></div>}
    </>
  );
}

const LEVELS: Record<InstructionScope, Record<'title' | 'desc' | 'placeholder' | 'saved' | 'label' | 'view', Key>> = {
  workspace: {
    title: 'settings.group.workspace',
    desc: 'settings.agent.workspaceDesc',
    placeholder: 'settings.agent.workspacePlaceholder',
    saved: 'settings.agent.savedWorkspace',
    label: 'settings.agent.workspaceInstructions',
    view: 'settings.agent.workspaceView',
  },
  personal: {
    title: 'settings.agent.personal',
    desc: 'settings.agent.personalDesc',
    placeholder: 'settings.agent.personalPlaceholder',
    saved: 'settings.agent.savedPersonal',
    label: 'settings.agent.personalInstructions',
    view: 'settings.agent.personalView',
  },
};

/** One level's markdown editor: Write or Preview, a live count against the cap, Save and Cancel while it differs. */
function Instructions({ conn, scope, level, fallback }: { conn: AgentConn; scope: InstructionScope; level: AgentGuidanceSettings['workspace']; fallback: string }): ReactElement {
  const saved = level.text;
  const [base, setBase] = useState(saved);
  const [text, setText] = useState(saved);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const t = useT();
  if (saved !== base) {
    setBase(saved);
    if (text === base) setText(saved);
  }
  useAutoGrow(area, text, '.st-panel');
  const dirty = text !== saved, over = text.length > INSTRUCTIONS_MAX, info = LEVELS[scope];
  const isDefault = 'isDefault' in level && !!level.isDefault;
  const save = (next: string) => {
    setBusy(true);
    void guidanceSet(conn, scope, next).then(() => toast(t(info.saved), false, 'success'), fail).finally(() => setBusy(false));
  };
  return (
    <div className="st-card sag-ins">
      <div className="sag-ins-h">
        <div className="st-rt">
          <b>{t(info.title)}{scope === 'workspace' && isDefault && !dirty && fallback ? <span className="sag-tag">{t('settings.agent.yojiDefault')}</span> : null}</b>
          <span>{t(info.desc)}</span>
        </div>
        <div className="seg" role="radiogroup" aria-label={t(info.view)}>
          <button type="button" role="radio" aria-checked={!preview} className={preview ? '' : 'on'} onClick={() => setPreview(false)}>{t('settings.agent.write')}</button>
          <button type="button" role="radio" aria-checked={preview} className={preview ? 'on' : ''} onClick={() => setPreview(true)}>{t('settings.agent.preview')}</button>
        </div>
      </div>
      {preview ? (
        <div className="sag-prev">{text.trim() ? <Markdown text={text} /> : <span className="sag-empty">{t('settings.agent.nothingYet')}</span>}</div>
      ) : (
        <textarea
          ref={area}
          className="sag-ed"
          aria-label={t(info.label)}
          value={text}
          spellCheck
          placeholder={t(info.placeholder)}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 's' && e.metaKey && dirty && !over && !busy) {
              e.preventDefault();
              save(text);
            }
          }}
        />
      )}
      <div className="sag-ins-f">
        <span className={`sag-count ${over ? 'bad' : ''}`} aria-live="polite">{sizeText(t, text)}</span>
        <span className="sag-acts">
          {scope === 'workspace' && fallback && !isDefault && !dirty ? <button className="btn ghost" disabled={busy} onClick={() => save(fallback)}>{t('settings.agent.resetDefault')}</button> : null}
          {dirty ? (
            <>
              <button className="btn ghost" disabled={busy} onClick={() => setText(saved)}>{t('settings.cancel')}</button>
              <button className="btn pri" disabled={busy || over} onClick={() => save(text)}>{t(busy ? 'settings.saving' : 'settings.save')}</button>
            </>
          ) : null}
        </span>
      </div>
    </div>
  );
}

/** The skills: each one's name, description, files and switch; Edit opens it in place, and Add skill opens an empty one. */
function Skills({ conn, skills }: { conn: AgentConn; skills: AgentSkill[] }): ReactElement {
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [asking, setAsking] = useState<AgentSkill | null>(null);
  const t = useT();
  return (
    <div className="st-card sag-skills">
      {skills.map((s) =>
        editing === s._id ? (
          <SkillEditor key={s._id} conn={conn} skill={s} onClose={() => setEditing(null)} />
        ) : (
          <div key={s._id} className={`sag-skill ${s.enabled ? '' : 'off'}`}>
            <span className="mcp-tile">{s.name.slice(0, 1).toUpperCase()}</span>
            <div className="st-rt">
              <b className="sag-sname">{s.name}{s.files.length ? <span className="sag-tag">{t('settings.agent.nFiles', { count: s.files.length })}</span> : null}</b>
              <span className="sag-sdesc">{s.description}</span>
            </div>
            <div className="st-rc">
              <button className="btn ghost sag-icon" title={t('settings.agent.copySkill')} aria-label={t('settings.agent.copySkillOf', { name: s.name })} onClick={() => void navigator.clipboard.writeText(skillMd(s)).then(() => toast(t('settings.agent.copiedSkill'), false, 'success'), fail)}>{I.copy}</button>
              <button className="btn ghost sag-icon" title={t('settings.delete')} aria-label={t('settings.deleteName', { name: s.name })} onClick={() => setAsking(s)}>{I.trash}</button>
              <button className="btn" onClick={() => setEditing(s._id)}>{t('settings.edit')}</button>
              <Switch on={s.enabled} label={t('settings.useName', { name: s.name })} onChange={(on) => void skillEnable(conn, s._id, on).catch(fail)} />
            </div>
          </div>
        ),
      )}
      {editing === 'new' ? (
        <SkillEditor conn={conn} onClose={() => setEditing(null)} />
      ) : (
        <button type="button" className="mcp-row mcp-add" onClick={() => setEditing('new')}>
          <span className="mcp-tile">{I.plus}</span>
          <span className="st-rt">
            <b>{t('settings.agent.addSkill')}</b>
            <span>{t(skills.length ? 'settings.agent.addSkillHint' : 'settings.agent.addSkillHintEmpty')}</span>
          </span>
        </button>
      )}
      {asking ? (
        <ConfirmDisconnect
          name={asking.name}
          verb="delete"
          text={t('settings.agent.deleteSkillText')}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            const s = asking;
            setAsking(null);
            void skillDelete(conn, s._id).then(() => toast(t('settings.deletedName', { name: s.name }), false, 'success'), fail);
          }}
        />
      ) : null}
    </div>
  );
}

const readText = (f: File) => f.text();

/** A skill folder picked with Import folder: its SKILL.md and the text files under it, paths relative to the folder. */
async function readFolder(list: FileList): Promise<{ md: string; folder: string; files: SkillFile[]; skipped: string[] }> {
  const all = [...list].map((f) => ({ f, path: (f.webkitRelativePath || f.name).split('/') }));
  const top = all.find((x) => x.path.length === 2 && x.path[1]!.toLowerCase() === 'skill.md') ?? all.find((x) => x.path[x.path.length - 1]!.toLowerCase() === 'skill.md');
  if (!top) throw new Error(translate('settings.agent.noSkillMd'));
  const root = top.path.slice(0, -1).join('/');
  const files: SkillFile[] = [], skipped: string[] = [];
  for (const x of all) {
    const rel = x.path.join('/').slice(root.length + 1);
    if (x === top || !x.path.join('/').startsWith(`${root}/`) || rel.split('/').some((p) => p.startsWith('.'))) continue;
    if (!SKILL_FILE_TYPES.test(rel) || x.f.size > SKILL_FILE_MAX * 4 || files.length >= SKILL_FILES_MAX) {
      skipped.push(rel);
      continue;
    }
    const text = await readText(x.f);
    if (text.length > SKILL_FILE_MAX) skipped.push(rel);
    else files.push({ path: rel, text });
  }
  return { md: await readText(top.f), folder: top.path[top.path.length - 2] ?? '', files, skipped };
}

/** Adds or edits a skill. A whole SKILL.md pasted into Instructions fills in the name and description from its front matter. */
function SkillEditor({ conn, skill, onClose }: { conn: AgentConn; skill?: AgentSkill; onClose: () => void }): ReactElement {
  const [name, setName] = useState(skill?.name ?? '');
  const [description, setDescription] = useState(skill?.description ?? '');
  const [body, setBody] = useState(skill?.body ?? '');
  const [files, setFiles] = useState<SkillFile[]>(skill?.files ?? []);
  const [busy, setBusy] = useState(false);
  const t = useT();
  const folder = useRef<HTMLInputElement>(null), single = useRef<HTMLInputElement>(null), area = useRef<HTMLTextAreaElement>(null), first = useRef<HTMLInputElement>(null);
  useAutoGrow(area, body, '.st-panel');
  useEffect(() => void first.current?.focus(), []);
  const fill = (md: string, from?: string) => {
    const p = parseSkillMd(md, from);
    if (p.name) setName(p.name);
    if (p.description) setDescription(p.description);
    setBody(p.body);
  };
  const input = { name: skillSlug(name), description: description.trim(), body: body.trim(), files };
  const problem = name || description || body ? skillProblem(input) : null;
  const save = () => {
    setBusy(true);
    void skillSave(conn, { ...(skill ? { id: skill._id } : {}), ...input })
      .then(() => (toast(t(skill ? 'settings.savedName' : 'settings.added', { name: input.name }), false, 'success'), onClose()), fail)
      .finally(() => setBusy(false));
  };
  const pickFolder = (e: ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list?.length) return;
    void readFolder(list).then((r) => {
      fill(r.md, r.folder);
      setFiles(r.files);
      if (r.skipped.length) toast(t('settings.agent.leftOut', { count: r.skipped.length, files: `${r.skipped.slice(0, 3).join(', ')}${r.skipped.length > 3 ? '…' : ''}` }), false, 'info');
    }, fail);
    e.target.value = '';
  };
  return (
    <div className="sag-edit" onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onClose())}>
      <div className="mcp-addhead">
        <b>{skill ? t('settings.editName', { name: skill.name }) : t('settings.agent.addASkill')}</b>
        {skill ? null : (
          <span className="sag-acts">
            <button className="btn ghost" onClick={() => single.current?.click()}>{t('settings.agent.importMd')}</button>
            <button className="btn ghost" onClick={() => folder.current?.click()}>{t('settings.agent.importFolder')}</button>
            <input ref={single} type="file" accept=".md,text/markdown,text/plain" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void f.text().then((md) => fill(md), fail);
              e.target.value = '';
            }} />
            <input ref={folder} type="file" hidden {...{ webkitdirectory: '', directory: '' }} onChange={pickFolder} />
          </span>
        )}
      </div>
      <label className="sag-field">
        <span>{t('settings.tags.name')}</span>
        <input ref={first} className="st-in sag-mono" value={name} spellCheck={false} placeholder="weekly-review" aria-label={t('settings.agent.skillName')} onChange={(e) => setName(e.target.value)} onBlur={() => setName(skillSlug(name))} />
      </label>
      <label className="sag-field">
        <span>{t('settings.agent.whenToUse')}</span>
        <textarea className="st-in sag-desc" rows={2} value={description} placeholder={t('settings.agent.whenPlaceholder')} aria-label={t('settings.agent.skillDescription')} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="sag-field">
        <span>{t('settings.agent.instructions')} <em>{t('settings.agent.instructionsHint')}</em></span>
        <textarea
          ref={area}
          className="sag-ed sag-body"
          value={body}
          aria-label={t('settings.agent.skillInstructions')}
          placeholder={t('settings.agent.bodyPlaceholder')}
          onChange={(e) => setBody(e.target.value)}
          onPaste={(e) => {
            const md = e.clipboardData.getData('text/plain');
            if (!/^\s*---\n[\s\S]*?\n---/.test(md.replace(/\r\n?/g, '\n'))) return;
            e.preventDefault();
            fill(md);
          }}
        />
        <span className={`sag-count ${body.length > SKILL_BODY_MAX ? 'bad' : ''}`}>{sizeText(t, body, SKILL_BODY_MAX)}</span>
      </label>
      {files.length ? (
        <div className="sag-field">
          <span>{t('settings.agent.files')} <em>{t('settings.agent.filesHint')}</em></span>
          <ul className="sag-files">
            {files.map((f) => (
              <li key={f.path}>
                <span className="sag-mono">{f.path}</span>
                <span className="sag-fsize">{t('settings.agent.nChars', { count: f.text.length })}</span>
                <button className="btn ghost sag-icon" aria-label={t('settings.removeName', { name: f.path })} onClick={() => setFiles(files.filter((x) => x !== f))}>{I.x}</button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="sag-edit-f">
        <span className="sag-problem" role={problem ? 'alert' : undefined}>{problem}</span>
        <span className="sag-acts">
          <button className="btn ghost" onClick={onClose}>{t('settings.cancel')}</button>
          <button className="btn pri" disabled={busy || !!problem || !body.trim()} onClick={save}>{t(busy ? 'settings.saving' : skill ? 'settings.save' : 'settings.agent.addSkill')}</button>
        </span>
      </div>
    </div>
  );
}
