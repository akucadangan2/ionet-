"use client";

import { useCallback, useEffect, useState } from "react";

interface BarisVoucher {
  router_id: string;
  username: string;
  profile: string | null;
  kadaluarsa_teks: string | null;
  limit_uptime: string | null;
  uptime: string | null;
  bytes_in: number | null;
  bytes_out: number | null;
  pertama_terlihat_at: string;
  terakhir_terlihat_at: string;
  hilang_at: string | null;
  kadaluarsa: boolean;
  status: string;
  batas_detik: number | null;
  terpakai_detik: number | null;
  dibuat_teks: string | null;
  terakhir_online_at: string | null;
}

interface SesiPakai {
  id: string;
  mac_address: string | null;
  ip_address: string | null;
  mulai_at: string;
  terakhir_terlihat_at: string;
  uptime_detik: number | null;
  upload_bytes: number | null;
  download_bytes: number | null;
}

interface Detail {
  voucher: BarisVoucher | null;
  sesi: SesiPakai[];
  pencatatan_sejak: string | null;
}

const ZONA = "Asia/Makassar";

function fmtWaktu(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", { timeZone: ZONA });
}

function fmtKadaluarsa(teks: string | null): string {
  const m = teks?.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!m) return "-";
  return `${m[3]}/${m[2]}/${m[1]}, ${m[4]}.${m[5]}.${m[6]}`;
}

function fmtBytes(n: number | null): string {
  const v = Number(n ?? 0);
  if (v < 1024) return `${v} B`;
  const satuan = ["KB", "MB", "GB", "TB"];
  let x = v / 1024;
  let i = 0;
  while (x >= 1024 && i < satuan.length - 1) {
    x /= 1024;
    i++;
  }
  return `${x.toFixed(x >= 100 ? 0 : 1)} ${satuan[i]}`;
}

function fmtDurasi(detik: number | null): string {
  const d = Number(detik ?? 0);
  const j = Math.floor(d / 3600);
  const m = Math.floor((d % 3600) / 60);
  const s = d % 60;
  if (j > 0) return `${j} j ${m} m`;
  if (m > 0) return `${m} m ${s} d`;
  return `${s} d`;
}

function fmtDibuat(teks: string | null): string {
  const m = teks?.match(/^(\d{2})\.(\d{2})\.(\d{2})$/);
  if (!m) return "-";
  return `${m[2]}/${m[1]}/20${m[3]}`;
}

function fmtSisa(detik: number): string {
  const d = Math.floor(detik / 86400);
  const j = Math.floor((detik % 86400) / 3600);
  const m = Math.floor((detik % 3600) / 60);
  if (d > 0) return `${d} hari ${j} jam`;
  if (j > 0) return `${j} jam ${m} menit`;
  return `${m} menit`;
}

function labelStatus(v: BarisVoucher): string {
  if (v.status === "habis") return "Habis";
  if (v.status === "kadaluarsa") return "Kadaluarsa";
  if (v.status === "berlaku") return "Berlaku";
  return "Kadaluarsa tidak tercatat";
}

function warnaStatus(v: BarisVoucher): string {
  if (v.status === "habis" || v.status === "kadaluarsa") return "bg-red-100 text-red-700";
  if (v.status === "berlaku") return "bg-green-100 text-green-700";
  return "bg-gray-100 text-gray-600";
}

function teksKadaluarsa(v: BarisVoucher): string {
  const tgl = fmtKadaluarsa(v.kadaluarsa_teks);
  if (tgl !== "-") return tgl;
  if (v.status === "habis") {
    return v.terakhir_online_at ? `Habis sekitar ${fmtWaktu(v.terakhir_online_at)}` : "Habis (waktu tidak tercatat)";
  }
  if (v.status === "berlaku") {
    return `Sisa ${fmtSisa(Math.max(0, Number(v.batas_detik ?? 0) - Number(v.terpakai_detik ?? 0)))}`;
  }
  return "-";
}

