import { redirect } from "next/navigation";

/**
 * Root entry — forward to the operative console. Unauthenticated users are
 * caught by the middleware on /dashboard/saisie and sent to /login.
 */
export default function RootPage() {
  redirect("/dashboard/saisie");
}
