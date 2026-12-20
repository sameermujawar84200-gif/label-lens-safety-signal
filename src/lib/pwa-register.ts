// The only place the offline service worker is registered. It never runs in
// development, inside an embedded preview frame, or on Lovable preview hosts.
const SW_URL = '/sw.js';

function isPreviewHost(hostname: string): boolean {
  const label = hostname.split('.')[0] ?? '';
  const lovableDomain =
    hostname.endsWith('.lovable.app') ||
    hostname.endsWith('.gpt-eng.com') ||
    hostname.endsWith('.gptengineer.run');
  if (lovableDomain && /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label)) return true;
  if (lovableDomain && /^project--.+-dev$/.test(label)) return true;
  if (hostname === 'lovableproject.com' || hostname.endsWith('.lovableproject.com')) return true;
  if (hostname === 'lovableproject-dev.com' || hostname.endsWith('.lovableproject-dev.com')) {
    return true;
  }
  if (hostname === 'beta.lovable.dev' || hostname.endsWith('.beta.lovable.dev')) return true;
  return false;
}

function shouldRefuse(): boolean {
  if (!import.meta.env.PROD) return true;
  let framed = false;
  try {
    framed = window.self !== window.top;
  } catch {
    framed = true;
  }
  if (framed) return true;
  if (isPreviewHost(window.location.hostname.toLowerCase())) return true;
  if (new URLSearchParams(window.location.search).get('sw') === 'off') return true;
  return false;
}

async function unregisterAppWorkers(): Promise<void> {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    registrations
      .filter((r) => {
        const script = r.active?.scriptURL ?? r.waiting?.scriptURL ?? r.installing?.scriptURL;
        return script ? new URL(script).pathname === SW_URL : false;
      })
      .map((r) => r.unregister())
  );
}

let started = false;

export function registerAppServiceWorker(): void {
  if (started || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  started = true;

  if (shouldRefuse()) {
    unregisterAppWorkers().catch(() => {});
    return;
  }

  navigator.serviceWorker
    .register(SW_URL)
    .then(async (registration) => {
      // Keep the page the visitor is on available offline.
      try {
        const cache = await caches.open(`workbox-runtime-${registration.scope}`);
        const path = window.location.pathname;
        if (!(await cache.match(path))) await cache.add(path);
      } catch {
        /* offline warm-up is best effort */
      }
    })
    .catch(() => {});
}
