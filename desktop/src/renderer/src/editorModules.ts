// The Documents view and the task description editor carry Tiptap and ProseMirror, about a third of the renderer's
// JavaScript, so they load after the first screen instead of in the first-load chunk.
import { lazyModule } from './lazyModule';

export const documentsModule = lazyModule(() => import('./Documents'));
export const taskNotesModule = lazyModule(() => import('./TaskNotes'));
