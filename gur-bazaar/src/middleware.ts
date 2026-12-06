import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Global middleware:
 *  1. Refreshes the Supabase auth session cookie on every request.
 *  2. Lightweight gate for /admin/** — unauthenticated visitors are bounced
 *     to /admin/login. Full RBAC permission checks happen server-side via
 *     lib/auth/rbac.ts (requireStaff / requirePermission).
 */
export async function middleware(request: NextRequest) {
  const { response, user } = await updateSession(request);

  const { pathname } = request.nextUrl;
  const isAdminLogin = pathname === "/admin/login";
  const isAdminArea = pathname.startsWith("/admin");

  // Sandbox preview bridge (KB_PREVIEW_MODE=1, no Supabase configured):
  // let the admin shell through — server-side RBAC resolves a synthetic
  // SUPER_ADMIN session (see lib/auth/rbac.ts). Never set this flag in prod.
  const previewAuth =
    process.env.KB_PREVIEW_MODE === "1" && !process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (isAdminArea && !isAdminLogin && !user && !previewAuth) {
    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static, _next/image (build assets)
     * - favicon.ico, icons, images (static files)
     * - api/tracking/event (public ingestion endpoint, no session needed)
     */
    "/((?!_next/static|_next/image|favicon.ico|icons|images|api/tracking|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
