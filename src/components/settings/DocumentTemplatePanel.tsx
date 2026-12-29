import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileBadge,
  FileSignature,
  FileText,
  MapPin,
  Pencil,
  PlaneTakeoff,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { DocumentTemplateConfig } from '../../types';
import { generateAndDownloadDocx } from '../../utils/docxGenerator';

const MAX_REF_DOCX_BYTES = 1024 * 1024; // 1 MB untuk menjaga kapasitas penyimpanan lokal

export const DocumentTemplatePanel: React.FC = () => {
  const {
    docTemplates,
    updateDocTemplate,
    resetDocTemplates,
    activeUser,
    hasPermission,
    setActiveRoute,
    assignments,
    settings,
    showToast,
  } = useApipStore();

  const canManage = activeUser.role === 'Admin' || hasPermission('manage_settings');
  const [editingTpl, setEditingTpl] = useState<DocumentTemplateConfig | null>(null);
  const [formName, setFormName] = useState('');
  const [formShortName, setFormShortName] = useState('');
  const [formSubtitle, setFormSubtitle] = useState('');
  const [formVersion, setFormVersion] = useState('');
  const [formHeaderTitle, setFormHeaderTitle] = useState('');
  const [formOpeningText, setFormOpeningText] = useState('');
  const [formClosingNote, setFormClosingNote] = useState('');
  const [formEnabled, setFormEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyPreviewIdx, setBusyPreviewIdx] = useState<number | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetIdxRef = useRef<number | null>(null);

  const activeCount = useMemo(
    () => docTemplates.filter((t) => t.enabled).length,
    [docTemplates]
  );

  const getIcon = (idx: number) => {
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

  const openEdit = (tpl: DocumentTemplateConfig) => {
    setEditingTpl(tpl);
    setFormName(tpl.name);
    setFormShortName(tpl.shortName);
    setFormSubtitle(tpl.subtitle);
    setFormVersion(tpl.templateVersion);
    setFormHeaderTitle(tpl.headerTitle);
    setFormOpeningText(tpl.openingText);
    setFormClosingNote(tpl.closingNote);
    setFormEnabled(tpl.enabled);
    setFormError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl) return;
    if (!formName.trim() || !formHeaderTitle.trim()) {
      setFormError('Nama Dokumen dan Judul Header Dokumen wajib diisi.');
      return;
    }
    updateDocTemplate(editingTpl.index, {
      name: formName.trim(),
      shortName: formShortName.trim() || editingTpl.shortName,
      subtitle: formSubtitle.trim() || editingTpl.subtitle,
      templateVersion: formVersion.trim() || editingTpl.templateVersion,
      headerTitle: formHeaderTitle.trim(),
      openingText: formOpeningText.trim(),
      closingNote: formClosingNote.trim(),
      enabled: formEnabled,
    });
    setEditingTpl(null);
  };

  const handleToggleEnabled = (tpl: DocumentTemplateConfig) => {
    if (!canManage) return;
    updateDocTemplate(tpl.index, { enabled: !tpl.enabled });
  };

  const triggerUploadRef = (idx: number) => {
    uploadTargetIdxRef.current = idx;
    uploadInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetIdx = uploadTargetIdxRef.current;
    e.target.value = '';
    if (!file || targetIdx === null) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['docx', 'doc'].includes(ext)) {
      showToast('Format file acuan harus .docx atau .doc.', 'danger');
      return;
    }
    if (file.size > MAX_REF_DOCX_BYTES) {
      showToast('Ukuran file acuan maksimal 1 MB agar penyimpanan lokal tetap aman.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : undefined;
      if (!result) return;
      updateDocTemplate(targetIdx, {
        customFileName: file.name,
        customFileDataUrl: result,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadCustomFile = (tpl: DocumentTemplateConfig) => {
    if (!tpl.customFileDataUrl || !tpl.customFileName) return;
    const anchor = document.createElement('a');
    anchor.href = tpl.customFileDataUrl;
    anchor.download = tpl.customFileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleRemoveCustomFile = (tpl: DocumentTemplateConfig) => {
    updateDocTemplate(tpl.index, {
      customFileName: undefined,
      customFileDataUrl: undefined,
    });
  };

  const handleDownloadSample = async (tpl: DocumentTemplateConfig) => {
    const sampleAssignment = assignments[0];
    if (!sampleAssignment) {
      showToast('Belum ada data penugasan untuk membuat contoh dokumen.', 'info');
      return;
    }
    setBusyPreviewIdx(tpl.index);
    try {
      const safeSlug = tpl.shortName.replace(/\s+/g, '_');
      await generateAndDownloadDocx(
        sampleAssignment,
        tpl.name,
        `Contoh_Template_${safeSlug}_${tpl.templateVersion}.docx`,
        settings,
        tpl
      );
      showToast(`Contoh .docx untuk ${tpl.name} berhasil diunduh.`, 'success');
    } catch {
      showToast('Gagal membuat contoh dokumen .docx.', 'danger');
    } finally {
      setBusyPreviewIdx(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <input
        ref={uploadInputRef}
        type="file"
        accept=".docx,.doc"
        className="hidden"
        onChange={handleFileChange}
      />

      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" aria-hidden={true} />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                TEMPLATE DOKUMEN GENERATOR
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Kelola ke-8 format dokumen resmi yang terhubung langsung ke halaman Generator
                Dokumen (judul header, kalimat pembuka, catatan penutup, versi, dan file acuan).
                Seluruh perubahan dan file acuan ikut tersinkron otomatis lintas perangkat.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-background border border-outline font-label text-label-sm text-on-surface tabular-nums">
              <CheckCircle2 className="w-3.5 h-3.5 text-success" />
              {activeCount}/{docTemplates.length} Aktif
            </span>
            <button
              type="button"
              onClick={() => setActiveRoute('generator')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-primary text-primary bg-surface hover:bg-primary-container/30 font-label text-label-sm"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka Generator Dokumen</span>
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={resetDocTemplates}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>
          </div>
        </header>

        {!canManage && (
          <div className="rounded-md border border-warning bg-warning-container/60 text-on-warning-container px-4 py-2.5 font-body text-body-sm">
            Mode baca saja: hanya <strong>Admin</strong> atau role dengan izin{' '}
            <strong>Kelola Pengaturan &amp; Role</strong> yang dapat mengubah template dokumen.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
          {docTemplates.map((tpl) => {
            const Icon = getIcon(tpl.index);
            const iconBg =
              tpl.group === 'purple'
                ? 'bg-accent-purple-container text-on-accent-purple-container'
                : tpl.group === 'cyan'
                ? 'bg-accent-cyan-container text-on-accent-cyan-container'
                : 'bg-primary-container text-on-primary-container';

            return (
              <article
                key={tpl.index}
                className={`rounded-lg border p-4 flex flex-col gap-3 transition-colors ${
                  tpl.enabled
                    ? 'border-outline bg-background/50'
                    : 'border-dashed border-outline bg-background opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => handleToggleEnabled(tpl)}
                    title={tpl.enabled ? 'Nonaktifkan dari Generator' : 'Aktifkan di Generator'}
                    className={`px-2 py-0.5 rounded-full font-label text-[11px] transition-colors disabled:opacity-50 ${
                      tpl.enabled
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-draft-surface text-on-draft-surface'
                    }`}
                  >
                    {tpl.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div className="min-w-0">
                  <h3 className="font-title text-sm text-on-surface leading-snug">
                    {tpl.index}. {tpl.name}
                  </h3>
                  <p className="font-body text-[12px] text-on-surface-variant mt-0.5">
                    {tpl.subtitle}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-surface border border-outline font-mono text-[10px] text-primary">
                      {tpl.templateVersion}
                    </span>
                    {tpl.updatedAt && (
                      <span className="font-body text-[10px] text-on-surface-variant">
                        Diubah: {tpl.updatedAt}
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded border border-outline/70 bg-surface px-2.5 py-2 text-[11px] font-body text-on-surface-variant flex-1">
                  <div className="font-label text-[10px] uppercase tracking-wider text-on-surface-variant mb-0.5">
                    Judul Header DOCX
                  </div>
                  <div className="text-on-surface font-medium line-clamp-1">{tpl.headerTitle}</div>
                </div>

                {tpl.customFileName ? (
                  <div className="rounded border border-success/40 bg-success-container/30 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono text-on-surface" title={tpl.customFileName}>
                      {tpl.customFileName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadCustomFile(tpl)}
                        title="Unduh file acuan"
                        className="p-1 rounded hover:bg-surface text-primary"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomFile(tpl)}
                          title="Hapus file acuan"
                          className="p-1 rounded hover:bg-surface text-on-danger-container"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => triggerUploadRef(tpl.index)}
                    className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded border border-dashed border-outline bg-surface text-on-surface-variant hover:border-primary hover:text-primary font-label text-[11px] disabled:opacity-40"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Acuan .docx (opsional)</span>
                  </button>
                )}

                <div className="pt-2 border-t border-outline flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => openEdit(tpl)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded bg-primary text-on-primary hover:opacity-95 font-label text-[11px] disabled:opacity-40"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Template</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyPreviewIdx === tpl.index}
                    onClick={() => handleDownloadSample(tpl)}
                    title="Unduh contoh .docx dengan template ini"
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-[11px] disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{busyPreviewIdx === tpl.index ? '...' : 'Contoh'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Modal Edit Template Dokumen */}
      {editingTpl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sidebar/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingTpl(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface rounded-lg border border-outline shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Edit Template #{editingTpl.index}
                </h3>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Perubahan langsung diterapkan di Generator Dokumen dan hasil cetak .docx.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                aria-label="Tutup dialog"
                className="p-1 rounded hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-3.5">
              {formError && (
                <div className="rounded border border-danger bg-danger-container/60 text-on-danger-container px-3 py-2 text-xs">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Dokumen *
                  </span>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Singkat File
                  </span>
                  <input
                    type="text"
                    value={formShortName}
                    onChange={(e) => setFormShortName(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Versi Template
                  </span>
                  <input
                    type="text"
                    value={formVersion}
                    onChange={(e) => setFormVersion(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Keterangan Singkat
                  </span>
                  <input
                    type="text"
                    value={formSubtitle}
                    onChange={(e) => setFormSubtitle(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Judul Header pada File .docx *
                </span>
                <input
                  type="text"
                  value={formHeaderTitle}
                  onChange={(e) => setFormHeaderTitle(e.target.value)}
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Kalimat Pembuka / Redaksi Awal
                </span>
                <textarea
                  rows={3}
                  value={formOpeningText}
                  onChange={(e) => setFormOpeningText(e.target.value)}
                  className="px-3 py-2 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Catatan Kaki / Penutup Dokumen
                </span>
                <textarea
                  rows={3}
                  value={formClosingNote}
                  onChange={(e) => setFormClosingNote(e.target.value)}
                  className="px-3 py-2 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>

              <label className="inline-flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="w-4 h-4 accent-primary"
                />
                <span className="font-body text-body-sm text-on-surface">
                  Aktifkan dokumen ini di halaman Generator Dokumen
                </span>
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-outline bg-background flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="px-4 py-2 rounded border border-outline bg-surface font-label text-label-sm hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Template</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
