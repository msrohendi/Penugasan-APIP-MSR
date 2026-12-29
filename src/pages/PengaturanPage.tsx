import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  CheckCircle2,
  Cloud,
  CloudOff,
  DatabaseBackup,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  FolderSync,
  History,
  ImagePlus,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { INITIAL_SETTINGS } from '../data/seedData';
import { getTahunAnggaranOptions, useApipStore } from '../store/useApipStore';
import { DriveFileItem } from '../services/googleDrive';
import { BackupPayload } from '../types';
import { RoleAccessPanel } from '../components/settings/RoleAccessPanel';
import { AuditLogPanel } from '../components/settings/AuditLogPanel';
import { DocumentTemplatePanel } from '../components/settings/DocumentTemplatePanel';

type SettingsTab = 'lembaga' | 'instansi' | 'templates' | 'roles' | 'audit' | 'backup';

const MAX_KOP_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_LOGO_BYTES = 1.5 * 1024 * 1024; // 1.5 MB

interface PendingRestore {
  fileName: string;
  exportedAt?: string;
  version?: string;
  appName?: string;
  data: Partial<BackupPayload['data']>;
}

export const PengaturanPage: React.FC = () => {
  const {
    assignments,
    documents,
    masterOpd,
    masterPegawai,
    masterJenisPengawasan,
    masterPenanggungJawab,
    masterJabatan,
    masterPangkat,
    notifications,
    activeUser,
    userProfiles,
    auditLogs,
    docTemplates,
    settings,
    tahunAnggaran,
    setTahunAnggaran,
    updateSettings,
    resetAllData,
    clearNonMasterData,
    theme,
    setTheme,
    downloadFullBackup,
    backupAllDataToDrive,
    restoreFullBackup,
    showToast,
    driveUser,
    driveConnected,
    driveLoading,
    driveFiles,
    driveError,
    connectGoogleDrive,
    disconnectGoogleDrive,
    refreshDriveFiles,
    ensureDriveFolder,
    uploadImageSettingToDrive,
    removeDriveFile,
    cloudUser,
    cloudSyncing,
    cloudSynced,
    cloudLastSyncedAt,
    cloudError,
    connectCloudSync,
    disconnectCloudSync,
    syncNowToCloud,
  } = useApipStore();

  const [activeTab, setActiveTab] = useState<SettingsTab>('lembaga');
  const [form, setForm] = useState(settings);
  const [kopPreviewError, setKopPreviewError] = useState<string | null>(null);
  const [logoPreviewError, setLogoPreviewError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DriveFileItem | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [pendingClearNonMaster, setPendingClearNonMaster] = useState(false);
  const [yearError, setYearError] = useState<string | null>(null);

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      kopDinasDataUrl: settings.kopDinasDataUrl,
      kopDinasFileName: settings.kopDinasFileName,
      kopDinasUseInDocx: settings.kopDinasUseInDocx,
      logoAplikasiDataUrl: settings.logoAplikasiDataUrl,
      logoAplikasiFileName: settings.logoAplikasiFileName,
    }));
  }, [
    settings.kopDinasDataUrl,
    settings.kopDinasFileName,
    settings.kopDinasUseInDocx,
    settings.logoAplikasiDataUrl,
    settings.logoAplikasiFileName,
  ]);

  const kopInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const formYearOptions = getTahunAnggaranOptions({
    tahunAnggaranMulai: form.tahunAnggaranMulai,
    tahunAnggaranSelesai: form.tahunAnggaranSelesai,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setYearError(null);
    const start = Math.floor(Number(form.tahunAnggaranMulai));
    const end = Math.floor(Number(form.tahunAnggaranSelesai));
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 2000 || end > 2100) {
      setYearError('Rentang Tahun Anggaran harus berada antara 2000 sampai 2100.');
      return;
    }
    if (end < start) {
      setYearError('Tahun Anggaran Selesai tidak boleh lebih kecil dari Tahun Anggaran Mulai.');
      return;
    }
    const defaultYear =
      form.defaultTahunAnggaran >= start && form.defaultTahunAnggaran <= end
        ? Math.floor(form.defaultTahunAnggaran)
        : start;
    const nextForm = {
      ...form,
      tahunAnggaranMulai: start,
      tahunAnggaranSelesai: end,
      defaultTahunAnggaran: defaultYear,
    };
    setForm(nextForm);
    updateSettings(nextForm);
    setTahunAnggaran(defaultYear);
  };

  const handleRestoreFileSelect = (file: File | null) => {
    if (!file) return;
    setRestoreError(null);
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      setRestoreError('Format file backup harus berupa file JSON (.json).');
      if (restoreInputRef.current) restoreInputRef.current.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Struktur JSON tidak valid.');
        }

        const isWrapped = 'data' in parsed && parsed.data && typeof parsed.data === 'object';
        const dataObj = (isWrapped ? parsed.data : parsed) as Partial<BackupPayload['data']>;

        const hasRecognizedCollection =
          Array.isArray(dataObj.assignments) ||
          Array.isArray(dataObj.masterOpd) ||
          Array.isArray(dataObj.masterPegawai) ||
          Array.isArray(dataObj.masterJenisPengawasan) ||
          (dataObj.settings && typeof dataObj.settings === 'object');

        if (!hasRecognizedCollection) {
          throw new Error(
            'File JSON tidak berisi struktur data Penugasan APIP yang valid (penugasan, master data, atau pengaturan).'
          );
        }

        setPendingRestore({
          fileName: file.name,
          exportedAt:
            isWrapped && typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
          version: isWrapped && typeof parsed.version === 'string' ? parsed.version : undefined,
          appName: isWrapped && typeof parsed.appName === 'string' ? parsed.appName : undefined,
          data: dataObj,
        });
      } catch (err) {
        setRestoreError(
          err instanceof Error
            ? err.message
            : 'Gagal membaca file backup. Pastikan file JSON tidak rusak.'
        );
      } finally {
        if (restoreInputRef.current) restoreInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    restoreFullBackup(pendingRestore.data);
    if (pendingRestore.data.settings) {
      const nextSettings = { ...INITIAL_SETTINGS, ...pendingRestore.data.settings };
      const start = Number(nextSettings.tahunAnggaranMulai) || INITIAL_SETTINGS.tahunAnggaranMulai;
      const end = Math.max(
        start,
        Number(nextSettings.tahunAnggaranSelesai) || INITIAL_SETTINGS.tahunAnggaranSelesai
      );
      const def =
        nextSettings.defaultTahunAnggaran >= start && nextSettings.defaultTahunAnggaran <= end
          ? nextSettings.defaultTahunAnggaran
          : start;
      setForm({
        ...nextSettings,
        tahunAnggaranMulai: start,
        tahunAnggaranSelesai: end,
        defaultTahunAnggaran: def,
      });
    }
    setPendingRestore(null);
  };

  const formatBackupTimestamp = (iso?: string) => {
    if (!iso) return 'Tidak tercantum';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleUploadKop = (file: File | null) => {
    if (!file) return;
    setKopPreviewError(null);
    if (!['image/png', 'image/jpeg', 'image/jpg'].includes(file.type)) {
      setKopPreviewError('Format file harus PNG atau JPG agar dapat disematkan ke dokumen DOCX.');
      return;
    }
    if (file.size > MAX_KOP_BYTES) {
      setKopPreviewError('Ukuran file maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const updated = {
        ...form,
        kopDinasDataUrl: dataUrl,
        kopDinasFileName: file.name,
        kopDinasUseInDocx: true,
      };
      setForm(updated);
      updateSettings({
        kopDinasDataUrl: dataUrl,
        kopDinasFileName: file.name,
        kopDinasUseInDocx: true,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveKop = () => {
    setForm((prev) => ({
      ...prev,
      kopDinasDataUrl: undefined,
      kopDinasFileName: undefined,
    }));
    updateSettings({
      kopDinasDataUrl: undefined,
      kopDinasFileName: undefined,
    });
    if (kopInputRef.current) kopInputRef.current.value = '';
  };

  const handleUploadLogo = (file: File | null) => {
    if (!file) return;
    setLogoPreviewError(null);
    if (
      !['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'].includes(file.type)
    ) {
      setLogoPreviewError('Format file logo harus PNG, JPG, WEBP, atau SVG.');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoPreviewError('Ukuran file logo maksimal 1,5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const updated = {
        ...form,
        logoAplikasiDataUrl: dataUrl,
        logoAplikasiFileName: file.name,
      };
      setForm(updated);
      updateSettings({
        logoAplikasiDataUrl: dataUrl,
        logoAplikasiFileName: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setForm((prev) => ({
      ...prev,
      logoAplikasiDataUrl: undefined,
      logoAplikasiFileName: undefined,
    }));
    updateSettings({
      logoAplikasiDataUrl: undefined,
      logoAplikasiFileName: undefined,
    });
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleConfirmDeleteDriveFile = async () => {
    if (!pendingDelete) return;
    await removeDriveFile(pendingDelete.id, pendingDelete.name);
    setPendingDelete(null);
  };

  const handleSyncFolder = async () => {
    const cleanName = form.gdriveFolderName.trim() || 'PENUGASAN_APIP_SUMEDANG';
    updateSettings({ gdriveFolderName: cleanName });
    const folder = await ensureDriveFolder(cleanName);
    if (folder) {
      setForm((prev) => ({ ...prev, gdriveFolderName: folder.name, gdriveFolderId: folder.id }));
      showToast(`Folder Google Drive "${folder.name}" siap digunakan.`, 'success');
    }
  };

  const handleResetDemo = () => {
    resetAllData();
    setForm({ ...INITIAL_SETTINGS });
    setYearError(null);
  };

  const formatFileSize = (size?: string) => {
    if (!size) return '-';
    const bytes = parseInt(size, 10);
    if (Number.isNaN(bytes)) return '-';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const tabs: {
    id: SettingsTab;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
  }[] = [
    { id: 'lembaga', label: 'Informasi Lembaga', icon: <Building2 className="w-4 h-4" /> },
    { id: 'instansi', label: 'Identitas & Tahun Anggaran', icon: <CalendarRange className="w-4 h-4" /> },
    {
      id: 'templates',
      label: 'Template Dokumen',
      icon: <FileText className="w-4 h-4" />,
      badge: docTemplates.filter((t) => t.enabled).length,
    },
    {
      id: 'roles',
      label: 'Role & Hak Akses',
      icon: <ShieldCheck className="w-4 h-4" />,
      badge: userProfiles.length,
    },
    {
      id: 'audit',
      label: 'Riwayat Aktivitas',
      icon: <History className="w-4 h-4" />,
      badge: auditLogs.length,
    },
    { id: 'backup', label: 'Backup & Restore', icon: <DatabaseBackup className="w-4 h-4" /> },
  ];

  return (
    <div className="w-full flex flex-col gap-5">
      {/* Header Pengaturan + Navigasi Tab */}
      <div className="bg-surface rounded-lg border border-outline shadow-sm overflow-hidden">
        <div className="px-gutter-lg py-4 border-b border-outline flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">
              PUSAT PENGATURAN &amp; TATA KELOLA SISTEM
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              Kelola informasi lembaga, tahun anggaran, hak akses pengguna, audit log, dan cadangan
              data secara terstruktur.
            </p>
          </div>
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-md border border-outline bg-background">
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center font-label text-[11px] shrink-0 ${activeUser.avatarColor}`}
            >
              {activeUser.initials}
            </div>
            <div className="leading-tight">
              <div className="font-label text-label-sm text-on-surface">{activeUser.name}</div>
              <div className="font-body text-[11px] text-on-surface-variant">
                {activeUser.roleLabel}
              </div>
            </div>
          </div>
        </div>

        <nav
          aria-label="Navigasi tab pengaturan"
          className="px-gutter-md flex items-center gap-1 overflow-x-auto bg-background/60"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-3 border-b-2 font-label text-label-sm whitespace-nowrap transition-colors ${
                  active
                    ? 'border-primary text-primary bg-surface'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface hover:bg-hover-tint'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                      active
                        ? 'bg-primary-container text-on-primary-container'
                        : 'bg-outline/30 text-on-surface-variant'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB: TEMPLATE DOKUMEN */}
      {activeTab === 'templates' && <DocumentTemplatePanel />}

      {/* TAB: ROLE & HAK AKSES */}
      {activeTab === 'roles' && <RoleAccessPanel />}

      {/* TAB: RIWAYAT AKTIVITAS (AUDIT LOG) */}
      {activeTab === 'audit' && <AuditLogPanel />}

      {/* BAGIAN 1: INFORMASI LEMBAGA (Koneksi GDrive, Upload KOP Dinas, Upload Logo Aplikasi) */}
      {activeTab === 'lembaga' && (
      <section
        aria-label="Informasi Lembaga"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-lg"
      >
        <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" aria-hidden={true} />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                INFORMASI LEMBAGA
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Aktifkan sinkronisasi otomatis lintas perangkat dengan akun Google, serta kelola
                arsip opsional Google Drive, KOP Dinas, dan Logo Aplikasi.
              </p>
            </div>
          </div>
          <span className="font-label text-label-sm text-on-surface-variant">
            {form.instansi}
          </span>
        </header>

        {/* 0. Mode Tampilan (Siang / Malam) */}
        <div className="rounded-lg border border-outline bg-background p-gutter-md flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              {theme === 'dark' ? (
                <Moon className="w-5 h-5" aria-hidden={true} />
              ) : (
                <Sun className="w-5 h-5" aria-hidden={true} />
              )}
            </div>
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                Mode Tampilan (Siang / Malam)
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                Pilih tampilan terang untuk ruang kerja siang hari atau tampilan gelap untuk
                kenyamanan mata di malam hari. Pilihan otomatis tersimpan di perangkat ini.
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Pilih mode tampilan"
            className="inline-flex items-center rounded-md border border-outline bg-surface p-1 gap-1 shrink-0"
          >
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-pressed={theme === 'light'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded font-label text-label-sm transition-colors ${
                theme === 'light'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-hover-tint'
              }`}
            >
              <Sun className="w-4 h-4" aria-hidden={true} />
              <span>Siang</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-pressed={theme === 'dark'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded font-label text-label-sm transition-colors ${
                theme === 'dark'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-hover-tint'
              }`}
            >
              <Moon className="w-4 h-4" aria-hidden={true} />
              <span>Malam</span>
            </button>
          </div>
        </div>

        {/* 1. Sinkronisasi Cloud Lintas Perangkat */}
        <div className="rounded-lg border border-outline bg-background p-gutter-md flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                  cloudUser
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-primary-container text-on-primary-container'
                }`}
              >
                {cloudUser ? (
                  <Cloud className="w-5 h-5" aria-hidden={true} />
                ) : (
                  <CloudOff className="w-5 h-5" aria-hidden={true} />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-title text-title-md text-on-surface">
                    Sinkronisasi Data Lintas Perangkat
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded font-label text-label-sm ${
                      cloudUser
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-draft-surface text-on-draft-surface'
                    }`}
                  >
                    {cloudSyncing
                      ? 'Menyinkronkan...'
                      : cloudUser && cloudSynced
                      ? 'Tersinkron'
                      : cloudUser
                      ? 'Aktif'
                      : 'Belum Masuk'}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {cloudUser
                    ? `Masuk sebagai ${cloudUser.displayName || 'Pengguna Google'} (${
                        cloudUser.email || '-'
                      }). Seluruh data Penugasan, Master Data, KOP Dinas, Logo Aplikasi, Dokumen Template, dan Pengaturan otomatis tersinkron lintas perangkat.`
                    : 'Masuk dengan akun Google agar data Penugasan, Master Data, Pegawai, KOP Dinas, Logo Aplikasi, Dokumen Template, dan Pengaturan tersimpan otomatis serta langsung tersedia di perangkat lain.'}
                </p>
                {cloudUser && cloudLastSyncedAt && (
                  <p className="font-body text-body-sm text-on-surface-variant mt-1">
                    Sinkronisasi terakhir:{' '}
                    <span className="font-mono text-mono-sm text-on-surface">
                      {new Date(cloudLastSyncedAt).toLocaleString('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {!cloudUser ? (
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={connectCloudSync}
                className="gsi-material-button shrink-0"
              >
                <span className="gsi-material-button-icon" aria-hidden="true">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </span>
                <span>{cloudSyncing ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={syncNowToCloud}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${cloudSyncing ? 'animate-spin' : ''}`} />
                  <span>Sinkron Sekarang</span>
                </button>
                <button
                  type="button"
                  onClick={disconnectCloudSync}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-danger bg-surface text-on-danger-container hover:bg-danger-container font-label text-label-sm"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Keluar</span>
                </button>
              </div>
            )}
          </div>

          {cloudError && (
            <div className="rounded-md border border-danger bg-danger-container text-on-danger-container px-3.5 py-2.5 font-body text-body-sm">
              {cloudError}
            </div>
          )}
        </div>

        {/* 1A. Koneksi Google Drive (Opsional untuk Arsip File) */}
        <div className="rounded-lg border border-outline bg-background p-gutter-md flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                  driveConnected
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-draft-surface text-on-draft-surface'
                }`}
              >
                {driveConnected ? (
                  <Cloud className="w-5 h-5" aria-hidden={true} />
                ) : (
                  <CloudOff className="w-5 h-5" aria-hidden={true} />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-title text-title-md text-on-surface">
                    Arsip File Google Drive (Opsional)
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded font-label text-label-sm ${
                      driveConnected
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-draft-surface text-on-draft-surface'
                    }`}
                  >
                    {driveConnected ? 'Sesi Aktif' : 'Belum Terhubung'}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {driveConnected
                    ? `Terhubung sebagai ${driveUser?.displayName || 'Pengguna Google'} (${
                        driveUser?.email || '-'
                      }) untuk unggah file DOCX dan cadangan eksternal.`
                    : 'Gunakan hanya bila ingin mengunggah file DOCX, KOP Dinas, Logo, atau cadangan JSON langsung ke Google Drive. Untuk sinkronisasi data antar perangkat, cukup gunakan Sinkronisasi Data Lintas Perangkat di atas.'}
                </p>
              </div>
            </div>

            {!driveConnected ? (
              <button
                type="button"
                disabled={driveLoading}
                onClick={connectGoogleDrive}
                className="gsi-material-button shrink-0"
              >
                <span className="gsi-material-button-icon" aria-hidden="true">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </span>
                <span>{driveLoading ? 'Menghubungkan...' : 'Sign in with Google'}</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={driveLoading}
                  onClick={() => refreshDriveFiles()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${driveLoading ? 'animate-spin' : ''}`} />
                  <span>Muat Ulang</span>
                </button>
                <button
                  type="button"
                  onClick={disconnectGoogleDrive}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-danger bg-surface text-on-danger-container hover:bg-danger-container font-label text-label-sm"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Putuskan</span>
                </button>
              </div>
            )}
          </div>

          {driveError && (
            <div className="rounded-md border border-danger bg-danger-container text-on-danger-container px-3.5 py-2.5 font-body text-body-sm">
              {driveError}
            </div>
          )}

          {/* Konfigurasi Folder & Upload Otomatis */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-3 border-t border-outline">
            <label className="md:col-span-6 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">
                Nama Folder Utama Google Drive
              </span>
              <input
                type="text"
                value={form.gdriveFolderName}
                onChange={(e) => setForm({ ...form, gdriveFolderName: e.target.value })}
                placeholder="PENUGASAN_APIP_SUMEDANG"
                className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm focus:border-primary focus:outline-none"
              />
            </label>
            <div className="md:col-span-3">
              <button
                type="button"
                disabled={!driveConnected || driveLoading}
                onClick={handleSyncFolder}
                className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded bg-primary-container text-on-primary-container font-label text-label-sm hover:opacity-90 disabled:opacity-50"
              >
                <FolderSync className="w-4 h-4" />
                <span>Sinkron Folder</span>
              </button>
            </div>
            <label className="md:col-span-3 flex items-center gap-2 h-10 px-3 rounded border border-outline bg-surface cursor-pointer">
              <input
                type="checkbox"
                checked={form.gdriveAutoUpload}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm({ ...form, gdriveAutoUpload: checked });
                  updateSettings({ gdriveAutoUpload: checked });
                }}
                className="w-4 h-4 rounded accent-primary"
              />
              <span className="font-label text-label-sm text-on-surface whitespace-nowrap">
                Auto-upload DOCX
              </span>
            </label>
          </div>

          {/* Daftar File Real dari Google Drive */}
          {driveConnected && (
            <div className="pt-3 border-t border-outline flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Isi Folder &ldquo;{settings.gdriveFolderName}&rdquo; ({driveFiles.length} file)
                </span>
                {settings.gdriveFolderId && (
                  <span className="font-mono text-[11px] text-on-surface-variant truncate max-w-[220px]">
                    ID: {settings.gdriveFolderId}
                  </span>
                )}
              </div>

              {driveLoading && driveFiles.length === 0 ? (
                <div className="py-4 text-center font-body text-body-sm text-on-surface-variant">
                  Memuat daftar file dari Google Drive...
                </div>
              ) : driveFiles.length === 0 ? (
                <div className="py-4 text-center font-body text-body-sm text-on-surface-variant rounded border border-dashed border-outline bg-surface">
                  Folder ini belum berisi file dari aplikasi. Unggah KOP Dinas, Logo Aplikasi, atau
                  dokumen DOCX untuk mulai mencadangkan.
                </div>
              ) : (
                <ul className="divide-y divide-outline border border-outline rounded-md bg-surface overflow-hidden max-h-56 overflow-y-auto">
                  {driveFiles.map((file) => (
                    <li
                      key={file.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-hover-tint"
                    >
                      <div className="min-w-0">
                        <div className="font-body text-body-sm text-on-surface truncate">
                          {file.name}
                        </div>
                        <div className="font-label text-[11px] text-on-surface-variant tabular-nums">
                          {formatFileSize(file.size)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {file.webViewLink && (
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Buka ${file.name} di Google Drive`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setPendingDelete(file)}
                          aria-label={`Hapus ${file.name} dari Google Drive`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* 1B & 1C: Upload KOP Dinas & Upload Logo Aplikasi */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
          {/* Upload KOP Dinas */}
          <div className="lg:col-span-7 rounded-lg border border-outline bg-background p-gutter-md flex flex-col justify-between gap-4">
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-title text-title-md text-on-surface">
                    Upload KOP Dinas (Acuan Dokumen)
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Format PNG/JPG, maks. 2 MB. Rasio lebar disarankan (mis. 1200 × 220 px).
                  </p>
                </div>
                {form.kopDinasDataUrl && (
                  <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-success-container bg-success-container px-2.5 py-0.5 rounded-full whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Terpasang
                  </span>
                )}
              </div>

              <input
                ref={kopInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                onChange={(e) => handleUploadKop(e.target.files?.[0] || null)}
                className="sr-only"
                id="upload-kop-input"
              />

              {form.kopDinasDataUrl ? (
                <div className="rounded-md border border-outline bg-surface p-3 flex flex-col gap-2">
                  <img
                    src={form.kopDinasDataUrl}
                    alt="Pratinjau KOP Dinas"
                    className="w-full max-h-32 object-contain bg-surface rounded"
                  />
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline">
                    <span className="font-mono text-mono-sm text-on-surface-variant truncate">
                      {form.kopDinasFileName || 'kop-dinas.png'}
                    </span>
                    <button
                      type="button"
                      onClick={handleRemoveKop}
                      className="inline-flex items-center gap-1 font-label text-label-sm text-on-danger-container hover:underline shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="upload-kop-input"
                  className="rounded-md border border-dashed border-primary/50 bg-surface hover:bg-hover-tint transition-colors p-6 flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
                >
                  <FileImage className="w-7 h-7 text-primary" aria-hidden={true} />
                  <span className="font-label text-label-lg text-primary">
                    Pilih File Gambar KOP Dinas
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Digunakan sebagai acuan &amp; kop surat resmi pada hasil generator DOCX
                  </span>
                </label>
              )}

              {kopPreviewError && (
                <p className="font-label text-label-sm text-on-danger-container">
                  {kopPreviewError}
                </p>
              )}

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.kopDinasUseInDocx}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm({ ...form, kopDinasUseInDocx: checked });
                    updateSettings({ kopDinasUseInDocx: checked });
                  }}
                  className="w-4 h-4 rounded accent-primary"
                />
                <span className="font-body text-body-sm text-on-surface">
                  Gunakan gambar KOP Dinas ini secara otomatis saat mencetak file DOCX
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-outline">
              <label
                htmlFor="upload-kop-input"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{form.kopDinasDataUrl ? 'Ganti KOP Dinas' : 'Upload KOP Dinas'}</span>
              </label>
              {driveConnected && form.kopDinasDataUrl && (
                <button
                  type="button"
                  disabled={driveLoading}
                  onClick={() => uploadImageSettingToDrive('kop')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-sm disabled:opacity-60"
                >
                  <Cloud className="w-4 h-4" />
                  <span>Backup ke Drive</span>
                </button>
              )}
            </div>
          </div>

          {/* Upload Logo Aplikasi */}
          <div className="lg:col-span-5 rounded-lg border border-outline bg-background p-gutter-md flex flex-col justify-between gap-4">
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-title text-title-md text-on-surface">Upload Logo Aplikasi</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Format PNG/JPG/WEBP/SVG, maks. 1,5 MB. Rasio 1:1 disarankan.
                  </p>
                </div>
                {form.logoAplikasiDataUrl && (
                  <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-success-container bg-success-container px-2.5 py-0.5 rounded-full whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Aktif
                  </span>
                )}
              </div>

              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                onChange={(e) => handleUploadLogo(e.target.files?.[0] || null)}
                className="sr-only"
                id="upload-logo-input"
              />

              {/* Live Dual Preview (Dark Sidebar + Light Card) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-md bg-sidebar p-4 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="w-12 h-12 rounded-lg bg-surface p-1 flex items-center justify-center overflow-hidden">
                    {form.logoAplikasiDataUrl ? (
                      <img
                        src={form.logoAplikasiDataUrl}
                        alt="Pratinjau logo pada sidebar"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="w-full h-full rounded bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                        <ShieldCheck className="w-6 h-6 text-on-primary" />
                      </div>
                    )}
                  </div>
                  <span className="font-label text-[11px] text-on-sidebar/80">Tampilan Sidebar</span>
                </div>

                <div className="rounded-md border border-outline bg-surface p-4 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="w-12 h-12 rounded-lg bg-background p-1 flex items-center justify-center overflow-hidden border border-outline">
                    {form.logoAplikasiDataUrl ? (
                      <img
                        src={form.logoAplikasiDataUrl}
                        alt="Pratinjau logo pada dokumen"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <ImagePlus className="w-5 h-5 text-on-surface-variant" />
                    )}
                  </div>
                  <span className="font-label text-[11px] text-on-surface-variant">
                    Latar Terang
                  </span>
                </div>
              </div>

              {form.logoAplikasiFileName && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-mono-sm text-on-surface-variant truncate">
                    {form.logoAplikasiFileName}
                  </span>
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="inline-flex items-center gap-1 font-label text-label-sm text-on-danger-container hover:underline shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                </div>
              )}

              {logoPreviewError && (
                <p className="font-label text-label-sm text-on-danger-container">
                  {logoPreviewError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-outline">
              <label
                htmlFor="upload-logo-input"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{form.logoAplikasiDataUrl ? 'Ganti Logo' : 'Upload Logo'}</span>
              </label>
              {driveConnected && form.logoAplikasiDataUrl && (
                <button
                  type="button"
                  disabled={driveLoading}
                  onClick={() => uploadImageSettingToDrive('logo')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-sm disabled:opacity-60"
                >
                  <Cloud className="w-4 h-4" />
                  <span>Backup ke Drive</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
      )}

      {/* BAGIAN 2: BACKUP & RESTORE DATA KESELURUHAN */}
      {activeTab === 'backup' && (
      <section
        aria-label="Backup dan Restore Data Keseluruhan"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-lg"
      >
        <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-accent-purple-container text-on-accent-purple-container flex items-center justify-center shrink-0">
              <DatabaseBackup className="w-5 h-5" aria-hidden={true} />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                BACKUP &amp; RESTORE DATA KESELURUHAN
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Cadangkan seluruh data penugasan, dokumen, master data, pengaturan Tahun Anggaran,
                KOP Dinas, dan Logo Aplikasi ke file JSON atau Google Drive.
              </p>
            </div>
          </div>
          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
            TA Aktif: {tahunAnggaran}
          </span>
        </header>

        {/* Ringkasan Isi Backup */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Penugasan', value: assignments.length },
            { label: 'Dokumen', value: documents.length },
            { label: 'Entitas Auditi', value: masterOpd.length },
            { label: 'Pegawai APIP', value: masterPegawai.length },
            { label: 'Jenis Pengawasan', value: masterJenisPengawasan.length },
            { label: 'Notifikasi', value: notifications.length },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-md border border-outline bg-background px-3.5 py-3 flex flex-col gap-0.5"
            >
              <span className="font-label text-[11px] uppercase text-on-surface-variant">
                {stat.label}
              </span>
              <span className="font-headline text-headline-md text-on-surface tabular-nums">
                {stat.value}
              </span>
            </div>
          ))}
        </div>

        <div className="rounded-md border border-outline bg-background px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-body text-body-sm text-on-surface-variant">
            Aset &amp; Pengaturan ikut dicadangkan:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full font-label text-[11px] ${
                settings.kopDinasDataUrl
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-draft-surface text-on-draft-surface'
              }`}
            >
              KOP Dinas: {settings.kopDinasDataUrl ? 'Terpasang' : 'Kosong'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-label text-[11px] ${
                settings.logoAplikasiDataUrl
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-draft-surface text-on-draft-surface'
              }`}
            >
              Logo Aplikasi: {settings.logoAplikasiDataUrl ? 'Terpasang' : 'Default'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full font-label text-[11px] bg-primary-container text-on-primary-container tabular-nums">
              TA {settings.tahunAnggaranMulai}–{settings.tahunAnggaranSelesai}
            </span>
          </div>
        </div>

        {restoreError && (
          <div className="rounded-md border border-danger bg-danger-container text-on-danger-container px-4 py-3 font-body text-body-sm flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden={true} />
            <span>{restoreError}</span>
          </div>
        )}

        <input
          ref={restoreInputRef}
          id="restore-backup-input"
          type="file"
          accept=".json,application/json"
          onChange={(e) => handleRestoreFileSelect(e.target.files?.[0] || null)}
          className="sr-only"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={downloadFullBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-lg shadow-sm"
          >
            <Download className="w-4 h-4" aria-hidden={true} />
            <span>Download Backup (.JSON)</span>
          </button>

          <button
            type="button"
            disabled={!driveConnected || driveLoading}
            onClick={backupAllDataToDrive}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-primary-container text-on-primary-container hover:opacity-90 font-label text-label-lg disabled:opacity-50"
          >
            <Cloud className="w-4 h-4" aria-hidden={true} />
            <span>{driveLoading ? 'Mengunggah...' : 'Backup ke Google Drive'}</span>
          </button>

          <label
            htmlFor="restore-backup-input"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-lg cursor-pointer"
          >
            <Upload className="w-4 h-4" aria-hidden={true} />
            <span>Restore Data (.JSON)</span>
          </label>
        </div>

        {!driveConnected && (
          <p className="font-body text-body-sm text-on-surface-variant -mt-2">
            Tip: Hubungkan Google Drive pada bagian <strong>Informasi Lembaga</strong> di atas untuk
            mengaktifkan cadangan langsung ke cloud.
          </p>
        )}

        {/* Penghapusan Data Operasional (Selain Data Master) */}
        <div className="pt-gutter-lg border-t border-outline flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" aria-hidden={true} />
              </div>
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  HAPUS DATA SELAIN DATA MASTER
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  Bersihkan seluruh data transaksi operasional (penugasan, dokumen hasil, notifikasi,
                  dan log aktivitas lama) tanpa menyentuh seluruh Data Master, Pengaturan, dan Hak
                  Akses.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingClearNonMaster(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded border border-danger bg-surface text-on-danger-container hover:bg-danger-container font-label text-label-sm shrink-0 transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden={true} />
              <span>Hapus Data Selain Master</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-lg border border-danger/40 bg-danger-container/25 p-gutter-md flex flex-col gap-3">
              <div className="flex items-center gap-2 text-on-danger-container">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span className="font-label text-label-sm uppercase">
                  Akan Dihapus Permanen
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'Penugasan', value: assignments.length },
                  { label: 'Dokumen Hasil', value: documents.length },
                  { label: 'Notifikasi', value: notifications.length },
                  { label: 'Log Aktivitas Lama', value: auditLogs.length },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded border border-danger/30 bg-surface px-3 py-2 flex flex-col"
                  >
                    <span className="font-label text-[11px] text-on-surface-variant">
                      {item.label}
                    </span>
                    <span className="font-headline text-headline-sm text-on-danger-container tabular-nums">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-success/40 bg-success-container/25 p-gutter-md flex flex-col gap-3">
              <div className="flex items-center gap-2 text-on-success-container">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span className="font-label text-label-sm uppercase">
                  Tetap Aman (Tidak Dihapus)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { label: 'Entitas Auditi', value: masterOpd.length },
                  { label: 'Pegawai APIP', value: masterPegawai.length },
                  { label: 'Jenis Pengawasan', value: masterJenisPengawasan.length },
                  { label: 'Penanggung Jawab', value: masterPenanggungJawab.length },
                  { label: 'Jabatan', value: masterJabatan.length },
                  { label: 'Pangkat', value: masterPangkat.length },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded border border-success/30 bg-surface px-3 py-2 flex flex-col"
                  >
                    <span className="font-label text-[11px] text-on-surface-variant">
                      {item.label}
                    </span>
                    <span className="font-headline text-headline-sm text-on-success-container tabular-nums">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
              <p className="font-body text-[12px] text-on-surface-variant">
                Pengaturan Lembaga, Template Dokumen, serta Role &amp; Hak Akses juga tetap aman.
              </p>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* BAGIAN 3: IDENTITAS INSTANSI, TAHUN ANGGARAN & PENOMORAN DOKUMEN */}
      {activeTab === 'instansi' && (
      <form
        onSubmit={handleSubmit}
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-lg"
      >
        <header className="pb-gutter-md border-b border-outline">
          <h2 className="font-headline text-headline-md text-on-surface">
            IDENTITAS INSTANSI &amp; PENOMORAN DOKUMEN
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Digunakan otomatis pada kop surat teks (jika gambar KOP tidak diaktifkan) dan blok
            tanda tangan seluruh dokumen DOCX.
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-1.5 md:col-span-2">
            <span className="font-label text-label-lg text-on-surface">Nama Instansi</span>
            <input
              type="text"
              value={form.instansi}
              onChange={(e) => setForm({ ...form, instansi: e.target.value })}
              className="h-11 px-3.5 rounded border border-outline bg-surface font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1.5 md:col-span-2">
            <span className="font-label text-label-lg text-on-surface">Alamat Instansi</span>
            <input
              type="text"
              value={form.alamatInstansi}
              onChange={(e) => setForm({ ...form, alamatInstansi: e.target.value })}
              className="h-11 px-3.5 rounded border border-outline bg-surface font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">Telepon</span>
            <input
              type="text"
              value={form.telepon}
              onChange={(e) => setForm({ ...form, telepon: e.target.value })}
              className="h-11 px-3.5 rounded border border-outline bg-surface font-body text-body-md tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">Email Resmi</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="h-11 px-3.5 rounded border border-outline bg-surface font-body text-body-md"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">Kode Klasifikasi SP</span>
            <input
              type="text"
              value={form.kodeKlasifikasiSp}
              onChange={(e) => setForm({ ...form, kodeKlasifikasiSp: e.target.value })}
              className="h-11 px-3.5 rounded border border-outline bg-surface font-mono text-mono-sm"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">Nomor Urut SP Terakhir</span>
            <input
              type="number"
              min={0}
              value={form.nomorSpTerakhir}
              onChange={(e) =>
                setForm({ ...form, nomorSpTerakhir: Number(e.target.value) || 0 })
              }
              className="h-11 px-3.5 rounded border border-outline bg-surface font-mono text-mono-sm tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">
              Nama Inspektur Daerah
            </span>
            <input
              type="text"
              value={form.inspekturNama}
              onChange={(e) => setForm({ ...form, inspekturNama: e.target.value })}
              className="h-11 px-3.5 rounded border border-outline bg-surface font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">NIP Inspektur Daerah</span>
            <input
              type="text"
              value={form.inspekturNip}
              onChange={(e) => setForm({ ...form, inspekturNip: e.target.value })}
              className="h-11 px-3.5 rounded border border-outline bg-surface font-mono text-mono-sm tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1.5 md:col-span-2">
            <span className="font-label text-label-lg text-on-surface">
              Path Arsip Otomatis
            </span>
            <input
              type="text"
              value={form.autoArchiveDrivePath}
              onChange={(e) => setForm({ ...form, autoArchiveDrivePath: e.target.value })}
              className="h-11 px-3.5 rounded border border-outline bg-surface font-mono text-mono-sm"
            />
          </label>

          {/* Subbagian Pengaturan Tahun Anggaran */}
          <div className="md:col-span-2 rounded-lg border border-outline bg-background p-gutter-md flex flex-col gap-4 mt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <CalendarRange className="w-5 h-5 text-primary shrink-0" aria-hidden={true} />
                <div>
                  <h3 className="font-title text-title-md text-on-surface">
                    Pengaturan Tahun Anggaran
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Atur rentang Tahun Anggaran yang tersedia pada seluruh aplikasi (default 2027 –
                    2029).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {formYearOptions.map((y) => (
                  <span
                    key={y}
                    className={`px-2.5 py-0.5 rounded-full font-label text-label-sm tabular-nums ${
                      y === form.defaultTahunAnggaran
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface border border-outline text-on-surface-variant'
                    }`}
                  >
                    TA {y}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-on-surface">
                  Tahun Anggaran Mulai
                </span>
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  value={form.tahunAnggaranMulai}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setYearError(null);
                    setForm((prev) => ({
                      ...prev,
                      tahunAnggaranMulai: val,
                      tahunAnggaranSelesai: Math.max(prev.tahunAnggaranSelesai, val || 0),
                    }));
                  }}
                  className="h-11 px-3.5 rounded border border-outline bg-surface font-mono text-mono-sm tabular-nums"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-on-surface">
                  Tahun Anggaran Selesai
                </span>
                <input
                  type="number"
                  min={form.tahunAnggaranMulai || 2000}
                  max={2100}
                  value={form.tahunAnggaranSelesai}
                  onChange={(e) => {
                    setYearError(null);
                    setForm((prev) => ({
                      ...prev,
                      tahunAnggaranSelesai: Number(e.target.value),
                    }));
                  }}
                  className="h-11 px-3.5 rounded border border-outline bg-surface font-mono text-mono-sm tabular-nums"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-on-surface">
                  Tahun Anggaran Aktif / Default
                </span>
                <select
                  value={
                    formYearOptions.includes(form.defaultTahunAnggaran)
                      ? form.defaultTahunAnggaran
                      : formYearOptions[0]
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      defaultTahunAnggaran: Number(e.target.value),
                    }))
                  }
                  className="h-11 px-3.5 rounded border border-outline bg-surface font-body text-body-md tabular-nums"
                >
                  {formYearOptions.map((y) => (
                    <option key={y} value={y}>
                      TA {y}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {yearError && (
              <p className="font-label text-label-sm text-on-danger-container">{yearError}</p>
            )}
          </div>
        </div>

        <footer className="pt-gutter-md border-t border-outline flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded border border-danger bg-surface text-on-danger-container hover:bg-danger-container font-label text-label-lg"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Data Demo</span>
          </button>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-lg shadow-sm"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Pengaturan</span>
          </button>
        </footer>
      </form>
      )}

      {/* Modal Konfirmasi Hapus File Google Drive */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sidebar/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="bg-surface rounded-lg border border-outline shadow-xl w-full max-w-md p-gutter-lg flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-headline text-headline-md text-on-surface">
                Hapus File dari Google Drive?
              </h3>
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                aria-label="Tutup dialog"
                className="p-1 rounded hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Anda akan menghapus file{' '}
              <strong className="text-on-surface">{pendingDelete.name}</strong> secara permanen
              dari Google Drive. Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={driveLoading}
                onClick={handleConfirmDeleteDriveFile}
                className="px-4 py-2 rounded bg-danger text-on-danger hover:opacity-90 font-label text-label-sm disabled:opacity-60"
              >
                {driveLoading ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Konfirmasi Restore Data Keseluruhan */}
      {pendingRestore && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sidebar/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingRestore(null)}
        >
          <div
            className="bg-surface rounded-lg border border-outline shadow-xl w-full max-w-lg p-gutter-lg flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <DatabaseBackup className="w-5 h-5 text-primary shrink-0" aria-hidden={true} />
                <h3 className="font-headline text-headline-md text-on-surface">
                  Pulihkan Data dari Backup?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                aria-label="Tutup dialog"
                className="p-1 rounded hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-md border border-outline bg-background p-3.5 flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">Nama File</span>
                <span className="font-mono text-mono-sm text-on-surface truncate">
                  {pendingRestore.fileName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Waktu Backup
                </span>
                <span className="font-body text-body-sm text-on-surface tabular-nums">
                  {formatBackupTimestamp(pendingRestore.exportedAt)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                {
                  label: 'Penugasan',
                  count: Array.isArray(pendingRestore.data.assignments)
                    ? pendingRestore.data.assignments.length
                    : 0,
                },
                {
                  label: 'Dokumen',
                  count: Array.isArray(pendingRestore.data.documents)
                    ? pendingRestore.data.documents.length
                    : 0,
                },
                {
                  label: 'Entitas Auditi',
                  count: Array.isArray(pendingRestore.data.masterOpd)
                    ? pendingRestore.data.masterOpd.length
                    : 0,
                },
                {
                  label: 'Pegawai APIP',
                  count: Array.isArray(pendingRestore.data.masterPegawai)
                    ? pendingRestore.data.masterPegawai.length
                    : 0,
                },
                {
                  label: 'Jenis Pengawasan',
                  count: Array.isArray(pendingRestore.data.masterJenisPengawasan)
                    ? pendingRestore.data.masterJenisPengawasan.length
                    : 0,
                },
                {
                  label: 'Tahun Anggaran',
                  count: pendingRestore.data.settings
                    ? `${pendingRestore.data.settings.tahunAnggaranMulai ?? 2027}–${
                        pendingRestore.data.settings.tahunAnggaranSelesai ?? 2029
                      }`
                    : '-',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded border border-outline bg-surface px-3 py-2 flex flex-col"
                >
                  <span className="font-label text-[11px] text-on-surface-variant">
                    {item.label}
                  </span>
                  <span className="font-title text-title-md text-on-surface tabular-nums">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-md border border-warning bg-warning-container text-on-warning-container px-3.5 py-2.5 font-body text-body-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden={true} />
              <span>
                Seluruh data lokal saat ini akan diganti dengan isi file backup di atas. Pastikan
                Anda telah mencadangkan data terbaru jika diperlukan.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-4 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="px-4 py-2 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-sm"
              >
                Ya, Pulihkan Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Data Selain Data Master */}
      {pendingClearNonMaster && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sidebar/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-non-master-title"
          onClick={() => setPendingClearNonMaster(false)}
        >
          <div
            className="bg-surface rounded-lg border border-outline shadow-xl w-full max-w-lg p-gutter-lg flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-md bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" aria-hidden={true} />
                </div>
                <h3
                  id="clear-non-master-title"
                  className="font-headline text-headline-md text-on-surface"
                >
                  Hapus Seluruh Data Selain Master?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingClearNonMaster(false)}
                aria-label="Tutup dialog"
                className="p-1 rounded hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="font-body text-body-sm text-on-surface-variant">
              Tindakan ini akan mengosongkan{' '}
              <strong className="text-on-surface">{assignments.length} penugasan</strong>,{' '}
              <strong className="text-on-surface">{documents.length} dokumen hasil</strong>,{' '}
              <strong className="text-on-surface">{notifications.length} notifikasi</strong>, dan{' '}
              <strong className="text-on-surface">{auditLogs.length} log aktivitas lama</strong>.
            </p>

            <div className="rounded-md border border-success/40 bg-success-container/30 text-on-success-container px-3.5 py-2.5 font-body text-body-sm flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden={true} />
              <span>
                Seluruh Data Master ({masterOpd.length} Entitas Auditi, {masterPegawai.length}{' '}
                Pegawai APIP, {masterJenisPengawasan.length} Jenis Pengawasan,{' '}
                {masterPenanggungJawab.length} Penanggung Jawab, {masterJabatan.length} Jabatan,{' '}
                {masterPangkat.length} Pangkat), Pengaturan, Template Dokumen, dan Hak Akses tetap
                aman dan tidak berubah.
              </span>
            </div>

            <div className="rounded-md border border-warning bg-warning-container text-on-warning-container px-3.5 py-2.5 font-body text-body-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden={true} />
              <span>
                Disarankan untuk mengunduh cadangan (.JSON) terlebih dahulu sebelum melanjutkan.
                Penghapusan ini tidak dapat dibatalkan.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline">
              <button
                type="button"
                onClick={() => setPendingClearNonMaster(false)}
                className="px-4 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  clearNonMasterData();
                  setPendingClearNonMaster(false);
                }}
                className="px-4 py-2 rounded bg-danger text-on-danger hover:opacity-90 font-label text-label-sm"
              >
                Ya, Hapus Data Operasional
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
