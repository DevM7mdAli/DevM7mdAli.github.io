import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { LuLoaderCircle } from "react-icons/lu";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { signOutAdmin } from "@/lib/supabase";
import { exitManagePreview, isManagePreview } from "@/manage/lib/preview";

export type CmsSession = {
  email: string;
  id: string;
  /** Dev-only fake session (see lib/preview.ts). Always false in production. */
  isPreview: boolean;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<CmsSession | null>(null);

/** The signed-in admin. Only valid inside the /manage layout. */
export function useSession(): CmsSession {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession must be used inside <RequireSession>");
  return s;
}

/**
 * Auth guard for everything under /manage except the login page. Redirects
 * to /manage/login and remembers where the user was heading, so signing in
 * returns them to the deep link they opened.
 */
export function RequireSession({ children }: { children: ReactNode }) {
  const { user, loading } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const preview = isManagePreview();

  const signOut = useCallback(async () => {
    if (preview) exitManagePreview();
    else await signOutAdmin();
    navigate("/manage/login", { replace: true });
  }, [preview, navigate]);

  const session = useMemo<CmsSession | null>(() => {
    if (preview) return { email: "preview@localhost", id: "preview", isPreview: true, signOut };
    if (!user) return null;
    return { email: user.email ?? "", id: user.id, isPreview: false, signOut };
  }, [preview, user, signOut]);

  if (!preview && loading) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status">
        <LuLoaderCircle className="size-5 animate-spin text-muted-foreground" aria-hidden />
        <span className="sr-only">Loading</span>
      </div>
    );
  }
  if (!session) {
    return <Navigate to="/manage/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
