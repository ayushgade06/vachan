// Shows the evening reminder, and opens Vachan when it is touched. It keeps no pages and sees no requests.
self.addEventListener('push', (e) => {
  const { title, body, url } = e.data ? e.data.json() : { title: 'वाचन', body: '', url: '/' }
  e.waitUntil(self.registration.showNotification(title, { body, icon: '/icon.svg', tag: 'evening', data: { url } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url ?? '/', self.location.origin)
  if (url.origin === self.location.origin) e.waitUntil(self.clients.openWindow(url.href))
})
