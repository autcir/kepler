// The icons a project can use. Keys are stored on the project; the renderer maps each key to
// a Lucide line icon. A project without a key shows the default project glyph.
import { t, type Key } from './i18n';

export const PROJECT_ICONS = [
  ['folder', 'Folder', 'files directory'],
  ['briefcase', 'Briefcase', 'work job business client'],
  ['rocket', 'Rocket', 'launch ship startup'],
  ['target', 'Target', 'goal aim focus'],
  ['flag', 'Flag', 'milestone goal'],
  ['zap', 'Zap', 'lightning bolt fast energy'],
  ['star', 'Star', 'favorite important'],
  ['sparkles', 'Sparkles', 'stars magic new ai'],
  ['heart', 'Heart', 'love health favorite'],
  ['trophy', 'Trophy', 'win award prize'],
  ['award', 'Award', 'medal badge prize'],
  ['diamond', 'Diamond', 'gem premium'],
  ['palette', 'Palette', 'art color paint design'],
  ['pen-tool', 'Pen tool', 'vector design illustration'],
  ['brush', 'Brush', 'paint art design'],
  ['paint', 'Paint roller', 'roller brush wall'],
  ['magic-wand', 'Magic wand', 'magic effects'],
  ['bezier', 'Bezier curve', 'vector path design'],
  ['cursor', 'Cursor', 'click pointer interaction'],
  ['layout', 'Layout', 'grid wireframe ui'],
  ['grid', 'Grid', 'layout tiles'],
  ['layers', 'Layers', 'stack design'],
  ['figma', 'Figma', 'design tool'],
  ['type', 'Type', 'text font typography'],
  ['scissors', 'Scissors', 'cut craft'],
  ['image', 'Image', 'photo picture'],
  ['camera', 'Camera', 'photo photography'],
  ['film', 'Film', 'movie video cinema'],
  ['clapperboard', 'Clapperboard', 'movie film video'],
  ['video', 'Video', 'recorder camera'],
  ['youtube', 'YouTube', 'video channel'],
  ['music', 'Music', 'song note audio'],
  ['headphones', 'Headphones', 'audio music listen'],
  ['microphone', 'Microphone', 'audio record voice'],
  ['podcast', 'Podcast', 'audio show'],
  ['code', 'Code', 'development programming'],
  ['terminal', 'Terminal', 'console command shell'],
  ['cpu', 'Chip', 'cpu hardware processor'],
  ['database', 'Database', 'data storage'],
  ['server', 'Server', 'backend hosting'],
  ['git-branch', 'Branch', 'git version'],
  ['puzzle', 'Puzzle', 'plugin extension piece'],
  ['tool', 'Tool', 'wrench fix build'],
  ['settings', 'Settings', 'gear cog config'],
  ['globe', 'Globe', 'world web website internet'],
  ['browser', 'Browser', 'website web window'],
  ['monitor', 'Monitor', 'desktop screen display'],
  ['laptop', 'Laptop', 'computer mac'],
  ['phone', 'Phone', 'mobile app'],
  ['link', 'Link', 'url chain'],
  ['book', 'Book', 'read reading library'],
  ['bookmark', 'Bookmark', 'save read later'],
  ['graduation', 'Graduation', 'school study learn course'],
  ['lightbulb', 'Lightbulb', 'idea think'],
  ['file', 'File', 'document page'],
  ['clipboard', 'Clipboard', 'checklist todo'],
  ['list', 'List', 'bullets items'],
  ['check-circle', 'Check', 'done complete'],
  ['calendar', 'Calendar', 'date schedule event'],
  ['clock', 'Clock', 'time'],
  ['hourglass', 'Hourglass', 'time wait'],
  ['bell', 'Bell', 'notification alert reminder'],
  ['mail', 'Mail', 'email inbox letter'],
  ['message', 'Message', 'chat comment talk'],
  ['announcement', 'Announcement', 'megaphone marketing launch'],
  ['send', 'Send', 'paper plane share'],
  ['users', 'Users', 'team people group'],
  ['user', 'User', 'person profile'],
  ['face-smile', 'Smile', 'happy face emoji'],
  ['thumbs-up', 'Thumbs up', 'like approve'],
  ['home', 'Home', 'house personal'],
  ['building', 'Building', 'office company city'],
  ['bank', 'Bank', 'finance money'],
  ['chart', 'Chart', 'bar analytics stats'],
  ['pie-chart', 'Pie chart', 'analytics stats'],
  ['trend-up', 'Trend up', 'growth increase'],
  ['activity', 'Activity', 'pulse health fitness'],
  ['speedometer', 'Speedometer', 'performance dashboard'],
  ['shopping-bag', 'Shopping bag', 'store shop retail'],
  ['cart', 'Cart', 'shopping store ecommerce'],
  ['tag', 'Tag', 'label price'],
  ['ticket', 'Ticket', 'event pass'],
  ['gift', 'Gift', 'present birthday'],
  ['credit-card', 'Credit card', 'payment money'],
  ['wallet', 'Wallet', 'money finance'],
  ['coins', 'Coins', 'money finance savings'],
  ['piggy-bank', 'Piggy bank', 'savings money'],
  ['receipt', 'Receipt', 'invoice bill expense'],
  ['calculator', 'Calculator', 'math tax accounting'],
  ['scales', 'Scales', 'legal law balance'],
  ['package', 'Package', 'box delivery shipping'],
  ['box', 'Box', 'archive storage'],
  ['truck', 'Truck', 'delivery shipping'],
  ['plane', 'Plane', 'travel flight trip'],
  ['car', 'Car', 'drive travel'],
  ['luggage', 'Luggage', 'travel trip suitcase'],
  ['backpack', 'Backpack', 'school hike travel'],
  ['map', 'Map', 'travel location'],
  ['pin', 'Pin', 'location place marker'],
  ['compass', 'Compass', 'explore direction'],
  ['route', 'Route', 'path journey'],
  ['sun', 'Sun', 'day summer weather'],
  ['moon', 'Moon', 'night sleep'],
  ['cloud', 'Cloud', 'weather sky'],
  ['snowflake', 'Snowflake', 'winter cold'],
  ['umbrella', 'Umbrella', 'rain weather'],
  ['droplet', 'Droplet', 'water drop'],
  ['feather', 'Feather', 'write light leaf nature'],
  ['atom', 'Atom', 'science physics'],
  ['beaker', 'Beaker', 'science lab experiment'],
  ['microscope', 'Microscope', 'science research'],
  ['telescope', 'Telescope', 'space explore research'],
  ['medical', 'Medical', 'health doctor cross'],
  ['gaming', 'Gaming', 'game controller play'],
  ['key', 'Key', 'access password'],
  ['lock', 'Lock', 'private security'],
  ['shield', 'Shield', 'security protect'],
  ['life-buoy', 'Life buoy', 'help support'],
] as const;

