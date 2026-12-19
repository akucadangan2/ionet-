// app/api/cron/log-hotspot-sessions/route.ts
// Catat sesi hotspot yang sedang aktif (dipanggil cron tiap beberapa menit)
import { NextResponse } from "next/server";
import { supabaseAdmin as supabase } from "@/lib/supabase/admin";

const RELAY_URL = process.env.MIKROTIK_RELAY_URL!;
const RELAY_TOKEN = process.env.MIKROTIK_RELAY_TOKEN!;
const JENDELA_SESI_MENIT = 15;
const TOLERANSI_MULAI_DETIK = 120;

type Baris = Record<string, unknown>;

function parseDurasi(v: unknown): number {
  const s = String(v ?? "").trim();
  if (!s) return 0;
  const hms = s.match(/^(\d+):(\d+):(\d+)$/);
  if (hms) return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]);
  const unit: Record<string, number> = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };
  let total = 0;
  for (const m of s.matchAll(/(\d+)([wdhms])/g)) total += Number(m[1]) * unit[m[2]];
  return total;
}

function angka(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function GET() {
  try {
    const { data: routers } = await supabase.from("router").select("id");
    const sekarang = Date.now();
    const waktuCatat = new Date(sekarang).toISOString();
    let dicatat = 0;
    let sesiBaru = 0;
    const galat: string[] = [];

    for (const router of routers ?? []) {
      let rows: Baris[] = [];
      try {
        const res = await fetch(`${RELAY_URL}/mikrotik/hotspot-active?routerId=${router.id}`, {
          headers: { Authorization: `Bearer ${RELAY_TOKEN}` },
          signal: AbortSignal.timeout(25000),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || `status ${res.status}`);
        rows = Array.isArray(json.data) ? json.data : [];
      } catch (err) {
        galat.push(`${router.id}: ${(err as Error).message}`);
        continue;
      }
      if (rows.length === 0) continue;

      const sejak = new Date(sekarang - JENDELA_SESI_MENIT * 60 * 1000).toISOString();
      const { data: terbuka } = await supabase
        .from("riwayat_pakai_voucher")
        .select("id, username, mac_address, ip_address, mulai_at")
        .eq("router_id", router.id)
        .gte("terakhir_terlihat_at", sejak);

      const dipakai = new Set<string>();
      const baru: Record<string, unknown>[] = [];

      for (const r of rows) {
        const username = String(r["user"] ?? r["name"] ?? r["username"] ?? "").trim();
        if (!username) {
          if (galat.length < 3) galat.push("baris tanpa user, kunci: " + Object.keys(r).join(","));
          continue;
        }
        const macRaw = r["mac-address"] ?? r["macAddress"] ?? r["mac"];
        const ipRaw = r["address"] ?? r["ip"];
        const mac = macRaw ? String(macRaw) : null;
        const ip = ipRaw ? String(ipRaw) : null;
        const uptime = parseDurasi(r["uptime"]);
        const upload = angka(r["bytes-in"] ?? r["bytesIn"]);
        const download = angka(r["bytes-out"] ?? r["bytesOut"]);
        const mulaiPerkiraan = sekarang - uptime * 1000;
        const kunci = mac ?? ip;

        const cocok = (terbuka ?? []).find(
          (t) =>
            !dipakai.has(t.id) &&
            t.username === username &&
            (t.mac_address ?? t.ip_address) === kunci &&
            Math.abs(new Date(t.mulai_at).getTime() - mulaiPerkiraan) <= TOLERANSI_MULAI_DETIK * 1000
        );

        if (cocok) {
          dipakai.add(cocok.id);
          await supabase
            .from("riwayat_pakai_voucher")
            .update({
              terakhir_terlihat_at: waktuCatat,
              uptime_detik: uptime,
              upload_bytes: upload,
              download_bytes: download,
              ip_address: ip,
            })
            .eq("id", cocok.id);
        } else {
          baru.push({
            router_id: router.id,
            username,
            mac_address: mac,
            ip_address: ip,
            mulai_at: new Date(mulaiPerkiraan).toISOString(),
            terakhir_terlihat_at: waktuCatat,
            uptime_detik: uptime,
            upload_bytes: upload,
            download_bytes: download,
          });
        }
        dicatat++;
      }

      if (baru.length > 0) {
        const { error } = await supabase.from("riwayat_pakai_voucher").insert(baru);
        if (error) galat.push("insert: " + error.message);
        else sesiBaru += baru.length;
      }
    }

    return NextResponse.json({ dicatat, sesiBaru, galat });
  } catch (err) {
    return NextResponse.json({ message: (err as Error).message }, { status: 500 });
  }
}