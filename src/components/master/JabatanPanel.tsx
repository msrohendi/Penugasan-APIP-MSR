import React, { useMemo, useState } from 'react';
import { CheckCircle2, Pencil, Plus, RefreshCw, Save, Search, Trash2, Users, X } from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { JABATAN_KELOMPOK_OPTIONS, JabatanKelompok, MasterJabatan } from '../../types';

const KELOMPOK_BADGE: Record<JabatanKelompok, string> = {
  Struktural: 'bg-navy-header text-on-navy-header',
  'Jabatan Fungsional': 'bg-warning-container text-on-warning-container',
  'Fungsional Auditor': 'bg-primary/10 text-primary',
  'Fungsional PPUPD': 'bg-accent-purple/10 text-accent-purple',
  Pelaksana: 'bg-accent-cyan/15 text-on-surface',
};

export const JabatanPanel: React.FC = () => {
  const {
    masterJabatan,
    masterPegawai,
    addMasterJabatan,
    updateMasterJabatan,
    toggleJabatanAktif,
    deleteMasterJabatan,
    syncJabatanWithPegawai,
  } = useApipStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [kelompokFilter, setKelompokFilter] = useState<JabatanKelompok | 'ALL'>('ALL');
  const [kode, setKode] = useState('');
  const [nama, setNama] = useState('');
  const [kelompok, setKelompok] = useState<JabatanKelompok>('Fungsional Auditor');
  const [deskripsi, setDeskripsi] = useState('');
  const [editing, setEditing] = useState<MasterJabatan | null>(null);

  const kelompokCounts = useMemo(() => {
    const counts: Record<JabatanKelompok, number> = {
      Struktural: 0,
      'Jabatan Fungsional': 0,
      'Fungsional Auditor': 0,
      'Fungsional PPUPD': 0,
      Pelaksana: 0,
    };
    masterJabatan.forEach((item) => {
      counts[item.kelompok] = (counts[item.kelompok] || 0) + 1;
    });
    return counts;
  }, [masterJabatan]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masterJabatan.filter((item) => {
      if (kelompokFilter !== 'ALL' && item.kelompok !== kelompokFilter) return false;
      if (!q) return true;
      return `${item.kode} ${item.nama} ${item.kelompok} ${item.deskripsi}`
        .toLowerCase()
        .includes(q);
    });
  }, [kelompokFilter, masterJabatan, searchQuery]);

  const getLinkedPegawaiCount = (jabatanNama: string) => {
    const target = jabatanNama.trim().toLowerCase();
    return masterPegawai.filter((p) => p.jabatan.toLowerCase().includes(target)).length;
  };

  const nextCode = () => {
    let maxNum = 0;
    masterJabatan.forEach((item) => {
      const m = item.kode.match(/^JB-(\d+)$/i);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return `JB-${String(maxNum + 1).padStart(2, '0')}`;
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return;
    addMasterJabatan({
      kode: kode.trim() || nextCode(),
      nama: nama.trim(),
      kelompok,
      deskripsi: deskripsi.trim() || '-',
      aktif: true,
    });
    setKode('');
    setNama('');
    setDeskripsi('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.nama.trim()) return;
    updateMasterJabatan(editing.id, {
      kode: editing.kode.trim() || nextCode(),
      nama: editing.nama.trim(),
      kelompok: editing.kelompok,
      deskripsi: editing.deskripsi.trim() || '-',
      aktif: editing.aktif,
    });
    setEditing(null);
  };

  const activeCount = masterJabatan.filter((item) => item.aktif).length;

  return (
    <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      {/* Ringkasan & Filter Cepat Kelompok Jabatan */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => setKelompokFilter('ALL')}
          className={`text-left rounded-lg border px-4 py-3 transition-colors ${
            kelompokFilter === 'ALL'
              ? 'border-primary bg-primary/5 shadow-sm'
              : 'border-outline bg-background hover:bg-hover-tint'
          }`}
        >
          <div className="font-label text-label-sm text-on-surface-variant truncate">
            Semua Jabatan
          </div>
          <div className="font-display text-display-sm text-on-surface tabular-nums mt-0.5">
            {masterJabatan.length}
          </div>
        </button>
        {JABATAN_KELOMPOK_OPTIONS.map((item) => {
          const active = kelompokFilter === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setKelompokFilter(active ? 'ALL' : item)}
              className={`text-left rounded-lg border px-4 py-3 transition-colors ${
                active
                  ? 'border-primary bg-primary/5 shadow-sm'
                  : 'border-outline bg-background hover:bg-hover-tint'
              }`}
            >
              <div className="font-label text-label-sm text-on-surface-variant truncate">
                {item}
              </div>
              <div className="font-display text-display-sm text-on-surface tabular-nums mt-0.5">
                {kelompokCounts[item]}
              </div>
            </button>
          );
        })}
      </div>

      {/* Form Tambah Jabatan */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pb-gutter-md border-b border-outline"
      >
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Kode</span>
          <input
            type="text"
            value={kode}
            onChange={(e) => setKode(e.target.value)}
            placeholder={nextCode()}
            className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
          />
        </label>
        <label className="md:col-span-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Nama Jabatan *</span>
          <input
            type="text"
            required
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Mis. Auditor Ahli Madya"
            className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
          />
        </label>
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Kelompok</span>
          <select
            value={kelompok}
            onChange={(e) => setKelompok(e.target.value as JabatanKelompok)}
            className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
          >
            {JABATAN_KELOMPOK_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
        <label className="md:col-span-4 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">
            Deskripsi / Keterangan
          </span>
          <input
            type="text"
            value={deskripsi}
            onChange={(e) => setDeskripsi(e.target.value)}
            placeholder="Uraian peran atau tugas pokok jabatan"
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

      {/* Toolbar Pencarian & Sinkronisasi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-body text-body-sm text-on-surface-variant">
          <CheckCircle2 className="w-4 h-4 text-success" />
          <span>
            <strong className="text-on-surface tabular-nums">{activeCount}</strong> dari{' '}
            <strong className="text-on-surface tabular-nums">{masterJabatan.length}</strong> jabatan
            aktif
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => syncJabatanWithPegawai()}
            title="Tambahkan otomatis nama Jabatan dari Data Pegawai APIP yang belum ada di daftar"
            className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-md border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint"
          >
            <RefreshCw className="w-4 h-4 text-primary" />
            <span>Tarik dari Pegawai</span>
          </button>
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode, jabatan, kelompok..."
              className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-background font-body text-body-sm"
            />
          </div>
        </div>
      </div>

      {/* Tabel Data Jabatan */}
      <div className="overflow-x-auto rounded-md border border-outline">
        <table className="w-full text-left border-collapse min-w-[820px]">
          <thead className="bg-navy-header text-on-navy-header">
            <tr>
              <th className="px-4 py-3 font-label text-label-sm uppercase w-24">Kode</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase">Nama Jabatan</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase w-48">Kelompok</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase">Keterangan</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase text-center w-24">
                Pegawai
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
                  colSpan={7}
                  className="px-4 py-8 text-center font-body text-body-sm text-on-surface-variant"
                >
                  Tidak ada data jabatan yang sesuai filter atau pencarian.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const pegCount = getLinkedPegawaiCount(item.nama);
                return (
                  <tr key={item.id} className="hover:bg-hover-tint">
                    <td className="px-4 py-3 font-mono text-mono-sm text-primary whitespace-nowrap">
                      {item.kode}
                    </td>
                    <td className="px-4 py-3 font-label text-label-lg text-on-surface">
                      {item.nama}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded font-label text-label-sm ${KELOMPOK_BADGE[item.kelompok]}`}
                      >
                        {item.kelompok}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                      {item.deskripsi}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-success-container text-on-success-container font-label text-label-sm tabular-nums">
                        <Users className="w-3 h-3" />
                        {pegCount}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggleJabatanAktif(item.id)}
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
                          title="Edit Jabatan"
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary/10"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMasterJabatan(item.id)}
                          aria-label={`Hapus ${item.nama}`}
                          title="Hapus Jabatan"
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

      {/* Modal Edit Jabatan */}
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
              <h3 className="font-headline text-headline-sm text-on-surface">Edit Jabatan</h3>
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
                    Nama Jabatan *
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
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Kelompok</span>
                <select
                  value={editing.kelompok}
                  onChange={(e) =>
                    setEditing({ ...editing, kelompok: e.target.value as JabatanKelompok })
                  }
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                >
                  {JABATAN_KELOMPOK_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Deskripsi / Keterangan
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
                  Status Jabatan Aktif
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
