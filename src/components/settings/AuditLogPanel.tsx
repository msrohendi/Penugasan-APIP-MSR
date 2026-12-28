import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Search,
  ShieldAlert,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useApipStore } from '../../store/useApipStore';
import { IRBAN_OPTIONS, SystemAuditCategory } from '../../types';

const AUDIT_CATEGORIES: SystemAuditCategory[] = [
  'Usulan',
  'Verifikasi',
  'Persetujuan',
  'Nomor SP',
  'Monitoring',
  'Dokumen',
  'Master Data',
  'Pengaturan',
  'Role & Akses',
];

const CATEGORY_BADGE: Record<SystemAuditCategory, string> = {
  Usulan: 'bg-primary-container text-on-primary-container',
  Verifikasi: 'bg-accent-cyan-container text-on-accent-cyan-container',
  Persetujuan: 'bg-accent-purple-container text-on-accent-purple-container',
  'Nomor SP': 'bg-success-container text-on-success-container',
  Monitoring: 'bg-success-container text-on-success-container',
  Dokumen: 'bg-primary-container text-on-primary-container',
  'Master Data': 'bg-warning-container text-on-warning-container',
  Pengaturan: 'bg-background text-on-surface border border-outline',
  'Role & Akses': 'bg-danger-container text-on-danger-container',
};

const PAGE_SIZE = 15;

function formatLogTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AuditLogPanel: React.FC = () => {
  const { auditLogs, hasPermission, activeUser, showToast } = useApipStore();
  const canView = hasPermission('view_audit_log');

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [irbanFilter, setIrbanFilter] = useState<string>('ALL');
  const [actorFilter, setActorFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const actorOptions = useMemo(() => {
    const names = new Set<string>();
    auditLogs.forEach((l) => names.add(l.actorName));
    return Array.from(names).sort();
  }, [auditLogs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (categoryFilter !== 'ALL' && l.category !== categoryFilter) return false;
      if (irbanFilter !== 'ALL' && l.irban !== irbanFilter && l.actorIrban !== irbanFilter)
        return false;
      if (actorFilter !== 'ALL' && l.actorName !== actorFilter) return false;
      if (!q) return true;
      return `${l.action} ${l.detail} ${l.targetRef || ''} ${l.actorName} ${l.actorRole} ${l.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [actorFilter, auditLogs, categoryFilter, irbanFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const handleExportExcel = () => {
    const rows = filtered.map((l, idx) => ({
      No: idx + 1,
      Waktu: formatLogTime(l.timestamp),
      Pengguna: l.actorName,
      Role: l.actorRole,
      Irban: l.irban || l.actorIrban || '-',
      Kategori: l.category,
      Aksi: l.action,
      Referensi: l.targetRef || '-',
      Detail: l.detail,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Audit Log');
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Audit_Log_APIP_Sumedang_${stamp}.xlsx`);
    showToast(`Audit Log (${rows.length} baris) berhasil diekspor ke Excel.`, 'success');
  };

  if (!canView) {
    return (
      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col items-center justify-center gap-3 py-14 text-center">
        <div className="w-12 h-12 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="font-headline text-headline-md text-on-surface">
          Akses Audit Log Terbatas
        </h2>
        <p className="font-body text-body-sm text-on-surface-variant max-w-md">
          Role <strong>{activeUser.roleLabel}</strong> tidak memiliki izin untuk melihat Riwayat
          Aktivitas sistem. Hubungi Inspektur atau aktifkan izin di tab Role &amp; Hak Akses.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-accent-cyan-container text-on-accent-cyan-container flex items-center justify-center shrink-0">
            <History className="w-5 h-5" aria-hidden={true} />
          </div>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              RIWAYAT AKTIVITAS (AUDIT LOG) SISTEM
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {auditLogs.length} catatan aktivitas terekam otomatis (usulan, verifikasi, revisi,
              penerbitan SP, dan pengaturan)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportExcel}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint disabled:opacity-40"
        >
          <Download className="w-4 h-4 text-primary" />
          <span>Ekspor Excel ({filtered.length})</span>
        </button>
      </header>

      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Cari aksi, register, detail..."
            className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-background text-on-surface font-body text-body-sm focus:border-primary focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter kategori aktivitas"
          className="h-10 px-3 rounded border border-outline bg-background text-on-surface font-body text-body-sm"
        >
          <option value="ALL">Semua Kategori Aksi</option>
          {AUDIT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={irbanFilter}
          onChange={(e) => {
            setIrbanFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter Penanggung Jawab"
          className="h-10 px-3 rounded border border-outline bg-background text-on-surface font-body text-body-sm"
        >
          <option value="ALL">Semua Penanggung Jawab</option>
          {IRBAN_OPTIONS.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>
        <select
          value={actorFilter}
          onChange={(e) => {
            setActorFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter pengguna"
          className="h-10 px-3 rounded border border-outline bg-background text-on-surface font-body text-body-sm"
        >
          <option value="ALL">Semua Pengguna</option>
          {actorOptions.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>

      {/* Tabel Riwayat Aktivitas */}
      <div className="overflow-x-auto rounded-md border border-outline">
        <table className="w-full text-left border-collapse min-w-[860px]">
          <thead className="bg-navy-header text-on-navy-header">
            <tr>
              <th className="px-3.5 py-3 font-label text-label-sm uppercase whitespace-nowrap">
                Waktu
              </th>
              <th className="px-3.5 py-3 font-label text-label-sm uppercase">Pengguna &amp; Role</th>
              <th className="px-3.5 py-3 font-label text-label-sm uppercase">Kategori</th>
              <th className="px-3.5 py-3 font-label text-label-sm uppercase">Aksi &amp; Detail</th>
              <th className="px-3.5 py-3 font-label text-label-sm uppercase whitespace-nowrap">
                Referensi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline bg-surface">
            {paginated.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                >
                  Tidak ada catatan aktivitas yang sesuai dengan filter.
                </td>
              </tr>
            ) : (
              paginated.map((l) => (
                <tr key={l.id} className="hover:bg-hover-tint align-top">
                  <td className="px-3.5 py-2.5 font-body text-[12px] text-on-surface-variant whitespace-nowrap tabular-nums">
                    {formatLogTime(l.timestamp)}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="font-label text-label-sm text-on-surface whitespace-nowrap">
                      {l.actorName}
                    </div>
                    <div className="font-body text-[11px] text-on-surface-variant whitespace-nowrap">
                      {l.actorRole}
                      {l.irban || l.actorIrban ? ` • ${l.irban || l.actorIrban}` : ''}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded font-label text-[11px] ${
                        CATEGORY_BADGE[l.category]
                      }`}
                    >
                      {l.category}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 max-w-md">
                    <div className="font-label text-label-sm text-on-surface">{l.action}</div>
                    <div className="font-body text-[12px] text-on-surface-variant leading-relaxed">
                      {l.detail}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[12px] text-primary whitespace-nowrap tabular-nums">
                    {l.targetRef || '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <footer className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filtered.length)} dari {filtered.length} catatan
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline bg-surface hover:bg-hover-tint disabled:opacity-40"
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-label text-label-sm text-on-surface tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline bg-surface hover:bg-hover-tint disabled:opacity-40"
              aria-label="Halaman berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </footer>
      )}
    </section>
  );
};
