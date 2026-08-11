import { commands } from './generated/bindings';

/** Tells the core whether quitting now would discard drafts, so Cmd+Q asks first. */
export const setUnsaved = (unsaved: boolean) => commands.setUnsaved(unsaved);

/** Quits the app; used after the user confirmed discarding drafts. */
export const quitApp = () => commands.quit();
