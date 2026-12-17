import { buildShortcutUrl } from './common/shortcuts';

const url = buildShortcutUrl('edit');
if (url) {
  window.open(url);
}
