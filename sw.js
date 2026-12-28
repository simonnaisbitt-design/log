/**
 * MIGRAINE LOG - offline log, offline copy
 * File:     sw.js
 * Version:  2.7
 * Released: 29 December 2026
 *
 * Keeps a copy of the page on the phone so it opens without a connection.
 * NAME below must change with every version, or phones keep the old copy.
 *
 * VERSION HISTORY (newest first)
 * 2.7  29 Dec 2026
 *      - No change except the version number, so phones fetch the new files.
 * 2.6  29 Dec 2026
 *      - No change except the version number, so phones fetch the new files.
 * 2.4  27 Dec 2026
 *      - No change except the version number, so phones fetch the new files.
 * 2.3  27 Dec 2026
 *      - No change except the version number, so phones fetch the new files.
 * 2.2  26 Dec 2026
 *      - No change except the version number, so phones fetch the new files.
 * 2.1  24 Dec 2026
 *      - No change except the version number, so phones fetch the new files.
 * 2.0  23 Dec 2026
 *      - Stores the five offline log files on the phone.
 *      - Removes older copies when a new version arrives.
 * 1.x  Before Dec 2026
 *      - Google Form and spreadsheet only. No code files.
 *
 * Numbering: 2.1, 2.2 for fixes and small additions; 3.0 for a major change.
 * All files in the main app and the offline log share one version number.
 */
const NAME = 'migraine-offline-2.7', FILES = ['./', './index.html', './offline.js', './app.webmanifest', './icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('migraine-offline-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(r => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : null) || fetch(e.request)));
});
