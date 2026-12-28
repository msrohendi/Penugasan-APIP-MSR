import React, { useMemo, useState } from 'react';
import {
  Eye,
  FileCheck2,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { AssignmentRecord, IRBAN_OPTIONS } from '../types';
import { formatPeriodId } from '../utils/dateUtils';
import { StatusBadge } from '../components/StatusBadge';

interface DaftarPenugasanPageProps {
  onInspect: (assignment: AssignmentRecord) => void;
}

const PAGE_SIZE = 6;

export const DaftarPenugasanPage: React.FC<DaftarPenugasanPageProps> = ({ onInspect }) => {
  const {
    assignments,
    masterJenisPengawasan,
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

  const summaryCounts = useMemo(() => {
    const verifikasi = assignments.filter(
      (a) => a.status === 'Verifikasi' || a.status === 'Diajukan'
    ).length;
    const persetujuan = assignments.filter(
      (a) => a.status === 'Menunggu Persetujuan' || a.status === 'Menunggu Persetujuan Irban'
    ).length;
    const dikembalikan = assignments.filter((a) => a.status === 'Dikembalikan').length;
    const selesai = assignments.filter((a) => a.status === 'Selesai').length;
    return { total: assignments.length, verifikasi, persetujuan, dikembalikan, selesai };
  }, [assignments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assignments.filter((a) => {
      const opdText = a.opdTargets.map((o) => o.opdName).join(' ');
      const ketua = a.team.find((m) => m.role.includes('Ketua'))?.name || '';
      const matchQ =
        !q ||
        `${a.nomorRegister} ${a.namaPenugasan} ${a.uraianPenugasan} ${opdText} ${ketua} ${
          a.nomorSp || ''
        }`
          .toLowerCase()
          .includes(q);
      const matchStatus =
        !statusFilter ||
        (statusFilter === '__PERSETUJUAN__'
          ? a.status === 'Menunggu Persetujuan' || a.status === 'Menunggu Persetujuan Irban'
          : statusFilter === '__VERIFIKASI__'
          ? a.status === 'Verifikasi' || a.status === 'Diajukan'
          : a.status === statusFilter);
      const matchIrban = !irbanFilter || a.irban === irbanFilter;
      const matchJenis = !jenisFilter || a.jenisPenugasan === jenisFilter;
      return matchQ && matchStatus && matchIrban && matchJenis;
    });
  }, [assignments, query, statusFilter, irbanFilter, jenisFilter]);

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
                placeholder="Cari nomor, OPD, uraian..."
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
              aria-label="Filter Penanggung Jawab"
              className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary"
            >
              <option value="">Semua Penanggung Jawab</option>
              {IRBAN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>

            <select
              value={jenisFilter}
              onChange={(e) => resetToPage1(setJenisFilter)(e.target.value)}
              aria-label="Filter jenis penugasan"
              className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary"
            >
              <option value="">Semua Jenis</option>
              {masterJenisPengawasan.map((j) => (
                <option key={j.id} value={j.nama}>
                  {j.nama}
                </option>
              ))}
            </select>
          </div>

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

        {/* Ringkasan Cepat Status (Interactive filter buttons) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline">
          <button
            type="button"
            onClick={() => resetToPage1(setStatusFilter)('')}
            className={`px-3 py-1 rounded-full font-label text-label-sm tabular-nums transition-all ${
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
            className={`px-3 py-1 rounded-full font-label text-label-sm tabular-nums transition-all ${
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
            className={`px-3 py-1 rounded-full font-label text-label-sm tabular-nums transition-all ${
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
            className={`px-3 py-1 rounded-full font-label text-label-sm tabular-nums transition-all ${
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
            className={`px-3 py-1 rounded-full font-label text-label-sm tabular-nums transition-all ${
              statusFilter === 'Selesai'
                ? 'bg-success text-on-success'
                : 'bg-success-container text-on-success-container hover:opacity-85'
            }`}
          >
            Selesai: {summaryCounts.selesai}
          </button>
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
                        {formatPeriodId(row.tanggalMulai, row.tanggalSelesai)}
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
