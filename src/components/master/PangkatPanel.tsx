import React, { useMemo, useState } from 'react';
import { CheckCircle2, Pencil, Plus, RefreshCw, Save, Search, Trash2, Users, X } from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { MasterPangkat } from '../../types';
import { parsePangkatString } from '../../utils/jabatanPangkatSync';

type GolonganGroup = 'ALL' | 'IV' | 'III' | 'II' | 'I';

const GOLONGAN_GROUPS: { id: GolonganGroup; label: string }[] = [
  { id: 'ALL', label: 'Semua Pangkat' },
  { id: 'IV', label: 'Golongan IV' },
  { id: 'III', label: 'Golongan III' },
  { id: 'II', label: 'Golongan II' },
  { id: 'I', label: 'Golongan I' },
];

function getGolonganRoman(golongan: string): string {
  const m = golongan.trim().toUpperCase().match(/^(IV|III|II|I)\b/);
  return m ? m[1] : '';
}

const GOLONGAN_BADGE: Record<string, string> = {
  IV: 'bg-navy-header text-on-navy-header',
  III: 'bg-primary/10 text-primary',
  II: 'bg-accent-cyan/15 text-on-surface',
  I: 'bg-warning-container text-on-warning-container',
};

export const PangkatPanel: React.FC = () => {
  const {
    masterPangkat,
    masterPegawai,
    addMasterPangkat,
    updateMasterPangkat,
    togglePangkatAktif,
    deleteMasterPangkat,
    syncPangkatWithPegawai,
  } = useApipStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GolonganGroup>('ALL');
  const [kode, setKode] = useState('');
  const [pangkat, setPangkat] = useState('');
  const [golongan, setGolongan] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [editing, setEditing] = useState<MasterPangkat | null>(null);

  const groupCounts = useMemo(() => {
    const counts: Record<GolonganGroup, number> = {
      ALL: masterPangkat.length,
      IV: 0,
      III: 0,
      II: 0,
      I: 0,
    };
    masterPangkat.forEach((item) => {
      const roman = getGolonganRoman(item.golongan) as GolonganGroup;
      if (roman && counts[roman] !== undefined) counts[roman] += 1;
    });
    return counts;
  }, [masterPangkat]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masterPangkat.filter((item) => {
      if (groupFilter !== 'ALL' && getGolonganRoman(item.golongan) !== groupFilter) return false;
      if (!q) return true;
      return `${item.kode} ${item.pangkat} ${item.golongan} ${item.keterangan}`
        .toLowerCase()
        .includes(q);
    });
  }, [groupFilter, masterPangkat, searchQuery]);

  const getLinkedPegawaiCount = (item: MasterPangkat) => {
    const gol = item.golongan.trim().toLowerCase();
    const pkt = item.pangkat.trim().toLowerCase();
    return masterPegawai.filter((p) => {
      const parsed = parsePangkatString(p.pangkat || '');
      if (parsed) {
        if (gol && gol !== '-' && parsed.golongan.trim().toLowerCase() === gol) return true;
        if (pkt && parsed.pangkat.trim().toLowerCase() === pkt) return true;
      }
      const val = (p.pangkat || '').toLowerCase();
      return (gol && gol !== '-' && val.includes(gol)) || (pkt && val.includes(pkt));
    }).length;
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pangkat.trim() || !golongan.trim()) return;
    const cleanGol = golongan.trim();
    const roman = getGolonganRoman(cleanGol);
    addMasterPangkat({
      kode: kode.trim() || cleanGol,
      pangkat: pangkat.trim(),
      golongan: cleanGol,
      keterangan: keterangan.trim() || (roman ? `Golongan ${roman}` : '-'),
      aktif: true,
    });
    setKode('');
    setPangkat('');
    setGolongan('');
    setKeterangan('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.pangkat.trim() || !editing.golongan.trim()) return;
    const cleanGol = editing.golongan.trim();
    const roman = getGolonganRoman(cleanGol);
    updateMasterPangkat(editing.id, {
      kode: editing.kode.trim() || cleanGol,
      pangkat: editing.pangkat.trim(),
      golongan: cleanGol,
      keterangan: editing.keterangan.trim() || (roman ? `Golongan ${roman}` : '-'),
      aktif: editing.aktif,
    });
    setEditing(null);
  };

  const activeCount = masterPangkat.filter((item) => item.aktif).length;

  return (
    <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      {/* Ringkasan & Filter Cepat Golongan */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {GOLONGAN_GROUPS.map((g) => {
          const active = groupFilter === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroupFilter(active && g.id !== 'ALL' ? 'ALL' : g.id)}
              className={`text-left rounded-lg border px-4 py-3 transition-colors ${
                active
                  ? 'border-primary bg-primary/5 shadow-sm'
                  : 'border-outline bg-background hover:bg-hover-tint'
              }`}
            >
              <div className="font-label text-label-sm text-on-surface-variant truncate">
                {g.label}
              </div>
              <div className="font-display text-display-sm text-on-surface tabular-nums mt-0.5">
                {groupCounts[g.id]}
              </div>
            </button>
          );
        })}
      </div>

      {/* Form Tambah Pangkat */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pb-gutter-md border-b border-outline"
      >
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Kode (Opsional)</span>
          <input
            type="text"
            value={kode}
            onChange={(e) => setKode(e.target.value)}
            placeholder="Mis. III/d"
            className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
          />
        </label>
        <label className="md:col-span-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Pangkat *</span>
          <input
            type="text"
            required
            value={pangkat}
            onChange={(e) => setPangkat(e.target.value)}
            placeholder="Mis. Penata Tk. I"
            className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
          />
        </label>
        <label className="md:col-span-2 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Golongan *</span>
          <input
            type="text"
            required
            value={golongan}
            onChange={(e) => setGolongan(e.target.value)}
            placeholder="Mis. III/d"
            className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm"
          />
        </label>
        <label className="md:col-span-4 flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Keterangan</span>
          <input
            type="text"
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Mis. Golongan III"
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
            <strong className="text-on-surface tabular-nums">{masterPangkat.length}</strong> pangkat
            aktif
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => syncPangkatWithPegawai()}
            title="Tambahkan otomatis Kode, Pangkat, dan Golongan dari Data Pegawai APIP yang belum ada di daftar"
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
              placeholder="Cari pangkat, golongan..."
              className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-background font-body text-body-sm"
            />
          </div>
        </div>
      </div>

      {/* Tabel Data Pangkat */}
      <div className="overflow-x-auto rounded-md border border-outline">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead className="bg-navy-header text-on-navy-header">
            <tr>
              <th className="px-4 py-3 font-label text-label-sm uppercase w-24">Kode</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase">Pangkat</th>
              <th className="px-4 py-3 font-label text-label-sm uppercase w-32">Golongan</th>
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
                  Tidak ada data pangkat yang sesuai filter atau pencarian.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const roman = getGolonganRoman(item.golongan);
                const pegCount = getLinkedPegawaiCount(item);
                return (
                  <tr key={item.id} className="hover:bg-hover-tint">
                    <td className="px-4 py-3 font-mono text-mono-sm text-primary whitespace-nowrap">
                      {item.kode}
                    </td>
                    <td className="px-4 py-3 font-label text-label-lg text-on-surface">
                      {item.pangkat}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded font-mono text-mono-sm ${
                          GOLONGAN_BADGE[roman] || 'bg-draft-surface text-on-draft-surface'
                        }`}
                      >
                        {item.golongan}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                      {item.keterangan}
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
                        onClick={() => togglePangkatAktif(item.id)}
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
                          aria-label={`Edit ${item.pangkat}`}
                          title="Edit Pangkat"
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary/10"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMasterPangkat(item.id)}
                          aria-label={`Hapus ${item.pangkat}`}
                          title="Hapus Pangkat"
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

      {/* Modal Edit Pangkat */}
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
              <h3 className="font-headline text-headline-sm text-on-surface">Edit Pangkat</h3>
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
                    Golongan *
                  </span>
                  <input
                    type="text"
                    required
                    value={editing.golongan}
                    onChange={(e) => setEditing({ ...editing, golongan: e.target.value })}
                    className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Pangkat *</span>
                <input
                  type="text"
                  required
                  value={editing.pangkat}
                  onChange={(e) => setEditing({ ...editing, pangkat: e.target.value })}
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Keterangan
                </span>
                <input
                  type="text"
                  value={editing.keterangan}
                  onChange={(e) => setEditing({ ...editing, keterangan: e.target.value })}
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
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
                  Status Pangkat Aktif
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
