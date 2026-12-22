import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/require-role";

export const dynamic = "force-dynamic";

const UKURAN = 50;

export async function GET(req: Request) {
  const cek = await requireRole(["admin"]);
  if (!cek.ok) return NextResponse.json({ message: cek.message }, { status: cek.status });

  const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SB_URL || !SB_KEY) {
    return NextResponse.json({ message: "Konfigurasi Supabase belum terbaca di server" }, { status: 500 });
  }
  const admin = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

  const p = new URL(req.url).searchParams;
  const q = (p.get("q") ?? "").trim().replace(/[%,()]/g, "");
  const status = p.get("status") ?? "semua";
  const halaman = Math.max(1, parseInt(p.get("halaman") ?? "1", 10) || 1);
  const dari = (halaman - 1) * UKURAN;

  let kueri = admin.from("v_voucher_mikhmon").select("*", { count: "exact" });
  if (q) kueri = kueri.ilike("username", `%${q}%`);
  if (status === "kadaluarsa") kueri = kueri.eq("kadaluarsa", true);
  if (status === "berlaku") kueri = kueri.eq("kadaluarsa", false);

  const { data, count, error } = await kueri
    .order("terakhir_online_at", { ascending: false, nullsFirst: false })
    .order("username", { ascending: true })
    .range(dari, dari + UKURAN - 1);
  if (error) return NextResponse.json({ message: error.message }, { status: 500 });

  return NextResponse.json({ data: data ?? [], total: count ?? 0, halaman, ukuran: UKURAN });
}