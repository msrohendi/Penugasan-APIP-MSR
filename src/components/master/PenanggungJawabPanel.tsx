import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { MasterPenanggungJawab } from '../../types';
import { findPegawaiForPenanggungJawab } from '../../utils/penanggungJawabMapping';

export const PenanggungJawabPanel: React.FC = () => {
  const {
    masterPenanggungJawab,
    masterJabatan,
    masterOpd,
    masterPegawai,
    addMasterPenanggungJawab,
    updateMasterPenanggungJawab,
    togglePenanggungJawabAktif,
    deleteMasterPenanggungJawab,
    syncPenanggungJawabPejabat,
  } = useApipStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [kode, setKode] = useState('');
  const [nama, setNama] = useState('');
  const [pejabatNama, setPejabatNama] = useState('');
  const [nip, setNip] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [editing, setEditing] = useState<MasterPenanggungJawab | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return masterPenanggungJawab;
    return masterPenanggungJawab.filter((item) =>
      `${item.kode} ${item.nama} ${item.pejabatNama} ${item.nip} ${item.jabatan} ${item.deskripsi}`
        .toLowerCase()
        .includes(q)
    );
  }, [masterPenanggungJawab, searchQuery]);

  const jabatanSuggestions = useMemo(() => {
    const set = new Set<string>();
    masterJabatan.filter((j) => j.aktif).forEach((j) => set.add(j.nama));
    masterPegawai.forEach((p) => {
      if (p.jabatan && p.jabatan.trim() !== '-') set.add(p.jabatan.trim());
    });
    return Array.from(set);
  }, [masterJabatan, masterPegawai]);

  const getLinkedCounts = (unitName: string) => {
    const target = unitName.trim().toLowerCase();
    const entitas = masterOpd.filter(
      (o) => o.wilayahIrban.trim().toLowerCase() === target
    ).length;
    const pegawai = masterPegawai.filter(
      (p) => p.irban.trim().toLowerCase() === target
    ).length;
    return { entitas, pegawai };
  };

  const nextCode = () => {
    let maxNum = 0;
    masterPenanggungJawab.forEach((item) => {
      const m = item.kode.match(/^PJ-(\d+)$/i);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return `PJ-${String(maxNum + 1).padStart(2, '0')}`;
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return;
    addMasterPenanggungJawab({
      kode: kode.trim() || nextCode(),
      nama: nama.trim(),
      pejabatNama: pejabatNama.trim() || '-',
      nip: nip.trim() || '-',
      jabatan: jabatan.trim() || '-',
      deskripsi: deskripsi.trim() || '-',
      aktif: true,
    });
    setKode('');
    setNama('');
    setPejabatNama('');
    setNip('');
    setJabatan('');
    setDeskripsi('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.nama.trim()) return;
    updateMasterPenanggungJawab(editing.id, {
      kode: editing.kode.trim() || nextCode(),
      nama: editing.nama.trim(),
      pejabatNama: editing.pejabatNama.trim() || '-',
      nip: editing.nip.trim() || '-',
      jabatan: editing.jabatan.trim() || '-',
      deskripsi: editing.deskripsi.trim() || '-',
      aktif: editing.aktif,
    });
    setEditing(null);
  };

  const activeCount = masterPenanggungJawab.filter((item) => item.aktif).length;

  return (
    <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      {/* Ringkasan Cepat Unit Penanggung Jawab */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        {masterPenanggungJawab.slice(0, 7).map((item) => {
          const counts = getLinkedCounts(item.nama);
          return (
            <div
              key={item.id}
              className="rounded-lg border border-outline bg-background p-3 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-primary">{item.kode}</span>
                <span
                  className={`w-2 h-2 rounded-full ${item.aktif ? 'bg-success' : 'bg-outline'}`}
                  title={item.aktif ? 'Aktif' : 'Nonaktif'}
                />
              </div>
              <div className="font-title text-sm text-on-surface truncate">{item.nama}</div>
              <div className="flex items-center gap-2.5 text-[11px] font-body text-on-surface-variant tabular-nums">
                <span className="inline-flex items-center gap-1" title="Entitas Auditi binaan">
                  <Building2 className="w-3 h-3" />
                  {counts.entitas}
                </span>
                <span className="inline-flex items-center gap-1" title="Pegawai APIP">
                  <Users className="w-3 h-3" />
                  {counts.pegawai}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Form Tambah Penanggung Jawab */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pb-gutter-md border-b border-outline"
      >
        <label className="md:col-span-1 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Kode</span>
          <input
            type="text"
            value={kode}
            onChange={(e) => setKode(e.target.value)}
            placeholder={nextCode()}
            className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
          />
        </label>
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">
            Penanggung Jawab *
          </span>
          <input
            type="text"
            required
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Mis. Irban IV"
            className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
          />
        </label>
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Nama Pejabat</span>
          <input
            type="text"
            value={pejabatNama}
            onChange={(e) => setPejabatNama(e.target.value)}
            placeholder="Nama lengkap pejabat"
            className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
          />
        </label>
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">NIP</span>
          <input
            type="text"
            value={nip}
            onChange={(e) => setNip(e.target.value)}
            placeholder="18 digit NIP"
            className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm"
          />
        </label>
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Jabatan</span>
          <input
            type="text"
            list="pj-jabatan-options"
            value={jabatan}
            onChange={(e) => {
              const val = e.target.value;
              setJabatan(val);
              const matched = findPegawaiForPenanggungJawab(masterPegawai, {
                nama,
                jabatan: val,
              });
              if (matched) {
                setPejabatNama(matched.nama);
                setNip(matched.nip);
              }
            }}
            placeholder="Jabatan struktural"
            className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
          />
        </label>
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">
            Ruang Lingkup / Keterangan
          </span>
          <input
            type="text"
            value={deskripsi}
            onChange={(e) => setDeskripsi(e.target.value)}
            placeholder="Uraian tugas / wilayah"
            className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
          />
        </label>
        <button
          type="submit"
          className="md:col-span-1 h-10 inline-flex items-center justify-center gap-1 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah</span>
        </button>
      </form>

      <datalist id="pj-jabatan-options">
        {jabatanSuggestions.map((opt) => (
          <option key={opt} value={opt} />
        ))}
      </datalist>

      {/* Toolbar Pencarian & Sinkronisasi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-body text-body-sm text-on-surface-variant">
          <CheckCircle2 className="w-4 h-4 text-success" />
          <span>
            <strong className="text-on-surface tabular-nums">{activeCount}</strong> dari{' '}
            <strong className="text-on-surface tabular-nums">{masterPenanggungJawab.length}</strong>{' '}
            unit Penanggung Jawab aktif
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => syncPenanggungJawabPejabat()}
            title="Cocokkan dan perbarui Pejabat & NIP dari Data Pegawai APIP berdasarkan Jabatan"
            className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-md border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint"
          >
            <RefreshCw className="w-4 h-4 text-primary" />
            <span>Sesuaikan dari Pegawai</span>
          </button>
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari unit, pejabat, NIP, lingkup..."
              className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-background font-body text-body-sm"
            />
          </div>
        </div>
      </div>

      {/* Tabel Data Penanggung Jawab */}
      <div className="overflow-x-auto rounded-md border border-outline">
        <table className="w-full text-left border-collapse min-w-[920px]">
          <thead className="bg-navy-header text-on-navy-header">
            <tr>
              <th className="px-4 py-3 font-label text-label-sm uppercase w-24">Kode</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase w-40">
                Penanggung Jawab
              </th>
              <th className="px-4 py-3 font-label text-label-sm uppercase">Pejabat &amp; NIP</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase">Jabatan</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase">Ruang Lingkup</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase text-center w-32">
                Entitas / APIP
              </th>
              <th className="px-4 py-3 font-label text-label-sm uppercase text-center w-24">
                Status
              </th>
              <th className="px-4 py-3 font-label text-label-sm uppercase text-right w-24">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline bg-surface">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-8 text-center font-body text-body-sm text-on-surface-variant"
                >
                  Tidak ada data Penanggung Jawab yang sesuai pencarian.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const counts = getLinkedCounts(item.nama);
                const matchedPegawai = findPegawaiForPenanggungJawab(masterPegawai, item);
                const displayPejabat = matchedPegawai?.nama || item.pejabatNama;
                const displayNip = matchedPegawai?.nip || item.nip;
                return (
                  <tr key={item.id} className="hover:bg-hover-tint">
                    <td className="px-4 py-3 font-mono text-mono-sm text-primary whitespace-nowrap">
                      {item.kode}
                    </td>
                    <td className="px-4 py-3 font-label text-label-lg text-on-surface whitespace-nowrap">
                      {item.nama}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-body text-body-sm text-on-surface font-medium">
                        {displayPejabat}
                      </div>
                      <div className="font-mono text-[11px] text-on-surface-variant">
                        {displayNip && displayNip !== '-' ? `NIP. ${displayNip}` : '-'}
                      </div>
                      {matchedPegawai && (
                        <div className="mt-0.5 text-[10px] font-label text-primary">
                          Sesuai Data Pegawai APIP
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface">
                      {item.jabatan}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                      {item.deskripsi}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 text-xs font-label tabular-nums">
                        <span className="px-2 py-0.5 rounded bg-primary/10 text-primary">
                          {counts.entitas}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-success-container text-on-success-container">
                          {counts.pegawai}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => togglePenanggungJawabAktif(item.id)}
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          item.aktif
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-draft-surface text-on-draft-surface'
                        }`}
                      >
                        {item.aktif ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...item })}
                          aria-label={`Edit ${item.nama}`}
                          title="Edit Penanggung Jawab"
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary/10"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMasterPenanggungJawab(item.id)}
                          aria-label={`Hapus ${item.nama}`}
                          title="Hapus Penanggung Jawab"
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Edit Penanggung Jawab */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-lg bg-surface border border-outline shadow-xl overflow-hidden flex flex-col"
          >
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <h3 className="font-headline text-headline-sm text-on-surface">
                Edit Penanggung Jawab
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Tutup dialog"
                className="p-1 rounded hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">Kode</span>
                  <input
                    type="text"
                    value={editing.kode}
                    onChange={(e) => setEditing({ ...editing, kode: e.target.value })}
                    className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm"
                  />
                </label>
                <label className="sm:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Penanggung Jawab *
                  </span>
                  <input
                    type="text"
                    required
                    value={editing.nama}
                    onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Pejabat
                  </span>
                  <input
                    type="text"
                    value={editing.pejabatNama}
                    onChange={(e) => setEditing({ ...editing, pejabatNama: e.target.value })}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">NIP</span>
                  <input
                    type="text"
                    value={editing.nip}
                    onChange={(e) => setEditing({ ...editing, nip: e.target.value })}
                    className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Ambil dari Data Pegawai APIP (Opsional)
                </span>
                <select
                  value=""
                  onChange={(e) => {
                    const peg = masterPegawai.find((p) => p.id === e.target.value);
                    if (peg) {
                      setEditing({
                        ...editing,
                        pejabatNama: peg.nama,
                        nip: peg.nip,
                        jabatan: peg.jabatan || editing.jabatan,
                      });
                    }
                  }}
                  className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                >
                  <option value="">-- Pilih pegawai untuk mengisi Pejabat, NIP & Jabatan --</option>
                  {masterPegawai.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nama} — {p.jabatan} ({p.nip})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Jabatan</span>
                <input
                  type="text"
                  list="pj-jabatan-options"
                  value={editing.jabatan}
                  onChange={(e) => {
                    const val = e.target.value;
                    const matched = findPegawaiForPenanggungJawab(masterPegawai, {
                      nama: editing.nama,
                      jabatan: val,
                    });
                    setEditing({
                      ...editing,
                      jabatan: val,
                      ...(matched ? { pejabatNama: matched.nama, nip: matched.nip } : {}),
                    });
                  }}
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Ruang Lingkup / Keterangan
                </span>
                <textarea
                  rows={3}
                  value={editing.deskripsi}
                  onChange={(e) => setEditing({ ...editing, deskripsi: e.target.value })}
                  className="px-3 py-2 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>
              <label className="inline-flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editing.aktif}
                  onChange={(e) => setEditing({ ...editing, aktif: e.target.checked })}
                  className="w-4 h-4 accent-primary"
                />
                <span className="font-body text-body-sm text-on-surface">
                  Status Penanggung Jawab Aktif
                </span>
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-outline bg-background flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded border border-outline bg-surface font-label text-label-sm hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                <Save className="w-4 h-4" />
                <span>Simpan</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
