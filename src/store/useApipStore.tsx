import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ROLE_PERMISSIONS,
  INITIAL_ASSIGNMENTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_DOCUMENTS,
  INITIAL_MASTER_JABATAN,
  INITIAL_MASTER_JENIS_PENGAWASAN,
  INITIAL_MASTER_OPD,
  INITIAL_MASTER_PANGKAT,
  INITIAL_MASTER_PEGAWAI,
  INITIAL_MASTER_PENANGGUNG_JAWAB,
  INITIAL_NOTIFICATIONS,
  INITIAL_SETTINGS,
  USER_PROFILES,
} from '../data/seedData';
import {
  AppSettings,
  AssignmentRecord,
  AssignmentStatus,
  AuditiCategory,
  BackupPayload,
  DOC_TEMPLATES,
  DocumentTemplateConfig,
  GeneratedDocument,
  IrbanCode,
  MasterJabatan,
  MasterJenisPengawasan,
  MasterOpd,
  MasterPangkat,
  MasterPegawai,
  MasterPenanggungJawab,
  NavRoute,
  NotificationItem,
  PermissionKey,
  RolePermissionMap,
  SystemAuditCategory,
  SystemAuditLog,
  UserProfile,
  UserRole,
  VerificationChecklist,
} from '../types';
import { User } from 'firebase/auth';
import { formatNowTimestampId, formatSpNumber } from '../utils/dateUtils';
import { generateAndDownloadDocx } from '../utils/docxGenerator';
import {
  inferCategoryFromName,
  normalizeJenjang,
  normalizeStatusSekolah,
} from '../utils/masterDataImport';
import {
  applyOfficialPenanggungJawab,
  ensureCanonicalPenanggungJawab,
  normalizePenanggungJawabOrder,
  syncPenanggungJawabFromPegawai,
} from '../utils/penanggungJawabMapping';
import {
  syncJabatanFromPegawai,
  syncPangkatFromPegawai,
} from '../utils/jabatanPangkatSync';
import {
  buildRoleLabel,
  makeInitials,
  ROLE_AVATAR_COLOR,
  syncUserProfilesFromPegawai,
} from '../utils/userProfilesSync';
import {
  clearDriveTokenOnly,
  getAccessToken,
  googleSignIn,
  initAuth,
  initAuthUser,
  logoutGoogle,
  signInCloudUser,
} from '../services/googleAuth';
import {
  chunkMasterOpd,
  computeAssetFingerprint,
  getTemplateAssetKey,
  KOP_ASSET_KEY,
  LIST_SECTION_IDS,
  ListSectionId,
  loadWorkspaceFromCloud,
  LOGO_ASSET_KEY,
  MAP_SECTION_IDS,
  sanitizeDocTemplatesForCloud,
  sanitizeSettingsForCloud,
  saveAssetChunks,
  saveListSection,
  saveMapSection,
  saveOpdChunks,
  saveWorkspaceMeta,
  SectionId,
  stripUndefined,
  subscribeWorkspaceUpdates,
} from '../services/firestoreSync';
import {
  dataUrlToBlob,
  deleteDriveFile,
  DriveFileItem,
  findOrCreateFolder,
  listFolderFiles,
  uploadBlobToDrive,
} from '../services/googleDrive';

const STORAGE_KEY = 'apip_sumedang_state_v1';
const THEME_STORAGE_KEY = 'apip_sumedang_theme_v1';
const SESSION_STORAGE_KEY = 'apip_sumedang_session_v1';
const RECOVERY_KEY = 'apip_sumedang_opd_recovery_v1';
const FULL_ENTITIES_SEED_KEY = 'apip_sumedang_full_entities_v1';
const FULL_DESA_SEED_KEY = 'apip_sumedang_full_desa_v1';
const FULL_BUMDES_KDKMP_SEED_KEY = 'apip_sumedang_bumdes_kdkmp_v1';
const PJ_MAPPING_SYNC_KEY = 'apip_sumedang_pj_mapping_v1';
const DEFAULT_RESTORE_CATEGORIES: AuditiCategory[] = [
  'Pemda',
  'OPD',
  'BUMD',
  'BLUD',
  'Kelurahan',
  'Desa',
  'BUM Desa',
  'BUM Desa Bersama',
  'KDKMP',
  'Sekolah Formal',
];

function normalizeEntityNameKey(
  kategori: AuditiCategory,
  nama: string,
  kecamatan?: string
): string {
  const cleanName = nama.trim().toLowerCase().replace(/\s+/g, ' ');
  if (
    kategori === 'Desa' ||
    kategori === 'Kelurahan' ||
    kategori === 'BUM Desa' ||
    kategori === 'BUM Desa Bersama' ||
    kategori === 'KDKMP'
  ) {
    const cleanKec = (kecamatan || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return `${kategori}::${cleanKec}::${cleanName}`;
  }
  return `${kategori}::${cleanName}`;
}

function normalizeDocTemplates(raw?: Partial<DocumentTemplateConfig>[]): DocumentTemplateConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return DOC_TEMPLATES.map((t) => ({ ...t }));
  return DOC_TEMPLATES.map((def) => {
    const found = raw.find((item) => item && item.index === def.index);
    if (!found) return { ...def };
    return {
      ...def,
      ...found,
      index: def.index,
      group: def.group,
      enabled: typeof found.enabled === 'boolean' ? found.enabled : true,
      name: typeof found.name === 'string' && found.name.trim() ? found.name.trim() : def.name,
      shortName:
        typeof found.shortName === 'string' && found.shortName.trim()
          ? found.shortName.trim()
          : def.shortName,
      subtitle:
        typeof found.subtitle === 'string' && found.subtitle.trim()
          ? found.subtitle.trim()
          : def.subtitle,
      templateVersion:
        typeof found.templateVersion === 'string' && found.templateVersion.trim()
          ? found.templateVersion.trim()
          : def.templateVersion,
      headerTitle:
        typeof found.headerTitle === 'string' && found.headerTitle.trim()
          ? found.headerTitle.trim()
          : def.headerTitle,
      openingText: typeof found.openingText === 'string' ? found.openingText : def.openingText,
      closingNote: typeof found.closingNote === 'string' ? found.closingNote : def.closingNote,
    };
  });
}

function mergeMissingSeedOpd(
  current: MasterOpd[],
  categories: AuditiCategory[]
): { next: MasterOpd[]; restoredCount: number; restoredCategories: AuditiCategory[] } {
  const targetSet = new Set<AuditiCategory>(categories);
  const existingIds = new Set(current.map((o) => o.id));
  const existingCodes = new Set(current.map((o) => o.kode.trim().toLowerCase()));
  const existingNpsns = new Set(
    current.map((o) => (o.npsn || '').trim().toLowerCase()).filter(Boolean)
  );
  const existingNames = new Set(
    current.map((o) => normalizeEntityNameKey(o.kategori, o.nama, o.kecamatan))
  );

  const missing: MasterOpd[] = [];
  const restoredCatSet = new Set<AuditiCategory>();

  INITIAL_MASTER_OPD.forEach((seed) => {
    if (!targetSet.has(seed.kategori)) return;
    const seedCode = seed.kode.trim().toLowerCase();
    const seedNpsn = (seed.npsn || '').trim().toLowerCase();
    const seedNameKey = normalizeEntityNameKey(seed.kategori, seed.nama, seed.kecamatan);
    const alreadyExists =
      existingIds.has(seed.id) ||
      existingCodes.has(seedCode) ||
      (seedNpsn !== '' && existingNpsns.has(seedNpsn)) ||
      existingNames.has(seedNameKey);
    if (!alreadyExists) {
      missing.push(normalizeMasterOpd(seed));
      restoredCatSet.add(seed.kategori);
    }
  });

  if (missing.length === 0) {
    return { next: current, restoredCount: 0, restoredCategories: [] };
  }

  return {
    next: [...missing, ...current],
    restoredCount: missing.length,
    restoredCategories: Array.from(restoredCatSet),
  };
}

const MAX_AUDIT_LOGS = 500;

function normalizeLegacyRole(raw?: string): UserRole {
  if (raw === 'Admin' || raw === 'Administrator' || raw === 'Administrator Sistem') return 'Admin';
  if (raw === 'Inspektur' || raw === 'Inspektur Daerah') return 'Inspektur';
  if (raw === 'Irban' || raw === 'Irban Wilayah') return 'Irban';
  if (raw === 'Pengendali Teknis' || raw === 'Operator Penugasan') return 'Pengendali Teknis';
  if (raw === 'Ketua Tim' || raw === 'Pengusul') return 'Ketua Tim';
  if (raw === 'Anggota') return 'Anggota';
  return 'Ketua Tim';
}

function normalizeUserProfiles(raw?: UserProfile[]): UserProfile[] {
  if (!Array.isArray(raw) || raw.length === 0) return USER_PROFILES;
  const normalized = raw.map((u) => {
    const role = normalizeLegacyRole(u.role as unknown as string);
    return {
      ...u,
      role,
      roleLabel: u.roleLabel || buildRoleLabel(role, u.irban),
    };
  });
  const hasAdmin = normalized.some((u) => u.role === 'Admin');
  if (!hasAdmin) {
    const defaultAdmin = USER_PROFILES.find((u) => u.role === 'Admin');
    if (defaultAdmin) {
      return [defaultAdmin, ...normalized];
    }
  }
  return normalized;
}

function normalizeRolePermissions(raw?: Partial<RolePermissionMap>): RolePermissionMap {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ROLE_PERMISSIONS };
  const roles: UserRole[] = [
    'Admin',
    'Inspektur',
    'Irban',
    'Pengendali Teknis',
    'Ketua Tim',
    'Anggota',
  ];
  const result = { ...DEFAULT_ROLE_PERMISSIONS };
  roles.forEach((r) => {
    if (Array.isArray(raw[r])) {
      result[r] = Array.from(new Set(raw[r]!));
    }
  });
  if (!result.Admin.includes('manage_settings')) {
    result.Admin = [...result.Admin, 'manage_settings'];
  }
  return result;
}

interface PersistedState {
  assignments: AssignmentRecord[];
  documents: GeneratedDocument[];
  masterOpd: MasterOpd[];
  masterPegawai: MasterPegawai[];
  masterJenisPengawasan: MasterJenisPengawasan[];
  masterPenanggungJawab: MasterPenanggungJawab[];
  masterJabatan: MasterJabatan[];
  masterPangkat: MasterPangkat[];
  settings: AppSettings;
  notifications: NotificationItem[];
  activeUserId: string;
  tahunAnggaran: number;
  userProfiles: UserProfile[];
  rolePermissions: RolePermissionMap;
  auditLogs: SystemAuditLog[];
  docTemplates: DocumentTemplateConfig[];
}

function normalizeSettings(raw?: Partial<AppSettings>): AppSettings {
  const merged: AppSettings = { ...INITIAL_SETTINGS, ...(raw || {}) };
  const startRaw = Number(merged.tahunAnggaranMulai);
  const endRaw = Number(merged.tahunAnggaranSelesai);
  const mulai =
    Number.isFinite(startRaw) && startRaw >= 2000 && startRaw <= 2100
      ? Math.floor(startRaw)
      : INITIAL_SETTINGS.tahunAnggaranMulai;
  const selesai =
    Number.isFinite(endRaw) && endRaw >= mulai && endRaw <= 2100
      ? Math.floor(endRaw)
      : Math.max(mulai, INITIAL_SETTINGS.tahunAnggaranSelesai);
  const defRaw = Number(merged.defaultTahunAnggaran);
  const defaultTahun =
    Number.isFinite(defRaw) && defRaw >= mulai && defRaw <= selesai
      ? Math.floor(defRaw)
      : mulai;
  return {
    ...merged,
    tahunAnggaranMulai: mulai,
    tahunAnggaranSelesai: selesai,
    defaultTahunAnggaran: defaultTahun,
  };
}

function inferKecamatan(nama: string, alamat: string): string {
  const nameMatch = nama.match(/\b(?:kec\.?|kecamatan)\s+([a-zA-Z\s]+)$/i);
  if (nameMatch) return nameMatch[1].trim();
  const addrMatch = alamat.match(/\b(?:kec\.?|kecamatan)\s+([^,]+)/i);
  if (addrMatch) return addrMatch[1].trim();
  return '';
}

function inferPaudJenjang(nama: string): string {
  const s = nama.toLowerCase();
  if (/\btk\b|taman kanak/.test(s)) return 'TK';
  if (/\bkb\b|kelompok bermain/.test(s)) return 'KB';
  if (/\btpa\b|penitipan anak/.test(s)) return 'TPA';
  if (/\bsps\b/.test(s)) return 'SPS';
  if (/\bra\b|raudhatul/.test(s)) return 'RA';
  return 'PAUD';
}

function normalizeMasterOpd(raw: MasterOpd): MasterOpd {
  const rawCat = String(raw.kategori || '');
  const upperCat = rawCat.toUpperCase().trim();
  const isLegacySchool = upperCat === 'SD' || upperCat === 'SMP' || upperCat === 'SEKOLAH FORMAL';
  const kategori = isLegacySchool
    ? 'Sekolah Formal'
    : raw.kategori || inferCategoryFromName(raw.nama || '');

  const inferredKec = raw.kecamatan || inferKecamatan(raw.nama || '', raw.alamat || '');

  if (kategori === 'Sekolah Formal') {
    return {
      ...raw,
      kategori: 'Sekolah Formal',
      npsn: raw.npsn || raw.kode || '',
      jenjang:
        raw.jenjang ||
        normalizeJenjang(upperCat === 'SD' || upperCat === 'SMP' ? upperCat : '', raw.nama || ''),
      statusSekolah: raw.statusSekolah || normalizeStatusSekolah('', raw.nama || ''),
      desa: raw.desa || '-',
      kecamatan: inferredKec || '-',
    };
  }

  if (kategori === 'PAUD') {
    return {
      ...raw,
      kategori: 'PAUD',
      npsn: raw.npsn || raw.kode || '',
      jenjang: raw.jenjang || inferPaudJenjang(raw.nama || ''),
      statusSekolah: raw.statusSekolah || normalizeStatusSekolah('', raw.nama || ''),
      desa: raw.desa || '-',
      kecamatan: inferredKec || '-',
    };
  }

  return {
    ...raw,
    kategori,
    kecamatan: inferredKec || raw.kecamatan,
  };
}

export function getTahunAnggaranOptions(
  settings: Pick<AppSettings, 'tahunAnggaranMulai' | 'tahunAnggaranSelesai'>,
  extraYear?: number
): number[] {
  const start = Number.isFinite(settings.tahunAnggaranMulai)
    ? Math.floor(settings.tahunAnggaranMulai)
    : 2027;
  const end = Number.isFinite(settings.tahunAnggaranSelesai)
    ? Math.floor(settings.tahunAnggaranSelesai)
    : 2029;
  const safeEnd = Math.max(start, Math.min(start + 20, end));
  const years: number[] = [];
  for (let y = start; y <= safeEnd; y += 1) {
    years.push(y);
  }
  if (extraYear && Number.isFinite(extraYear) && !years.includes(extraYear)) {
    years.push(extraYear);
    years.sort((a, b) => a - b);
  }
  return years;
}

