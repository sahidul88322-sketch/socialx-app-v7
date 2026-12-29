/* SocialX PWA & Background Call / Message Notification Service Worker */
/* Supports Android WebAPK installability and Web Push / FCM notifications. */

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function () {
  // Pass requests through directly to the network so live Firebase & video streams stay fresh.
});

self.addEventListener('push', function (event) {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch (_err) {
    payload = { notification: { title: 'SocialX', body: event.data.text() } };
  }

  const data = payload.data || {};
  const notif = payload.notification || {};
  const isCall = data.kind === 'incoming_call' || data.type === 'call';
  const title = notif.title || (data.callerName ? `${data.callerName} is calling` : 'SocialX Notification');
  const body =
    notif.body ||
    (isCall
      ? data.callType === 'video'
        ? 'Incoming Video Call'
        : 'Incoming Audio Call'
      : 'Open SocialX to view this message.');

  const options = {
    body,
    icon: data.callerPhotoURL || notif.icon || undefined,
    tag: data.callId ? `socialx-call-${data.callId}` : 'socialx-msg',
    requireInteraction: isCall,
    data: {
      callId: data.callId || '',
      conversationId: data.conversationId || '',
      kind: isCall ? 'incoming_call' : 'message',
    },
    actions: isCall
      ? [
          { action: 'accept', title: 'Accept' },
          { action: 'decline', title: 'Decline' },
        ]
      : [],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  const data = event.notification.data || {};
  event.notification.close();

  const params = new URLSearchParams();
  if (data.kind === 'incoming_call' && data.callId) {
    if (event.action === 'decline') {
      params.set('declineCall', data.callId);
    } else if (event.action === 'accept') {
      params.set('acceptCall', data.callId);
    } else {
      params.set('openCall', data.callId);
    }
  } else if (data.conversationId) {
    params.set('openChat', data.conversationId);
  }

  const targetUrl = params.toString() ? `/?${params.toString()}` : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i += 1) {
        const client = clientList[i];
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'SOCIALX_NOTIFICATION_ACTION',
            action: event.action || 'open',
            data,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
