const status = document.querySelector('#status');
const elements = { items: document.querySelector('#items'), tasks: document.querySelector('#tasks') };

function element(tag, value) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
}

async function request(path, data) {
  const response = await fetch(path, data && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not save your changes.');
  return result;
}

function formFor(kind, id, fields, label) {
  const form = element('form');
  for (const [name, title, type] of fields) {
    const field = element('label', title);
    const input = element(type);
    input.name = name;
    input.required = true;
    if (type !== 'select') input.maxLength = type === 'textarea' ? 2000 : 160;
    field.append(input);
    form.append(field);
  }
  const button = element('button', label);
  form.append(button);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      await request('/api/change', { kind, id, ...Object.fromEntries(new FormData(form)) });
      await load();
      const target = document.getElementById(id);
      (target?.querySelector('summary') ?? target)?.focus();
      status.textContent = 'Changes saved.';
    } catch (error) {
      status.textContent = error.message;
    } finally { button.disabled = false; }
  });
  return form;
}

function render({ items, tasks, comments }) {
  const open = new Set([...document.querySelectorAll('details[open]')].map((node) => node.parentElement.id));
  elements.items.replaceChildren(...items.map((item) => {
    const card = element('article');
    card.id = item.id;
    const meta = element('p', `${item.id} · ${item.priority} · ${item.status}`);
    meta.className = 'meta';
    const details = element('details');
    details.open = open.has(item.id);
    details.append(element('summary', 'Comments and assignments'));
    for (const comment of comments.filter((entry) => entry.id === item.id)) {
      const row = element('p', `${comment.author} · ${new Date(comment.at).toLocaleString('en')}\n${comment.text}`);
      row.className = 'comment';
      details.append(row);
    }
    details.append(formFor('comment', item.id, [['author', 'Name', 'input'], ['text', 'Comment', 'textarea']], 'Save comment'));
    const task = formFor('task', item.id, [['title', 'Task', 'input'], ['description', 'Expected result', 'textarea'], ['assignee', 'Assignee', 'input']], 'Assign task');
    task.elements.assignee.value = 'Codex';
    details.append(task);
    const change = formFor('status', item.id, [['status', 'Milestone status', 'select']], 'Update status');
    change.elements.status.append(...['To do', 'In progress', 'In review', 'Blocked', 'Done'].map((value) => new Option(value, value)));
    change.elements.status.value = item.status;
    details.append(change);
    card.append(meta, element('h3', item.title), element('p', item.acceptance), details);
    return card;
  }));
  elements.tasks.replaceChildren(...tasks.map((task) => {
    const card = element('article');
    card.id = task.taskId;
    card.tabIndex = -1;
    card.append(element('h3', task.title), element('p', `${task.id} · ${task.assignee} · ${task.status}`), element('p', task.description));
    const change = formFor('task-status', task.taskId, [['status', 'Task status', 'select']], 'Update task');
    change.elements.status.append(...['To do', 'In progress', 'In review', 'Blocked', 'Done'].map((value) => new Option(value, value)));
    change.elements.status.value = task.status;
    const copy = element('button', 'Copy task for Codex');
    copy.type = 'button';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(`Take on Kepler task ${task.taskId} (${task.id}): ${task.title}. Expected result: ${task.description}`);
        status.textContent = 'Task copied. Paste it into Codex.';
      } catch {
        status.textContent = 'Clipboard access is unavailable.';
      }
    });
    card.append(copy);
    card.append(change);
    return card;
  }));
  if (!tasks.length) elements.tasks.append(element('p', 'No assigned tasks.'));
}

async function load() {
  render(await request('/api/roadmap'));
  status.textContent = '';
}
if (location.protocol !== 'file:') {
  document.querySelector('#file-link').hidden = true;
  load().catch((error) => { status.textContent = error.message; });
}
