// What Copy link puts on the clipboard for an agent or Captain chat: its name linked to its URL, the way an issue
// tracker copies an issue. Rich-text editors paste the linked name; plain-text fields get the name and the URL. The Mac and phone apps share this.

const escape = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function chatLink(name: string, url: string): { text: string; html: string } {
  const title = name.trim() || url;
  return { text: title === url ? url : `${title} ${url}`, html: `<a href="${escape(url)}">${escape(title)}</a>` };
}
