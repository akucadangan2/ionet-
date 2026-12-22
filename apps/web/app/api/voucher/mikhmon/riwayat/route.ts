import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/require-role";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const cek = await requireRole(["admin"]);
  if (!cek.ok) return NextResponse.json({ message: cek.message }, { status: cek.status });

  const username = (new URL(req.url).searchParams.get("username") ?? "").trim();
  if (!username) return NextResponse.json({ message: "username wajib diisi" }, { status: 400 });

  const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SB_URL || !SB_KEY) {
    return NextResponse.json({ message: "Konfigurasi Supabase belum terbaca di server" }, { status: 500 });
  }
  const admin = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

  const { data: voucher } = await admin.from("v_voucher_mikhmon").select("*").eq("username", username).limit(1).maybeSingle();
  const { data: sesi } = await admin
    .from("riwayat_pakai_voucher")
    .select("id, mac_address, ip_address, mulai_at, terakhir_terlihat_at, uptime_detik, upload_bytes, download_bytes")
    .eq("username", username)
    .order("mulai_at", { ascending: false })
    .limit(200);
  const { data: pertama } = await admin
    .from("riwayat_pakai_voucher")
    .select("created_at")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({ voucher: voucher ?? null, sesi: sesi ?? [], pencatatan_sejak: pertama?.created_at ?? null });
}