import { buildShortcutUrl } from './common/shortcuts';

const url = buildShortcutUrl('properties');
if (url) {
  window.open(url);
}
