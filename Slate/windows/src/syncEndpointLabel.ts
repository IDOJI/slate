/** Display only the server origin, never credentials, query strings or paths. */
export function syncServerOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.origin;
  } catch { return null; }
}
