// /admin — guard role admin, render client dashboard tabel.
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import AdminClient from "./AdminClient";

export default async function AdminPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin")
    redirect(session.role === "merchant" ? "/mitra" : "/");
  return <AdminClient userName={session.full_name || session.email} />;
}
