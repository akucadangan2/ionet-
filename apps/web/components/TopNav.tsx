// components/TopNav.tsx
"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { canAccess } from "@/lib/roles";
import {
  Users,
  Wallet,
  AlertTriangle,
  Wifi,
  Ticket,
  CreditCard,
  Package,
  FileSpreadsheet,
  Map,
  Gauge,
  Radio,
  Server,
  MapPin,
  UserCog,
  Zap,
  Bot,
  Bell,
  Database,
  Calendar,
  ClipboardEdit,
  Clock,
  Receipt,
} from "lucide-react";

const menuGroups = [
  {
    label: "Billing",
    items: [
      { href: "/billing/voucher", label: "Voucher", icon: Ticket, roles: ["admin"] },
      { href: "/billing/voucher-massal", label: "Generate Voucher Massal", icon: Ticket, roles: ["admin"] },
      { href: "/billing/voucher-mikhmon", label: "Voucher Mikhmon", icon: Ticket, roles: ["admin"] },
      { href: "/billing/hotspot-aktif", label: "Hotspot Aktif", icon: Wifi, roles: ["admin"] },
      { href: "/billing/langganan-bulanan", label: "Langganan Bulanan", icon: CreditCard, roles: ["admin"] },
      { href: "/billing/paket", label: "Paket Harga", icon: Package, roles: [] },
      { href: "/billing/laporan-keuangan", label: "Laporan Keuangan", icon: FileSpreadsheet, roles: [] },
      { href: "/billing/buku-kas", label: "Buku Kas", icon: Wallet, roles: ["admin"] },
    ],
  },
  {
    label: "Jaringan",
    items: [
      { href: "/jaringan/peta", label: "Peta Jaringan", icon: Map, roles: ["admin", "teknisi"] },
      { href: "/jaringan/odc-odp", label: "Titik ODC/ODP", icon: MapPin, roles: ["teknisi"] },
      { href: "/jaringan/bandwidth", label: "Bandwidth", icon: Gauge, roles: ["admin"] },
      { href: "/jaringan/uplink-monitoring", label: "Monitoring Uplink", icon: Radio, roles: [] },
      { href: "/jaringan/radius", label: "RADIUS", icon: Server, roles: [] },
      { href: "/jaringan/rekap-uplink", label: "Rekap Uplink", icon: Gauge, roles: ["admin"] },
      { href: "/jaringan/sinyal-olt", label: "Sinyal OLT", icon: Zap, roles: ["admin", "teknisi"] },
      { href: "/jaringan/genieacs", label: "Kelola Modem", icon: Wifi, roles: ["admin"] },
      { href: "/jaringan/genieacs-coverage", label: "Cakupan GenieACS", icon: Radio, roles: ["admin"] },
      { href: "/jaringan/lokasi", label: "Lokasi", icon: MapPin, roles: [] },
    ],
  },
  {
    label: "Operasional",
    items: [
      { href: "/pelanggan", label: "Data Pelanggan", icon: Users, roles: ["admin"] },
      { href: "/tiket", label: "Tiket Gangguan", icon: AlertTriangle, roles: ["admin", "teknisi"] },
      { href: "/operasional/karyawan", label: "Data Karyawan", icon: Users, roles: [] },
      { href: "/pengguna", label: "Pengguna", icon: UserCog, roles: [] },
      { href: "/operasional/absensi", label: "Rekap Absensi", icon: AlertTriangle, roles: ["admin", "teknisi", "staff_biasa"] },
      { href: "/operasional/kasbon", label: "Kasbon", icon: Wallet, roles: [] },
      { href: "/operasional/payroll", label: "Payroll", icon: Wallet, roles: [] },
      { href: "/operasional/komisi", label: "Komisi", icon: Wallet, roles: ["admin"] },
      { href: "/backup", label: "Backup Lokal", icon: Database, roles: [] },
      { href: "/operasional/asisten-hr", label: "Bot HR", icon: Bot, highlight: true, roles: [] },
      { href: "/operasional/hari-libur", label: "Hari Libur", icon: Calendar, roles: [] },
      { href: "/operasional/koreksi-absensi", label: "Koreksi Absensi", icon: ClipboardEdit, roles: [] },
      { href: "/operasional/slip-gaji", label: "Slip Gaji", icon: Receipt, roles: [] },
    ],
  },
  {
    label: "Pengaturan",
    items: [
      { href: "/pengaturan/notifikasi", label: "Notifikasi WA", icon: Bell, roles: [] },
      { href: "/pengaturan/jam-kerja", label: "Jam Kerja", icon: Clock, roles: [] },
    ],
  },
];

