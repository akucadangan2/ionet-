/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const TABEL = "riwayat_pakai_voucher";
const JENDELA_MS = 15 * 60 * 1000;
const TOLERANSI_MS = 120 * 1000;

function pick(o: Record<string, any>, keys: string[]): any {
  for (const k of keys) {
    if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  }
  return undefined;
}

function parseUptime(v: unknown): number {
  if (typeof v === "number") return v;
  const str = String(v ?? "");
  const mult: Record<string, number> = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };
  const re = /(\d+)(w|d|h|m|s)/g;
  let total = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(str)) !== null) total += parseInt(m[1], 10) * mult[m[2]];
  return total;
}

export async function GET() {
  const RELAY_URL = process.env.MIKROTIK_RELAY_URL;
  const RELAY_TOKEN = process.env.MIKROTIK_RELAY_TOKEN;
  const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!RELAY_URL || !RELAY_TOKEN) {
    return NextResponse.json({ message: "MIKROTIK_RELAY_URL / MIKROTIK_RELAY_TOKEN belum terbaca di server" }, { status: 500 });
  }
  if (!SB_URL || !SB_KEY) {
    return NextResponse.json({ message: "Konfigurasi Supabase belum terbaca di server" }, { status: 500 });
  }

  const supabase = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const galat: string[] = [];
  let dicatat = 0;
  let sesiBaru = 0;

  const kunciSampai = new Date(now + 90000).toISOString();
  const { data: kunci, error: errKunci } = await supabase
    .from("cron_lock")
    .update({ locked_until: kunciSampai })
    .eq("name", "log-hotspot-sessions")
    .lt("locked_until", nowIso)
    .select("name");
  if (errKunci) {
    return NextResponse.json({ dicatat, sesiBaru, galat: ["kunci: " + errKunci.message] });
  }
  if (!kunci || kunci.length === 0) {
    return NextResponse.json({ dilewati: true, alasan: "proses lain sedang berjalan" });
  }

  const { data: routers, error: errRouter } = await supabase.from("router").select("id");
  if (errRouter) {
    return NextResponse.json({ dicatat, sesiBaru, galat: ["router: " + errRouter.message] });
  }

  for (const r of routers ?? []) {
    try {
      const res = await fetch(`${RELAY_URL}/mikrotik/hotspot-active?routerId=${r.id}`, {
        headers: { Authorization: `Bearer ${RELAY_TOKEN}` },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`relay HTTP ${res.status}`);
      const json: any = await res.json();
      const rows: any[] = Array.isArray(json?.data) ? json.data : [];

      const aktif = rows
        .map((row) => {
          const username = pick(row, ["user", "name", "username"]);
          if (!username) return null;
          const uptime = parseUptime(pick(row, ["uptime"]));
          return {
            username: String(username),
            mac: pick(row, ["mac-address", "macAddress", "mac"]) as string | undefined,
            ip: pick(row, ["address", "ip"]) as string | undefined,
            uptime,
            upload: Number(pick(row, ["bytes-in", "bytesIn"]) ?? 0) || 0,
            download: Number(pick(row, ["bytes-out", "bytesOut"]) ?? 0) || 0,
            mulai: now - uptime * 1000,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      dicatat += aktif.length;
      if (aktif.length === 0) continue;

      const { data: terbuka, error: errSel } = await supabase
        .from(TABEL)
        .select("id, username, mac_address, ip_address, mulai_at")
        .eq("router_id", r.id)
        .gte("terakhir_terlihat_at", new Date(now - JENDELA_MS).toISOString());
      if (errSel) throw new Error("select: " + errSel.message);

      const dipakai = new Set<string>();
      const pembaruan: any[] = [];
      const baru: any[] = [];

      for (const a of aktif) {
        const cocok = (terbuka ?? []).find(
          (o: any) =>
            !dipakai.has(o.id) &&
            o.username === a.username &&
            ((a.mac && o.mac_address === a.mac) || (a.ip && o.ip_address === a.ip)) &&
            Math.abs(Date.parse(o.mulai_at) - a.mulai) <= TOLERANSI_MS
        );
        if (cocok) {
          dipakai.add(cocok.id);
          pembaruan.push({
            id: cocok.id,
            router_id: r.id,
            username: a.username,
            mac_address: a.mac ?? null,
            ip_address: a.ip ?? null,
            mulai_at: cocok.mulai_at,
            terakhir_terlihat_at: nowIso,
            uptime_detik: a.uptime,
            upload_bytes: a.upload,
            download_bytes: a.download,
          });
        } else {
          baru.push({
            router_id: r.id,
            username: a.username,
            mac_address: a.mac ?? null,
            ip_address: a.ip ?? null,
            mulai_at: new Date(a.mulai).toISOString(),
            terakhir_terlihat_at: nowIso,
            uptime_detik: a.uptime,
            upload_bytes: a.upload,
            download_bytes: a.download,
          });
        }
      }

      if (pembaruan.length > 0) {
        const { error } = await supabase.from(TABEL).upsert(pembaruan, { onConflict: "id" });
        if (error) galat.push(`${r.id}: update: ${error.message}`);
      }
      if (baru.length > 0) {
        const { error } = await supabase.from(TABEL).insert(baru);
        if (error) galat.push(`${r.id}: insert: ${error.message}`);
        else sesiBaru += baru.length;
      }
    } catch (e: any) {
      galat.push(`${r.id}: ${e?.message ?? String(e)}`);
    }
  }

  await supabase.from("cron_lock").update({ locked_until: new Date().toISOString() }).eq("name", "log-hotspot-sessions");
  return NextResponse.json({ dicatat, sesiBaru, galat });
}