import { buildShortcutUrl } from './common/shortcuts';

const url = buildShortcutUrl('preview');
if (url) {
  window.open(url);
}
