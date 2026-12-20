// The signed-in viewer for a server action that takes no company slug (the file and SharePoint actions): the
// company the cookie names, checked against the database like getViewerFor - same company id, the person still
// there with the same role, no newer session epoch or login code. A cookie alone is not enough: a deactivated
// person's or an old role's cookie stays signed until it expires (review of 18 Dec 2026, finding 4).
//
// Not a "use server" module: a helper the actions call, not an action itself.
import { getViewer, getViewerFor, type Viewer } from "@/features/auth/session";

export async function liveViewer(): Promise<Viewer | null> {
  const cookie = await getViewer();
  return cookie ? getViewerFor(cookie.companySlug) : null;
}