interface ApipContextValue {
  activeRoute: NavRoute;
  setActiveRoute: (route: NavRoute) => void;
  selectedAssignmentId: string | null;
  setSelectedAssignmentId: (id: string | null) => void;
  editingAssignmentId: string | null;
  setEditingAssignmentId: (id: string | null) => void;
  tahunAnggaran: number;
  setTahunAnggaran: (year: number) => void;
  activeUser: UserProfile;
  userProfiles: UserProfile[];
  rolePermissions: RolePermissionMap;
  auditLogs: SystemAuditLog[];
  docTemplates: DocumentTemplateConfig[];
  updateDocTemplate: (
    index: number,
    partial: Partial<Omit<DocumentTemplateConfig, 'index' | 'group'>>
  ) => void;
  resetDocTemplates: () => void;
  hasPermission: (perm: PermissionKey) => boolean;
  isAuthenticated: boolean;
  loginAsUser: (userId: string) => void;
  logoutToLanding: () => void;
  switchUser: (userId: string) => void;
  updateRolePermissions: (role: UserRole, permissions: PermissionKey[]) => void;
  resetRolePermissions: () => void;
  addUserProfile: (profile: Omit<UserProfile, 'id' | 'initials' | 'roleLabel' | 'avatarColor'>) => void;
  updateUserProfile: (
    id: string,
    partial: Partial<Pick<UserProfile, 'name' | 'nip' | 'role' | 'irban'>>
  ) => void;
  deleteUserProfile: (id: string) => void;
  syncUsersWithPegawai: () => { added: number; updated: number; removed: number };
  addAuditLog: (entry: {
    category: SystemAuditCategory;
    action: string;
    detail: string;
    targetRef?: string;
    irban?: IrbanCode;
  }) => void;
  assignments: AssignmentRecord[];
  documents: GeneratedDocument[];
  masterOpd: MasterOpd[];
  masterPegawai: MasterPegawai[];
  masterJenisPengawasan: MasterJenisPengawasan[];
  masterPenanggungJawab: MasterPenanggungJawab[];
  masterJabatan: MasterJabatan[];
  masterPangkat: MasterPangkat[];
  settings: AppSettings;
  notifications: NotificationItem[];
  unreadCount: number;
  toast: { message: string; variant: 'success' | 'danger' | 'info' } | null;
  showToast: (message: string, variant?: 'success' | 'danger' | 'info') => void;
  clearToast: () => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  createOrUpdateAssignment: (
    data: Omit<AssignmentRecord, 'id' | 'logs' | 'progressPercent' | 'version'> & {
      id?: string;
      version?: string;
    },
    submitDirectly: boolean
  ) => AssignmentRecord;
  deleteDraft: (id: string) => void;
  verifyAssignment: (
    id: string,
    decision: 'approve' | 'return',
    checklist: VerificationChecklist,
    note: string
  ) => void;
  approveIrban: (id: string, decision: 'approve' | 'return', note: string) => void;
  approveInspektur: (id: string, decision: 'approve' | 'return', note: string) => void;
  issueNomorSp: (id: string, customNomorSp?: string, tanggalSp?: string) => string;
  updateMonitoringProgress: (id: string, progress: number, markDone: boolean, note?: string) => void;
  generateDocument: (
    assignmentId: string,
    docTypeIndex: number,
    autoDownload?: boolean
  ) => Promise<GeneratedDocument | null>;
  generateAllDocuments: (assignmentId: string) => Promise<number>;
  downloadDocument: (doc: GeneratedDocument) => Promise<void>;
  addMasterOpd: (opd: Omit<MasterOpd, 'id'>) => void;
  updateMasterOpd: (id: string, opd: Omit<MasterOpd, 'id'>) => void;
  importMasterOpd: (
    items: Omit<MasterOpd, 'id'>[],
    mode: 'append' | 'replace',
    replaceCategory?: AuditiCategory
  ) => { added: number; updated: number };
  restoreDefaultOpdCategories: (categories: AuditiCategory[]) => number;
  syncMasterOpdPenanggungJawab: () => number;
  deleteMasterOpd: (id: string) => void;
  addMasterPegawai: (peg: Omit<MasterPegawai, 'id'>) => void;
  updateMasterPegawai: (id: string, peg: Omit<MasterPegawai, 'id'>) => void;
  importMasterPegawai: (
    items: Omit<MasterPegawai, 'id'>[],
    mode: 'append' | 'replace'
  ) => { added: number; updated: number };
  togglePegawaiAktif: (id: string) => void;
  deleteMasterPegawai: (id: string) => void;
  addMasterJenisPengawasan: (item: Omit<MasterJenisPengawasan, 'id'>) => void;
  updateMasterJenisPengawasan: (id: string, item: Omit<MasterJenisPengawasan, 'id'>) => void;
  importMasterJenisPengawasan: (
    items: Omit<MasterJenisPengawasan, 'id'>[],
    mode: 'append' | 'replace'
  ) => { added: number; updated: number };
  toggleJenisPengawasanAktif: (id: string) => void;
  deleteMasterJenisPengawasan: (id: string) => void;
  addMasterPenanggungJawab: (pj: Omit<MasterPenanggungJawab, 'id'>) => void;
  updateMasterPenanggungJawab: (id: string, pj: Omit<MasterPenanggungJawab, 'id'>) => void;
  togglePenanggungJawabAktif: (id: string) => void;
  deleteMasterPenanggungJawab: (id: string) => void;
  syncPenanggungJawabPejabat: () => number;
  addMasterJabatan: (jab: Omit<MasterJabatan, 'id'>) => void;
  updateMasterJabatan: (id: string, jab: Omit<MasterJabatan, 'id'>) => void;
  toggleJabatanAktif: (id: string) => void;
  deleteMasterJabatan: (id: string) => void;
  addMasterPangkat: (pkt: Omit<MasterPangkat, 'id'>) => void;
  updateMasterPangkat: (id: string, pkt: Omit<MasterPangkat, 'id'>) => void;
  togglePangkatAktif: (id: string) => void;
  deleteMasterPangkat: (id: string) => void;
  syncJabatanWithPegawai: () => number;
  syncPangkatWithPegawai: () => number;
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetAllData: () => void;
  clearNonMasterData: () => void;
  theme: 'light' | 'dark';
  setTheme: (next: 'light' | 'dark') => void;
  toggleTheme: () => void;
  buildFullBackupPayload: () => BackupPayload;
  downloadFullBackup: () => void;
  backupAllDataToDrive: () => Promise<boolean>;
  restoreFullBackup: (rawData: Partial<PersistedState>) => void;
  getNextNomorRegister: () => string;
  openAssignmentForEdit: (id: string) => void;
  openAssignmentInGenerator: (id: string) => void;
  // Google Drive integration state & actions
  driveUser: User | null;
  driveConnected: boolean;
  driveLoading: boolean;
  driveFiles: DriveFileItem[];
  driveError: string | null;
  connectGoogleDrive: () => Promise<boolean>;
  disconnectGoogleDrive: () => Promise<void>;
  refreshDriveFiles: (overrideFolderName?: string) => Promise<void>;
  ensureDriveFolder: (folderName?: string) => Promise<DriveFileItem | null>;
  uploadImageSettingToDrive: (kind: 'kop' | 'logo') => Promise<boolean>;
  uploadGeneratedDocToDrive: (doc: GeneratedDocument) => Promise<boolean>;
  removeDriveFile: (fileId: string, fileName: string) => Promise<boolean>;
  // Cloud Sync (Firebase Firestore) cross-device state & actions
  cloudUser: User | null;
  cloudAuthReady: boolean;
  cloudSyncing: boolean;
  cloudSynced: boolean;
  cloudLastSyncedAt: string | null;
  cloudError: string | null;
  connectCloudSync: () => Promise<boolean>;
  disconnectCloudSync: () => Promise<void>;
  syncNowToCloud: () => Promise<boolean>;
}

