/*
 * DBT Diary Card
 * Copyright (C) 2026 Ash Kuhlmann
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This program is free software: you can redistribute it and/or modify it under the terms of the
 * GNU Affero General Public License as published by the Free Software Foundation, either version 3
 * of the License, or (at your option) any later version. See the LICENSE file for details.
 */
// Offline support, update flow, and reminder notifications.
// CACHE is stamped by `deno task build` from the files' contents, so every change triggers an update.
var CACHE = 'diary-card-30758cec24';
var FILES = ['./', 'index.html', 'styles.css', 'app.js', 'report.js', 'manifest.webmanifest', 'manifest-skeuo.webmanifest', 'icons/icon.svg', 'icons/icon-skeuo.svg', 'icons/apple-touch-icon.png', 'icons/apple-touch-icon-skeuo.png', 'icons/icon-skeuo-192.png', 'icons/icon-skeuo-512.png', 'icons/icon-192.png', 'icons/icon-512.png'];

// Install: download a fresh copy of every file. Wait (no skipWaiting) so the app can offer "Update".
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('diary-card-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// The app sends this when you tap "Update".
self.addEventListener('message', function (e) {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

// Cache first: instant and offline. New versions arrive through the update flow above.
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Opening the app (?look=skeuo and the like) is served from the cached page; offline, any page falls back to it.
  var nav = e.request.mode === 'navigate';
  e.respondWith(caches.match(e.request, { cacheName: CACHE, ignoreSearch: nav }).then(function (hit) {
    return hit || fetch(e.request).catch(function (err) { return nav ? caches.match('./', { cacheName: CACHE }) : Promise.reject(err); });
  }));
});

// ---------------- reminders ----------------
var MESSAGES = {
  morning: [
    ['Good morning', 'Take a moment to notice how you’re doing today.'],
    ['A gentle start', 'Your diary card is ready whenever you are.']
  ],
  afternoon: [
    ['Quick check-in', 'How’s today going? Your card takes about two minutes.'],
    ['Halfway through the day', 'Any skills you’ve used so far? Tap to log them.']
  ],
  evening: [
    ['Before the day ends', 'Fill out today’s diary card. Just tap, no typing.'],
    ['Two minutes for you', 'Log today’s feelings and skills while they’re fresh.'],
    ['Keep your streak going', 'Today’s card is still open.']
  ]
};

function reminderFor(date) {
  var h = date.getHours();
  var list = h < 12 ? MESSAGES.morning : h < 17 ? MESSAGES.afternoon : MESSAGES.evening;
  var dayOfYear = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 864e5);
  return list[(dayOfYear + h) % list.length];
}

self.addEventListener('push', function (e) {
  var m = reminderFor(new Date());
  e.waitUntil(self.registration.showNotification(m[0], {
    body: m[1],
    icon: 'icons/icon-192.png',
    tag: 'diary-reminder', // a newer reminder replaces an older one instead of stacking up
    data: { url: './' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    var scope = (self.registration && self.registration.scope) || '';
    for (var i = 0; i < list.length; i++) {
      if ('focus' in list[i] && (!scope || !list[i].url || list[i].url.indexOf(scope) === 0)) return list[i].focus();
    }
    return self.clients.openWindow('./');
  }));
});
