// app/(dashboard)/billing/voucher/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

interface PaketVoucher {
  id: string;
  nama: string;
  harga: number;
  durasi_menit: number;
}

interface Lokasi {
  id: string;
  nama: string;
}

interface TransaksiVoucher {
  id: string;
  nominal_dibayar: number;
  metode: string;
  status: string;
  kode_voucher: string | null;
  created_at: string;
  dibayar_at: string | null;
  paket_voucher: { nama: string; durasi_menit: number } | null;
}

interface SesiPakai {
  mulai_at: string;
  terakhir_terlihat_at: string;
  uptime_detik: number;
  ip_address: string | null;
  mac_address: string | null;
  upload_bytes: number;
  download_bytes: number;
}

interface RiwayatPakaiData {
  voucher: {
    kode_voucher: string;
    paket: string | null;
    durasi_menit: number | null;
    dibayar_at: string;
    kadaluarsa_at: string | null;
    no_hp_pembeli: string | null;
  };
  sesi: SesiPakai[];
  pencatatan_sejak: string | null;
}

function isKadaluarsa(r: TransaksiVoucher): boolean {
  if (r.status !== "lunas" || !r.kode_voucher || !r.paket_voucher) return false;
  const bayar = new Date(r.dibayar_at ?? r.created_at).getTime();
  return Date.now() > bayar + r.paket_voucher.durasi_menit * 60 * 1000;
}

function formatDurasi(detik: number): string {
  const j = Math.floor(detik / 3600);
  const m = Math.floor((detik % 3600) / 60);
  const d = detik % 60;
  if (j > 0) return `${j}j ${m}m`;
  if (m > 0) return `${m}m ${d}d`;
  return `${d}d`;
}

function formatBytes(b: number): string {
  if (b >= 1024 ** 3) return (b / 1024 ** 3).toFixed(2) + " GB";
  if (b >= 1024 ** 2) return (b / 1024 ** 2).toFixed(1) + " MB";
  if (b >= 1024) return (b / 1024).toFixed(0) + " KB";
  return b + " B";
}