export type ProjectIconKey = (typeof PROJECT_ICONS)[number][0];

const KEYS = new Set<string>(PROJECT_ICONS.map(([k]) => k));

export const isProjectIcon = (key: string): key is ProjectIconKey => KEYS.has(key);

/** Icons whose name, key or keywords contain every word of the query; name matches first. */
export function searchProjectIcons(query: string): ProjectIconKey[] {
  const q = query.trim().toLowerCase();
  if (!q) return PROJECT_ICONS.map(([k]) => k);
  const words = q.split(/\s+/);
  const shown = (k: string, name: string) => `${t(iconName(k)).toLowerCase()} ${name.toLowerCase()}`;
  const hits = PROJECT_ICONS.filter(([k, name, kw]) => {
    const hay = `${shown(k, name)} ${k} ${kw}`;
    return words.every((w) => hay.includes(w));
  });
  const rank = ([k, name]: (typeof PROJECT_ICONS)[number]) => (t(iconName(k)).toLowerCase().startsWith(q) || name.toLowerCase().startsWith(q) ? 0 : shown(k, name).includes(q) ? 1 : 2);
  return hits.sort((a, b) => rank(a) - rank(b)).map(([k]) => k);
}

/** An icon's name as people see it, in the language in use: t(iconName(k)), '' for the default glyph. The names and keywords above stay English for search. */
export const iconName = (k: string): Key => (k ? `tasks.icon.${k}` : 'tasks.icon.default') as Key;
