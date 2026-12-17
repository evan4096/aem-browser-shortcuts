# AEM Browser Shortcuts Chrome Extension

A Chrome extension that provides quick access to AEM (Adobe Experience Manager) shortcuts through a popup drawer.

## Features

- **CRXDE**: Opens the current page in CRXDE Lite
- **Repo Browser**: Opens the current page in the Granite Repository Browser (`/libs/granite/repobrowser/`)
- **Edit**: Opens the current page in the AEM editor
- **Preview**: Opens the current page in preview mode (WCM mode disabled)
- **Sites**: Opens the current page in the Sites console
- **Properties**: Opens the properties dialog for the current page

## Override URL/path field

The popup has an optional text field below the status line. By default it's
empty and the shortcuts act on the active tab, as described above. When it
has a value:

- **Full URL** (e.g. `https://author.example.com/content/mysite/en/page.html`):
  shortcut buttons build the destination URL from it instead of the active
  tab, and that URL is remembered for the rest of the browser session.
- **Path** (e.g. `/content/mysite/en/page`): resolved against the last full
  URL pasted into the field during this session. If no URL has been pasted
  yet, an error is shown.

In both cases, clicking a shortcut copies the resulting URL to the clipboard
instead of opening it, and the popup shows a "Copied to clipboard" message.
Only the shortcuts that apply to the resolved URL are shown; "Full Screen
Dialog" never applies, since it depends on the live editor page.

## Development

### Prerequisites

- Node.js and npm

### Setup

1. Install dependencies:
```bash
npm install
```

2. Build the extension:
```bash
npm run build
```

This will:
- Generate extension icons
- Build all JavaScript files
- Copy manifest, popup files, and icons to the `dist` directory

### Loading the Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in the top right)
3. Click "Load unpacked"
4. Select the `dist` directory from this project
5. The extension icon should appear in your Chrome toolbar

### Usage

1. Navigate to any AEM page
2. Click the extension icon in the Chrome toolbar
3. Click on any shortcut button in the popup drawer
4. The shortcut will execute in the current tab

Alternatively, paste a full AEM URL (or, after pasting one, a bare path) into
the override field at the bottom of the popup; shortcut clicks then copy the
resulting URL to the clipboard instead.

## Project Structure

```
src/
  js/
    crxde.js          # CRXDE shortcut
    repobrowser.js    # Repo Browser shortcut
    edit.js           # Edit shortcut
    preview.js        # Preview shortcut
    sites.js          # Sites shortcut
    properties.js     # Properties shortcut
    common/           # Shared utilities, constants, and shortcut URL builder
  popup/
    popup.html        # Extension popup UI
    popup.css         # Popup styles
    popup.js          # Popup logic
  icons/              # Extension icons (generated)
manifest.json         # Chrome extension manifest
```

## Building

- `npm run build` - Build the extension for production
- `npm run build:icons` - Generate extension icons only
- `npm run build:js` - Build JavaScript files only
