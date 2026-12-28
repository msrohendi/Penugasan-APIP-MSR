import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Download,
  FileBadge,
  Files,
  FileSignature,
  FileText,
  MapPin,
  PlaneTakeoff,
  X,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';

export const GeneratorDokumenPage: React.FC = () => {
  const {
    assignments,
    documents,
    docTemplates,
    selectedAssignmentId,
    setSelectedAssignmentId,
    setActiveRoute,
    settings,
    generateDocument,
    generateAllDocuments,
    downloadDocument,
    driveConnected,
    driveLoading,
    uploadGeneratedDocToDrive,
  } = useApipStore();

  const activeTemplates = useMemo(
    () => docTemplates.filter((t) => t.enabled),
    [docTemplates]
  );

  const eligibleAssignments = useMemo(
    () =>
      assignments.filter((a) =>
        ['Diterbitkan', 'Disetujui', 'Selesai', 'Menunggu Persetujuan'].includes(a.status)
      ),
    [assignments]
  );

  const activeAssignment = useMemo(() => {
    if (selectedAssignmentId) {
      const found = assignments.find((a) => a.id === selectedAssignmentId);
      if (found) return found;
    }
    return (
      eligibleAssignments.find((a) => a.nomorSp) ||
      eligibleAssignments[0] ||
      assignments[0] ||
      null
    );
  }, [assignments, eligibleAssignments, selectedAssignmentId]);

  const [reviewMode, setReviewMode] = useState<'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'>(
    activeAssignment?.modeReviewSheet || 'Satu Halaman per OPD'
  );
  const [busyIndex, setBusyIndex] = useState<number | 'all' | null>(null);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);

  const docsForActive = useMemo(() => {
    if (!activeAssignment) return [];
    return documents.filter((d) => d.assignmentId === activeAssignment.id);
  }, [documents, activeAssignment]);

  const getTemplateIcon = (idx: number) => {
    switch (idx) {
      case 1:
        return FileText;
      case 2:
        return FileSignature;
      case 3:
        return PlaneTakeoff;
      case 4:
        return MapPin;
      case 8:
        return FileBadge;
      default:
        return ClipboardCheck;
    }
  };

  const handleGenerateOne = async (idx: number, name: string) => {
    if (!activeAssignment) return;
    setBusyIndex(idx);
    await generateDocument(activeAssignment.id, idx, true);
    setBusyIndex(null);
    setAlertMsg(
      `${name} berhasil digenerate dalam format .docx untuk ${activeAssignment.nomorRegister} dan diunduh ke perangkat Anda.`
    );
  };

  const handleGenerateAll = async () => {
    if (!activeAssignment) return;
    setBusyIndex('all');
    const count = await generateAllDocuments(activeAssignment.id);
    setBusyIndex(null);
    setAlertMsg(
      `Seluruh ${count} Dokumen DOCX berhasil digenerate untuk ${activeAssignment.nomorRegister} dan tercatat pada arsip digital.`
    );
  };

  const folderDisplay = activeAssignment
    ? `${settings.autoArchiveDrivePath}/${activeAssignment.tahunAnggaran}/${activeAssignment.nomorRegister}/`
    : settings.autoArchiveDrivePath;

  return (
    <div className="flex flex-col gap-section">
      {/* Notifikasi Generator */}
      {alertMsg && (
        <div
          role="status"
          className="rounded-lg border border-success bg-success-container text-on-success-container px-gutter-md py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden={true} />
            <span className="font-body text-body-md">{alertMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setAlertMsg(null)}
            aria-label="Tutup notifikasi"
            className="p-1 rounded hover:bg-surface/50"
          >
            <X className="w-4 h-4" aria-hidden={true} />
          </button>
        </div>
      )}

      {/* Panel Pilihan Penugasan & Aksi Generate Massal */}
      <section
        aria-label="Pilih penugasan sumber data dokumen"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md flex-1">
          <label className="flex flex-col gap-1.5 md:col-span-2">
            <span className="font-label text-label-lg text-on-surface">
              Pilih Penugasan (Nomor SP Terbit / Siap Terbit)
            </span>
            <select
              value={activeAssignment?.id || ''}
              onChange={(e) => setSelectedAssignmentId(e.target.value)}
              className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
            >
              {eligibleAssignments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nomorRegister} — {a.namaPenugasan} ({a.nomorSp || a.status})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">Mode Review Sheet</span>
            <select
              value={reviewMode}
              onChange={(e) =>
                setReviewMode(e.target.value as 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD')
              }
              className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
            >
              <option value="Satu Halaman per OPD">Satu Halaman per OPD</option>
              <option value="Gabungan Seluruh OPD">Gabungan Seluruh OPD</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveRoute('pengaturan')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-11 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-primary" aria-hidden={true} />
            <span>Atur Template</span>
          </button>
          <button
            type="button"
            disabled={!activeAssignment || busyIndex === 'all' || activeTemplates.length === 0}
            onClick={handleGenerateAll}
            className="inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 h-11 rounded bg-primary text-on-primary hover:opacity-95 disabled:opacity-60 font-label text-label-lg shadow-sm whitespace-nowrap"
          >
            <Files className="w-4 h-4" aria-hidden={true} />
            <span>
              {busyIndex === 'all'
                ? 'Memproses...'
                : `Generate Semua (${activeTemplates.length} DOCX)`}
            </span>
          </button>
        </div>
      </section>

      {/* Grid Dokumen Resmi */}
      <section
        aria-label="Daftar dokumen keluaran resmi"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md"
      >
        {activeTemplates.map((tpl) => {
          const Icon = getTemplateIcon(tpl.index);
          const latestDoc = docsForActive.find((d) => d.docTypeIndex === tpl.index);
          const isBusy = busyIndex === tpl.index;

          const iconContainerClass =
            tpl.group === 'purple'
              ? 'bg-accent-purple-container text-on-accent-purple-container'
              : tpl.group === 'cyan'
              ? 'bg-accent-cyan-container text-on-accent-cyan-container'
              : 'bg-primary-container text-on-primary-container';

          const subtitleText =
            tpl.index === 2 && activeAssignment?.nomorSp
              ? `Format .docx • ${activeAssignment.nomorSp}`
              : tpl.subtitle;

          return (
            <article
              key={tpl.index}
              className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${iconContainerClass}`}
                >
                  <Icon className="w-5 h-5" aria-hidden={true} />
                </div>
                {latestDoc ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm whitespace-nowrap">
                    Tersedia {latestDoc.version}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-draft-surface text-on-draft-surface font-label text-label-sm whitespace-nowrap">
                    Belum Dibuat
                  </span>
                )}
              </div>

              <div>
                <h2 className="font-title text-title-md text-on-surface">
                  {tpl.index}. {tpl.name}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5 tabular-nums">
                  {subtitleText}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-outline">
                {latestDoc ? (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleGenerateOne(tpl.index, tpl.name)}
                      className="flex-1 py-2 px-3 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm disabled:opacity-60"
                    >
                      {isBusy ? 'Memproses...' : 'Generate Ulang'}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadDocument(latestDoc)}
                      aria-label={`Unduh DOCX ${tpl.name}`}
                      className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary hover:opacity-95 shrink-0"
                    >
                      <Download className="w-4 h-4" aria-hidden={true} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleGenerateOne(tpl.index, tpl.name)}
                    className="flex-1 py-2 px-3 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-sm disabled:opacity-60"
                  >
                    {isBusy ? 'Memproses...' : 'Generate DOCX'}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* Riwayat Arsip Dokumen */}
      <section
        aria-label="Riwayat dokumen tersimpan"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              ARSIP DOKUMEN TERBARU ({activeAssignment?.nomorRegister || 'SEMUA'})
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant break-all">
              Folder: {folderDisplay} • Akses Terbatas
            </p>
          </div>
          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
            {docsForActive.length} file tersimpan
          </span>
        </header>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Nama File
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Jenis Dokumen
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Template
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Waktu Generate
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {docsForActive.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center font-body text-body-sm text-on-surface-variant"
                  >
                    Belum ada dokumen yang digenerate untuk penugasan ini. Klik tombol &ldquo;Generate
                    DOCX&rdquo; di atas.
                  </td>
                </tr>
              ) : (
                docsForActive.map((doc) => (
                  <tr key={doc.id} className="hover:bg-hover-tint">
                    <td className="px-4 py-3 font-mono text-mono-sm text-primary">
                      {doc.fileName}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface">
                      {doc.docTypeName}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                      {doc.templateVersion}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant tabular-nums">
                      {doc.generatedAt}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {driveConnected && (
                          <button
                            type="button"
                            disabled={driveLoading}
                            onClick={() => uploadGeneratedDocToDrive(doc)}
                            title="Unggah ke Google Drive"
                            aria-label={`Unggah ${doc.fileName} ke Google Drive`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container disabled:opacity-50"
                          >
                            <Cloud className="w-4 h-4" aria-hidden={true} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadDocument(doc)}
                          aria-label={`Unduh ${doc.fileName}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                        >
                          <Download className="w-4 h-4" aria-hidden={true} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
