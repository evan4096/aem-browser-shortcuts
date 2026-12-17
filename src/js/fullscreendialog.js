import { locateOpenDialogInfo, locateSelectedEditorComponentInfo } from "./common/utils";
import { buildShortcutUrl } from "./common/shortcuts";

async function main() {
  const info = locateOpenDialogInfo() || await locateSelectedEditorComponentInfo();
  const url = buildShortcutUrl('fullscreendialog', { info: info || null });
  if (url) {
    window.open(url);
  }
}

main();
