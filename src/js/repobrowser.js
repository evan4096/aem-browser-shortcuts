import { locateOpenDialogInfo, locateSelectedEditorComponentInfo } from './common/utils';
import { buildShortcutUrl } from './common/shortcuts';

/* check if coming from editor with full resource identified */
const info = locateOpenDialogInfo() || await locateSelectedEditorComponentInfo();

const url = buildShortcutUrl('repobrowser', { info: info || null });
if (url) {
  window.open(url);
}
