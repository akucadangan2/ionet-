// components/Sidebar.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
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
  ChevronDown,
  ChevronRight,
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

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    async function loadRole() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: staff } = await supabase
        .from("staff")
        .select("role")
        .eq("auth_user_id", user.id)
        .single();
      if (staff) setRole(staff.role);
    }
    loadRole();
  }, []);

  function toggleGroup(label: string) {
    setCollapsed(function (prev) {
      return { ...prev, [label]: !prev[label] };
    });
  }

  return (
    <aside
      className="w-64 min-h-screen p-4 flex-shrink-0 overflow-y-auto"
      style={{ background: "var(--color-sidebar)" }}
    >
      <div className="px-2 py-3 mb-4">
        <img src="/logo.png" alt="IONET+" style={{ height: 32 }} />
      </div>

      <nav className="flex flex-col gap-1">
        <Link
          href="/"
          className="px-3 py-2 rounded text-sm mb-4"
          style={{
            color: pathname === "/" ? "var(--color-accent)" : "#D1D5DB",
            background: pathname === "/" ? "var(--color-sidebar-hover)" : "transparent",
          }}
        >
          Dashboard
        </Link>

        {menuGroups.map((group) => {
          const isCollapsed = collapsed[group.label];
          const visibleItems = group.items.filter((item) => canAccess(role, item.roles));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label} className="mb-3">
              <button
                onClick={function () { toggleGroup(group.label); }}
                className="w-full flex items-center justify-between px-3 py-1.5 rounded text-xs uppercase tracking-wider transition-colors"
                style={{ color: "#6B7280", background: "transparent", border: "none", cursor: "pointer" }}
              >
                <span>{group.label}</span>
                {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
              </button>

              {!isCollapsed && (
                <div className="flex flex-col gap-0.5 mt-0.5">
                  {visibleItems.map((item: any) => {
                    const active = pathname.startsWith(item.href);
                    const ItemIcon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="flex items-center gap-2.5 px-3 py-2 rounded text-sm transition-colors"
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
                        <span style={{ lineHeight: 1.3 }}>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}