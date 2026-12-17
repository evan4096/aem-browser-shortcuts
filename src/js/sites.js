import { buildShortcutUrl } from './common/shortcuts';

const url = buildShortcutUrl('sites');
if (url) {
  window.open(url);
}
