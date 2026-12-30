const listeners = new Set()
const orderListeners = new Set()
const walletListeners = new Set()

const notificationHubService = {
  subscribe(listener) {
    if (typeof listener !== 'function') return () => {}
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  publish(notification) {
    listeners.forEach(listener => listener(notification))
  },
  subscribeCanteenOrderUpdates(listener) {
    if (typeof listener !== 'function') return () => {}
    orderListeners.add(listener)
    return () => orderListeners.delete(listener)
  },
  publishCanteenOrderUpdate(update) {
    orderListeners.forEach(listener => listener(update))
  },
  subscribeCanteenWalletUpdates(listener) {
    if (typeof listener !== 'function') return () => {}
    walletListeners.add(listener)
    return () => walletListeners.delete(listener)
  },
  publishCanteenWalletUpdate(update) {
    walletListeners.forEach(listener => listener(update))
  },
}

export default notificationHubService
