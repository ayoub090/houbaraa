import { redirect } from "next/navigation";

/** /dashboard index → the Saisie operative console. */
export default function DashboardIndex() {
  redirect("/dashboard/saisie");
}
