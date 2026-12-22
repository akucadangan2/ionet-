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

async function simpanSnapshotUser(supabase: any, relayUrl: string, relayToken: string, routerId: string, nowIso: string): Promise<string | null> {
  const res = await fetch(`${relayUrl}/mikrotik/hotspot-users?routerId=${routerId}`, {
    headers: { Authorization: `Bearer ${relayToken}` },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) return `snapshot relay HTTP ${res.status}`;
  const json: any = await res.json();
  const rows: any[] = Array.isArray(json?.data) ? json.data : [];
  if (rows.length === 0) return null;
  const baris = rows
    .filter((x) => x?.name && ((x.uptime && x.uptime !== "0s") || Number(x["bytes-in"] ?? 0) > 0 || Number(x["bytes-out"] ?? 0) > 0))
    .map((x) => ({
      router_id: routerId,
      username: String(x.name),
      profile: x.profile ?? null,
      comment: x.comment ?? null,
      limit_uptime: x["limit-uptime"] ?? null,
      uptime: x.uptime ?? null,
      bytes_in: Number(x["bytes-in"] ?? 0) || 0,
      bytes_out: Number(x["bytes-out"] ?? 0) || 0,
      disabled: x.disabled === true || x.disabled === "true" || x.disabled === "yes",
      terakhir_terlihat_at: nowIso,
      hilang_at: null,
    }));
  if (baris.length === 0) return null;
  const peta = new Map<string, (typeof baris)[number]>();
  for (const b of baris) peta.set(b.username, b);
  const unik = Array.from(peta.values());
  for (let i = 0; i < unik.length; i += 5000) {
    const { error } = await supabase.from("snapshot_voucher_hotspot").upsert(unik.slice(i, i + 5000), { onConflict: "router_id,username" });
    if (error) return "snapshot upsert: " + error.message;
  }
  const { error: errHilang } = await supabase
    .from("snapshot_voucher_hotspot")
    .update({ hilang_at: nowIso })
    .eq("router_id", routerId)
    .is("hilang_at", null)
    .lt("terakhir_terlihat_at", nowIso);
  if (errHilang) return "snapshot hilang: " + errHilang.message;
  return null;
}

export async function GET(req: Request) {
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
  const paksaSnapshot = new URL(req.url).searchParams.get("snapshot") === "1";
  const jalankanSnapshot = paksaSnapshot || Math.floor(now / 60000) % 30 < 3;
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
    if (jalankanSnapshot) {
      try {
        const err = await simpanSnapshotUser(supabase, RELAY_URL, RELAY_TOKEN, r.id, nowIso);
        if (err) galat.push(`${r.id}: ${err}`);
      } catch (e: any) {
        galat.push(`${r.id}: snapshot: ${e?.message ?? String(e)}`);
      }
    }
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