export default function VoucherMikhmonPage() {
  const [data, setData] = useState<BarisVoucher[]>([]);
  const [total, setTotal] = useState(0);
  const [ukuran, setUkuran] = useState(50);
  const [halaman, setHalaman] = useState(1);
  const [q, setQ] = useState("");
  const [qAktif, setQAktif] = useState("");
  const [status, setStatus] = useState("semua");
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState("");
  const [terpilih, setTerpilih] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [memuatDetail, setMemuatDetail] = useState(false);

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat("");
    try {
      const p = new URLSearchParams({ q: qAktif, status, halaman: String(halaman) });
      const res = await fetch(`/api/voucher/mikhmon?${p.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? `HTTP ${res.status}`);
      setData(json.data ?? []);
      setTotal(json.total ?? 0);
      setUkuran(json.ukuran ?? 50);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : String(e));
      setData([]);
    } finally {
      setMemuat(false);
    }
  }, [qAktif, status, halaman]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function bukaRiwayat(username: string) {
    setTerpilih(username);
    setDetail(null);
    setMemuatDetail(true);
    try {
      const res = await fetch(`/api/voucher/mikhmon/riwayat?username=${encodeURIComponent(username)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? `HTTP ${res.status}`);
      setDetail(json);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : String(e));
      setTerpilih(null);
    } finally {
      setMemuatDetail(false);
    }
  }

  const jumlahHalaman = Math.max(1, Math.ceil(total / ukuran));

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold">Voucher Mikhmon</h1>
      <p className="text-sm text-gray-500 mb-4">Voucher hotspot yang dibuat lewat Mikhmon dan sudah pernah dipakai. Lihat masa kadaluarsa dan riwayat pakainya.</p>

      <form
        className="flex flex-wrap gap-2 mb-4"
        onSubmit={(e) => {
          e.preventDefault();
          setHalaman(1);
          setQAktif(q.trim());
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari kode voucher"
          className="border rounded px-3 py-2 text-sm"
        />
        <select
          value={status}
          onChange={(e) => {
            setHalaman(1);
            setStatus(e.target.value);
          }}
          className="border rounded px-3 py-2 text-sm"
        >
          <option value="semua">Semua status</option>
          <option value="berlaku">Masih berlaku</option>
          <option value="kadaluarsa">Kadaluarsa</option>
        </select>
        <button type="submit" className="bg-blue-600 text-white rounded px-4 py-2 text-sm">Cari</button>
      </form>

      {galat && <div className="mb-3 text-sm text-red-600">{galat}</div>}

      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-gray-500 border-b">
            <tr>
              <th className="p-3">Kode</th>
              <th className="p-3">Paket</th>
              <th className="p-3">Dibuat</th>
              <th className="p-3">Batas / Kadaluarsa</th>
              <th className="p-3">Status</th>
              <th className="p-3">Total Pakai</th>
              <th className="p-3">Riwayat</th>
            </tr>
          </thead>
          <tbody>
            {memuat && (
              <tr><td className="p-3 text-gray-500" colSpan={7}>Memuat...</td></tr>
            )}
            {!memuat && data.length === 0 && (
              <tr><td className="p-3 text-gray-500" colSpan={7}>Tidak ada data.</td></tr>
            )}
            {!memuat && data.map((v) => (
              <tr key={v.router_id + v.username} className="border-b last:border-0">
                <td className="p-3 font-mono">{v.username}</td>
                <td className="p-3">{v.profile ?? "-"}</td>
                <td className="p-3">{fmtDibuat(v.dibuat_teks)}</td>
                <td className="p-3">{teksKadaluarsa(v)}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded text-xs ${warnaStatus(v)}`}>
                    {labelStatus(v)}
                  </span>
                  {v.hilang_at && <span className="ml-1 px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-600">Dihapus dari router</span>}
                </td>
                <td className="p-3">{v.uptime ?? "-"} · {fmtBytes(Number(v.bytes_in ?? 0) + Number(v.bytes_out ?? 0))}</td>
                <td className="p-3">
                  <button onClick={() => bukaRiwayat(v.username)} className="border border-red-300 bg-red-50 text-red-700 rounded px-2 py-1 text-xs">
                    Riwayat Pakai
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3 mt-3 text-sm">
        <button disabled={halaman <= 1} onClick={() => setHalaman(halaman - 1)} className="border rounded px-3 py-1 disabled:opacity-40">Sebelumnya</button>
        <span>Halaman {halaman} dari {jumlahHalaman} ({total} voucher)</span>
        <button disabled={halaman >= jumlahHalaman} onClick={() => setHalaman(halaman + 1)} className="border rounded px-3 py-1 disabled:opacity-40">Berikutnya</button>
      </div>

      {terpilih && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-3xl max-h-[85vh] overflow-y-auto p-5">
            <div className="flex justify-between items-start mb-3">
              <h2 className="font-semibold">Riwayat Pakai - <span className="font-mono">{terpilih}</span></h2>
              <button onClick={() => { setTerpilih(null); setDetail(null); }} className="text-sm">Tutup</button>
            </div>
            {memuatDetail && <p className="text-sm text-gray-500">Memuat...</p>}
            {detail && (
              <div className="text-sm">
                {detail.voucher && (
                  <div className="mb-3 space-y-1">
                    <div>Paket: <b>{detail.voucher.profile ?? "-"}</b></div>
                    <div>Status: <b>{labelStatus(detail.voucher)}</b> · {teksKadaluarsa(detail.voucher)}</div>
                    <div>Dibuat: {fmtDibuat(detail.voucher.dibuat_teks)} · Batas waktu pakai: {detail.voucher.limit_uptime ?? "tanpa batas"}</div>
                    <div>Total pemakaian di router: {detail.voucher.uptime ?? "-"}, unduh {fmtBytes(detail.voucher.bytes_out)}, unggah {fmtBytes(detail.voucher.bytes_in)}</div>
                  </div>
                )}
                {detail.sesi.length === 0 ? (
                  <p className="text-gray-600">
                    Belum ada catatan sesi untuk voucher ini.
                    {detail.pencatatan_sejak && ` Pencatatan sesi aktif sejak ${fmtWaktu(detail.pencatatan_sejak)}. Pemakaian sebelum itu tidak tersimpan.`}
                  </p>
                ) : (
                  <table className="w-full">
                    <thead className="text-left text-xs uppercase text-gray-500 border-b">
                      <tr>
                        <th className="py-2">Mulai</th>
                        <th>Terakhir terlihat</th>
                        <th>Lama</th>
                        <th>Unduh</th>
                        <th>Unggah</th>
                        <th>Perangkat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.sesi.map((s) => (
                        <tr key={s.id} className="border-b last:border-0">
                          <td className="py-2">{fmtWaktu(s.mulai_at)}</td>
                          <td>{fmtWaktu(s.terakhir_terlihat_at)}</td>
                          <td>{fmtDurasi(s.uptime_detik)}</td>
                          <td>{fmtBytes(s.download_bytes)}</td>
                          <td>{fmtBytes(s.upload_bytes)}</td>
                          <td className="font-mono text-xs">{s.mac_address ?? s.ip_address ?? "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}