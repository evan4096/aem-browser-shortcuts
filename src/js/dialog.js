import { buildShortcutUrl } from "./common/shortcuts";

const url = buildShortcutUrl('dialog');
if (url) {
  window.open(url);
}
