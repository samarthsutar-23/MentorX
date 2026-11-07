export function resolveApiBaseUrl(configuredUrl, location) {
  let candidate = configuredUrl?.trim();
  if (!candidate) {
    const hostname = location.hostname.toLowerCase();
    const localHost = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname);
    const address = hostname.includes(':') && !hostname.startsWith('[') ? `[${hostname}]` : location.hostname;
    candidate = localHost ? `${location.protocol}//${address}:5000/api` : `${location.origin}/api`;
  }
  const normalized = candidate.replace(/\/+$/, '');
  return /\/api$/i.test(normalized) ? normalized : `${normalized}/api`;
}
