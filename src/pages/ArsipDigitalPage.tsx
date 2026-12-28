import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Filter, FolderArchive, Search } from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { IRBAN_OPTIONS, IrbanCode } from '../types';

const PAGE_SIZE = 15;

export const ArsipDigitalPage: React.FC = () => {
  const { assignments, documents, downloadDocument, setActiveRoute } = useApipStore();
  const [query, setQuery] = useState('');
  const [irbanFilter, setIrbanFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  // Peta assignmentId / nomorRegister -> Irban Penanggung Jawab
  const irbanLookup = useMemo(() => {
    const byId = new Map<string, IrbanCode>();
    const byReg = new Map<string, IrbanCode>();
    assignments.forEach((a) => {
      byId.set(a.id, a.irban);
      byReg.set(a.nomorRegister, a.irban);
    });
    return { byId, byReg };
  }, [assignments]);

  const enrichedDocs = useMemo(
    () =>
      documents.map((d) => ({
        ...d,
        irban: irbanLookup.byId.get(d.assignmentId) || irbanLookup.byReg.get(d.nomorRegister),
      })),
    [documents, irbanLookup]
  );

  const irbanCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: enrichedDocs.length };
    IRBAN_OPTIONS.forEach((irban) => {
      counts[irban] = enrichedDocs.filter((d) => d.irban === irban).length;
    });
    return counts;
  }, [enrichedDocs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedDocs.filter((d) => {
      if (irbanFilter !== 'ALL' && d.irban !== irbanFilter) return false;
      if (!q) return true;
      return `${d.fileName} ${d.docTypeName} ${d.nomorRegister} ${d.folderPath} ${d.irban || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [enrichedDocs, irbanFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  return (
    <div className="flex flex-col gap-section">
      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <FolderArchive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                REPOSITORI ARSIP DIGITAL
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {filtered.length} dari {documents.length} dokumen resmi tersimpan dengan versi
                otomatis
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama file atau register..."
                className="h-10 pl-9 pr-3.5 rounded border border-outline bg-background text-on-surface font-body text-body-sm focus:border-primary focus:outline-none w-56"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Filter className="w-4 h-4 text-on-surface-variant shrink-0" />
              <select
                value={irbanFilter}
                onChange={(e) => {
                  setIrbanFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter Penanggung Jawab (Irban)"
                className="h-10 px-3 rounded border border-outline bg-background text-on-surface font-label text-label-sm focus:border-primary focus:outline-none"
              >
                <option value="ALL">Semua Irban ({irbanCounts.ALL})</option>
                {IRBAN_OPTIONS.map((irban) => (
                  <option key={irban} value={irban}>
                    {irban} ({irbanCounts[irban] || 0})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setActiveRoute('generator')}
              className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-95 whitespace-nowrap"
            >
              Ke Generator Dokumen
            </button>
          </div>
        </div>

        {/* Tombol Cepat Penanggung Jawab (Irban) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setIrbanFilter('ALL');
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded font-label text-[12px] border transition-colors ${
              irbanFilter === 'ALL'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-background text-on-surface-variant border-outline hover:bg-hover-tint'
            }`}
          >
            Semua Irban ({irbanCounts.ALL})
          </button>
          {IRBAN_OPTIONS.map((irban) => (
            <button
              key={irban}
              type="button"
              onClick={() => {
                setIrbanFilter(irban);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded font-label text-[12px] border transition-colors ${
                irbanFilter === irban
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-background text-on-surface-variant border-outline hover:bg-hover-tint'
              }`}
            >
              {irban} ({irbanCounts[irban] || 0})
            </button>
          ))}
        </div>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Nama File</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Register</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Irban PJ</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Jenis Dokumen</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Lokasi Folder</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Waktu Simpan</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase text-right">Unduh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                  >
                    Tidak ada dokumen arsip yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                paginated.map((doc) => (
                  <tr key={doc.id} className="hover:bg-hover-tint">
                    <td className="px-4 py-3 font-mono text-mono-sm text-primary">
                      {doc.fileName}
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums whitespace-nowrap">
                      {doc.nomorRegister}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {doc.irban ? (
                        <span className="inline-flex px-2 py-0.5 rounded bg-accent-cyan-container text-on-accent-cyan-container font-label text-[11px]">
                          {doc.irban}
                        </span>
                      ) : (
                        <span className="font-body text-body-sm text-on-surface-variant">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface">
                      {doc.docTypeName}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant truncate max-w-xs">
                      {doc.folderPath}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                      {doc.generatedAt}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => downloadDocument(doc)}
                        aria-label={`Unduh ${doc.fileName}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <footer className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} dari {filtered.length} dokumen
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
    </div>
  );
};
