import type { Metadata, Viewport } from "next";
import { requireAdmin } from "@/lib/admin";
import AdminNav from "@/components/admin/AdminNav";
import AdminApp from "@/components/admin/AdminApp";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false },
  manifest: "/admin-app/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Poloair admin", statusBarStyle: "black" },
  icons: { apple: "/admin-app/icon-192.png" },
};
export const viewport: Viewport = { themeColor: "#1a1a1a" };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { sb, email } = await requireAdmin();
  const { count } = await sb.from("orders").select("id", { count: "exact", head: true }).eq("status", "nova");
  return (
    <div className="adm">
      <AdminApp />
      <AdminNav email={email} newOrders={count ?? 0} />
      <div className="adm-main">{children}</div>
    </div>
  );
}
