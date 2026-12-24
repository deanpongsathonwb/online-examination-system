let cachedLogoUri: string | null = null;

export function getLogoDataUri(): string {
  if (cachedLogoUri !== null) {
    return cachedLogoUri;
  }

  if (typeof document !== 'undefined') {
    const container = document.getElementById('gas-logo');
    const raw = container?.innerHTML?.trim();
    if (raw && raw.includes('<svg')) {
      const svgMatch = raw.match(/<svg[\s\S]*<\/svg>/i);
      if (svgMatch) {
        cachedLogoUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMatch[0])}`;
        return cachedLogoUri;
      }
    }
  }

  cachedLogoUri = '/favicon.svg';
  return cachedLogoUri;
}