const ApipContext = createContext<ApipContextValue | null>(null);

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.assignments) && parsed.assignments.length > 0) {
        const normalizedSettings = normalizeSettings(parsed.settings);
        let loadedOpd: MasterOpd[] = Array.isArray(parsed.masterOpd)
          ? parsed.masterOpd.map((o) => normalizeMasterOpd(o))
          : INITIAL_MASTER_OPD;

        // Pemulihan otomatis satu kali untuk kategori bawaan yang kosong akibat replace massal sebelumnya (tanpa menghapus data PAUD/unggahan)
        if (!localStorage.getItem(RECOVERY_KEY)) {
          const emptyCats = DEFAULT_RESTORE_CATEGORIES.filter(
            (cat) => !loadedOpd.some((o) => o.kategori === cat)
          );
          if (emptyCats.length > 0) {
            const recovered = mergeMissingSeedOpd(loadedOpd, emptyCats);
            loadedOpd = recovered.next;
          }
          try {
            localStorage.setItem(RECOVERY_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        // Penggabungan satu kali untuk daftar lengkap 55 OPD, 4 BUMD, dan 37 BLUD (RSUD, Labkesda, 35 Puskesmas) tanpa menghapus data yang sudah ada
        if (!localStorage.getItem(FULL_ENTITIES_SEED_KEY)) {
          const merged = mergeMissingSeedOpd(loadedOpd, ['OPD', 'BUMD', 'BLUD']);
          loadedOpd = merged.next;
          try {
            localStorage.setItem(FULL_ENTITIES_SEED_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        // Penggabungan satu kali untuk daftar lengkap 270 Desa di 26 Kecamatan Kabupaten Sumedang tanpa menghapus data yang sudah ada
        if (!localStorage.getItem(FULL_DESA_SEED_KEY)) {
          const mergedDesa = mergeMissingSeedOpd(loadedOpd, ['Desa']);
          loadedOpd = mergedDesa.next;
          try {
            localStorage.setItem(FULL_DESA_SEED_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        if (!localStorage.getItem(FULL_BUMDES_KDKMP_SEED_KEY)) {
          const mergedNew = mergeMissingSeedOpd(loadedOpd, [
            'Kelurahan',
            'BUM Desa',
            'BUM Desa Bersama',
            'KDKMP',
          ]);
          loadedOpd = mergedNew.next;
          try {
            localStorage.setItem(FULL_BUMDES_KDKMP_SEED_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        // Penyesuaian satu kali Penanggung Jawab (Irban I, II, III) sesuai daftar resmi OPD, BUMD, dan Kecamatan
        if (!localStorage.getItem(PJ_MAPPING_SYNC_KEY)) {
          const synced = applyOfficialPenanggungJawab(loadedOpd);
          loadedOpd = synced.next;
          try {
            localStorage.setItem(PJ_MAPPING_SYNC_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        const loadedPegawai = Array.isArray(parsed.masterPegawai)
          ? parsed.masterPegawai
          : INITIAL_MASTER_PEGAWAI;
        const rawUsers = normalizeUserProfiles(parsed.userProfiles);
        const loadedUsers = syncUserProfilesFromPegawai(rawUsers, loadedPegawai, {
          activeUserId: parsed.activeUserId,
          fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
        }).next;
        const loadedRoles = normalizeRolePermissions(parsed.rolePermissions);
        const loadedDocTemplates = normalizeDocTemplates(parsed.docTemplates);
        const loadedAuditLogs = Array.isArray(parsed.auditLogs)
          ? parsed.auditLogs.slice(0, MAX_AUDIT_LOGS)
          : INITIAL_AUDIT_LOGS;
        const resolvedActiveId =
          parsed.activeUserId && loadedUsers.some((u) => u.id === parsed.activeUserId)
            ? parsed.activeUserId
            : loadedUsers[0].id;
        const basePj =
          Array.isArray(parsed.masterPenanggungJawab) &&
          parsed.masterPenanggungJawab.length > 0
            ? ensureCanonicalPenanggungJawab(
                parsed.masterPenanggungJawab,
                INITIAL_MASTER_PENANGGUNG_JAWAB
              )
            : INITIAL_MASTER_PENANGGUNG_JAWAB;
        const syncedPj = normalizePenanggungJawabOrder(
          syncPenanggungJawabFromPegawai(basePj, loadedPegawai).next
        );
        const baseJabatan =
          Array.isArray(parsed.masterJabatan) && parsed.masterJabatan.length > 0
            ? parsed.masterJabatan
            : INITIAL_MASTER_JABATAN;
        const syncedJabatan = syncJabatanFromPegawai(baseJabatan, loadedPegawai).next;
        const basePangkat =
          Array.isArray(parsed.masterPangkat) && parsed.masterPangkat.length > 0
            ? parsed.masterPangkat
            : INITIAL_MASTER_PANGKAT;
        const syncedPangkat = syncPangkatFromPegawai(basePangkat, loadedPegawai).next;

        return {
          assignments: parsed.assignments,
          documents: Array.isArray(parsed.documents) ? parsed.documents : INITIAL_DOCUMENTS,
          masterOpd: loadedOpd,
          masterPegawai: loadedPegawai,
          masterJenisPengawasan: Array.isArray(parsed.masterJenisPengawasan)
            ? parsed.masterJenisPengawasan
            : INITIAL_MASTER_JENIS_PENGAWASAN,
          masterPenanggungJawab: syncedPj,
          masterJabatan: syncedJabatan,
          masterPangkat: syncedPangkat,
          settings: normalizedSettings,
          notifications: Array.isArray(parsed.notifications)
            ? parsed.notifications
            : INITIAL_NOTIFICATIONS,
          activeUserId: resolvedActiveId,
          tahunAnggaran: parsed.tahunAnggaran || normalizedSettings.defaultTahunAnggaran,
          userProfiles: loadedUsers,
          rolePermissions: loadedRoles,
          auditLogs: loadedAuditLogs,
          docTemplates: loadedDocTemplates,
        };
      }
    }
  } catch {
    // Fallback to initial seed data if localStorage is unavailable or malformed
  }
  const defaultUsers = syncUserProfilesFromPegawai(USER_PROFILES, INITIAL_MASTER_PEGAWAI, {
    activeUserId: USER_PROFILES[0].id,
    fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
  }).next;
  return {
    assignments: INITIAL_ASSIGNMENTS,
    documents: INITIAL_DOCUMENTS,
    masterOpd: INITIAL_MASTER_OPD,
    masterPegawai: INITIAL_MASTER_PEGAWAI,
    masterJenisPengawasan: INITIAL_MASTER_JENIS_PENGAWASAN,
    masterPenanggungJawab: INITIAL_MASTER_PENANGGUNG_JAWAB,
    masterJabatan: INITIAL_MASTER_JABATAN,
    masterPangkat: INITIAL_MASTER_PANGKAT,
    settings: INITIAL_SETTINGS,
    notifications: INITIAL_NOTIFICATIONS,
    activeUserId: defaultUsers[0].id,
    tahunAnggaran: INITIAL_SETTINGS.defaultTahunAnggaran,
    userProfiles: defaultUsers,
    rolePermissions: { ...DEFAULT_ROLE_PERMISSIONS },
    auditLogs: INITIAL_AUDIT_LOGS,
    docTemplates: DOC_TEMPLATES.map((t) => ({ ...t })),
  };
}

export const ApipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    variant: 'success' | 'danger' | 'info';
  } | null>(null);

  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveError, setDriveError] = useState<string | null>(null);

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'light';
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SESSION_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const setTheme = useCallback((next: 'light' | 'dark') => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);
  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const cloudMetaRef = useRef<{
    uid: string | null;
    existsWorkspace: boolean;
    existingSections: Set<SectionId>;
    existingOpdChunkIndices: Set<number>;
    existingAssetChunkIds: Set<string>;
    opdChunkCount: number;
    sectionHashes: Map<SectionId, string>;
    opdChunkHashes: Map<number, string>;
    assetHashes: Map<string, string>;
    assetChunkCounts: Map<string, number>;
    metaHash: string;
    hydrated: boolean;
    applyingRemote: boolean;
  }>({
    uid: null,
    existsWorkspace: false,
    existingSections: new Set<SectionId>(),
    existingOpdChunkIndices: new Set<number>(),
    existingAssetChunkIds: new Set<string>(),
    opdChunkCount: 0,
    sectionHashes: new Map<SectionId, string>(),
    opdChunkHashes: new Map<number, string>(),
    assetHashes: new Map<string, string>(),
    assetChunkCounts: new Map<string, number>(),
    metaHash: '',
    hydrated: false,
    applyingRemote: false,
  });
  const pushLockRef = useRef<Promise<boolean>>(Promise.resolve(true));

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const unsubDrive = initAuth(
      (signedInUser) => {
        setDriveUser(signedInUser);
        setDriveConnected(true);
      },
      () => {
        setDriveUser(null);
        setDriveConnected(false);
        setDriveFiles([]);
      }
    );
    const unsubUser = initAuthUser((user) => {
      setCloudUser(user);
      setCloudAuthReady(true);
      if (!user) {
        setCloudSynced(false);
        setCloudError(null);
        cloudMetaRef.current = {
          uid: null,
          existsWorkspace: false,
          existingSections: new Set<SectionId>(),
          existingOpdChunkIndices: new Set<number>(),
          existingAssetChunkIds: new Set<string>(),
          opdChunkCount: 0,
          sectionHashes: new Map<SectionId, string>(),
          opdChunkHashes: new Map<number, string>(),
          assetHashes: new Map<string, string>(),
          assetChunkCounts: new Map<string, number>(),
          metaHash: '',
          hydrated: false,
          applyingRemote: false,
        };
      }
    });
    return () => {
      unsubDrive();
      unsubUser();
    };
  }, []);

  const showToast = useCallback(
    (message: string, variant: 'success' | 'danger' | 'info' = 'success') => {
      setToast({ message, variant });
    },
    []
  );

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const activeUser = useMemo(
    () =>
      state.userProfiles.find((u) => u.id === state.activeUserId) ||
      state.userProfiles[0] ||
      USER_PROFILES[0],
    [state.activeUserId, state.userProfiles]
  );

  const hasPermission = useCallback(
    (perm: PermissionKey): boolean => {
      const perms = state.rolePermissions[activeUser.role] || [];
      return perms.includes(perm);
    },
    [activeUser.role, state.rolePermissions]
  );

  const appendAuditEntry = useCallback(
    (
      prev: PersistedState,
      entry: {
        category: SystemAuditCategory;
        action: string;
        detail: string;
        targetRef?: string;
        irban?: IrbanCode;
      },
      actorOverride?: UserProfile
    ): SystemAuditLog[] => {
      const actor =
        actorOverride ||
        prev.userProfiles.find((u) => u.id === prev.activeUserId) ||
        prev.userProfiles[0] ||
        USER_PROFILES[0];
      const item: SystemAuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        actorIrban: actor.irban,
        category: entry.category,
        action: entry.action,
        targetRef: entry.targetRef,
        detail: entry.detail,
        irban: entry.irban,
      };
      return [item, ...prev.auditLogs].slice(0, MAX_AUDIT_LOGS);
    },
    []
  );

  const addAuditLog = useCallback(
    (entry: {
      category: SystemAuditCategory;
      action: string;
      detail: string;
      targetRef?: string;
      irban?: IrbanCode;
    }) => {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAuditEntry(prev, entry),
      }));
    },
    [appendAuditEntry]
  );

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const setTahunAnggaran = useCallback((year: number) => {
    setState((prev) => ({ ...prev, tahunAnggaran: year }));
  }, []);

  const switchUser = useCallback(
    (userId: string) => {
      const target = state.userProfiles.find((u) => u.id === userId);
      if (!target) return;
      setState((prev) => ({
        ...prev,
        activeUserId: userId,
        auditLogs: appendAuditEntry(
          prev,
          {
            category: 'Role & Akses',
            action: 'Beralih Pengguna Aktif',
            targetRef: target.name,
            detail: `Sesi aktif beralih ke ${target.name} (${target.roleLabel}).`,
            irban: target.irban,
          },
          target
        ),
      }));
      showToast(`Beralih peran aktif ke ${target.name} (${target.roleLabel}).`, 'info');
    },
    [appendAuditEntry, showToast, state.userProfiles]
  );

  const loginAsUser = useCallback(
    (userId: string) => {
      const target =
        state.userProfiles.find((u) => u.id === userId) || state.userProfiles[0];
      if (!target) return;
      try {
        localStorage.setItem(SESSION_STORAGE_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      setState((prev) => ({
        ...prev,
        activeUserId: target.id,
        auditLogs: appendAuditEntry(
          prev,
          {
            category: 'Role & Akses',
            action: 'Masuk ke Aplikasi',
            targetRef: target.name,
            detail: `Masuk sebagai ${target.name} (${target.roleLabel}).`,
            irban: target.irban,
          },
          target
        ),
      }));
      setIsAuthenticated(true);
      setActiveRoute('dashboard');
      showToast(`Selamat datang, ${target.name} (${target.roleLabel}).`, 'success');
    },
    [appendAuditEntry, showToast, state.userProfiles]
  );

  const logoutToLanding = useCallback(() => {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setIsAuthenticated(false);
    showToast('Anda telah keluar ke halaman login.', 'info');
  }, [showToast]);

  const updateRolePermissions = useCallback(
    (role: UserRole, permissions: PermissionKey[]) => {
      const clean = Array.from(new Set(permissions));
      setState((prev) => ({
        ...prev,
        rolePermissions: {
          ...prev.rolePermissions,
          [role]: clean,
        },
        auditLogs: appendAuditEntry(prev, {
          category: 'Role & Akses',
          action: 'Memperbarui Hak Akses Role',
          targetRef: role,
          detail: `Hak akses role ${role} diperbarui (${clean.length} izin aktif).`,
        }),
      }));
      showToast(`Hak akses untuk role ${role} berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const resetRolePermissions = useCallback(() => {
    setState((prev) => ({
      ...prev,
      rolePermissions: { ...DEFAULT_ROLE_PERMISSIONS },
      auditLogs: appendAuditEntry(prev, {
        category: 'Role & Akses',
        action: 'Reset Hak Akses Default',
        detail: 'Seluruh matriks hak akses role dikembalikan ke pengaturan standar.',
      }),
    }));
    showToast('Matriks hak akses dikembalikan ke default.', 'info');
  }, [appendAuditEntry, showToast]);

  const updateDocTemplate = useCallback(
    (index: number, partial: Partial<Omit<DocumentTemplateConfig, 'index' | 'group'>>) => {
      setState((prev) => {
        const nextTemplates = prev.docTemplates.map((tpl) => {
          if (tpl.index !== index) return tpl;
          return {
            ...tpl,
            ...partial,
            index: tpl.index,
            group: tpl.group,
            updatedAt: formatNowTimestampId(),
          };
        });
        const target = nextTemplates.find((t) => t.index === index);
        return {
          ...prev,
          docTemplates: nextTemplates,
          auditLogs: appendAuditEntry(prev, {
            category: 'Pengaturan',
            action: 'Memperbarui Template Dokumen',
            targetRef: target ? `${target.index}. ${target.name}` : `Template #${index}`,
            detail: target
              ? `Template ${target.name} (${target.templateVersion}) diperbarui — status ${
                  target.enabled ? 'Aktif' : 'Nonaktif'
                }.`
              : 'Template dokumen diperbarui.',
          }),
        };
      });
      showToast('Template dokumen berhasil disimpan dan tersinkron ke Generator.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const resetDocTemplates = useCallback(() => {
    setState((prev) => ({
      ...prev,
      docTemplates: DOC_TEMPLATES.map((t) => ({ ...t })),
      auditLogs: appendAuditEntry(prev, {
        category: 'Pengaturan',
        action: 'Reset Template Dokumen',
        detail: 'Seluruh 8 template dokumen dikembalikan ke konfigurasi standar.',
      }),
    }));
    showToast('Seluruh template dokumen dikembalikan ke default.', 'info');
  }, [appendAuditEntry, showToast]);

  const addUserProfile = useCallback(
    (profile: Omit<UserProfile, 'id' | 'initials' | 'roleLabel' | 'avatarColor'>) => {
      const irbanless = profile.role === 'Admin' || profile.role === 'Inspektur';
      const newProfile: UserProfile = {
        id: `usr-${Date.now()}`,
        name: profile.name.trim(),
        nip: profile.nip.trim(),
        role: profile.role,
        irban: irbanless ? undefined : profile.irban,
        initials: makeInitials(profile.name),
        roleLabel: buildRoleLabel(
          profile.role,
          irbanless ? undefined : profile.irban
        ),
        avatarColor: ROLE_AVATAR_COLOR[profile.role],
      };
      setState((prev) => ({
        ...prev,
        userProfiles: [...prev.userProfiles, newProfile],
        auditLogs: appendAuditEntry(prev, {
          category: 'Role & Akses',
          action: 'Menambah Pengguna',
          targetRef: newProfile.name,
          detail: `Pengguna baru ditambahkan dengan role ${newProfile.roleLabel}.`,
          irban: newProfile.irban,
        }),
      }));
      showToast(`Pengguna ${newProfile.name} berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateUserProfile = useCallback(
    (
      id: string,
      partial: Partial<Pick<UserProfile, 'name' | 'nip' | 'role' | 'irban'>>
    ) => {
      const targetBefore = state.userProfiles.find((u) => u.id === id);
      if (
        targetBefore?.role === 'Admin' &&
        partial.role &&
        partial.role !== 'Admin' &&
        state.userProfiles.filter((u) => u.role === 'Admin').length <= 1
      ) {
        showToast('Minimal harus ada satu akun dengan role Admin.', 'danger');
        return;
      }
      setState((prev) => {
        const nextProfiles = prev.userProfiles.map((u) => {
          if (u.id !== id) return u;
          const nextName = partial.name !== undefined ? partial.name.trim() : u.name;
          const nextNip = partial.nip !== undefined ? partial.nip.trim() : u.nip;
          const nextRole = partial.role ?? u.role;
          const nextIrban =
            nextRole === 'Admin' || nextRole === 'Inspektur'
              ? undefined
              : partial.irban !== undefined
              ? partial.irban
              : u.irban;
          return {
            ...u,
            name: nextName,
            nip: nextNip,
            role: nextRole,
            irban: nextIrban,
            initials: makeInitials(nextName),
            roleLabel: buildRoleLabel(nextRole, nextIrban),
            avatarColor: ROLE_AVATAR_COLOR[nextRole],
          };
        });
        const target = nextProfiles.find((u) => u.id === id);
        return {
          ...prev,
          userProfiles: nextProfiles,
          auditLogs: appendAuditEntry(prev, {
            category: 'Role & Akses',
            action: 'Mengubah Role Pengguna',
            targetRef: target?.name || id,
            detail: target
              ? `Profil diperbarui menjadi ${target.name} (${target.roleLabel}).`
              : 'Data pengguna diperbarui.',
            irban: target?.irban,
          }),
        };
      });
      showToast('Data dan role pengguna berhasil diperbarui.', 'success');
    },
    [appendAuditEntry, showToast, state.userProfiles]
  );

  const deleteUserProfile = useCallback(
    (id: string) => {
      if (state.userProfiles.length <= 1) {
        showToast('Minimal harus ada satu pengguna aktif di sistem.', 'danger');
        return;
      }
      if (id === state.activeUserId) {
        showToast('Tidak dapat menghapus pengguna yang sedang login.', 'danger');
        return;
      }
      const target = state.userProfiles.find((u) => u.id === id);
      if (
        target?.role === 'Admin' &&
        state.userProfiles.filter((u) => u.role === 'Admin').length <= 1
      ) {
        showToast('Tidak dapat menghapus satu-satunya akun Admin.', 'danger');
        return;
      }
      setState((prev) => ({
        ...prev,
        userProfiles: prev.userProfiles.filter((u) => u.id !== id),
        auditLogs: appendAuditEntry(prev, {
          category: 'Role & Akses',
          action: 'Menghapus Pengguna',
          targetRef: target?.name || id,
          detail: `Akun ${target?.name || id} (${target?.roleLabel || '-'}) dihapus dari daftar pengguna.`,
          irban: target?.irban,
        }),
      }));
      showToast('Pengguna berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast, state.activeUserId, state.userProfiles]
  );

  const syncUsersWithPegawai = useCallback(() => {
    const result = syncUserProfilesFromPegawai(state.userProfiles, state.masterPegawai, {
      activeUserId: state.activeUserId,
      fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
    });
    const totalChanges = result.added + result.updated + result.removed;
    if (totalChanges > 0) {
      setState((prev) => {
        const nextActiveId = result.next.some((u) => u.id === prev.activeUserId)
          ? prev.activeUserId
          : result.next[0]?.id || prev.activeUserId;
        return {
          ...prev,
          userProfiles: result.next,
          activeUserId: nextActiveId,
          auditLogs: appendAuditEntry(prev, {
            category: 'Role & Akses',
            action: 'Sinkronisasi Pengguna dari Pegawai APIP',
            detail: `Sinkronisasi selesai: ${result.added} ditambahkan, ${result.updated} diperbarui, ${result.removed} dibersihkan.`,
          }),
        };
      });
      showToast(
        `Daftar pengguna disinkronkan dari Data Pegawai APIP (${result.added} baru, ${result.updated} diperbarui).`,
        'success'
      );
    } else {
      showToast('Daftar pengguna sudah sesuai dengan Data Pegawai APIP.', 'info');
    }
    return { added: result.added, updated: result.updated, removed: result.removed };
  }, [appendAuditEntry, showToast, state.activeUserId, state.masterPegawai, state.userProfiles]);

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const pushNotification = useCallback(
    (title: string, description: string, route: NavRoute, assignmentId?: string) => {
      const item: NotificationItem = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        description,
        timestamp: 'Baru saja',
        read: false,
        route,
        assignmentId,
      };
      setState((prev) => ({
        ...prev,
        notifications: [item, ...prev.notifications].slice(0, 15),
      }));
    },
    []
  );

  const getNextNomorRegister = useCallback(() => {
    const year = state.tahunAnggaran;
    let maxSeq = 149;
    state.assignments.forEach((a) => {
      const m = a.nomorRegister.match(/PA-\d{4}-(\d+)/);
      if (m) {
        const num = parseInt(m[1], 10);
        if (num > maxSeq) maxSeq = num;
      }
    });
    return `PA-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
  }, [state.assignments, state.tahunAnggaran]);

  const bumpVersion = (current?: string) => {
    if (!current) return 'v1.0';
    const match = current.match(/^v(\d+)\.(\d+)$/);
    if (!match) return 'v1.1';
    return `v${match[1]}.${parseInt(match[2], 10) + 1}`;
  };

  const createOrUpdateAssignment = useCallback(
    (
      data: Omit<AssignmentRecord, 'id' | 'logs' | 'progressPercent' | 'version'> & {
        id?: string;
        version?: string;
      },
      submitDirectly: boolean
    ): AssignmentRecord => {
      const now = formatNowTimestampId();
      const targetStatus: AssignmentStatus = submitDirectly ? 'Diajukan' : 'Draft';
      const newLog = {
        id: `log-${Date.now()}`,
        timestamp: now,
        actor: activeUser.name,
        role: activeUser.roleLabel,
        action: submitDirectly ? 'Mengajukan Usulan' : 'Menyimpan Draft',
        note: submitDirectly
          ? 'Usulan diajukan ke Operator untuk verifikasi administrasi.'
          : 'Draft usulan disimpan untuk penyempurnaan.',
        statusTo: targetStatus,
      };

      const targetId = data.id || `asg-${Date.now()}`;
      const resultRecord: AssignmentRecord = {
        ...data,
        id: targetId,
        status: targetStatus,
        version: data.id
          ? submitDirectly
            ? bumpVersion(data.version)
            : data.version || 'v0.9'
          : submitDirectly
          ? 'v1.0'
          : 'v0.9',
        progressPercent: submitDirectly ? 25 : 10,
        catatanTerakhir: newLog.note,
        logs: [newLog],
      };

      setState((prev) => {
        const existingIdx = data.id
          ? prev.assignments.findIndex((a) => a.id === data.id)
          : -1;

        if (existingIdx >= 0) {
          const existing = prev.assignments[existingIdx];
          const updated: AssignmentRecord = {
            ...existing,
            ...data,
            id: existing.id,
            status: targetStatus,
            version: submitDirectly ? bumpVersion(existing.version) : existing.version,
            progressPercent: submitDirectly ? 25 : 10,
            catatanTerakhir: newLog.note,
            logs: [...existing.logs, newLog],
          };
          const copy = [...prev.assignments];
          copy[existingIdx] = updated;
          return {
            ...prev,
            assignments: copy,
            auditLogs: appendAuditEntry(prev, {
              category: 'Usulan',
              action: submitDirectly ? 'Revisi & Pengajuan Usulan' : 'Memperbarui Draft Usulan',
              targetRef: data.nomorRegister,
              detail: `${data.namaPenugasan} (${data.opdTargets.map((o) => o.opdName).join(', ')}) — versi ${updated.version}.`,
              irban: data.irban,
            }),
          };
        }

        return {
          ...prev,
          assignments: [resultRecord, ...prev.assignments],
          auditLogs: appendAuditEntry(prev, {
            category: 'Usulan',
            action: submitDirectly ? 'Membuat & Mengajukan Usulan' : 'Menyimpan Draft Usulan',
            targetRef: data.nomorRegister,
            detail: `${data.namaPenugasan} (${data.opdTargets.map((o) => o.opdName).join(', ')}).`,
            irban: data.irban,
          }),
        };
      });

      if (submitDirectly) {
        pushNotification(
          'Usulan Baru Diajukan',
          `${data.nomorRegister} — ${data.namaPenugasan} siap diverifikasi.`,
          'verifikasi',
          targetId
        );
      }
      setEditingAssignmentId(null);
      return resultRecord;
    },
    [activeUser, appendAuditEntry, pushNotification]
  );

  const deleteDraft = useCallback(
    (id: string) => {
      setState((prev) => {
        const target = prev.assignments.find((a) => a.id === id);
        return {
          ...prev,
          assignments: prev.assignments.filter((a) => a.id !== id),
          auditLogs: appendAuditEntry(prev, {
            category: 'Usulan',
            action: 'Menghapus Draft Usulan',
            targetRef: target?.nomorRegister || id,
            detail: target
              ? `Draft "${target.namaPenugasan}" dihapus dari daftar usulan.`
              : 'Draft usulan dihapus.',
            irban: target?.irban,
          }),
        };
      });
      showToast('Draft usulan berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast]
  );

  const verifyAssignment = useCallback(
    (
      id: string,
      decision: 'approve' | 'return',
      checklist: VerificationChecklist,
      note: string
    ) => {
      const targetStatus: AssignmentStatus =
        decision === 'approve' ? 'Menunggu Persetujuan Irban' : 'Dikembalikan';
      const now = formatNowTimestampId();

      let nomorRegister = '';
      setState((prev) => {
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          nomorRegister = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          return {
            ...a,
            status: targetStatus,
            version: bumpVersion(a.version),
            verificationChecklist: checklist,
            progressPercent: decision === 'approve' ? 48 : 15,
            catatanTerakhir:
              note.trim() ||
              (decision === 'approve'
                ? 'Lolos verifikasi administrasi.'
                : 'Dikembalikan untuk revisi kelengkapan.'),
            logs: [
              ...a.logs,
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                actor: activeUser.name,
                role: activeUser.roleLabel,
                action:
                  decision === 'approve'
                    ? 'Lolos Verifikasi → Diteruskan ke Irban'
                    : 'Dikembalikan ke Pengusul',
                note:
                  note.trim() ||
                  (decision === 'approve'
                    ? 'Seluruh checklist kelengkapan administrasi terpenuhi.'
                    : 'Perlu perbaikan data usulan.'),
                statusTo: targetStatus,
              },
            ],
          };
        });
        return {
          ...prev,
          assignments: nextAssignments,
          auditLogs: appendAuditEntry(prev, {
            category: 'Verifikasi',
            action:
              decision === 'approve'
                ? 'Verifikasi Administrasi Disetujui'
                : 'Verifikasi Dikembalikan (Revisi)',
            targetRef: nomorRegister || id,
            detail: note.trim() || `${titleRef} — ${decision === 'approve' ? 'Diteruskan ke Irban.' : 'Perlu perbaikan kelengkapan.'}`,
            irban: irbanRef,
          }),
        };
      });

      if (nomorRegister) {
        pushNotification(
          decision === 'approve'
            ? 'Menunggu Persetujuan Irban'
            : 'Usulan Dikembalikan',
          `${nomorRegister} — ${
            decision === 'approve'
              ? 'Lolos verifikasi dan diteruskan ke Irban.'
              : note.trim() || 'Perlu revisi oleh pengusul.'
          }`,
          decision === 'approve' ? 'persetujuan-irban' : 'daftar',
          id
        );
      }
    },
    [activeUser, appendAuditEntry, pushNotification]
  );

  const approveIrban = useCallback(
    (id: string, decision: 'approve' | 'return', note: string) => {
      const targetStatus: AssignmentStatus =
        decision === 'approve' ? 'Menunggu Persetujuan' : 'Dikembalikan';
      const now = formatNowTimestampId();

      let nomorRegister = '';
      setState((prev) => {
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          nomorRegister = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          return {
            ...a,
            status: targetStatus,
            version: bumpVersion(a.version),
            progressPercent: decision === 'approve' ? 65 : 20,
            catatanTerakhir:
              note.trim() ||
              (decision === 'approve'
                ? 'Disetujui Irban, menunggu persetujuan Inspektur Daerah.'
                : 'Dikembalikan oleh Irban untuk perbaikan substansi.'),
            logs: [
              ...a.logs,
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                actor: activeUser.name,
                role: activeUser.roleLabel,
                action: decision === 'approve' ? 'Disetujui Irban' : 'Dikembalikan Irban',
                note:
                  note.trim() ||
                  (decision === 'approve'
                    ? 'Diteruskan ke Inspektur Daerah untuk persetujuan akhir.'
                    : 'Perlu revisi substansi penugasan.'),
                statusTo: targetStatus,
              },
            ],
          };
        });
        return {
          ...prev,
          assignments: nextAssignments,
          auditLogs: appendAuditEntry(prev, {
            category: 'Persetujuan',
            action:
              decision === 'approve'
                ? 'Persetujuan Irban Disetujui'
                : 'Persetujuan Irban Dikembalikan (Revisi)',
            targetRef: nomorRegister || id,
            detail: note.trim() || `${titleRef} — ${decision === 'approve' ? 'Diteruskan ke Inspektur.' : 'Perlu revisi substansi.'}`,
            irban: irbanRef,
          }),
        };
      });

      if (nomorRegister) {
        pushNotification(
          decision === 'approve'
            ? 'Menunggu Persetujuan Inspektur'
            : 'Usulan Dikembalikan Irban',
          `${nomorRegister} telah ditindaklanjuti oleh Irban.`,
          decision === 'approve' ? 'persetujuan-inspektur' : 'daftar',
          id
        );
      }
      showToast(
        decision === 'approve'
          ? `Usulan ${nomorRegister} disetujui Irban dan diteruskan ke Inspektur Daerah.`
          : `Usulan ${nomorRegister} dikembalikan ke Pengusul.`,
        decision === 'approve' ? 'success' : 'info'
      );
    },
    [activeUser, appendAuditEntry, pushNotification, showToast]
  );

  const approveInspektur = useCallback(
    (id: string, decision: 'approve' | 'return', note: string) => {
      const targetStatus: AssignmentStatus =
        decision === 'approve' ? 'Disetujui' : 'Dikembalikan';
      const now = formatNowTimestampId();

      let nomorRegister = '';
      setState((prev) => {
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          nomorRegister = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          return {
            ...a,
            status: targetStatus,
            version: bumpVersion(a.version),
            progressPercent: decision === 'approve' ? 75 : 20,
            catatanTerakhir:
              note.trim() ||
              (decision === 'approve'
                ? 'Disetujui Inspektur Daerah, siap diterbitkan Nomor SP.'
                : 'Dikembalikan oleh Inspektur untuk penyesuaian.'),
            logs: [
              ...a.logs,
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                actor: activeUser.name,
                role: activeUser.roleLabel,
                action: decision === 'approve' ? 'Disetujui Inspektur' : 'Dikembalikan Inspektur',
                note:
                  note.trim() ||
                  (decision === 'approve'
                    ? 'Lanjut ke administrasi penerbitan Nomor Surat Perintah.'
                    : 'Mohon sesuaikan jadwal atau susunan tim.'),
                statusTo: targetStatus,
              },
            ],
          };
        });
        return {
          ...prev,
          assignments: nextAssignments,
          auditLogs: appendAuditEntry(prev, {
            category: 'Persetujuan',
            action:
              decision === 'approve'
                ? 'Persetujuan Inspektur Disetujui'
                : 'Persetujuan Inspektur Dikembalikan (Revisi)',
            targetRef: nomorRegister || id,
            detail: note.trim() || `${titleRef} — ${decision === 'approve' ? 'Siap diterbitkan Nomor SP.' : 'Perlu penyesuaian.'}`,
            irban: irbanRef,
          }),
        };
      });

      if (nomorRegister) {
        pushNotification(
          decision === 'approve' ? 'Siap Terbit Nomor SP' : 'Usulan Dikembalikan Inspektur',
          `${nomorRegister} — ${
            decision === 'approve' ? 'Siap diterbitkan Nomor SP.' : 'Perlu perbaikan.'
          }`,
          decision === 'approve' ? 'nomor-sp' : 'daftar',
          id
        );
      }
      showToast(
        decision === 'approve'
          ? `Usulan ${nomorRegister} disetujui Inspektur Daerah dan siap diterbitkan Nomor SP.`
          : `Usulan ${nomorRegister} dikembalikan ke Pengusul.`,
        decision === 'approve' ? 'success' : 'info'
      );
    },
    [activeUser, appendAuditEntry, pushNotification, showToast]
  );

  const issueNomorSp = useCallback(
    (id: string, customNomorSp?: string, tanggalSp?: string): string => {
      const nextSeq = state.settings.nomorSpTerakhir + 1;
      const generatedSp =
        customNomorSp?.trim() ||
        formatSpNumber(
          state.settings.kodeKlasifikasiSp,
          nextSeq,
          state.settings.prefixNomorSp,
          state.tahunAnggaran
        );
      const tgl = tanggalSp || new Date().toISOString().slice(0, 10);
      const now = formatNowTimestampId();

      let nomorRegister = '';
      setState((prev) => {
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          nomorRegister = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          return {
            ...a,
            status: 'Diterbitkan' as AssignmentStatus,
            nomorSp: generatedSp,
            tanggalSp: tgl,
            version: 'v2.0',
            progressPercent: 85,
            catatanTerakhir: `Nomor SP ${generatedSp} diterbitkan resmi.`,
            logs: [
              ...a.logs,
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                actor: activeUser.name,
                role: activeUser.roleLabel,
                action: 'Penerbitan Nomor SP',
                note: `Nomor SP resmi diterbitkan: ${generatedSp}.`,
                statusTo: 'Diterbitkan' as AssignmentStatus,
              },
            ],
          };
        });
        return {
          ...prev,
          settings: {
            ...prev.settings,
            nomorSpTerakhir: customNomorSp?.trim()
              ? prev.settings.nomorSpTerakhir
              : prev.settings.nomorSpTerakhir + 1,
          },
          assignments: nextAssignments,
          auditLogs: appendAuditEntry(prev, {
            category: 'Nomor SP',
            action: 'Menerbitkan Nomor SP',
            targetRef: nomorRegister || id,
            detail: `Nomor SP resmi diterbitkan: ${generatedSp} (tgl. ${tgl}) untuk ${titleRef}.`,
            irban: irbanRef,
          }),
        };
      });

      pushNotification(
        'Nomor SP Diterbitkan',
        `${nomorRegister} resmi memperoleh SP ${generatedSp}. Siap generate dokumen.`,
        'generator',
        id
      );
      showToast(`Nomor SP ${generatedSp} berhasil diterbitkan untuk ${nomorRegister}.`, 'success');
      return generatedSp;
    },
    [activeUser, appendAuditEntry, pushNotification, showToast, state.settings, state.tahunAnggaran]
  );

  const updateMonitoringProgress = useCallback(
    (id: string, progress: number, markDone: boolean, note?: string) => {
      const clamped = Math.max(0, Math.min(100, progress));
      const now = formatNowTimestampId();
      setState((prev) => {
        let targetReg = id;
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          targetReg = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          const nextStatus: AssignmentStatus = markDone || clamped === 100 ? 'Selesai' : a.status;
          return {
            ...a,
            progressPercent: markDone ? 100 : clamped,
            status: nextStatus,
            catatanTerakhir: note?.trim() || a.catatanTerakhir,
            logs: markDone
              ? [
                  ...a.logs,
                  {
                    id: `log-${Date.now()}`,
                    timestamp: now,
                    actor: activeUser.name,
                    role: activeUser.roleLabel,
                    action: 'Penugasan Selesai',
                    note: note?.trim() || 'Laporan hasil pengawasan selesai dan diarsipkan.',
                    statusTo: 'Selesai' as AssignmentStatus,
                  },
                ]
              : a.logs,
          };
        });
        return {
          ...prev,
          assignments: nextAssignments,
          auditLogs: markDone
            ? appendAuditEntry(prev, {
                category: 'Monitoring',
                action: 'Menandai Penugasan Selesai',
                targetRef: targetReg,
                detail: note?.trim() || `${titleRef} mencapai realisasi 100% dan ditandai selesai.`,
                irban: irbanRef,
              })
            : prev.auditLogs,
        };
      });
      showToast(
        markDone
          ? 'Penugasan ditandai selesai dan siap diarsipkan.'
          : `Progres pelaksanaan diperbarui menjadi ${clamped}%.`,
        'success'
      );
    },
    [activeUser, appendAuditEntry, showToast]
  );

  const generateDocument = useCallback(
    async (
      assignmentId: string,
      docTypeIndex: number,
      autoDownload = true
    ): Promise<GeneratedDocument | null> => {
      const assignment = state.assignments.find((a) => a.id === assignmentId);
      const template = state.docTemplates.find((t) => t.index === docTypeIndex);
      if (!assignment || !template) return null;

      const existingCount = state.documents.filter(
        (d) => d.assignmentId === assignmentId && d.docTypeIndex === docTypeIndex
      ).length;
      const versionNum = existingCount + 1;
      const safeSlug = template.shortName.replace(/\s+/g, '_');
      const fileName = `${safeSlug}_${assignment.nomorRegister}_v${versionNum}.docx`;
      const folderPath = `${state.settings.autoArchiveDrivePath}/${assignment.tahunAnggaran}/${assignment.nomorRegister}/`;

      let sizeLabel = '38 KB';
      let createdBlob: Blob | null = null;
      try {
        if (autoDownload) {
          createdBlob = await generateAndDownloadDocx(
            assignment,
            template.name,
            fileName,
            state.settings,
            template
          );
          sizeLabel = `${Math.max(12, Math.round(createdBlob.size / 1024))} KB`;
        }
      } catch {
        showToast('Gagal mengunduh file DOCX, namun metadata tersimpan.', 'danger');
      }

      if (createdBlob && driveConnected && state.settings.gdriveAutoUpload) {
        const token = await getAccessToken();
        if (token) {
          try {
            const folder = await findOrCreateFolder(
              token,
              state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
            );
            await uploadBlobToDrive(
              token,
              createdBlob,
              fileName,
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              folder.id
            );
            showToast(`${fileName} otomatis tersimpan ke Google Drive.`, 'success');
          } catch {
            showToast('Dokumen terunduh lokal, namun upload otomatis ke Drive gagal.', 'info');
          }
        }
      }

      const newDoc: GeneratedDocument = {
        id: `doc-${Date.now()}-${docTypeIndex}`,
        assignmentId,
        nomorRegister: assignment.nomorRegister,
        docTypeIndex,
        docTypeName: template.name,
        fileName,
        templateVersion: template.templateVersion,
        generatedAt: formatNowTimestampId(),
        version: `v${versionNum}.0`,
        folderPath,
        sizeLabel,
      };

      setState((prev) => ({
        ...prev,
        documents: [newDoc, ...prev.documents],
        auditLogs: appendAuditEntry(prev, {
          category: 'Dokumen',
          action: 'Membuat Dokumen DOCX',
          targetRef: assignment.nomorRegister,
          detail: `Dokumen ${template.name} (${fileName}) dibuat.`,
          irban: assignment.irban,
        }),
      }));

      return newDoc;
    },
    [
      appendAuditEntry,
      driveConnected,
      showToast,
      state.assignments,
      state.docTemplates,
      state.documents,
      state.settings,
    ]
  );

  const generateAllDocuments = useCallback(
    async (assignmentId: string): Promise<number> => {
      const assignment = state.assignments.find((a) => a.id === assignmentId);
      if (!assignment) return 0;

      const activeTemplates = state.docTemplates.filter((tpl) => tpl.enabled);
      const created: GeneratedDocument[] = [];
      for (const tpl of activeTemplates) {
        const existingCount = state.documents.filter(
          (d) => d.assignmentId === assignmentId && d.docTypeIndex === tpl.index
        ).length;
        const versionNum = existingCount + 1;
        const safeSlug = tpl.shortName.replace(/\s+/g, '_');
        const fileName = `${safeSlug}_${assignment.nomorRegister}_v${versionNum}.docx`;
        const folderPath = `${state.settings.autoArchiveDrivePath}/${assignment.tahunAnggaran}/${assignment.nomorRegister}/`;

        created.push({
          id: `doc-${Date.now()}-${tpl.index}-${Math.random().toString(36).slice(2, 5)}`,
          assignmentId,
          nomorRegister: assignment.nomorRegister,
          docTypeIndex: tpl.index,
          docTypeName: tpl.name,
          fileName,
          templateVersion: tpl.templateVersion,
          generatedAt: formatNowTimestampId(),
          version: `v${versionNum}.0`,
          folderPath,
          sizeLabel: `${32 + tpl.index * 2} KB`,
        });
      }

      // Download a master SP DOCX so the user receives a real file right away
      try {
        const spTpl = state.docTemplates.find((t) => t.index === 2);
        await generateAndDownloadDocx(
          assignment,
          `Paket Dokumen Penugasan APIP (${activeTemplates.length} Dokumen)`,
          `Paket_Lengkap_${assignment.nomorRegister}.docx`,
          state.settings,
          spTpl
        );
      } catch {
        // Metadata still created
      }

      setState((prev) => ({
        ...prev,
        documents: [...created.reverse(), ...prev.documents],
      }));

      return created.length;
    },
    [state.assignments, state.docTemplates, state.documents, state.settings]
  );

  const downloadDocument = useCallback(
    async (doc: GeneratedDocument) => {
      const assignment = state.assignments.find((a) => a.id === doc.assignmentId);
      if (!assignment) {
        showToast('Data penugasan sumber tidak ditemukan.', 'danger');
        return;
      }
      const tpl = state.docTemplates.find((t) => t.index === doc.docTypeIndex);
      await generateAndDownloadDocx(assignment, doc.docTypeName, doc.fileName, state.settings, tpl);
      showToast(`Mengunduh ${doc.fileName}...`, 'success');
    },
    [showToast, state.assignments, state.docTemplates, state.settings]
  );

  const addMasterOpd = useCallback(
    (opd: Omit<MasterOpd, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterOpd: [{ ...opd, id: `opd-${Date.now()}` }, ...prev.masterOpd],
      }));
      showToast(`${opd.kategori} "${opd.nama}" berhasil ditambahkan.`, 'success');
    },
    [showToast]
  );

  const updateMasterOpd = useCallback(
    (id: string, opd: Omit<MasterOpd, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterOpd: prev.masterOpd.map((o) => (o.id === id ? { ...opd, id } : o)),
      }));
      showToast(`${opd.kategori} "${opd.nama}" berhasil diperbarui.`, 'success');
    },
    [showToast]
  );

  const importMasterOpd = useCallback(
    (
      items: Omit<MasterOpd, 'id'>[],
      mode: 'append' | 'replace',
      replaceCategory?: AuditiCategory
    ) => {
      let added = 0;
      let updated = 0;
      const baseStamp = Date.now();

      if (mode === 'replace') {
        const nextImported: MasterOpd[] = items.map((item, idx) => ({
          ...item,
          id: `opd-imp-${baseStamp}-${idx}`,
        }));
        added = nextImported.length;
        if (replaceCategory) {
          setState((prev) => ({
            ...prev,
            masterOpd: [
              ...nextImported,
              ...prev.masterOpd.filter((o) => o.kategori !== replaceCategory),
            ],
          }));
        } else {
          setState((prev) => ({ ...prev, masterOpd: nextImported }));
        }
      } else {
        const existingCopy = [...state.masterOpd];
        items.forEach((item, idx) => {
          const itemNpsn = (item.npsn || '').trim().toLowerCase();
          const itemKode = (item.kode || '').trim().toLowerCase();
          const itemNama = item.nama.trim().toLowerCase();
          const itemKec = (item.kecamatan || '').trim().toLowerCase();

          const matchIdx = existingCopy.findIndex((e) => {
            const eNpsn = (e.npsn || '').trim().toLowerCase();
            const eKode = (e.kode || '').trim().toLowerCase();

            // Jika kedua entitas memiliki NPSN, cocokkan hanya berdasarkan NPSN agar nama sama di desa/kecamatan berbeda tidak saling menimpa
            if (itemNpsn && eNpsn) {
              return eNpsn === itemNpsn;
            }
            if (itemNpsn && eKode === itemNpsn) {
              return true;
            }
            if (itemKode && eKode && eKode === itemKode) {
              return true;
            }
            if (itemNpsn && eNpsn !== itemNpsn) {
              return false;
            }
            const eKec = (e.kecamatan || '').trim().toLowerCase();
            const sameScope =
              e.kategori === item.kategori &&
              e.nama.trim().toLowerCase() === itemNama &&
              (!itemKec || !eKec || itemKec === eKec);
            return sameScope;
          });
          if (matchIdx >= 0) {
            existingCopy[matchIdx] = { ...existingCopy[matchIdx], ...item };
            updated += 1;
          } else {
            existingCopy.unshift({ ...item, id: `opd-imp-${baseStamp}-${idx}` });
            added += 1;
          }
        });
        setState((prev) => ({ ...prev, masterOpd: existingCopy }));
      }

      showToast(
        mode === 'replace'
          ? replaceCategory
            ? `Berhasil mengganti data ${replaceCategory} dengan ${added} entitas.`
            : `Berhasil mengganti data dengan ${added} entitas auditi.`
          : `Import selesai: ${added} data baru ditambahkan, ${updated} diperbarui.`,
        'success'
      );
      return { added, updated };
    },
    [showToast, state.masterOpd]
  );

  const restoreDefaultOpdCategories = useCallback(
    (categories: AuditiCategory[]) => {
      if (categories.length === 0) return 0;
      const result = mergeMissingSeedOpd(state.masterOpd, categories);
      if (result.restoredCount > 0) {
        setState((prev) => ({ ...prev, masterOpd: result.next }));
        showToast(
          `Berhasil memulihkan ${result.restoredCount} data bawaan (${result.restoredCategories.join(', ')}) tanpa menghapus data lainnya.`,
          'success'
        );
      } else {
        showToast(
          `Data bawaan untuk ${categories.join(', ')} sudah lengkap di daftar.`,
          'info'
        );
      }
      return result.restoredCount;
    },
    [showToast, state.masterOpd]
  );

  const syncMasterOpdPenanggungJawab = useCallback(() => {
    const result = applyOfficialPenanggungJawab(state.masterOpd);
    if (result.updatedCount > 0) {
      setState((prev) => ({
        ...prev,
        masterOpd: result.next,
      }));
      showToast(
        `Berhasil menyesuaikan Penanggung Jawab untuk ${result.updatedCount} entitas sesuai OPD, BUMD, dan lokasi Kecamatan.`,
        'success'
      );
    } else {
      showToast(
        'Seluruh entitas sudah sesuai dengan pemetaan Penanggung Jawab resmi.',
        'info'
      );
    }
    return result.updatedCount;
  }, [showToast, state.masterOpd]);

  const deleteMasterOpd = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        masterOpd: prev.masterOpd.filter((o) => o.id !== id),
      }));
      showToast('Data entitas berhasil dihapus.', 'info');
    },
    [showToast]
  );

  const addMasterPegawai = useCallback(
    (peg: Omit<MasterPegawai, 'id'>) => {
      setState((prev) => {
        const nextPegawai = [{ ...peg, id: `peg-${Date.now()}` }, ...prev.masterPegawai];
        return {
          ...prev,
          masterPegawai: nextPegawai,
          masterPenanggungJawab: syncPenanggungJawabFromPegawai(
            prev.masterPenanggungJawab,
            nextPegawai
          ).next,
          masterJabatan: syncJabatanFromPegawai(prev.masterJabatan, nextPegawai).next,
          masterPangkat: syncPangkatFromPegawai(prev.masterPangkat, nextPegawai).next,
          userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, nextPegawai, {
            activeUserId: prev.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next,
        };
      });
      showToast(`Pegawai "${peg.nama}" berhasil ditambahkan.`, 'success');
    },
    [showToast]
  );

  const updateMasterPegawai = useCallback(
    (id: string, peg: Omit<MasterPegawai, 'id'>) => {
      setState((prev) => {
        const nextPegawai = prev.masterPegawai.map((p) => (p.id === id ? { ...peg, id } : p));
        return {
          ...prev,
          masterPegawai: nextPegawai,
          masterPenanggungJawab: syncPenanggungJawabFromPegawai(
            prev.masterPenanggungJawab,
            nextPegawai
          ).next,
          masterJabatan: syncJabatanFromPegawai(prev.masterJabatan, nextPegawai).next,
          masterPangkat: syncPangkatFromPegawai(prev.masterPangkat, nextPegawai).next,
          userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, nextPegawai, {
            activeUserId: prev.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next,
        };
      });
      showToast(`Data pegawai "${peg.nama}" berhasil diperbarui.`, 'success');
    },
    [showToast]
  );

  const importMasterPegawai = useCallback(
    (items: Omit<MasterPegawai, 'id'>[], mode: 'append' | 'replace') => {
      let added = 0;
      let updated = 0;
      const baseStamp = Date.now();

      if (mode === 'replace') {
        const nextList: MasterPegawai[] = items.map((item, idx) => ({
          ...item,
          id: `peg-imp-${baseStamp}-${idx}`,
        }));
        added = nextList.length;
        setState((prev) => {
          const nextUsers = syncUserProfilesFromPegawai(prev.userProfiles, nextList, {
            activeUserId: prev.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next;
          return {
            ...prev,
            masterPegawai: nextList,
            masterPenanggungJawab: syncPenanggungJawabFromPegawai(
              prev.masterPenanggungJawab,
              nextList
            ).next,
            masterJabatan: syncJabatanFromPegawai(prev.masterJabatan, nextList).next,
            masterPangkat: syncPangkatFromPegawai(prev.masterPangkat, nextList).next,
            userProfiles: nextUsers,
            activeUserId: nextUsers.some((u) => u.id === prev.activeUserId)
              ? prev.activeUserId
              : nextUsers[0]?.id || prev.activeUserId,
          };
        });
      } else {
        const existingCopy = [...state.masterPegawai];
        items.forEach((item, idx) => {
          const cleanNip = item.nip.replace(/\s+/g, '');
          const matchIdx = existingCopy.findIndex(
            (e) => e.nip.replace(/\s+/g, '') === cleanNip
          );
          if (matchIdx >= 0) {
            existingCopy[matchIdx] = { ...existingCopy[matchIdx], ...item };
            updated += 1;
          } else {
            existingCopy.unshift({ ...item, id: `peg-imp-${baseStamp}-${idx}` });
            added += 1;
          }
        });
        setState((prev) => ({
          ...prev,
          masterPegawai: existingCopy,
          masterPenanggungJawab: syncPenanggungJawabFromPegawai(
            prev.masterPenanggungJawab,
            existingCopy
          ).next,
          masterJabatan: syncJabatanFromPegawai(prev.masterJabatan, existingCopy).next,
          masterPangkat: syncPangkatFromPegawai(prev.masterPangkat, existingCopy).next,
          userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, existingCopy, {
            activeUserId: prev.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next,
        }));
      }

      showToast(
        mode === 'replace'
          ? `Berhasil mengganti data dengan ${added} pegawai APIP.`
          : `Import selesai: ${added} pegawai baru ditambahkan, ${updated} diperbarui.`,
        'success'
      );
      return { added, updated };
    },
    [showToast, state.masterPegawai]
  );

  const togglePegawaiAktif = useCallback((id: string) => {
    setState((prev) => {
      const nextPegawai = prev.masterPegawai.map((p) =>
        p.id === id ? { ...p, aktif: !p.aktif } : p
      );
      return {
        ...prev,
        masterPegawai: nextPegawai,
        masterPenanggungJawab: syncPenanggungJawabFromPegawai(
          prev.masterPenanggungJawab,
          nextPegawai
        ).next,
        userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, nextPegawai, {
          activeUserId: prev.activeUserId,
          fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
        }).next,
      };
    });
  }, []);

  const deleteMasterPegawai = useCallback(
    (id: string) => {
      setState((prev) => {
        const nextPegawai = prev.masterPegawai.filter((p) => p.id !== id);
        const nextUsers = syncUserProfilesFromPegawai(prev.userProfiles, nextPegawai, {
          activeUserId: prev.activeUserId,
          fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
        }).next;
        return {
          ...prev,
          masterPegawai: nextPegawai,
          userProfiles: nextUsers,
          activeUserId: nextUsers.some((u) => u.id === prev.activeUserId)
            ? prev.activeUserId
            : nextUsers[0]?.id || prev.activeUserId,
        };
      });
      showToast('Data pegawai berhasil dihapus.', 'info');
    },
    [showToast]
  );

  const addMasterJenisPengawasan = useCallback(
    (item: Omit<MasterJenisPengawasan, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterJenisPengawasan: [
          { ...item, id: `jns-${Date.now()}` },
          ...prev.masterJenisPengawasan,
        ],
      }));
      showToast(`Jenis pengawasan "${item.nama}" berhasil ditambahkan.`, 'success');
    },
    [showToast]
  );

  const updateMasterJenisPengawasan = useCallback(
    (id: string, item: Omit<MasterJenisPengawasan, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterJenisPengawasan: prev.masterJenisPengawasan.map((j) =>
          j.id === id ? { ...item, id } : j
        ),
      }));
      showToast(`Jenis pengawasan "${item.nama}" berhasil diperbarui.`, 'success');
    },
    [showToast]
  );

  const importMasterJenisPengawasan = useCallback(
    (items: Omit<MasterJenisPengawasan, 'id'>[], mode: 'append' | 'replace') => {
      let added = 0;
      let updated = 0;
      const baseStamp = Date.now();

      if (mode === 'replace') {
        const nextList: MasterJenisPengawasan[] = items.map((item, idx) => ({
          ...item,
          id: `jns-imp-${baseStamp}-${idx}`,
        }));
        added = nextList.length;
        setState((prev) => ({ ...prev, masterJenisPengawasan: nextList }));
      } else {
        const existingCopy = [...state.masterJenisPengawasan];
        items.forEach((item, idx) => {
          const matchIdx = existingCopy.findIndex(
            (e) =>
              (item.kode && e.kode.toLowerCase() === item.kode.toLowerCase()) ||
              e.nama.toLowerCase() === item.nama.toLowerCase()
          );
          if (matchIdx >= 0) {
            existingCopy[matchIdx] = { ...existingCopy[matchIdx], ...item };
            updated += 1;
          } else {
            existingCopy.unshift({ ...item, id: `jns-imp-${baseStamp}-${idx}` });
            added += 1;
          }
        });
        setState((prev) => ({ ...prev, masterJenisPengawasan: existingCopy }));
      }

      showToast(
        mode === 'replace'
          ? `Berhasil mengganti data dengan ${added} jenis pengawasan.`
          : `Import selesai: ${added} jenis baru ditambahkan, ${updated} diperbarui.`,
        'success'
      );
      return { added, updated };
    },
    [showToast, state.masterJenisPengawasan]
  );

  const toggleJenisPengawasanAktif = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      masterJenisPengawasan: prev.masterJenisPengawasan.map((j) =>
        j.id === id ? { ...j, aktif: !j.aktif } : j
      ),
    }));
  }, []);

  const deleteMasterJenisPengawasan = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        masterJenisPengawasan: prev.masterJenisPengawasan.filter((j) => j.id !== id),
      }));
      showToast('Jenis pengawasan berhasil dihapus.', 'info');
    },
    [showToast]
  );

  const addMasterPenanggungJawab = useCallback(
    (pj: Omit<MasterPenanggungJawab, 'id'>) => {
      const item: MasterPenanggungJawab = {
        ...pj,
        id: `pj-${Date.now()}`,
      };
      setState((prev) => {
        const nextPj = normalizePenanggungJawabOrder([...prev.masterPenanggungJawab, item]);
        const saved = nextPj.find((x) => x.id === item.id) || item;
        return {
          ...prev,
          masterPenanggungJawab: nextPj,
          auditLogs: appendAuditEntry(prev, {
            category: 'Master Data',
            action: 'Menambah Penanggung Jawab',
            targetRef: saved.kode,
            detail: `Unit Penanggung Jawab ${saved.nama} (${saved.pejabatNama}) ditambahkan.`,
          }),
        };
      });
      showToast(`Penanggung Jawab "${item.nama}" berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateMasterPenanggungJawab = useCallback(
    (id: string, pj: Omit<MasterPenanggungJawab, 'id'>) => {
      setState((prev) => {
        const nextPj = normalizePenanggungJawabOrder(
          prev.masterPenanggungJawab.map((item) => (item.id === id ? { ...pj, id } : item))
        );
        const saved = nextPj.find((x) => x.id === id);
        return {
          ...prev,
          masterPenanggungJawab: nextPj,
          auditLogs: appendAuditEntry(prev, {
            category: 'Master Data',
            action: 'Memperbarui Penanggung Jawab',
            targetRef: saved?.kode || pj.kode,
            detail: `Data unit Penanggung Jawab ${pj.nama} (${pj.pejabatNama}) diperbarui.`,
          }),
        };
      });
      showToast(`Penanggung Jawab "${pj.nama}" berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const togglePenanggungJawabAktif = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      masterPenanggungJawab: prev.masterPenanggungJawab.map((item) =>
        item.id === id ? { ...item, aktif: !item.aktif } : item
      ),
    }));
  }, []);

  const deleteMasterPenanggungJawab = useCallback(
    (id: string) => {
      const target = state.masterPenanggungJawab.find((item) => item.id === id);
      setState((prev) => ({
        ...prev,
        masterPenanggungJawab: normalizePenanggungJawabOrder(
          prev.masterPenanggungJawab.filter((item) => item.id !== id)
        ),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menghapus Penanggung Jawab',
          targetRef: target?.kode || id,
          detail: `Unit Penanggung Jawab ${target?.nama || id} dihapus dari Master Data.`,
        }),
      }));
      showToast('Data Penanggung Jawab berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast, state.masterPenanggungJawab]
  );

  const syncPenanggungJawabPejabat = useCallback(() => {
    const result = syncPenanggungJawabFromPegawai(
      state.masterPenanggungJawab,
      state.masterPegawai
    );
    if (result.updatedCount > 0) {
      setState((prev) => ({
        ...prev,
        masterPenanggungJawab: result.next,
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Sinkronisasi Pejabat Penanggung Jawab',
          detail: `${result.updatedCount} dari ${result.matchedCount} unit Penanggung Jawab diperbarui dari Data Pegawai APIP berdasarkan Jabatan.`,
        }),
      }));
      showToast(
        `Berhasil menyesuaikan Pejabat & NIP untuk ${result.updatedCount} unit Penanggung Jawab dari Data Pegawai APIP.`,
        'success'
      );
    } else if (result.matchedCount > 0) {
      showToast(
        `Seluruh ${result.matchedCount} unit yang cocok sudah sesuai dengan Data Pegawai APIP.`,
        'info'
      );
    } else {
      showToast(
        'Belum ada Jabatan di Data Pegawai APIP yang cocok dengan unit Penanggung Jawab.',
        'info'
      );
    }
    return result.updatedCount;
  }, [appendAuditEntry, showToast, state.masterPegawai, state.masterPenanggungJawab]);

  const addMasterJabatan = useCallback(
    (jab: Omit<MasterJabatan, 'id'>) => {
      const item: MasterJabatan = { ...jab, id: `jab-${Date.now()}` };
      setState((prev) => ({
        ...prev,
        masterJabatan: [...prev.masterJabatan, item],
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menambah Jabatan',
          targetRef: item.kode,
          detail: `Jabatan "${item.nama}" (${item.kelompok}) ditambahkan ke Master Data.`,
        }),
      }));
      showToast(`Jabatan "${item.nama}" berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateMasterJabatan = useCallback(
    (id: string, jab: Omit<MasterJabatan, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterJabatan: prev.masterJabatan.map((item) => (item.id === id ? { ...jab, id } : item)),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Memperbarui Jabatan',
          targetRef: jab.kode,
          detail: `Data jabatan "${jab.nama}" (${jab.kelompok}) diperbarui.`,
        }),
      }));
      showToast(`Jabatan "${jab.nama}" berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const toggleJabatanAktif = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      masterJabatan: prev.masterJabatan.map((item) =>
        item.id === id ? { ...item, aktif: !item.aktif } : item
      ),
    }));
  }, []);

  const deleteMasterJabatan = useCallback(
    (id: string) => {
      const target = state.masterJabatan.find((item) => item.id === id);
      setState((prev) => ({
        ...prev,
        masterJabatan: prev.masterJabatan.filter((item) => item.id !== id),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menghapus Jabatan',
          targetRef: target?.kode || id,
          detail: `Jabatan "${target?.nama || id}" dihapus dari Master Data.`,
        }),
      }));
      showToast('Data jabatan berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast, state.masterJabatan]
  );

  const addMasterPangkat = useCallback(
    (pkt: Omit<MasterPangkat, 'id'>) => {
      const item: MasterPangkat = { ...pkt, id: `pkt-${Date.now()}` };
      setState((prev) => ({
        ...prev,
        masterPangkat: [...prev.masterPangkat, item],
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menambah Pangkat',
          targetRef: item.kode,
          detail: `Pangkat "${item.pangkat} (${item.golongan})" ditambahkan ke Master Data.`,
        }),
      }));
      showToast(`Pangkat "${item.pangkat} (${item.golongan})" berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateMasterPangkat = useCallback(
    (id: string, pkt: Omit<MasterPangkat, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterPangkat: prev.masterPangkat.map((item) => (item.id === id ? { ...pkt, id } : item)),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Memperbarui Pangkat',
          targetRef: pkt.kode,
          detail: `Data pangkat "${pkt.pangkat} (${pkt.golongan})" diperbarui.`,
        }),
      }));
      showToast(`Pangkat "${pkt.pangkat} (${pkt.golongan})" berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const togglePangkatAktif = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      masterPangkat: prev.masterPangkat.map((item) =>
        item.id === id ? { ...item, aktif: !item.aktif } : item
      ),
    }));
  }, []);

  const deleteMasterPangkat = useCallback(
    (id: string) => {
      const target = state.masterPangkat.find((item) => item.id === id);
      setState((prev) => ({
        ...prev,
        masterPangkat: prev.masterPangkat.filter((item) => item.id !== id),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menghapus Pangkat',
          targetRef: target?.kode || id,
          detail: `Pangkat "${target ? `${target.pangkat} (${target.golongan})` : id}" dihapus dari Master Data.`,
        }),
      }));
      showToast('Data pangkat berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast, state.masterPangkat]
  );

  const syncJabatanWithPegawai = useCallback(() => {
    const result = syncJabatanFromPegawai(state.masterJabatan, state.masterPegawai);
    if (result.addedCount > 0) {
      setState((prev) => ({
        ...prev,
        masterJabatan: result.next,
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Sinkronisasi Master Jabatan',
          detail: `${result.addedCount} data jabatan ditambahkan atau disesuaikan kelompoknya dari Data Pegawai APIP.`,
        }),
      }));
      showToast(
        `Berhasil menyinkronkan ${result.addedCount} data jabatan dari Data Pegawai APIP.`,
        'success'
      );
    } else {
      showToast('Seluruh nama dan kelompok jabatan dari Data Pegawai APIP sudah sesuai.', 'info');
    }
    return result.addedCount;
  }, [appendAuditEntry, showToast, state.masterJabatan, state.masterPegawai]);

  const syncPangkatWithPegawai = useCallback(() => {
    const result = syncPangkatFromPegawai(state.masterPangkat, state.masterPegawai);
    if (result.addedCount > 0) {
      setState((prev) => ({
        ...prev,
        masterPangkat: result.next,
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Sinkronisasi Master Pangkat',
          detail: `${result.addedCount} pangkat/golongan baru ditambahkan dari Data Pegawai APIP.`,
        }),
      }));
      showToast(
        `Berhasil menambahkan ${result.addedCount} pangkat/golongan baru dari Data Pegawai APIP.`,
        'success'
      );
    } else {
      showToast(
        'Seluruh pangkat & golongan di Data Pegawai APIP sudah ada di Master Pangkat.',
        'info'
      );
    }
    return result.addedCount;
  }, [appendAuditEntry, showToast, state.masterPangkat, state.masterPegawai]);

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      setState((prev) => ({
        ...prev,
        settings: normalizeSettings({ ...prev.settings, ...partial }),
        auditLogs: appendAuditEntry(prev, {
          category: 'Pengaturan',
          action: 'Memperbarui Pengaturan Sistem',
          detail: 'Identitas instansi, tahun anggaran, atau konfigurasi dokumen diperbarui.',
        }),
      }));
      showToast('Pengaturan sistem berhasil disimpan.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const buildFullBackupPayload = useCallback((): BackupPayload => {
    return {
      version: '1.1',
      appName: 'PENUGASAN APIP SUMEDANG',
      exportedAt: new Date().toISOString(),
      data: {
        assignments: state.assignments,
        documents: state.documents,
        masterOpd: state.masterOpd,
        masterPegawai: state.masterPegawai,
        masterJenisPengawasan: state.masterJenisPengawasan,
        masterPenanggungJawab: state.masterPenanggungJawab,
        masterJabatan: state.masterJabatan,
        masterPangkat: state.masterPangkat,
        settings: state.settings,
        notifications: state.notifications,
        activeUserId: state.activeUserId,
        tahunAnggaran: state.tahunAnggaran,
        userProfiles: state.userProfiles,
        rolePermissions: state.rolePermissions,
        auditLogs: state.auditLogs,
        docTemplates: state.docTemplates,
      },
    };
  }, [state]);

  const makeBackupFileName = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(
      now.getHours()
    )}${pad(now.getMinutes())}`;
    return `Backup_APIP_Sumedang_${stamp}.json`;
  };

  const downloadFullBackup = useCallback(() => {
    const payload = buildFullBackupPayload();
    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const fileName = makeBackupFileName();
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Backup keseluruhan berhasil diunduh (${fileName}).`, 'success');
  }, [buildFullBackupPayload, showToast]);

  const restoreFullBackup = useCallback(
    (rawData: Partial<PersistedState>) => {
      const normalizedSettings = normalizeSettings(rawData.settings);
      const nextAssignments = Array.isArray(rawData.assignments)
        ? rawData.assignments
        : state.assignments;
      const nextDocuments = Array.isArray(rawData.documents)
        ? rawData.documents
        : state.documents;
      const nextMasterOpd = Array.isArray(rawData.masterOpd)
        ? rawData.masterOpd.map((o) => normalizeMasterOpd(o))
        : state.masterOpd;
      const nextMasterPegawai = Array.isArray(rawData.masterPegawai)
        ? rawData.masterPegawai
        : state.masterPegawai;
      const nextMasterJenis = Array.isArray(rawData.masterJenisPengawasan)
        ? rawData.masterJenisPengawasan
        : INITIAL_MASTER_JENIS_PENGAWASAN;
      const nextMasterPj = normalizePenanggungJawabOrder(
        Array.isArray(rawData.masterPenanggungJawab) && rawData.masterPenanggungJawab.length > 0
          ? ensureCanonicalPenanggungJawab(
              rawData.masterPenanggungJawab,
              INITIAL_MASTER_PENANGGUNG_JAWAB
            )
          : INITIAL_MASTER_PENANGGUNG_JAWAB
      );
      const nextMasterJabatan =
        Array.isArray(rawData.masterJabatan) && rawData.masterJabatan.length > 0
          ? rawData.masterJabatan
          : INITIAL_MASTER_JABATAN;
      const nextMasterPangkat =
        Array.isArray(rawData.masterPangkat) && rawData.masterPangkat.length > 0
          ? rawData.masterPangkat
          : INITIAL_MASTER_PANGKAT;
      const nextNotifications = Array.isArray(rawData.notifications)
        ? rawData.notifications
        : [];
      const nextUserProfiles = syncUserProfilesFromPegawai(
        normalizeUserProfiles(rawData.userProfiles),
        nextMasterPegawai,
        {
          activeUserId: state.activeUserId,
          fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
        }
      ).next;
      const nextRolePermissions = normalizeRolePermissions(rawData.rolePermissions);
      const nextAuditLogs = Array.isArray(rawData.auditLogs)
        ? rawData.auditLogs.slice(0, MAX_AUDIT_LOGS)
        : state.auditLogs;
      const nextDocTemplates = normalizeDocTemplates(rawData.docTemplates);
      const nextUserId =
        rawData.activeUserId && nextUserProfiles.some((u) => u.id === rawData.activeUserId)
          ? rawData.activeUserId
          : nextUserProfiles[0].id;
      const nextTahun =
        typeof rawData.tahunAnggaran === 'number' && Number.isFinite(rawData.tahunAnggaran)
          ? rawData.tahunAnggaran
          : normalizedSettings.defaultTahunAnggaran;

      const restored: PersistedState = {
        assignments: nextAssignments,
        documents: nextDocuments,
        masterOpd: nextMasterOpd,
        masterPegawai: nextMasterPegawai,
        masterJenisPengawasan: nextMasterJenis,
        masterPenanggungJawab: nextMasterPj,
        masterJabatan: nextMasterJabatan,
        masterPangkat: nextMasterPangkat,
        settings: normalizedSettings,
        notifications: nextNotifications,
        activeUserId: nextUserId,
        tahunAnggaran: nextTahun,
        userProfiles: nextUserProfiles,
        rolePermissions: nextRolePermissions,
        auditLogs: nextAuditLogs,
        docTemplates: nextDocTemplates,
      };
      restored.auditLogs = appendAuditEntry(restored, {
        category: 'Pengaturan',
        action: 'Restore Data Keseluruhan',
        detail: `Pulihkan ${nextAssignments.length} penugasan, ${nextMasterOpd.length} entitas, ${nextMasterPegawai.length} pegawai.`,
      });
      setState(restored);
      showToast(
        `Restore selesai: ${nextAssignments.length} penugasan, ${nextMasterOpd.length} entitas auditi, dan ${nextMasterPegawai.length} pegawai dipulihkan.`,
        'success'
      );
    },
    [
      appendAuditEntry,
      showToast,
      state.assignments,
      state.auditLogs,
      state.documents,
      state.masterOpd,
      state.masterPegawai,
    ]
  );

  const resetAllData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    const defaultUsers = syncUserProfilesFromPegawai(USER_PROFILES, INITIAL_MASTER_PEGAWAI, {
      activeUserId: USER_PROFILES[0].id,
      fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
    }).next;
    setState({
      assignments: INITIAL_ASSIGNMENTS,
      documents: INITIAL_DOCUMENTS,
      masterOpd: INITIAL_MASTER_OPD,
      masterPegawai: INITIAL_MASTER_PEGAWAI,
      masterJenisPengawasan: INITIAL_MASTER_JENIS_PENGAWASAN,
      masterPenanggungJawab: INITIAL_MASTER_PENANGGUNG_JAWAB,
      masterJabatan: INITIAL_MASTER_JABATAN,
      masterPangkat: INITIAL_MASTER_PANGKAT,
      settings: INITIAL_SETTINGS,
      notifications: INITIAL_NOTIFICATIONS,
      activeUserId: defaultUsers[0].id,
      tahunAnggaran: INITIAL_SETTINGS.defaultTahunAnggaran,
      userProfiles: defaultUsers,
      rolePermissions: { ...DEFAULT_ROLE_PERMISSIONS },
      auditLogs: INITIAL_AUDIT_LOGS,
      docTemplates: DOC_TEMPLATES.map((t) => ({ ...t })),
    });
    showToast('Data demo dikembalikan ke kondisi awal.', 'info');
  }, [showToast]);

  const clearNonMasterData = useCallback(() => {
    setState((prev) => {
      const actor =
        prev.userProfiles.find((u) => u.id === prev.activeUserId) ||
        prev.userProfiles[0] ||
        USER_PROFILES[0];
      const resetLog: SystemAuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        actorIrban: actor.irban,
        category: 'Pengaturan',
        action: 'Hapus Data Selain Master',
        detail: `Menghapus ${prev.assignments.length} penugasan, ${prev.documents.length} dokumen hasil, ${prev.notifications.length} notifikasi, dan riwayat log lama. Seluruh data master tetap aman.`,
      };
      return {
        ...prev,
        assignments: [],
        documents: [],
        notifications: [],
        auditLogs: [resetLog],
      };
    });
    setSelectedAssignmentId(null);
    setEditingAssignmentId(null);
    showToast(
      'Data operasional selain data master berhasil dihapus. Seluruh Data Master tetap tersimpan aman.',
      'success'
    );
  }, [showToast]);

  const openAssignmentForEdit = useCallback((id: string) => {
    setEditingAssignmentId(id);
    setActiveRoute('usulan');
  }, []);

  const openAssignmentInGenerator = useCallback((id: string) => {
    setSelectedAssignmentId(id);
    setActiveRoute('generator');
  }, []);

  const handleDriveAuthExpired = useCallback(() => {
    setDriveConnected(false);
    setDriveUser(null);
    setDriveFiles([]);
    setDriveError('Sesi Google Drive berakhir. Silakan masuk kembali dengan Google.');
  }, []);

  const ensureDriveFolder = useCallback(
    async (folderName?: string): Promise<DriveFileItem | null> => {
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        return null;
      }
      const targetName = (folderName || state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG').trim();
      setDriveLoading(true);
      setDriveError(null);
      try {
        const folder = await findOrCreateFolder(token, targetName);
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            gdriveFolderName: folder.name,
            gdriveFolderId: folder.id,
          },
        }));
        const files = await listFolderFiles(token, folder.id);
        setDriveFiles(files);
        return folder;
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          setDriveError(e.message || 'Gagal menyiapkan folder Google Drive.');
        }
        return null;
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, state.settings.gdriveFolderName]
  );

  const connectGoogleDrive = useCallback(async (): Promise<boolean> => {
    setDriveLoading(true);
    setDriveError(null);
    try {
      const result = await googleSignIn();
      setDriveUser(result.user);
      setDriveConnected(true);
      const folder = await findOrCreateFolder(
        result.accessToken,
        state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
      );
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          gdriveFolderName: folder.name,
          gdriveFolderId: folder.id,
        },
      }));
      const files = await listFolderFiles(result.accessToken, folder.id);
      setDriveFiles(files);
      showToast(`Google Drive terhubung ke akun ${result.user.email || result.user.displayName}.`, 'success');
      return true;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan Google Drive. Pastikan pop-up diizinkan.';
      setDriveError(message);
      showToast(message, 'danger');
      return false;
    } finally {
      setDriveLoading(false);
    }
  }, [showToast, state.settings.gdriveFolderName]);

  const disconnectGoogleDrive = useCallback(async (): Promise<void> => {
    clearDriveTokenOnly();
    setDriveUser(null);
    setDriveConnected(false);
    setDriveFiles([]);
    setDriveError(null);
    showToast('Sesi Google Drive pada tab ini diputus. Sinkronisasi Cloud tetap aktif.', 'info');
  }, [showToast]);

  const pushStateToCloud = useCallback(
    (user: User, snapshot: PersistedState, forceAll = false): Promise<boolean> => {
      const runPush = async (): Promise<boolean> => {
        const meta = cloudMetaRef.current;
        if (meta.uid !== user.uid) return false;
        let wroteAny = false;
        setCloudSyncing(true);
        setCloudError(null);

        try {
          // 1. Save changed list sections
          for (const sectionId of LIST_SECTION_IDS) {
            const items = snapshot[sectionId] as unknown[];
            const comparableItems =
              sectionId === 'docTemplates'
                ? sanitizeDocTemplatesForCloud(items as DocumentTemplateConfig[])
                : stripUndefined(items);
            const hash = JSON.stringify(comparableItems);
            if (!forceAll && meta.sectionHashes.get(sectionId) === hash && meta.existingSections.has(sectionId)) {
              continue;
            }
            await saveListSection(user.uid, sectionId, items, meta.existingSections.has(sectionId));
            meta.existingSections.add(sectionId);
            meta.sectionHashes.set(sectionId, hash);
            wroteAny = true;
          }

          // 2. Save changed map sections (settings & rolePermissions)
          for (const mapId of MAP_SECTION_IDS) {
            const dataObj = snapshot[mapId] as unknown as Record<string, unknown>;
            const comparableData =
              mapId === 'settings'
                ? sanitizeSettingsForCloud(dataObj as unknown as AppSettings)
                : stripUndefined(dataObj);
            const hash = JSON.stringify(comparableData);
            if (!forceAll && meta.sectionHashes.get(mapId) === hash && meta.existingSections.has(mapId)) {
              continue;
            }
            await saveMapSection(user.uid, mapId, dataObj, meta.existingSections.has(mapId));
            meta.existingSections.add(mapId);
            meta.sectionHashes.set(mapId, hash);
            wroteAny = true;
          }

          // 3. Save changed chunked masterOpd
          const chunkRes = await saveOpdChunks(
            user.uid,
            snapshot.masterOpd,
            meta.opdChunkCount,
            forceAll ? new Map<number, string>() : meta.opdChunkHashes,
            meta.existingOpdChunkIndices
          );
          meta.opdChunkCount = chunkRes.nextChunkCount;
          meta.opdChunkHashes = chunkRes.nextChunkHashes;
          meta.existingOpdChunkIndices = chunkRes.nextChunkIndices;
          if (chunkRes.wroteAny) wroteAny = true;

          // 3B. Save changed chunked binary assets (KOP Dinas, Logo Aplikasi, Dokumen Template)
          const desiredAssets: { key: string; dataUrl?: string; fileName?: string }[] = [
            {
              key: KOP_ASSET_KEY,
              dataUrl: snapshot.settings.kopDinasDataUrl,
              fileName: snapshot.settings.kopDinasFileName,
            },
            {
              key: LOGO_ASSET_KEY,
              dataUrl: snapshot.settings.logoAplikasiDataUrl,
              fileName: snapshot.settings.logoAplikasiFileName,
            },
            ...snapshot.docTemplates.map((tpl) => ({
              key: getTemplateAssetKey(tpl.index),
              dataUrl: tpl.customFileDataUrl,
              fileName: tpl.customFileName,
            })),
          ];

          for (const asset of desiredAssets) {
            const fp = computeAssetFingerprint(asset.dataUrl);
            const prevFp = meta.assetHashes.get(asset.key) || '';
            const prevCount = meta.assetChunkCounts.get(asset.key) || 0;
            if (!forceAll && prevFp === fp && (!fp || prevCount > 0)) {
              continue;
            }
            const res = await saveAssetChunks(
              user.uid,
              asset.key,
              asset.dataUrl,
              asset.fileName,
              prevCount,
              meta.existingAssetChunkIds
            );
            const prefix = `${asset.key}__`;
            Array.from(meta.existingAssetChunkIds).forEach((id) => {
              if (id.startsWith(prefix)) meta.existingAssetChunkIds.delete(id);
            });
            res.nextChunkIds.forEach((id) => meta.existingAssetChunkIds.add(id));
            meta.assetChunkCounts.set(asset.key, res.nextChunkCount);
            meta.assetHashes.set(asset.key, fp);
            if (res.wroteAny) wroteAny = true;
          }

          // 4. Save workspace metadata if changed or new
          const metaHash = `${snapshot.tahunAnggaran}|${snapshot.activeUserId}|${meta.opdChunkCount}|${user.email || ''}|${user.displayName || ''}`;
          if (forceAll || !meta.existsWorkspace || meta.metaHash !== metaHash) {
            await saveWorkspaceMeta(
              user.uid,
              {
                email: user.email,
                displayName: user.displayName,
                tahunAnggaran: String(snapshot.tahunAnggaran),
                activeUserId: snapshot.activeUserId,
                opdChunkCount: meta.opdChunkCount,
              },
              meta.existsWorkspace
            );
            meta.existsWorkspace = true;
            meta.metaHash = metaHash;
            wroteAny = true;
          }

          if (wroteAny || forceAll) {
            setCloudLastSyncedAt(new Date().toISOString());
          }
          setCloudSynced(true);
          return true;
        } catch (err) {
          console.error('Cloud sync write error:', err);
          setCloudError('Gagal menyinkronkan perubahan ke penyimpanan cloud. Perubahan tetap tersimpan lokal.');
          return false;
        } finally {
          setCloudSyncing(false);
        }
      };

      const queued = pushLockRef.current.then(runPush, runPush);
      pushLockRef.current = queued;
      return queued;
    },
    []
  );

  // Hydrate once on sign-in & attach live cross-device listeners
  useEffect(() => {
    if (!cloudAuthReady || !cloudUser) return;
    let cancelled = false;
    let unsubscribeListeners: (() => void) | null = null;
    const uid = cloudUser.uid;

    const bootstrapCloud = async () => {
      setCloudSyncing(true);
      setCloudError(null);
      cloudMetaRef.current = {
        uid,
        existsWorkspace: false,
        existingSections: new Set<SectionId>(),
        existingOpdChunkIndices: new Set<number>(),
        existingAssetChunkIds: new Set<string>(),
        opdChunkCount: 0,
        sectionHashes: new Map<SectionId, string>(),
        opdChunkHashes: new Map<number, string>(),
        assetHashes: new Map<string, string>(),
        assetChunkCounts: new Map<string, number>(),
        metaHash: '',
        hydrated: false,
        applyingRemote: false,
      };

      try {
        const remote = await loadWorkspaceFromCloud(uid);
        if (cancelled) return;

        const meta = cloudMetaRef.current;
        meta.existsWorkspace = remote.hasRootDoc;
        meta.existingSections = new Set<SectionId>(remote.existingSections);
        meta.existingOpdChunkIndices = new Set<number>(remote.existingOpdChunkIndices);
        meta.existingAssetChunkIds = new Set<string>(remote.existingAssetChunkIds);
        meta.opdChunkCount = remote.opdChunkCount;
        meta.assetChunkCounts = new Map<string, number>(remote.assetChunkCounts);
        remote.assets.forEach((dataUrl, key) => {
          meta.assetHashes.set(key, computeAssetFingerprint(dataUrl));
        });

        if (remote.hasWorkspace) {
          const local = stateRef.current;
          const nextPegawai =
            Array.isArray(remote.masterPegawai) && remote.masterPegawai.length > 0
              ? remote.masterPegawai
              : local.masterPegawai;
          const nextOpd =
            Array.isArray(remote.masterOpd) && remote.masterOpd.length > 0
              ? remote.masterOpd.map((o) => normalizeMasterOpd(o))
              : local.masterOpd;
          const basePj =
            Array.isArray(remote.masterPenanggungJawab) && remote.masterPenanggungJawab.length > 0
              ? ensureCanonicalPenanggungJawab(
                  remote.masterPenanggungJawab,
                  INITIAL_MASTER_PENANGGUNG_JAWAB
                )
              : local.masterPenanggungJawab;
          const nextPj = normalizePenanggungJawabOrder(
            syncPenanggungJawabFromPegawai(basePj, nextPegawai).next
          );
          const nextJabatan = syncJabatanFromPegawai(
            Array.isArray(remote.masterJabatan) && remote.masterJabatan.length > 0
              ? remote.masterJabatan
              : local.masterJabatan,
            nextPegawai
          ).next;
          const nextPangkat = syncPangkatFromPegawai(
            Array.isArray(remote.masterPangkat) && remote.masterPangkat.length > 0
              ? remote.masterPangkat
              : local.masterPangkat,
            nextPegawai
          ).next;

          const resolvedKopDataUrl = remote.assets.has(KOP_ASSET_KEY)
            ? remote.assets.get(KOP_ASSET_KEY)
            : remote.settings?.kopDinasDataUrl
            ? remote.settings.kopDinasDataUrl
            : remote.settings && !remote.settings.kopDinasFileName
            ? undefined
            : local.settings.kopDinasDataUrl;

          const resolvedLogoDataUrl = remote.assets.has(LOGO_ASSET_KEY)
            ? remote.assets.get(LOGO_ASSET_KEY)
            : remote.settings?.logoAplikasiDataUrl
            ? remote.settings.logoAplikasiDataUrl
            : remote.settings && !remote.settings.logoAplikasiFileName
            ? undefined
            : local.settings.logoAplikasiDataUrl;

          const mergedSettingsRaw = remote.settings
            ? {
                ...local.settings,
                ...remote.settings,
                kopDinasDataUrl: resolvedKopDataUrl,
                logoAplikasiDataUrl: resolvedLogoDataUrl,
              }
            : {
                ...local.settings,
                kopDinasDataUrl: resolvedKopDataUrl,
                logoAplikasiDataUrl: resolvedLogoDataUrl,
              };
          const nextSettings = normalizeSettings(mergedSettingsRaw);
          const baseUsers = remote.userProfiles
            ? normalizeUserProfiles(remote.userProfiles)
            : local.userProfiles;
          const nextUsers = syncUserProfilesFromPegawai(baseUsers, nextPegawai, {
            activeUserId: remote.activeUserId || local.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next;
          const nextRoles = remote.rolePermissions
            ? normalizeRolePermissions(remote.rolePermissions)
            : local.rolePermissions;

          const localTplMap = new Map(local.docTemplates.map((t) => [t.index, t]));
          const baseDocTemplates = remote.docTemplates
            ? normalizeDocTemplates(remote.docTemplates)
            : local.docTemplates;
          const nextDocTemplates = baseDocTemplates.map((tpl) => {
            const key = getTemplateAssetKey(tpl.index);
            const localMatch = localTplMap.get(tpl.index);
            const resolvedFileDataUrl = remote.assets.has(key)
              ? remote.assets.get(key)
              : tpl.customFileDataUrl
              ? tpl.customFileDataUrl
              : remote.docTemplates && !tpl.customFileName
              ? undefined
              : localMatch?.customFileDataUrl;
            return {
              ...tpl,
              customFileDataUrl: resolvedFileDataUrl,
            };
          });

          const nextState: PersistedState = {
            assignments:
              Array.isArray(remote.assignments) && remote.assignments.length > 0
                ? remote.assignments
                : local.assignments,
            documents: Array.isArray(remote.documents) ? remote.documents : local.documents,
            masterOpd: nextOpd,
            masterPegawai: nextPegawai,
            masterJenisPengawasan:
              Array.isArray(remote.masterJenisPengawasan) &&
              remote.masterJenisPengawasan.length > 0
                ? remote.masterJenisPengawasan
                : local.masterJenisPengawasan,
            masterPenanggungJawab: nextPj,
            masterJabatan: nextJabatan,
            masterPangkat: nextPangkat,
            settings: nextSettings,
            notifications: Array.isArray(remote.notifications)
              ? remote.notifications
              : local.notifications,
            activeUserId:
              remote.activeUserId && nextUsers.some((u) => u.id === remote.activeUserId)
                ? remote.activeUserId
                : nextUsers[0]?.id || local.activeUserId,
            tahunAnggaran: Number(remote.tahunAnggaran) || nextSettings.defaultTahunAnggaran,
            userProfiles: nextUsers,
            rolePermissions: nextRoles,
            auditLogs: Array.isArray(remote.auditLogs)
              ? remote.auditLogs.slice(0, MAX_AUDIT_LOGS)
              : local.auditLogs,
            docTemplates: nextDocTemplates,
          };

          // Seed hashes from remote snapshot to avoid redundant no-op writes
          for (const sectionId of LIST_SECTION_IDS) {
            if (remote.existingSections.has(sectionId)) {
              const rawItems = (remote as unknown as Record<string, unknown>)[sectionId];
              if (Array.isArray(rawItems)) {
                const comparable =
                  sectionId === 'docTemplates'
                    ? sanitizeDocTemplatesForCloud(rawItems as DocumentTemplateConfig[])
                    : stripUndefined(rawItems);
                meta.sectionHashes.set(sectionId, JSON.stringify(comparable));
              }
            }
          }
          if (remote.settings) {
            meta.sectionHashes.set(
              'settings',
              JSON.stringify(sanitizeSettingsForCloud(nextSettings))
            );
          }
          if (remote.rolePermissions) {
            meta.sectionHashes.set('rolePermissions', JSON.stringify(stripUndefined(nextRoles)));
          }
          const remoteChunks = chunkMasterOpd(nextOpd);
          remoteChunks.forEach((chunk, idx) => {
            meta.opdChunkHashes.set(idx, JSON.stringify(stripUndefined(chunk)));
          });
          meta.metaHash = `${nextState.tahunAnggaran}|${nextState.activeUserId}|${remoteChunks.length}|${cloudUser.email || ''}|${cloudUser.displayName || ''}`;

          // Cek apakah ada aset lokal yang belum terunggah ke assetChunks cloud (migrasi otomatis)
          const hasUnmigratedLocalAsset =
            (Boolean(nextSettings.kopDinasDataUrl) && !remote.assets.has(KOP_ASSET_KEY)) ||
            (Boolean(nextSettings.logoAplikasiDataUrl) && !remote.assets.has(LOGO_ASSET_KEY)) ||
            nextDocTemplates.some(
              (tpl) =>
                Boolean(tpl.customFileDataUrl) && !remote.assets.has(getTemplateAssetKey(tpl.index))
            );

          meta.applyingRemote = true;
          setState(nextState);
          setTimeout(() => {
            cloudMetaRef.current.applyingRemote = false;
          }, 0);
          meta.hydrated = true;
          setCloudSynced(true);
          setCloudLastSyncedAt(new Date().toISOString());

          if ((hasUnmigratedLocalAsset || !remote.hasRootDoc) && !cancelled) {
            void pushStateToCloud(cloudUser, nextState, false);
          }
        } else {
          // Brand-new account: seed cloud once with current local data
          meta.hydrated = true;
          await pushStateToCloud(cloudUser, stateRef.current, true);
        }

        if (cancelled) return;
        unsubscribeListeners = subscribeWorkspaceUpdates(uid, {
          onSectionUpdate: (sectionId, payload) => {
            const currentMeta = cloudMetaRef.current;
            if (currentMeta.uid !== uid || !currentMeta.hydrated) return;
            const comparablePayload =
              sectionId === 'settings' && !Array.isArray(payload)
                ? sanitizeSettingsForCloud(payload as unknown as AppSettings)
                : sectionId === 'docTemplates' && Array.isArray(payload)
                ? sanitizeDocTemplatesForCloud(payload as DocumentTemplateConfig[])
                : stripUndefined(payload);
            const incomingHash = JSON.stringify(comparablePayload);
            if (currentMeta.sectionHashes.get(sectionId) === incomingHash) return;
            currentMeta.sectionHashes.set(sectionId, incomingHash);
            currentMeta.existingSections.add(sectionId);
            currentMeta.applyingRemote = true;

            setState((prev) => {
              if (sectionId === 'settings' && !Array.isArray(payload)) {
                const incomingSettings = payload as Partial<AppSettings>;
                return {
                  ...prev,
                  settings: normalizeSettings({
                    ...prev.settings,
                    ...incomingSettings,
                    kopDinasDataUrl: incomingSettings.kopDinasDataUrl
                      ? incomingSettings.kopDinasDataUrl
                      : !incomingSettings.kopDinasFileName
                      ? undefined
                      : prev.settings.kopDinasDataUrl,
                    logoAplikasiDataUrl: incomingSettings.logoAplikasiDataUrl
                      ? incomingSettings.logoAplikasiDataUrl
                      : !incomingSettings.logoAplikasiFileName
                      ? undefined
                      : prev.settings.logoAplikasiDataUrl,
                  }),
                };
              }
              if (sectionId === 'rolePermissions' && !Array.isArray(payload)) {
                return {
                  ...prev,
                  rolePermissions: normalizeRolePermissions(payload as RolePermissionMap),
                };
              }
              if (Array.isArray(payload)) {
                if (sectionId === 'masterPenanggungJawab') {
                  return {
                    ...prev,
                    masterPenanggungJawab: normalizePenanggungJawabOrder(
                      ensureCanonicalPenanggungJawab(
                        payload as MasterPenanggungJawab[],
                        INITIAL_MASTER_PENANGGUNG_JAWAB
                      )
                    ),
                  };
                }
                if (sectionId === 'masterPegawai') {
                  const incomingPegawai = payload as MasterPegawai[];
                  return {
                    ...prev,
                    masterPegawai: incomingPegawai,
                    userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, incomingPegawai, {
                      activeUserId: prev.activeUserId,
                      fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
                    }).next,
                  };
                }
                if (sectionId === 'userProfiles') {
                  return {
                    ...prev,
                    userProfiles: syncUserProfilesFromPegawai(
                      normalizeUserProfiles(payload as UserProfile[]),
                      prev.masterPegawai,
                      {
                        activeUserId: prev.activeUserId,
                        fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
                      }
                    ).next,
                  };
                }
                if (sectionId === 'docTemplates') {
                  const prevMap = new Map(prev.docTemplates.map((t) => [t.index, t]));
                  const merged = normalizeDocTemplates(payload as DocumentTemplateConfig[]).map(
                    (tpl) => {
                      const prevTpl = prevMap.get(tpl.index);
                      return {
                        ...tpl,
                        customFileDataUrl: tpl.customFileDataUrl
                          ? tpl.customFileDataUrl
                          : !tpl.customFileName
                          ? undefined
                          : prevTpl?.customFileDataUrl,
                      };
                    }
                  );
                  return {
                    ...prev,
                    docTemplates: merged,
                  };
                }
                return {
                  ...prev,
                  [sectionId as ListSectionId]: payload,
                };
              }
              return prev;
            });

            setTimeout(() => {
              cloudMetaRef.current.applyingRemote = false;
            }, 0);
            setCloudLastSyncedAt(new Date().toISOString());
          },
          onOpdChunksUpdate: (items, chunkHashes, chunkCount, chunkIndices) => {
            const currentMeta = cloudMetaRef.current;
            if (currentMeta.uid !== uid || !currentMeta.hydrated) return;
            currentMeta.existingOpdChunkIndices = new Set<number>(chunkIndices);
            let changed = chunkCount !== currentMeta.opdChunkCount;
            if (!changed) {
              chunkHashes.forEach((hash, idx) => {
                if (currentMeta.opdChunkHashes.get(idx) !== hash) changed = true;
              });
            }
            if (!changed) return;
            currentMeta.opdChunkHashes = chunkHashes;
            currentMeta.opdChunkCount = chunkCount;
            currentMeta.applyingRemote = true;
            setState((prev) => ({
              ...prev,
              masterOpd: items.map((o) => normalizeMasterOpd(o)),
            }));
            setTimeout(() => {
              cloudMetaRef.current.applyingRemote = false;
            }, 0);
            setCloudLastSyncedAt(new Date().toISOString());
          },
          onAssetsUpdate: (assets, assetChunkCounts, assetChunkIds) => {
            const currentMeta = cloudMetaRef.current;
            if (currentMeta.uid !== uid || !currentMeta.hydrated) return;
            currentMeta.existingAssetChunkIds = new Set<string>(assetChunkIds);

            let changed = false;
            const nextFingerprints = new Map<string, string>();
            assets.forEach((dataUrl, key) => {
              const fp = computeAssetFingerprint(dataUrl);
              nextFingerprints.set(key, fp);
              if ((currentMeta.assetHashes.get(key) || '') !== fp) {
                changed = true;
              }
            });
            const previouslySyncedKeys = new Set<string>();
            currentMeta.assetHashes.forEach((oldFp, key) => {
              if (oldFp) previouslySyncedKeys.add(key);
              if (oldFp && !assets.has(key)) {
                changed = true;
              }
            });

            currentMeta.assetChunkCounts = new Map<string, number>(assetChunkCounts);
            if (!changed) return;
            currentMeta.assetHashes = nextFingerprints;
            currentMeta.applyingRemote = true;

            setState((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                kopDinasDataUrl: assets.has(KOP_ASSET_KEY)
                  ? assets.get(KOP_ASSET_KEY)
                  : previouslySyncedKeys.has(KOP_ASSET_KEY)
                  ? undefined
                  : prev.settings.kopDinasDataUrl,
                logoAplikasiDataUrl: assets.has(LOGO_ASSET_KEY)
                  ? assets.get(LOGO_ASSET_KEY)
                  : previouslySyncedKeys.has(LOGO_ASSET_KEY)
                  ? undefined
                  : prev.settings.logoAplikasiDataUrl,
              },
              docTemplates: prev.docTemplates.map((tpl) => {
                const key = getTemplateAssetKey(tpl.index);
                return {
                  ...tpl,
                  customFileDataUrl: assets.has(key)
                    ? assets.get(key)
                    : previouslySyncedKeys.has(key)
                    ? undefined
                    : tpl.customFileDataUrl,
                };
              }),
            }));

            setTimeout(() => {
              cloudMetaRef.current.applyingRemote = false;
            }, 0);
            setCloudLastSyncedAt(new Date().toISOString());
          },
          onError: (err) => {
            console.error('Cloud listener error:', err);
            setCloudError('Sinkronisasi otomatis sempat terputus. Coba tekan Sinkron Sekarang.');
          },
        });
      } catch (err) {
        console.error('Cloud bootstrap error:', err);
        setCloudError('Gagal memuat data cloud. Aplikasi tetap berjalan dengan data lokal.');
      } finally {
        if (!cancelled) {
          setCloudSyncing(false);
        }
      }
    };

    void bootstrapCloud();
    return () => {
      cancelled = true;
      if (unsubscribeListeners) unsubscribeListeners();
    };
  }, [cloudAuthReady, cloudUser, pushStateToCloud]);

  // Debounced incremental save (writes ONLY dirty slices)
  useEffect(() => {
    if (!cloudAuthReady || !cloudUser) return;
    const meta = cloudMetaRef.current;
    if (meta.uid !== cloudUser.uid || !meta.hydrated || meta.applyingRemote) return;
    const timer = setTimeout(() => {
      if (cloudMetaRef.current.applyingRemote || !cloudMetaRef.current.hydrated) return;
      void pushStateToCloud(cloudUser, stateRef.current, false);
    }, 1400);
    return () => clearTimeout(timer);
  }, [state, cloudAuthReady, cloudUser, pushStateToCloud]);

  const connectCloudSync = useCallback(async (): Promise<boolean> => {
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const user = await signInCloudUser();
      setCloudUser(user);
      showToast(
        `Sinkronisasi Cloud aktif untuk akun ${user.email || user.displayName}. Data otomatis tersinkron lintas perangkat.`,
        'success'
      );
      return true;
    } catch (err) {
      console.error('Cloud sign-in error:', err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Login Google dibatalkan atau gagal. Pastikan pop-up browser diizinkan.';
      setCloudError(message);
      showToast(message, 'danger');
      return false;
    } finally {
      setCloudSyncing(false);
    }
  }, [showToast]);

  const disconnectCloudSync = useCallback(async (): Promise<void> => {
    await logoutGoogle();
    setCloudUser(null);
    setCloudSynced(false);
    setCloudLastSyncedAt(null);
    setCloudError(null);
    setDriveUser(null);
    setDriveConnected(false);
    setDriveFiles([]);
    showToast('Keluar dari akun Sinkronisasi Cloud.', 'info');
  }, [showToast]);

  const syncNowToCloud = useCallback(async (): Promise<boolean> => {
    if (!cloudUser) {
      return connectCloudSync();
    }
    const ok = await pushStateToCloud(cloudUser, stateRef.current, true);
    if (ok) {
      showToast('Seluruh data berhasil disinkronkan ke cloud.', 'success');
    } else {
      showToast('Sinkronisasi ke cloud gagal. Periksa koneksi internet Anda.', 'danger');
    }
    return ok;
  }, [cloudUser, connectCloudSync, pushStateToCloud, showToast]);

  const refreshDriveFiles = useCallback(
    async (overrideFolderName?: string): Promise<void> => {
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        return;
      }
      setDriveLoading(true);
      setDriveError(null);
      try {
        let folderId = state.settings.gdriveFolderId;
        if (!folderId || overrideFolderName) {
          const folder = await findOrCreateFolder(
            token,
            overrideFolderName || state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
          );
          folderId = folder.id;
          setState((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              gdriveFolderName: folder.name,
              gdriveFolderId: folder.id,
            },
          }));
        }
        const files = await listFolderFiles(token, folderId);
        setDriveFiles(files);
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          setDriveError(e.message || 'Gagal memuat daftar file Google Drive.');
        }
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, state.settings.gdriveFolderId, state.settings.gdriveFolderName]
  );

  const uploadImageSettingToDrive = useCallback(
    async (kind: 'kop' | 'logo'): Promise<boolean> => {
      const dataUrl =
        kind === 'kop' ? state.settings.kopDinasDataUrl : state.settings.logoAplikasiDataUrl;
      const defaultName = kind === 'kop' ? 'KOP_DINAS_APIP.png' : 'LOGO_APLIKASI_APIP.png';
      const fileName =
        (kind === 'kop' ? state.settings.kopDinasFileName : state.settings.logoAplikasiFileName) ||
        defaultName;
      if (!dataUrl) {
        showToast('Belum ada gambar yang diunggah untuk dicadangkan.', 'info');
        return false;
      }
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        return false;
      }
      setDriveLoading(true);
      setDriveError(null);
      try {
        const folder = await findOrCreateFolder(
          token,
          state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
        );
        const { blob, mimeType } = dataUrlToBlob(dataUrl);
        await uploadBlobToDrive(token, blob, fileName, mimeType, folder.id);
        const files = await listFolderFiles(token, folder.id);
        setDriveFiles(files);
        showToast(`${fileName} berhasil disimpan ke folder Google Drive.`, 'success');
        return true;
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          setDriveError(e.message || 'Gagal mengunggah gambar ke Google Drive.');
        }
        return false;
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, showToast, state.settings]
  );

  const uploadGeneratedDocToDrive = useCallback(
    async (doc: GeneratedDocument): Promise<boolean> => {
      const assignment = state.assignments.find((a) => a.id === doc.assignmentId);
      if (!assignment) {
        showToast('Data penugasan sumber tidak ditemukan.', 'danger');
        return false;
      }
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        showToast('Hubungkan Google Drive di Pengaturan terlebih dahulu.', 'info');
        return false;
      }
      setDriveLoading(true);
      try {
        const blob = await generateAndDownloadDocx(
          assignment,
          doc.docTypeName,
          doc.fileName,
          state.settings
        );
        const folder = await findOrCreateFolder(
          token,
          state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
        );
        await uploadBlobToDrive(
          token,
          blob,
          doc.fileName,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          folder.id
        );
        const files = await listFolderFiles(token, folder.id);
        setDriveFiles(files);
        showToast(`${doc.fileName} berhasil diunggah ke Google Drive.`, 'success');
        return true;
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          showToast(e.message || 'Gagal mengunggah dokumen ke Google Drive.', 'danger');
        }
        return false;
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, showToast, state.assignments, state.settings]
  );

  const backupAllDataToDrive = useCallback(async (): Promise<boolean> => {
    const token = await getAccessToken();
    if (!token) {
      handleDriveAuthExpired();
      showToast('Hubungkan Google Drive terlebih dahulu untuk backup online.', 'info');
      return false;
    }
    setDriveLoading(true);
    setDriveError(null);
    try {
      const payload = buildFullBackupPayload();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const fileName = makeBackupFileName();
      const folder = await findOrCreateFolder(
        token,
        state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
      );
      await uploadBlobToDrive(token, blob, fileName, 'application/json', folder.id);
      const files = await listFolderFiles(token, folder.id);
      setDriveFiles(files);
      showToast(`Backup keseluruhan berhasil disimpan ke Google Drive (${fileName}).`, 'success');
      return true;
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status === 401) {
        handleDriveAuthExpired();
      } else {
        setDriveError(e.message || 'Gagal mengunggah backup ke Google Drive.');
        showToast(e.message || 'Gagal mengunggah backup ke Google Drive.', 'danger');
      }
      return false;
    } finally {
      setDriveLoading(false);
    }
  }, [buildFullBackupPayload, handleDriveAuthExpired, showToast, state.settings.gdriveFolderName]);

  const removeDriveFile = useCallback(
    async (fileId: string, fileName: string): Promise<boolean> => {
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        return false;
      }
      setDriveLoading(true);
      try {
        await deleteDriveFile(token, fileId);
        setDriveFiles((prev) => prev.filter((f) => f.id !== fileId));
        showToast(`File "${fileName}" dihapus dari Google Drive.`, 'info');
        return true;
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          setDriveError(e.message || 'Gagal menghapus file di Google Drive.');
        }
        return false;
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, showToast]
  );

  const value: ApipContextValue = {
    activeRoute,
    setActiveRoute,
    selectedAssignmentId,
    setSelectedAssignmentId,
    editingAssignmentId,
    setEditingAssignmentId,
    tahunAnggaran: state.tahunAnggaran,
    setTahunAnggaran,
    activeUser,
    userProfiles: state.userProfiles,
    rolePermissions: state.rolePermissions,
    auditLogs: state.auditLogs,
    docTemplates: state.docTemplates,
    updateDocTemplate,
    resetDocTemplates,
    hasPermission,
    isAuthenticated,
    loginAsUser,
    logoutToLanding,
    switchUser,
    updateRolePermissions,
    resetRolePermissions,
    addUserProfile,
    updateUserProfile,
    deleteUserProfile,
    syncUsersWithPegawai,
    addAuditLog,
    assignments: state.assignments,
    documents: state.documents,
    masterOpd: state.masterOpd,
    masterPegawai: state.masterPegawai,
    masterJenisPengawasan: state.masterJenisPengawasan,
    masterPenanggungJawab: state.masterPenanggungJawab,
    masterJabatan: state.masterJabatan,
    masterPangkat: state.masterPangkat,
    settings: state.settings,
    notifications: state.notifications,
    unreadCount,
    toast,
    showToast,
    clearToast,
    markNotificationRead,
    markAllNotificationsRead,
    createOrUpdateAssignment,
    deleteDraft,
    verifyAssignment,
    approveIrban,
    approveInspektur,
    issueNomorSp,
    updateMonitoringProgress,
    generateDocument,
    generateAllDocuments,
    downloadDocument,
    addMasterOpd,
    updateMasterOpd,
    importMasterOpd,
    restoreDefaultOpdCategories,
    syncMasterOpdPenanggungJawab,
    deleteMasterOpd,
    addMasterPegawai,
    updateMasterPegawai,
    importMasterPegawai,
    togglePegawaiAktif,
    deleteMasterPegawai,
    addMasterJenisPengawasan,
    updateMasterJenisPengawasan,
    importMasterJenisPengawasan,
    toggleJenisPengawasanAktif,
    deleteMasterJenisPengawasan,
    addMasterPenanggungJawab,
    updateMasterPenanggungJawab,
    togglePenanggungJawabAktif,
    deleteMasterPenanggungJawab,
    syncPenanggungJawabPejabat,
    addMasterJabatan,
    updateMasterJabatan,
    toggleJabatanAktif,
    deleteMasterJabatan,
    addMasterPangkat,
    updateMasterPangkat,
    togglePangkatAktif,
    deleteMasterPangkat,
    syncJabatanWithPegawai,
    syncPangkatWithPegawai,
    updateSettings,
    resetAllData,
    clearNonMasterData,
    theme,
    setTheme,
    toggleTheme,
    buildFullBackupPayload,
    downloadFullBackup,
    backupAllDataToDrive,
    restoreFullBackup,
    getNextNomorRegister,
    openAssignmentForEdit,
    openAssignmentInGenerator,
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
    uploadGeneratedDocToDrive,
    removeDriveFile,
    cloudUser,
    cloudAuthReady,
    cloudSyncing,
    cloudSynced,
    cloudLastSyncedAt,
    cloudError,
    connectCloudSync,
    disconnectCloudSync,
    syncNowToCloud,
  };

  return <ApipContext.Provider value={value}>{children}</ApipContext.Provider>;
};

export function useApipStore(): ApipContextValue {
  const ctx = useContext(ApipContext);
  if (!ctx) throw new Error('useApipStore must be used inside ApipProvider');
  return ctx;
}
