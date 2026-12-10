export interface SwRegistrationHandle {
  applyUpdate: () => void;
}

export function registerServiceWorker(onUpdateAvailable: () => void): SwRegistrationHandle {
  let waitingWorker: ServiceWorker | null = null;
  let updateRequested = false;
  let reloading = false;

  const applyUpdate = () => {
    updateRequested = true;
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  if (
    typeof window === 'undefined' ||
    !import.meta.env.PROD ||
    !('serviceWorker' in navigator)
  ) {
    return { applyUpdate };
  }

  const onControllerChange = () => {
    if (!updateRequested || reloading) return;
    reloading = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  const register = async () => {
    try {
      const swUrl = new URL('./sw.js', window.location.href).href;
      const registration = await navigator.serviceWorker.register(swUrl, {
        scope: './',
      });

      if (registration.waiting && navigator.serviceWorker.controller) {
        waitingWorker = registration.waiting;
        onUpdateAvailable();
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = installing;
            onUpdateAvailable();
          }
        });
      });
    } catch {
      // Service worker registration may be blocked in restricted/private contexts
    }
  };

  if (document.readyState === 'complete') {
    void register();
  } else {
    window.addEventListener('load', () => void register(), { once: true });
  }

  return { applyUpdate };
}