export default function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [staffName, setStaffName] = useState("");
  const [role, setRole] = useState("");
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function loadStaff() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: staff } = await supabase
        .from("staff")
        .select("nama, role")
        .eq("auth_user_id", user.id)
        .single();
      if (staff) {
        setStaffName(staff.nama);
        setRole(staff.role);
      }
    }
    loadStaff();
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroup(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const roleLabel: Record<string, string> = {
    super_admin: "Super Admin",
    admin: "Admin",
    teknisi: "Teknisi",
  };

  return (
    <header
      ref={navRef}
      style={{ background: "var(--color-sidebar)", borderBottom: "1px solid #1E2630" }}
    >
      <div className="flex items-center justify-between px-6" style={{ height: 64 }}>
        <div className="flex items-center gap-8">
          <img src="/logo.png" alt="IONET+" style={{ height: 36, objectFit: "contain" }} />

          <nav className="flex items-center gap-1">
            <Link
              href="/"
              className="px-3 py-2 rounded text-sm"
              style={{
                color: pathname === "/" ? "var(--color-accent)" : "#D1D5DB",
                background: pathname === "/" ? "var(--color-sidebar-hover)" : "transparent",
              }}
            >
              Dashboard
            </Link>

            {menuGroups.map((group) => {
              const visibleItems = group.items.filter((item) => canAccess(role, item.roles));
              if (visibleItems.length === 0) return null;
              const groupActive = visibleItems.some((item) => pathname.startsWith(item.href));
              return (
                <div key={group.label} className="relative">
                  <button
                    onClick={() => setOpenGroup(openGroup === group.label ? null : group.label)}
                    className="px-3 py-2 rounded text-sm flex items-center gap-1"
                    style={{
                      color: groupActive || openGroup === group.label ? "var(--color-accent)" : "#D1D5DB",
                      background: openGroup === group.label ? "var(--color-sidebar-hover)" : "transparent",
                    }}
                  >
                    {group.label}
                    <span style={{ fontSize: 10 }}>▾</span>
                  </button>

                  {openGroup === group.label && (
                    <div
                      className="absolute top-full left-0 mt-1 rounded-lg overflow-y-auto z-50"
                      style={{
                        background: "var(--color-sidebar)",
                        border: "1px solid #1E2630",
                        minWidth: 220,
                        maxHeight: 340,
                      }}
                    >
                      {visibleItems.map((item: any) => {
                        const active = pathname.startsWith(item.href);
                        const ItemIcon = item.icon;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setOpenGroup(null)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm"
                            style={{
                              color: active ? "var(--color-accent)" : "#D1D5DB",
                              background: active
                                ? "var(--color-sidebar-hover)"
                                : item.highlight
                                ? "rgba(30,136,229,0.06)"
                                : "transparent",
                            }}
                          >
                            <ItemIcon size={15} style={{ flexShrink: 0 }} />
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-sm font-medium text-white">{staffName}</p>
            <p className="text-xs" style={{ color: "#9CA3AF" }}>{roleLabel[role] ?? role}</p>
          </div>
          <button
            onClick={handleLogout}
            className="text-sm px-3 py-1.5 rounded"
            style={{ border: "1px solid #374151", color: "#D1D5DB" }}
          >
            Keluar
          </button>
        </div>
      </div>
    </header>
  );
}