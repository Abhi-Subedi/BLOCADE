export function sanitizeSafeUrl(
  rawUrl: string,
  options: { allowRelativeImage?: boolean; allowMailto?: boolean } = {}
): { valid: boolean; normalized: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'URL cannot be empty.' };
  }

  // Block dangerous schemes such as javascript:, vbscript:, data:
  if (/^(javascript|vbscript|data):/i.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'Unsupported or unsafe URL scheme.',
    };
  }

  if (options.allowRelativeImage && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { valid: true, normalized: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    const allowedProtocols = options.allowMailto
      ? ['http:', 'https:', 'mailto:']
      : ['http:', 'https:'];

    if (!allowedProtocols.includes(parsed.protocol)) {
      return {
        valid: false,
        normalized: '',
        error: `Only ${allowedProtocols.join(', ')} URLs are allowed.`,
      };
    }

    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: options.allowRelativeImage
        ? 'Enter a valid https:// URL or local /images/... path.'
        : 'Enter a valid https:// or http:// URL.',
    };
  }
}
