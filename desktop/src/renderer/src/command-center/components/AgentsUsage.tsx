import type { ReactElement } from 'react';
import type { PlanWindow, Usage } from '../../../../shared/terminals';

const TIGHT = 20;

/** "5 hours", "7 days". */
export const lasts = (hours: number): string => (hours < 48 ? `${hours} hours` : `${Math.round(hours / 24)} days`);

const again = (window: PlanWindow): string =>
  window.resets ? new Date(window.resets * 1000).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';

function Bar({ part, label }: { part: number; label: string }): ReactElement {
  return (
    <span className={`kp-use-bar${part < TIGHT ? ' is-tight' : ''}`} role="img" aria-label={label}>
      <i style={{ width: `${part}%` }} />
    </span>
  );
}

/** What is left of the plans the agents run on, and the skills they opened this week. */
export function AgentsUsage({ usage }: { usage: Usage }): ReactElement {
  const most = Math.max(1, ...usage.skills.map((skill) => skill.times));
  return (
    <div className="kp-use">
      {usage.plans.length > 0 && (
        <section aria-label="What is left">
          <h2>What is left</h2>
          <ul className="kp-use-plans">
            {usage.plans.map((plan) => (
              <li key={plan.name} aria-current={plan.next || undefined}>
                <h3>
                  <span translate="no">{plan.name}</span>
                  {plan.next && <small>Use this one</small>}
                  {plan.late && <small>Old reading</small>}
                </h3>
                {plan.windows.map((window) => (
                  <p key={window.hours}>
                    <span>{lasts(window.hours)}</span>
                    <b className="cc-num">{Math.round(window.left)}%</b>
                    <Bar part={window.left} label={`${Math.round(window.left)}% left`} />
                    {again(window) && <small>Starts again {again(window)}</small>}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}
      {usage.skills.length > 0 && (
        <section aria-label="Skills of the week">
          <h2>Skills of the week</h2>
          <ul className="kp-use-skills">
            {usage.skills.map((skill) => (
              <li key={skill.name}>
                <span translate="no">{skill.name}</span>
                <i style={{ width: `${(100 * skill.times) / most}%` }} aria-hidden="true" />
                <b className="cc-num">{skill.times}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