export default function VoucherPage() {
  const router = useRouter();
  const [paketList, setPaketList] = useState<PaketVoucher[]>([]);
  const [lokasiList, setLokasiList] = useState<Lokasi[]>([]);
  const [riwayat, setRiwayat] = useState<TransaksiVoucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPaket, setSelectedPaket] = useState("");
  const [selectedLokasi, setSelectedLokasi] = useState("");
  const [noHp, setNoHp] = useState("");
  const [generating, setGenerating] = useState(false);
  const [hasilVoucher, setHasilVoucher] = useState<{ username: string; password: string; strukId: string } | null>(null);
  const [cari, setCari] = useState("");
  const [cariAktif, setCariAktif] = useState("");
  const [riwayatKode, setRiwayatKode] = useState<string | null>(null);
  const [riwayatLoading, setRiwayatLoading] = useState(false);
  const [riwayatError, setRiwayatError] = useState("");
  const [riwayatData, setRiwayatData] = useState<RiwayatPakaiData | null>(null);

  async function bukaRiwayatPakai(r: TransaksiVoucher) {
    setRiwayatKode(r.kode_voucher);
    setRiwayatData(null);
    setRiwayatError("");
    setRiwayatLoading(true);
    try {
      const res = await fetch("/api/voucher/riwayat-pakai?transaksiId=" + r.id);
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal memuat riwayat");
      setRiwayatData(json);
    } catch (err) {
      setRiwayatError((err as Error).message);
    }
    setRiwayatLoading(false);
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    const { data: paketData } = await supabase.from("paket_voucher").select("id, nama, harga, durasi_menit").order("harga");
    const { data: lokasiData } = await supabase.from("lokasi").select("id, nama").order("nama");
    const { data: riwayatData } = await supabase
      .from("transaksi_voucher")
      .select("id, nominal_dibayar, metode, status, kode_voucher, created_at, dibayar_at, paket_voucher(nama, durasi_menit)")
      .or(cariAktif ? "kode_voucher.ilike.%" + cariAktif.replace(/[,()%*]/g, "") + "%,no_hp_pembeli.ilike.%" + cariAktif.replace(/[,()%*]/g, "") + "%" : "id.not.is.null")
      .order("created_at", { ascending: false })
      .limit(cariAktif ? 100 : 20);

    setPaketList(paketData ?? []);
    setLokasiList(lokasiData ?? []);
    // Bypass TS error untuk join data
    setRiwayat((riwayatData as unknown as TransaksiVoucher[]) ?? []);
    setLoading(false);
  }, [cariAktif]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGenerate() {
    if (!selectedPaket || !selectedLokasi) {
      alert("Pilih paket dan lokasi dulu");
      return;
    }
    setGenerating(true);
    setHasilVoucher(null);

    const res = await fetch("/api/billing/generate-voucher-manual", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paketVoucherId: selectedPaket, lokasiId: selectedLokasi, noHpPembeli: noHp || null }),
    });

    const json = await res.json();
    setGenerating(false);

    if (!res.ok) {
      alert(json.message);
      return;
    }

    setHasilVoucher(json);
    setNoHp("");
    loadData();
  }

  if (loading) return <p style={{ color: "var(--color-ink-muted)" }}>Memuat...</p>;

  const inputStyle = { border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px" };

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-1">Voucher Hotspot</h1>
      {riwayatKode && (
        <div
          onClick={() => setRiwayatKode(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rounded-lg p-5"
            style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", width: "100%", maxWidth: 780, maxHeight: "85vh", overflow: "auto" }}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-medium">
                Riwayat Pakai - <span className="mono">{riwayatKode}</span>
              </h3>
              <button onClick={() => setRiwayatKode(null)} className="text-sm">Tutup</button>
            </div>

            {riwayatLoading && <p className="text-sm" style={{ color: "var(--color-ink-muted)" }}>Memuat...</p>}
            {riwayatError && <p className="text-sm" style={{ color: "#B03A2E" }}>{riwayatError}</p>}

            {riwayatData && (
              <div>
                <div className="grid gap-1 text-sm mb-4">
                  <p>Paket: <b>{riwayatData.voucher.paket ?? "-"}</b></p>
                  <p>Dibayar: {new Date(riwayatData.voucher.dibayar_at).toLocaleString("id-ID", { timeZone: "Asia/Makassar", timeZone: "Asia/Makassar" })}</p>
                  <p>Kadaluarsa: {riwayatData.voucher.kadaluarsa_at ? new Date(riwayatData.voucher.kadaluarsa_at).toLocaleString("id-ID", { timeZone: "Asia/Makassar", timeZone: "Asia/Makassar" }) : "-"}</p>
                  <p>No HP pembeli: {riwayatData.voucher.no_hp_pembeli ?? "-"}</p>
                </div>

                {riwayatData.sesi.length === 0 ? (
                  <p className="text-sm" style={{ color: "var(--color-ink-muted)" }}>
                    Belum ada catatan sesi untuk voucher ini.{" "}
                    {riwayatData.pencatatan_sejak
                      ? "Pencatatan sesi aktif sejak " + new Date(riwayatData.pencatatan_sejak).toLocaleString("id-ID", { timeZone: "Asia/Makassar", timeZone: "Asia/Makassar" }) + ". Pemakaian sebelum itu tidak tersimpan."
                      : "Pencatatan sesi belum berjalan."}
                  </p>
                ) : (
                  <div>
                    <table>
                      <thead>
                        <tr>
                          <th>Mulai</th>
                          <th>Terakhir Terlihat</th>
                          <th>Durasi</th>
                          <th>IP</th>
                          <th>MAC</th>
                          <th>Upload</th>
                          <th>Download</th>
                        </tr>
                      </thead>
                      <tbody>
                        {riwayatData.sesi.map((s, i) => (
                          <tr key={i}>
                            <td>{new Date(s.mulai_at).toLocaleString("id-ID", { timeZone: "Asia/Makassar", timeZone: "Asia/Makassar" })}</td>
                            <td>{new Date(s.terakhir_terlihat_at).toLocaleString("id-ID", { timeZone: "Asia/Makassar", timeZone: "Asia/Makassar" })}</td>
                            <td>{formatDurasi(s.uptime_detik)}</td>
                            <td className="mono">{s.ip_address ?? "-"}</td>
                            <td className="mono">{s.mac_address ?? "-"}</td>
                            <td>{formatBytes(s.upload_bytes)}</td>
                            <td>{formatBytes(s.download_bytes)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="text-sm mt-3">
                      Total {riwayatData.sesi.length} sesi, {formatDurasi(riwayatData.sesi.reduce((a, s) => a + s.uptime_detik, 0))} terpakai,
                      upload {formatBytes(riwayatData.sesi.reduce((a, s) => a + s.upload_bytes, 0))},
                      download {formatBytes(riwayatData.sesi.reduce((a, s) => a + s.download_bytes, 0))}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      <p className="text-sm mb-6" style={{ color: "var(--color-ink-muted)" }}>
        Generate voucher buat penjualan tunai langsung
      </p>

      <div
        className="p-5 rounded-lg mb-8"
        style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)" }}
      >
        <h3 className="text-sm font-medium mb-3">Generate Voucher Baru</h3>

        <div className="flex gap-3 flex-wrap items-center">
          <select value={selectedLokasi} onChange={(e) => setSelectedLokasi(e.target.value)} style={inputStyle}>
            <option value="">- Pilih Lokasi -</option>
            {lokasiList.map((l) => (
              <option key={l.id} value={l.id}>{l.nama}</option>
            ))}
          </select>

          <select value={selectedPaket} onChange={(e) => setSelectedPaket(e.target.value)} style={inputStyle}>
            <option value="">- Pilih Paket -</option>
            {paketList.map((p) => (
              <option key={p.id} value={p.id}>{p.nama} - Rp {p.harga.toLocaleString("id-ID")}</option>
            ))}
          </select>

          <input
            placeholder="No HP pembeli (opsional)"
            value={noHp}
            onChange={(e) => setNoHp(e.target.value)}
            style={inputStyle}
          />

          <button
            onClick={handleGenerate}
            disabled={generating}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white"
            style={{ background: "var(--color-accent)" }}
          >
            {generating ? "Memproses..." : "Generate Voucher"}
          </button>
        </div>

        {hasilVoucher && (
          <div
            className="mt-4 p-4 rounded-lg flex items-center justify-between"
            style={{ background: "#DCF5E4", border: "1px solid var(--color-signal-good)" }}
          >
            <div>
              <p className="text-sm font-medium mb-1" style={{ color: "var(--color-signal-good)" }}>
                Voucher berhasil dibuat
              </p>
              <p className="mono text-sm">
                {hasilVoucher.username} / {hasilVoucher.password}
              </p>
            </div>
            <button
              onClick={() => router.push(`/struk/${hasilVoucher.strukId}`)}
              className="px-3 py-1.5 rounded text-sm"
              style={{ background: "white", border: "1px solid var(--color-border)" }}
            >
              Lihat/Print Struk
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <h3 className="text-sm font-medium">{cariAktif ? "Hasil pencarian: " + cariAktif : "Riwayat Voucher (20 terakhir)"}</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setCariAktif(cari.trim());
          }}
          className="flex gap-2"
        >
          <input placeholder="Cari kode voucher / no HP" value={cari} onChange={(e) => setCari(e.target.value)} style={inputStyle} />
          <button type="submit" className="px-3 py-2 rounded-lg text-sm font-medium text-white" style={{ background: "var(--color-accent)" }}>Cari</button>
          {cariAktif && (
            <button
              type="button"
              onClick={() => { setCari(""); setCariAktif(""); }}
              className="px-3 py-2 rounded-lg text-sm"
              style={{ background: "white", border: "1px solid var(--color-border)" }}
            >
              Reset
            </button>
          )}
        </form>
      </div>
      <div className="rounded-lg overflow-hidden" style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)" }}>
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Paket</th>
              <th>Metode</th>
              <th>Nominal</th>
              <th>Kode Voucher</th>
              <th>Status</th>
              <th>Masa Pakai</th>
            </tr>
          </thead>
          <tbody>
            {riwayat.map((r) => (
              <tr key={r.id}>
                <td style={{ color: "var(--color-ink-muted)" }}>{new Date(r.created_at).toLocaleString("id-ID", { timeZone: "Asia/Makassar", timeZone: "Asia/Makassar" })}</td>
                <td>{r.paket_voucher?.nama ?? "-"}</td>
                <td className="capitalize">{r.metode}</td>
                <td>Rp {r.nominal_dibayar.toLocaleString("id-ID")}</td>
                <td className="mono">{r.kode_voucher ?? "-"}</td>
                <td>
                  <span
                    className="px-2 py-1 rounded text-xs font-medium"
                    style={{
                      background: r.status === "lunas" ? "#DCF5E4" : "#FDEEDB",
                      color: r.status === "lunas" ? "#1D8348" : "#B5730B",
                    }}
                  >
                    {r.status}
                  </span>
                </td>
                <td>
                  {isKadaluarsa(r) ? (
                    <button
                      onClick={() => bukaRiwayatPakai(r)}
                      className="px-2 py-1 rounded text-xs font-medium"
                      style={{ background: "#FDECEA", color: "#B03A2E", border: "1px solid #F5C6C0" }}
                    >
                      Kadaluarsa - Riwayat Pakai
                    </button>
                  ) : (
                    <span className="text-xs" style={{ color: "var(--color-ink-muted)" }}>-</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}