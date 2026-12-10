import { NextResponse, type NextRequest } from 'next/server';

/**
 * Route protection is cookie-presence only. The cookie signature is validated by
 * the API routes; middleware just keeps guests out of private workspace screens.
 */
const SESSION_COOKIE_NAME = 'blocera_session';

const PUBLIC_PREFIXES = ['/auth', '/login', '/api', '/_next', '/favicon.ico', '/images'];

const PROTECTED_ROUTES = [
  '/editor',
  '/notebooks',
  '/folders',
  '/templates',
  '/favorites',
  '/library',
  '/recent',
  '/pages',
  '/search',
  '/billing',
  '/settings',
  '/shared',
  '/onboarding',
];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return true;
  }
  // Any request with a file extension is a static asset, not an app route.
  return /\.[a-zA-Z0-9]+$/.test(pathname);
}

function isProtectedPath(pathname: string): boolean {
  if (pathname === '/') return true;
  return PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  if (!isProtectedPath(pathname)) {
    return NextResponse.next();
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (sessionCookie) {
    return NextResponse.next();
  }

  const authUrl = request.nextUrl.clone();
  authUrl.pathname = '/auth';
  authUrl.search = '';
  if (pathname !== '/') {
    authUrl.searchParams.set('next', `${pathname}${search}`);
  }
  return NextResponse.redirect(authUrl);
}

export const config = {
  // Skip API routes, Next internals, favicon, and any static file (path containing a dot).
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
