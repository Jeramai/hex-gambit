const TITLE = 'Hex Gambit'
const OPTIONS: NotificationOptions = {
  body: 'Your turn',
  icon: './icons/icon-192.png',
  tag: 'hex-gambit-turn',
}

const supported = (): boolean => typeof Notification !== 'undefined'

export const askTurnAlerts = (): void => {
  if (!supported() || Notification.permission !== 'default') return
  void Notification.requestPermission().catch(() => undefined)
}

const show = async (): Promise<void> => {
  const registration = await navigator.serviceWorker?.getRegistration()
  if (registration) await registration.showNotification(TITLE, OPTIONS)
  else new Notification(TITLE, OPTIONS)
}

export const alertTurn = (): void => {
  const away = document.hidden || !document.hasFocus()
  if (!away || !supported() || Notification.permission !== 'granted') return
  void show().catch(() => undefined)
}
