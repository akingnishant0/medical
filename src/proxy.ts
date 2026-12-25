import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function appHost(): string | null {
  try {
    return process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

const PRIMARY_HOSTS = new Set(
  [
    "localhost",
    "127.0.0.1",
    "medilist.in",
    "www.medilist.in",
    appHost(),
    appHost() ? `www.${appHost()}` : null,
  ].filter((h): h is string => Boolean(h))
);

/**
 * Next.js 16 proxy: routes verified custom shop domains to `/s/__domain__?host=<host>`.
 * Primary platform hosts pass straight through untouched.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hostHeader = (request.headers.get("host") || "").split(":")[0].toLowerCase().replace(/^www\./, "");
  if (
    !hostHeader ||
    PRIMARY_HOSTS.has(hostHeader) ||
    hostHeader.endsWith(".vercel.app")
  ) {
    // Block direct external access to internal custom-domain rewrite route
    if (pathname.startsWith("/s/__domain__")) {
      return new NextResponse("Not Found", { status: 404 });
    }
    return NextResponse.next();
  }

  // Only rewrite root/public storefront paths — leave /api, /_next, /q, /admin alone
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/q/") ||
    pathname.startsWith("/s/") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/s/__domain__";
  url.searchParams.set("host", hostHeader);
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
