// app/api/voucher/riwayat-pakai/route.ts
// Riwayat pakai voucher. Hanya admin, teknisi_it, super_admin.
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin as supabase } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/require-role";

export async function GET(req: NextRequest) {
  const auth = await requireRole(["admin"]);
  if (!auth.ok) {
    return NextResponse.json({ message: auth.message }, { status: auth.status });
  }

  const transaksiId = req.nextUrl.searchParams.get("transaksiId");
  if (!transaksiId) {
    return NextResponse.json({ message: "transaksiId diperlukan" }, { status: 400 });
  }

  const { data: trx, error } = await supabase
    .from("transaksi_voucher")
    .select("id, kode_voucher, no_hp_pembeli, dibayar_at, created_at, paket_voucher(nama, durasi_menit)")
    .eq("id", transaksiId)
    .single();

  if (error || !trx || !trx.kode_voucher) {
    return NextResponse.json({ message: "Voucher tidak ditemukan" }, { status: 404 });
  }

  const paket = (Array.isArray(trx.paket_voucher) ? trx.paket_voucher[0] : trx.paket_voucher) as
    | { nama: string; durasi_menit: number }
    | null
    | undefined;

  const username = String(trx.kode_voucher).split("/")[0];
  const dibayarAt: string = trx.dibayar_at ?? trx.created_at;
  const kadaluarsaAt = paket
    ? new Date(new Date(dibayarAt).getTime() + paket.durasi_menit * 60 * 1000).toISOString()
    : null;

  const { data: sesi } = await supabase
    .from("riwayat_pakai_voucher")
    .select("mulai_at, terakhir_terlihat_at, uptime_detik, ip_address, mac_address, upload_bytes, download_bytes")
    .eq("username", username)
    .order("mulai_at", { ascending: true });

  const { data: pertama } = await supabase
    .from("riwayat_pakai_voucher")
    .select("mulai_at")
    .order("mulai_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({
    voucher: {
      kode_voucher: trx.kode_voucher,
      paket: paket?.nama ?? null,
      durasi_menit: paket?.durasi_menit ?? null,
      dibayar_at: dibayarAt,
      kadaluarsa_at: kadaluarsaAt,
      no_hp_pembeli: trx.no_hp_pembeli ?? null,
    },
    sesi: sesi ?? [],
    pencatatan_sejak: (await supabase.from("riwayat_pakai_voucher").select("created_at").order("created_at", { ascending: true }).limit(1).maybeSingle()).data?.created_at ?? pertama?.mulai_at ?? null,
  });
}