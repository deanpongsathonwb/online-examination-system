import { getRuntimeConstants } from '../utils/gasRuntime';
import type uiJsonType from './ui.json';

export { ROUTES, buildRoute } from './routes';
export { STORAGE_PREFIX, SEED_VERSION, STORAGE_KEYS } from './storage';
export { ICON_REGISTRY, type IconId } from './icons';

export const UI = getRuntimeConstants<typeof uiJsonType>();
