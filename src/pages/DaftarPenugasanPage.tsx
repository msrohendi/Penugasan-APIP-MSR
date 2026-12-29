import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  FileCheck2,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { AssignmentRecord, IRBAN_OPTIONS } from '../types';
import { formatPeriodId } from '../utils/dateUtils';
import { getSpDeadlineInfo } from '../utils/spDeadline';
import { SpDeadlineBadge } from '../components/SpDeadlineBadge';
import { StatusBadge } from '../components/StatusBadge';

interface DaftarPenugasanPageProps {
  onInspect: (assignment: AssignmentRecord) => void;
}

const PAGE_SIZE = 6;

export const DaftarPenugasanPage: React.FC<DaftarPenugasanPageProps> = ({ onInspect }) => {
  const {
    assignments,
    masterJenisPengawasan,
    masterPenanggungJawab,
    setActiveRoute,
    setEditingAssignmentId,
    openAssignmentForEdit,
    openAssignmentInGenerator,
    deleteDraft,
  } = useApipStore();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [irbanFilter, setIrbanFilter] = useState('');
  const [jenisFilter, setJenisFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const irbanOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (val?: string) => {
      const clean = (val || '').trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    };
    IRBAN_OPTIONS.forEach(add);
    masterPenanggungJawab.forEach((pj) => {
      if (pj.aktif) add(pj.nama);
    });
    assignments.forEach((a) => add(a.irban));
    return list;
  }, [assignments, masterPenanggungJawab]);

  const jenisOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (val?: string) => {
      const clean = (val || '').trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    };
    masterJenisPengawasan.forEach((j) => add(j.nama));
    assignments.forEach((a) => add(a.jenisPenugasan));
    return list;
  }, [assignments, masterJenisPengawasan]);

  const summaryCounts = useMemo(() => {
    const verifikasi = assignments.filter(
      (a) => a.status === 'Verifikasi' || a.status === 'Diajukan'
    ).length;
    const persetujuan = assignments.filter(
      (a) => a.status === 'Menunggu Persetujuan' || a.status === 'Menunggu Persetujuan Irban'
    ).length;
    const dikembalikan = assignments.filter((a) => a.status === 'Dikembalikan').length;
    const selesai = assignments.filter((a) => a.status === 'Selesai').length;
    const expiringSp = assignments.filter((a) => getSpDeadlineInfo(a) !== null).length;
    return {
      total: assignments.length,
      verifikasi,
      persetujuan,
      dikembalikan,
      selesai,
      expiringSp,
    };
  }, [assignments]);

  const irbanCounts = useMemo(() => {
    const map = new Map<string, number>();
    assignments.forEach((a) => {
      if (a.irban) map.set(a.irban, (map.get(a.irban) || 0) + 1);
    });
    return map;
  }, [assignments]);

  const jenisCounts = useMemo(() => {
    const map = new Map<string, number>();
    assignments.forEach((a) => {
      if (a.jenisPenugasan) map.set(a.jenisPenugasan, (map.get(a.jenisPenugasan) || 0) + 1);
    });
    return map;
  }, [assignments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assignments.filter((a) => {
      const opdText = a.opdTargets.map((o) => o.opdName).join(' ');
      const teamText = a.team.map((m) => `${m.name} ${m.role}`).join(' ');
      const matchQ =
        !q ||
        `${a.nomorRegister} ${a.namaPenugasan} ${a.jenisPenugasan} ${a.irban} ${a.uraianPenugasan} ${opdText} ${teamText} ${
          a.nomorSp || ''
        }`
          .toLowerCase()
          .includes(q);
      const matchStatus =
        !statusFilter ||
        (statusFilter === '__SP_DEADLINE__'
          ? getSpDeadlineInfo(a) !== null
          : statusFilter === '__PERSETUJUAN__'
          ? a.status === 'Menunggu Persetujuan' || a.status === 'Menunggu Persetujuan Irban'
          : statusFilter === '__VERIFIKASI__'
          ? a.status === 'Verifikasi' || a.status === 'Diajukan'
          : a.status === statusFilter);
      const matchIrban = !irbanFilter || a.irban === irbanFilter;
      const matchJenis = !jenisFilter || a.jenisPenugasan === jenisFilter;
      return matchQ && matchStatus && matchIrban && matchJenis;
    });
  }, [assignments, query, statusFilter, irbanFilter, jenisFilter]);

  const hasActiveFilters = Boolean(query.trim() || statusFilter || irbanFilter || jenisFilter);

  const handleResetFilters = () => {
    setQuery('');
    setStatusFilter('');
    setIrbanFilter('');
    setJenisFilter('');
    setCurrentPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const resetToPage1 = (setter: (v: string) => void) => (val: string) => {
    setter(val);
    setCurrentPage(1);
  };

  return (
    <div className="flex flex-col gap-section">
      {/* Toolbar Filter & Pencarian */}
      <section
        aria-label="Filter dan pencarian penugasan"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
            <div className="relative">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden={true}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => resetToPage1(setQuery)(e.target.value)}
                placeholder="Cari nomor, OPD, jenis, tim Irban..."
                aria-label="Cari penugasan"
                className="w-full h-10 pl-9 pr-3.5 rounded border border-outline bg-background text-on-surface placeholder:text-on-surface-variant font-body text-body-sm focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => resetToPage1(setStatusFilter)(e.target.value)}
              aria-label="Filter status penugasan"
              className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary"
            >
              <option value="">Semua Status</option>
              <option value="Draft">Draft</option>
              <option value="Diajukan">Diajukan</option>
              <option value="Verifikasi">Verifikasi</option>
              <option value="Menunggu Persetujuan Irban">Menunggu Persetujuan Irban</option>
              <option value="Menunggu Persetujuan">Menunggu Persetujuan</option>
              <option value="Disetujui">Disetujui</option>
              <option value="Dikembalikan">Dikembalikan</option>
              <option value="Diterbitkan">Diterbitkan</option>
              <option value="Selesai">Selesai</option>
            </select>

            <select
              value={irbanFilter}
              onChange={(e) => resetToPage1(setIrbanFilter)(e.target.value)}
              aria-label="Filter Tim Irban atau Penanggung Jawab"
              className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary"
            >
              <option value="">Semua Tim Irban / PJ</option>
              {irbanOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} ({irbanCounts.get(opt) || 0})
                </option>
              ))}
            </select>

            <select
              value={jenisFilter}
              onChange={(e) => resetToPage1(setJenisFilter)(e.target.value)}
              aria-label="Filter jenis pemeriksaan"
              className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary"
            >
              <option value="">Semua Jenis Pemeriksaan</option>
              {jenisOptions.map((nama) => (
                <option key={nama} value={nama}>
                  {nama} ({jenisCounts.get(nama) || 0})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded border border-outline bg-surface text-on-surface-variant hover:text-on-surface hover:bg-hover-tint font-label text-label-sm whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden={true} />
                <span>Reset Filter</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingAssignmentId(null);
                setActiveRoute('usulan');
              }}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary text-on-primary hover:opacity-95 transition-opacity shadow-sm shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden={true} />
              <span className="font-label text-label-lg">Buat Usulan Baru</span>
            </button>
          </div>
        </div>

        {/* Ringkasan Cepat Status & Filter Tim Irban / Jenis Pemeriksaan */}
        <div className="flex flex-col gap-2.5 pt-2 border-t border-outline">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-label text-label-sm text-on-surface-variant mr-1">Status:</span>
            <button
              type="button"
              onClick={() => resetToPage1(setStatusFilter)('')}
              className={`px-3 py-1 rounded font-label text-label-sm tabular-nums transition-all ${
                statusFilter === ''
                  ? 'bg-primary text-on-primary'
                  : 'bg-primary-container text-on-primary-container hover:opacity-85'
              }`}
            >
              Semua: {summaryCounts.total}
            </button>
            <button
              type="button"
              onClick={() => resetToPage1(setStatusFilter)('__VERIFIKASI__')}
              className={`px-3 py-1 rounded font-label text-label-sm tabular-nums transition-all ${
                statusFilter === '__VERIFIKASI__'
                  ? 'bg-accent-purple text-on-accent-purple'
                  : 'bg-accent-purple-container text-on-accent-purple-container hover:opacity-85'
              }`}
            >
              Verifikasi: {summaryCounts.verifikasi}
            </button>
            <button
              type="button"
              onClick={() => resetToPage1(setStatusFilter)('__PERSETUJUAN__')}
              className={`px-3 py-1 rounded font-label text-label-sm tabular-nums transition-all ${
                statusFilter === '__PERSETUJUAN__'
                  ? 'bg-warning text-on-warning'
                  : 'bg-warning-container text-on-warning-container hover:opacity-85'
              }`}
            >
              Persetujuan: {summaryCounts.persetujuan}
            </button>
            <button
              type="button"
              onClick={() => resetToPage1(setStatusFilter)('Dikembalikan')}
              className={`px-3 py-1 rounded font-label text-label-sm tabular-nums transition-all ${
                statusFilter === 'Dikembalikan'
                  ? 'bg-danger text-on-danger'
                  : 'bg-danger-container text-on-danger-container hover:opacity-85'
              }`}
            >
              Dikembalikan: {summaryCounts.dikembalikan}
            </button>
            <button
              type="button"
              onClick={() => resetToPage1(setStatusFilter)('Selesai')}
              className={`px-3 py-1 rounded font-label text-label-sm tabular-nums transition-all ${
                statusFilter === 'Selesai'
                  ? 'bg-success text-on-success'
                  : 'bg-success-container text-on-success-container hover:opacity-85'
              }`}
            >
              Selesai: {summaryCounts.selesai}
            </button>
            {summaryCounts.expiringSp > 0 && (
              <button
                type="button"
                onClick={() =>
                  resetToPage1(setStatusFilter)(
                    statusFilter === '__SP_DEADLINE__' ? '' : '__SP_DEADLINE__'
                  )
                }
                className={`inline-flex items-center gap-1 px-3 py-1 rounded font-label text-label-sm tabular-nums transition-all ${
                  statusFilter === '__SP_DEADLINE__'
                    ? 'bg-danger text-on-danger'
                    : 'bg-danger-container text-on-danger-container hover:opacity-85'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>SP Mendekati Berakhir: {summaryCounts.expiringSp}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-label text-label-sm text-on-surface-variant mr-1">
              Tim Irban / PJ:
            </span>
            <button
              type="button"
              onClick={() => resetToPage1(setIrbanFilter)('')}
              className={`px-2.5 py-1 rounded border font-label text-label-sm tabular-nums transition-colors ${
                irbanFilter === ''
                  ? 'bg-navy-header border-navy-header text-on-navy-header'
                  : 'bg-background border-outline text-on-surface hover:bg-hover-tint'
              }`}
            >
              Semua
            </button>
            {irbanOptions.map((opt) => {
              const count = irbanCounts.get(opt) || 0;
              const active = irbanFilter === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => resetToPage1(setIrbanFilter)(active ? '' : opt)}
                  className={`px-2.5 py-1 rounded border font-label text-label-sm tabular-nums transition-colors ${
                    active
                      ? 'bg-primary border-primary text-on-primary'
                      : 'bg-background border-outline text-on-surface hover:bg-hover-tint'
                  }`}
                >
                  {opt} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-label text-label-sm text-on-surface-variant mr-1">
              Jenis Pemeriksaan:
            </span>
            <button
              type="button"
              onClick={() => resetToPage1(setJenisFilter)('')}
              className={`px-2.5 py-1 rounded border font-label text-label-sm tabular-nums transition-colors ${
                jenisFilter === ''
                  ? 'bg-navy-header border-navy-header text-on-navy-header'
                  : 'bg-background border-outline text-on-surface hover:bg-hover-tint'
              }`}
            >
              Semua
            </button>
            {jenisOptions.map((nama) => {
              const count = jenisCounts.get(nama) || 0;
              const active = jenisFilter === nama;
              return (
                <button
                  key={nama}
                  type="button"
                  onClick={() => resetToPage1(setJenisFilter)(active ? '' : nama)}
                  className={`px-2.5 py-1 rounded border font-label text-label-sm tabular-nums transition-colors ${
                    active
                      ? 'bg-primary border-primary text-on-primary'
                      : 'bg-background border-outline text-on-surface hover:bg-hover-tint'
                  }`}
                >
                  {nama} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Tabel Daftar Penugasan */}
      <section
        aria-label="Tabel daftar seluruh penugasan"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Nomor Register
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Nama Penugasan &amp; Jenis
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  OPD / Auditi
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Irban
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Ketua Tim
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Periode
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                  >
                    Tidak ada data penugasan sesuai filter yang dipilih.
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const ketua =
                    row.team.find((m) => m.role.includes('Ketua'))?.name ||
                    row.team[0]?.name ||
                    '-';
                  const subMeta = row.nomorSp
                    ? `${row.jenisPenugasan} • SP: ${row.nomorSp}`
                    : row.status === 'Dikembalikan'
                    ? `${row.jenisPenugasan} • Perlu Revisi`
                    : row.status === 'Disetujui'
                    ? `${row.jenisPenugasan} • Siap Terbit SP`
                    : `${row.jenisPenugasan} • ${row.version}`;

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-hover-tint transition-colors duration-100"
                    >
                      <td className="px-4 py-3.5 font-mono text-mono-sm text-primary tabular-nums whitespace-nowrap">
                        {row.nomorRegister}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-body text-body-md text-on-surface">
                          {row.namaPenugasan}
                        </div>
                        <div className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          {subMeta}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant">
                        {row.opdTargets.map((o) => o.opdName).join(', ')}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface whitespace-nowrap">
                        {row.irban}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface whitespace-nowrap">
                        {ketua}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span>{formatPeriodId(row.tanggalMulai, row.tanggalSelesai)}</span>
                          {(() => {
                            const info = getSpDeadlineInfo(row);
                            return info ? <SpDeadlineBadge info={info} /> : null;
                          })()}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={row.status} compact />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspect(row)}
                            aria-label={`Lihat detail ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <Eye className="w-4 h-4" aria-hidden={true} />
                          </button>

                          {(row.status === 'Verifikasi' || row.status === 'Diajukan') && (
                            <button
                              type="button"
                              onClick={() => setActiveRoute('verifikasi')}
                              aria-label={`Verifikasi ${row.nomorRegister}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-accent-purple hover:bg-accent-purple-container"
                            >
                              <FileCheck2 className="w-4 h-4" aria-hidden={true} />
                            </button>
                          )}

                          {row.status === 'Diterbitkan' && (
                            <button
                              type="button"
                              onClick={() => openAssignmentInGenerator(row.id)}
                              aria-label={`Generate dokumen ${row.nomorRegister}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                            >
                              <FileText className="w-4 h-4" aria-hidden={true} />
                            </button>
                          )}

                          {(row.status === 'Draft' || row.status === 'Dikembalikan') && (
                            <button
                              type="button"
                              onClick={() => openAssignmentForEdit(row.id)}
                              aria-label={`Edit ${row.nomorRegister}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                            >
                              <Pencil className="w-4 h-4" aria-hidden={true} />
                            </button>
                          )}

                          {row.status === 'Draft' && (
                            <button
                              type="button"
                              onClick={() => deleteDraft(row.id)}
                              aria-label={`Hapus draft ${row.nomorRegister}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden={true} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Menampilkan {pageRows.length} dari {filtered.length} penugasan sesuai filter
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Sebelumnya
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                className={`px-3 py-1.5 rounded font-label text-label-sm tabular-nums ${
                  page === safePage
                    ? 'bg-primary text-on-primary'
                    : 'border border-outline bg-surface text-on-surface hover:bg-hover-tint'
                }`}
              >
                {page}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
