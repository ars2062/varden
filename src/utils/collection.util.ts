import type { Collection } from '@/api';

const routeSegment = (collection: Collection) =>
  collection.kind === 'group' ? 'g' : 'p';

/** The path every view of a collection starts with, e.g. `/c/<connection>/g/12/`. */
export const collectionPrefix = (
  connectionId: string,
  collection: Collection,
) => `/c/${connectionId}/${routeSegment(collection)}/${collection.id}/`;

/** The URL of one view of a collection, carrying its full path for the page header. */
export const collectionUrl = (
  connectionId: string,
  collection: Collection,
  view: string,
  path: string,
) =>
  `${collectionPrefix(connectionId, collection)}${view}?path=${encodeURIComponent(path)}`;

export const sameCollection = (a: Collection, b: Collection) =>
  a.kind === b.kind && a.id === b.id;
