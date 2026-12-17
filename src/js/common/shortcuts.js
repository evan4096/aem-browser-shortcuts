import {
  locateResource,
  locateFullResource,
  requirePort,
  originFor,
  stripJcrContentPath,
  normalizeJcrContentEncoding,
  normalizeJcrContentUnencoded,
  constructDialogUrl,
  constructFullScreenDialogUrl
} from './utils'
import {
  ASSETDETAILS_PATH,
  ASSETS_PATH,
  CONTENT_PATH,
  CRXDE_PATH,
  DAM_PATH,
  DEFAULT_PORT,
  DOT_HTML,
  EDITOR_PATH,
  METADATA_PATH,
  PROPERTIES_PATH,
  REPOBROWSER_PATH,
  SITES_PATH
} from './constants'

/**
 * Builds the destination URL for a shortcut, given a location to read from.
 *
 * This holds the URL-construction logic shared between the content-script
 * entry points in `src/js/*.js` (which act on `window.location` inside the
 * active tab and open the result) and the extension popup (which, when an
 * override URL/path has been pasted into its optional field, acts on that
 * value instead and copies the result to the clipboard).
 *
 * @param {string} name - one of the `data-shortcut` values used in the popup.
 * @param {Object} [options]
 * @param {Location|URL} [options.loc] - defaults to `window.location`.
 * @param {boolean} [options.absolute] - when true, always return an absolute
 *   URL (protocol + host + optional port override), even if `loc` already
 *   has the required port. This is used when the URL will be copied to the
 *   clipboard rather than opened relative to the current tab.
 * @param {{resource: string, resourceType: string}|null} [options.info] -
 *   pre-resolved info about an open dialog / selected editor component, from
 *   `locateOpenDialogInfo` / `locateSelectedEditorComponentInfo`. Only
 *   relevant for `crxde`, `repobrowser`, `modeljson` and `fullscreendialog`,
 *   and only available when acting on a live DOM (i.e. not in override
 *   mode).
 * @returns {string|null} the destination URL, or `null` if the shortcut does
 *   not apply to `loc`.
 */
export const buildShortcutUrl = function (name, { loc, absolute = false, info = null } = {}) {
  loc = loc || (typeof window !== 'undefined' ? window.location : undefined)
  if (!loc) return null

  const prefix = absolute ? originFor(loc, DEFAULT_PORT) : requirePort(DEFAULT_PORT, loc)

  switch (name) {
    case 'edit':
      return buildEditUrl(loc, prefix)
    case 'preview':
      return buildPreviewUrl(loc, prefix)
    case 'sites':
      return buildSitesUrl(loc, prefix)
    case 'properties':
      return buildPropertiesUrl(loc, prefix)
    case 'crxde':
      return buildCrxdeUrl(loc, prefix, info)
    case 'repobrowser':
      return buildRepobrowserUrl(loc, prefix, info)
    case 'modeljson':
      return buildModelJsonUrl(loc, prefix, info)
    case 'dialog':
      return buildDialogUrl(loc, prefix)
    case 'fullscreendialog':
      return buildFullScreenDialogUrl(loc, prefix, info)
    default:
      return null
  }
}

function buildEditUrl (loc, prefix) {
  const pagePath = locateResource(loc)
  if (!pagePath || pagePath === CONTENT_PATH) return null

  const sanitizedPath = stripJcrContentPath(pagePath)
  if (sanitizedPath.startsWith(DAM_PATH)) {
    return prefix + ASSETDETAILS_PATH + sanitizedPath
  }
  return prefix + EDITOR_PATH + sanitizedPath + DOT_HTML
}

function buildPreviewUrl (loc, prefix) {
  const pagePath = locateResource(loc)
  if (!pagePath || pagePath === CONTENT_PATH) return null

  const sanitizedPath = stripJcrContentPath(pagePath)
  return prefix + sanitizedPath + DOT_HTML + '?wcmmode=disabled'
}

function buildSitesUrl (loc, prefix) {
  const pagePath = locateResource(loc)
  if (!pagePath) return null

  const sanitizedPath = stripJcrContentPath(pagePath)
  if (sanitizedPath.startsWith(DAM_PATH)) {
    return prefix + ASSETS_PATH + sanitizedPath.substring(0, sanitizedPath.lastIndexOf('/'))
  }
  return prefix + SITES_PATH + sanitizedPath
}

function buildPropertiesUrl (loc, prefix) {
  const pagePath = locateResource(loc)
  if (!pagePath || pagePath === CONTENT_PATH) return null

  const sanitizedPath = stripJcrContentPath(pagePath)
  if (sanitizedPath.startsWith(DAM_PATH)) {
    return prefix + METADATA_PATH + '?_charset_=utf-8&item=' + sanitizedPath
  }
  return prefix + PROPERTIES_PATH + '?item=' + encodeURIComponent(sanitizedPath)
}

function buildCrxdeUrl (loc, prefix, info) {
  const pagePath = (info && info.resource) || locateFullResource(loc)
  if (!pagePath) return null

  const normalizedPath = normalizeJcrContentEncoding(pagePath)
  return prefix + CRXDE_PATH + '#' + normalizedPath
}

function buildRepobrowserUrl (loc, prefix, info) {
  const pagePath = (info && info.resource) || locateFullResource(loc)
  if (!pagePath) return null

  const normalizedPath = normalizeJcrContentUnencoded(pagePath)
  return prefix + REPOBROWSER_PATH + '#' + normalizedPath
}

function buildModelJsonUrl (loc, prefix, info) {
  let pagePath = (info && info.resource) || locateFullResource(loc)

  // Coming from crx/de or the repository browser: the hash carries the raw
  // path, which may include `/jcr:content` and must be preserved rather than
  // stripped the way `locateResource` strips it for other shortcuts.
  const locationPath = loc.pathname
  if (locationPath === CRXDE_PATH || locationPath.startsWith(REPOBROWSER_PATH)) {
    const hash = loc.hash || ''
    const rawPath = hash.replace(/^#/, '').replace(/\?.*$/, '')
    if (rawPath) {
      pagePath = decodeURIComponent(rawPath)
    }
  }

  if (!pagePath || pagePath === CONTENT_PATH) return null

  const normalizedPath = normalizeJcrContentEncoding(pagePath)
  return prefix + normalizedPath + '.model.json'
}

function buildDialogUrl (loc, prefix) {
  const locationPath = loc.pathname
  let resourcePath = locateFullResource(loc)

  if (locationPath === CRXDE_PATH) {
    const hash = loc.hash || ''
    const rawPath = hash.replace(/^#/, '').replace(/\?.*$/, '')
    if (rawPath) {
      resourcePath = decodeURIComponent(rawPath)
    }
  }

  if (!resourcePath || resourcePath === CONTENT_PATH) return null

  const resourceType = new URLSearchParams(loc.search).get('resourceType')
  if (!resourceType) return null

  const dialogUrl = constructDialogUrl(resourcePath, resourceType)
  if (!dialogUrl) return null

  return prefix + dialogUrl
}

function buildFullScreenDialogUrl (loc, prefix, info) {
  // This shortcut only applies when a dialog is open or a component is
  // selected in the live AEM editor DOM; there is no way to resolve it from
  // a bare URL/path, so it never applies in override mode (`info === null`).
  if (!info || !info.resource || !info.resourceType) return null

  const url = constructFullScreenDialogUrl(info.resource, info.resourceType)
  if (!url) return null

  return prefix + url
}
