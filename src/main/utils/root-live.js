const { liveSync } = require('livesync-hyperclay');
const runtimeAssets = require('../runtime-assets');

// The text a tab that does not handle file-changed notices shows: an older ClayJS logs it, and a
// legacy page with window.toast shows it, so it says to reload.
const FILE_CHANGED_MSG = 'A file this page uses changed, so reload to get the update.';

// Every document channel a tab has open, so a change to a separate script or stylesheet can reach
// all of one root's open documents: livesync-hyperclay does not list its channels. Keyed by the
// channel's live key; the value names the channel's root and the connections on it.
const openChannels = new Map();

// A frame or an external-change notice goes to browsers, and a browser that receives
// `https://clayjs.com/...` stylesheet hrefs morphs them in and then fetches them, which
// fails offline. Both are projected the way a served document is, but without the
// descriptor: the receiving tab already holds one, and an inserted element would shift
// live sync's identity map. A payload with no runtime URL is passed through unchanged.
function project(html) {
  const result = runtimeAssets.projectRuntimeHTML(html, {
    releases: runtimeAssets.releases,
    selectedVersion: runtimeAssets.selectedVersion,
    descriptor: false,
  });
  return result.mappings.length ? result.html : html;
}

function projectPayload(payload) {
  if (!payload || typeof payload.html !== 'string') return payload;
  const html = project(payload.html);
  return html === payload.html ? payload : { ...payload, html };
}

function projectNotice(payload) {
  const data = payload && payload.data;
  if (!data || data.kind !== 'external-change' || typeof data.html !== 'string') return payload;
  const html = project(data.html);
  return html === data.html ? payload : { ...payload, data: { ...data, html } };
}

function liveKeyFor(root) {
  if (!root || root.kind === 'personal') return (rel) => rel;
  return (rel) => `${root.id}:${rel}`;
}

function rootScopeOf(root) {
  return !root || root.kind === 'personal' ? '' : String(root.id);
}

// The URL path a root's origin serves rel at: every root is served from the top of its own origin.
function urlPathOf(rel) {
  return '/' + rel.split('/').map(encodeURIComponent).join('/');
}

function trackOpen(channel, scope, res) {
  let entry = openChannels.get(channel);
  if (!entry) {
    entry = { scope, connections: new Set() };
    openChannels.set(channel, entry);
  }
  entry.connections.add(res);
}

function trackClosed(channel, res) {
  const entry = openChannels.get(channel);
  if (!entry) return;
  entry.connections.delete(res);
  if (!entry.connections.size) openChannels.delete(channel);
}

// Tells every open document in one root, on both lanes, that the separate file at rel changed, at
// each address the root's origin serves it at: its own path, and /_/uploads/ for a file in
// uploads/, which is how a page links its uploads. ClayJS reloads a matching stylesheet or script
// in place, or offers a reload.
function notifyFileChanged(scope, rel, { change, stamp }) {
  const paths = [urlPathOf(rel)];
  const upload = rel.startsWith('uploads/') ? rel.slice('uploads/'.length) : '';
  if (upload) paths.push('/_/uploads' + urlPathOf(upload));
  for (const path of paths) {
    const payload = {
      msgType: 'info',
      msg: FILE_CHANGED_MSG,
      data: { kind: 'file-changed', path, change, stamp: String(stamp) },
    };
    for (const [channel, entry] of openChannels) {
      if (entry.scope === scope) liveSync.notify(channel, payload, { lane: 'all' });
    }
  }
}

function createRootLive(root) {
  const key = liveKeyFor(root);
  const scope = rootScopeOf(root);
  return {
    key,
    subscribe: (rel, res, opts) => {
      trackOpen(key(rel), scope, res);
      return liveSync.subscribe(key(rel), res, opts);
    },
    unsubscribe: (rel, res) => {
      trackClosed(key(rel), res);
      return liveSync.unsubscribe(key(rel), res);
    },
    broadcast: (rel, payload, opts) => liveSync.broadcast(key(rel), projectPayload(payload), opts),
    notify: (rel, payload, opts) => liveSync.notify(key(rel), projectNotice(payload), opts),
    markBrowserSave: (rel) => liveSync.markBrowserSave(key(rel)),
    wasBrowserSave: (rel) => liveSync.wasBrowserSave(key(rel)),
    notifyFileChanged: (rel, change) => notifyFileChanged(scope, rel, change),
  };
}

function configureLiveSync(opts) {
  return liveSync.configure(opts);
}

function onLiveFrame(handler) {
  return liveSync.onFrame(handler);
}

module.exports = { createRootLive, liveKeyFor, configureLiveSync, onLiveFrame };
