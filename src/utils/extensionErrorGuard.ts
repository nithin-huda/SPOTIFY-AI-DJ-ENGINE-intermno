/**
 * Identifies errors injected by third-party browser extensions (such as MetaMask's
 * inpage.js script) inside preview iframes, so they do not surface as unhandled
 * errors in the Spotify AI DJ Engine.
 */
export function isBrowserExtensionError(input: {
  message?: string;
  filename?: string;
  stack?: string;
}): boolean {
  const filename = (input.filename ?? '').toLowerCase();
  const stack = (input.stack ?? '').toLowerCase();
  const message = (input.message ?? '').toLowerCase();

  const fromExtensionOrigin =
    filename.startsWith('chrome-extension://') ||
    filename.startsWith('moz-extension://') ||
    filename.startsWith('safari-web-extension://') ||
    stack.includes('chrome-extension://') ||
    stack.includes('moz-extension://') ||
    stack.includes('safari-web-extension://');

  if (fromExtensionOrigin) {
    return true;
  }

  // Known MetaMask inpage provider auto-connect rejection inside sandboxed iframes
  if (
    message.includes('failed to connect to metamask') ||
    stack.includes('failed to connect to metamask')
  ) {
    return true;
  }

  return false;
}

export function extractRejectionDetails(reason: unknown): { message: string; stack: string } {
  if (typeof reason === 'string') {
    return { message: reason, stack: '' };
  }
  if (reason instanceof Error) {
    return { message: reason.message, stack: reason.stack ?? '' };
  }
  if (reason && typeof reason === 'object') {
    const rec = reason as { message?: unknown; stack?: unknown };
    const message = typeof rec.message === 'string' ? rec.message : String(reason);
    const stack = typeof rec.stack === 'string' ? rec.stack : '';
    return { message, stack };
  }
  return { message: reason == null ? '' : String(reason), stack: '' };
}

export function installBrowserExtensionErrorGuard(): void {
  if (typeof window === 'undefined') return;

  window.addEventListener(
    'error',
    (event: ErrorEvent) => {
      const stack = event.error instanceof Error ? event.error.stack : undefined;
      if (
        isBrowserExtensionError({
          message: event.message,
          filename: event.filename,
          stack,
        })
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  window.addEventListener(
    'unhandledrejection',
    (event: PromiseRejectionEvent) => {
      const { message, stack } = extractRejectionDetails(event.reason);
      if (isBrowserExtensionError({ message, stack })) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}
