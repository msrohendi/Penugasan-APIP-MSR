import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AppSettings,
  AssignmentRecord,
  DocumentTemplateConfig,
  GeneratedDocument,
  MasterJabatan,
  MasterJenisPengawasan,
  MasterOpd,
  MasterPangkat,
  MasterPegawai,
  MasterPenanggungJawab,
  NotificationItem,
  RolePermissionMap,
  SystemAuditLog,
  UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

export const LIST_SECTION_IDS = [
  'assignments',
  'documents',
  'masterPegawai',
  'masterJenisPengawasan',
  'masterPenanggungJawab',
  'masterJabatan',
  'masterPangkat',
  'notifications',
  'userProfiles',
  'auditLogs',
  'docTemplates',
] as const;

export const MAP_SECTION_IDS = ['settings', 'rolePermissions'] as const;

export type ListSectionId = (typeof LIST_SECTION_IDS)[number];
export type MapSectionId = (typeof MAP_SECTION_IDS)[number];
export type SectionId = ListSectionId | MapSectionId;

export const OPD_CHUNK_SIZE = 250;
export const ASSET_CHUNK_CHAR_SIZE = 350_000;
export const MAX_ASSET_CHUNKS_PER_ASSET = 30;
export const KOP_ASSET_KEY = 'kop_dinas';
export const LOGO_ASSET_KEY = 'logo_aplikasi';

const MAX_SECTIONS_QUERY = 20;
const MAX_OPD_CHUNKS_QUERY = 50;
const MAX_ASSET_CHUNKS_QUERY = 150;

export function getTemplateAssetKey(index: number): string {
  return `tpl_${index}`;
}

/**
 * Menghasilkan sidik jari ringan dari dataUrl base64 untuk mendeteksi perubahan
 * tanpa menyimpan salinan string berukuran megabyte di memori.
 */
export function computeAssetFingerprint(dataUrl?: string): string {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  let hash = 2166136261;
  const step = Math.max(1, Math.floor(dataUrl.length / 2048));
  for (let i = 0; i < dataUrl.length; i += step) {
    hash ^= dataUrl.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const head = dataUrl.slice(0, 24);
  const tail = dataUrl.slice(-24);
  return `${dataUrl.length}:${hash >>> 0}:${head}:${tail}`;
}

export interface CloudWorkspaceData {
  hasWorkspace: boolean;
  hasRootDoc: boolean;
  tahunAnggaran?: string;
  activeUserId?: string;
  opdChunkCount: number;
  existingSections: Set<SectionId>;
  existingOpdChunkIndices: Set<number>;
  existingAssetChunkIds: Set<string>;
  assets: Map<string, string>;
  assetChunkCounts: Map<string, number>;
  assignments?: AssignmentRecord[];
  documents?: GeneratedDocument[];
  masterOpd?: MasterOpd[];
  masterPegawai?: MasterPegawai[];
  masterJenisPengawasan?: MasterJenisPengawasan[];
  masterPenanggungJawab?: MasterPenanggungJawab[];
  masterJabatan?: MasterJabatan[];
  masterPangkat?: MasterPangkat[];
  settings?: Partial<AppSettings>;
  notifications?: NotificationItem[];
  userProfiles?: UserProfile[];
  rolePermissions?: RolePermissionMap;
  auditLogs?: SystemAuditLog[];
  docTemplates?: DocumentTemplateConfig[];
}

/**
 * Menghapus field bernilai `undefined` secara rekursif agar aman ditulis ke Firestore.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefined(val);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Menyimpan hanya metadata pengaturan di dokumen `settings`.
 * Data gambar base64 KOP Dinas & Logo Aplikasi disinkronkan lewat subkoleksi `assetChunks`
 * agar tidak terpotong atau melampaui batas ukuran dokumen Firestore 1 MiB.
 */
export function sanitizeSettingsForCloud(settings: AppSettings): Record<string, unknown> {
  const clean = stripUndefined({ ...settings }) as Record<string, unknown>;
  delete clean.kopDinasDataUrl;
  delete clean.logoAplikasiDataUrl;
  return clean;
}

/**
 * Menyimpan hanya metadata template di dokumen `docTemplates`.
 * File acuan .docx/.doc base64 disinkronkan lewat subkoleksi `assetChunks`.
 */
export function sanitizeDocTemplatesForCloud(
  templates: DocumentTemplateConfig[]
): Record<string, unknown>[] {
  return templates.map((tpl) => {
    const copy = stripUndefined({ ...tpl }) as Record<string, unknown>;
    delete copy.customFileDataUrl;
    return copy;
  });
}

export function chunkMasterOpd(items: MasterOpd[]): MasterOpd[][] {
  if (items.length === 0) return [];
  const chunks: MasterOpd[][] = [];
  for (let i = 0; i < items.length; i += OPD_CHUNK_SIZE) {
    chunks.push(items.slice(i, i + OPD_CHUNK_SIZE));
  }
  return chunks.slice(0, MAX_OPD_CHUNKS_QUERY);
}

function isMissingDocOrPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
  return code === 'not-found' || code === 'permission-denied';
}

interface RawAssetChunkDoc {
  assetKey: string;
  chunkIndex: number;
  totalChunks: number;
  data: string;
}

function reconstructAssets(rawChunks: RawAssetChunkDoc[]): {
  assets: Map<string, string>;
  chunkCounts: Map<string, number>;
} {
  const grouped = new Map<string, RawAssetChunkDoc[]>();
  const chunkCounts = new Map<string, number>();

  for (const chunk of rawChunks) {
    const list = grouped.get(chunk.assetKey) || [];
    list.push(chunk);
    grouped.set(chunk.assetKey, list);
    chunkCounts.set(chunk.assetKey, Math.max(chunkCounts.get(chunk.assetKey) || 0, chunk.chunkIndex + 1));
  }

  const assets = new Map<string, string>();
  grouped.forEach((list, assetKey) => {
    list.sort((a, b) => a.chunkIndex - b.chunkIndex);
    const expectedTotal = list[0]?.totalChunks || list.length;
    if (expectedTotal < 1 || list.length < expectedTotal) {
      return;
    }
    const ordered: string[] = [];
    for (let i = 0; i < expectedTotal; i++) {
      const part = list.find((c) => c.chunkIndex === i);
      if (!part) return;
      ordered.push(part.data);
    }
    const combined = ordered.join('');
    if (combined) {
      assets.set(assetKey, combined);
    }
  });

  return { assets, chunkCounts };
}

export async function saveAssetChunks(
  uid: string,
  assetKey: string,
  dataUrl: string | undefined,
  fileName: string | undefined,
  previousChunkCount: number,
  existingChunkIds?: Set<string>
): Promise<{ nextChunkCount: number; nextChunkIds: Set<string>; wroteAny: boolean }> {
  let wroteAny = false;
  const nextChunkIds = new Set<string>();
  const cleanData = typeof dataUrl === 'string' && dataUrl.length > 0 ? dataUrl : '';

  if (!cleanData) {
    for (let idx = 0; idx < previousChunkCount; idx++) {
      const chunkId = `${assetKey}__${idx}`;
      if (existingChunkIds && !existingChunkIds.has(chunkId)) continue;
      const path = `users/${uid}/assetChunks/${chunkId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'assetChunks', chunkId));
        wroteAny = true;
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }
    return { nextChunkCount: 0, nextChunkIds, wroteAny };
  }

  const slices: string[] = [];
  for (let offset = 0; offset < cleanData.length; offset += ASSET_CHUNK_CHAR_SIZE) {
    slices.push(cleanData.slice(offset, offset + ASSET_CHUNK_CHAR_SIZE));
  }
  if (slices.length > MAX_ASSET_CHUNKS_PER_ASSET) {
    throw new Error(`Ukuran aset "${fileName || assetKey}" melebihi batas sinkronisasi cloud.`);
  }

  const safeFileName = fileName && fileName.trim() ? fileName.trim().slice(0, 255) : undefined;

  for (let idx = 0; idx < slices.length; idx++) {
    const chunkId = `${assetKey}__${idx}`;
    const path = `users/${uid}/assetChunks/${chunkId}`;
    const ref = doc(db, 'users', uid, 'assetChunks', chunkId);
    const existsInCloud = existingChunkIds ? existingChunkIds.has(chunkId) : idx < previousChunkCount;

    const updatePayload: Record<string, unknown> = {
      totalChunks: slices.length,
      data: slices[idx],
      updatedAt: serverTimestamp(),
    };
    if (safeFileName) updatePayload.fileName = safeFileName;

    const createPayload: Record<string, unknown> = {
      ownerId: uid,
      assetKey,
      chunkIndex: idx,
      totalChunks: slices.length,
      ...(safeFileName ? { fileName: safeFileName } : {}),
      data: slices[idx],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      if (existsInCloud) {
        try {
          await updateDoc(ref, updatePayload);
        } catch (err) {
          if (isMissingDocOrPermissionError(err)) {
            const snap = await getDoc(ref);
            if (!snap.exists()) {
              await setDoc(ref, createPayload);
            } else {
              throw err;
            }
          } else {
            throw err;
          }
        }
      } else {
        try {
          await setDoc(ref, createPayload);
        } catch (err) {
          if (isMissingDocOrPermissionError(err)) {
            const snap = await getDoc(ref);
            if (snap.exists()) {
              await updateDoc(ref, updatePayload);
            } else {
              throw err;
            }
          } else {
            throw err;
          }
        }
      }
      nextChunkIds.add(chunkId);
      wroteAny = true;
    } catch (error) {
      handleFirestoreError(
        error,
        existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
        path
      );
    }
  }

  for (let idx = slices.length; idx < previousChunkCount; idx++) {
    const chunkId = `${assetKey}__${idx}`;
    if (existingChunkIds && !existingChunkIds.has(chunkId)) continue;
    const path = `users/${uid}/assetChunks/${chunkId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'assetChunks', chunkId));
      wroteAny = true;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  return { nextChunkCount: slices.length, nextChunkIds, wroteAny };
}

/**
 * Memuat seluruh data ruang kerja pengguna dari Firestore sekali saat login,
 * termasuk potongan KOP Dinas, Logo Aplikasi, dan Dokumen Template.
 */
export async function loadWorkspaceFromCloud(uid: string): Promise<CloudWorkspaceData> {
  const result: CloudWorkspaceData = {
    hasWorkspace: false,
    hasRootDoc: false,
    opdChunkCount: 0,
    existingSections: new Set<SectionId>(),
    existingOpdChunkIndices: new Set<number>(),
    existingAssetChunkIds: new Set<string>(),
    assets: new Map<string, string>(),
    assetChunkCounts: new Map<string, number>(),
  };

  const userPath = `users/${uid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      result.hasWorkspace = true;
      result.hasRootDoc = true;
      if (typeof data.tahunAnggaran === 'string') result.tahunAnggaran = data.tahunAnggaran;
      if (typeof data.activeUserId === 'string') result.activeUserId = data.activeUserId;
      if (typeof data.opdChunkCount === 'number') result.opdChunkCount = data.opdChunkCount;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const sectionsPath = `users/${uid}/sections`;
  try {
    const q = query(
      collection(db, 'users', uid, 'sections'),
      where('ownerId', '==', uid),
      limit(MAX_SECTIONS_QUERY)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      result.hasWorkspace = true;
    }
    snap.forEach((docSnap) => {
      const sectionId = docSnap.id as SectionId;
      const docData = docSnap.data();
      result.existingSections.add(sectionId);
      if (sectionId === 'settings') {
        if (docData.data && typeof docData.data === 'object') {
          result.settings = docData.data as Partial<AppSettings>;
        }
      } else if (sectionId === 'rolePermissions') {
        if (docData.data && typeof docData.data === 'object') {
          result.rolePermissions = docData.data as RolePermissionMap;
        }
      } else if (Array.isArray(docData.items)) {
        (result as unknown as Record<string, unknown>)[sectionId] = docData.items;
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, sectionsPath);
  }

  const chunksPath = `users/${uid}/opdChunks`;
  try {
    const q = query(
      collection(db, 'users', uid, 'opdChunks'),
      where('ownerId', '==', uid),
      limit(MAX_OPD_CHUNKS_QUERY)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      result.hasWorkspace = true;
      const chunkDocs: { index: number; items: MasterOpd[] }[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const idx = typeof d.chunkIndex === 'number' ? d.chunkIndex : 0;
        result.existingOpdChunkIndices.add(idx);
        if (Array.isArray(d.items)) {
          chunkDocs.push({ index: idx, items: d.items as MasterOpd[] });
        }
      });
      chunkDocs.sort((a, b) => a.index - b.index);
      result.opdChunkCount = Math.max(result.opdChunkCount, chunkDocs.length);
      result.masterOpd = chunkDocs.flatMap((c) => c.items);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, chunksPath);
  }

  const assetsPath = `users/${uid}/assetChunks`;
  try {
    const q = query(
      collection(db, 'users', uid, 'assetChunks'),
      where('ownerId', '==', uid),
      limit(MAX_ASSET_CHUNKS_QUERY)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      result.hasWorkspace = true;
      const rawAssets: RawAssetChunkDoc[] = [];
      snap.forEach((docSnap) => {
        result.existingAssetChunkIds.add(docSnap.id);
        const d = docSnap.data();
        if (
          typeof d.assetKey === 'string' &&
          typeof d.chunkIndex === 'number' &&
          typeof d.totalChunks === 'number' &&
          typeof d.data === 'string'
        ) {
          rawAssets.push({
            assetKey: d.assetKey,
            chunkIndex: d.chunkIndex,
            totalChunks: d.totalChunks,
            data: d.data,
          });
        }
      });
      const reconstructed = reconstructAssets(rawAssets);
      result.assets = reconstructed.assets;
      result.assetChunkCounts = reconstructed.chunkCounts;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, assetsPath);
  }

  return result;
}

function isFirestoreTimestamp(value: unknown): boolean {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  );
}

const ALLOWED_WORKSPACE_KEYS = new Set([
  'uid',
  'email',
  'displayName',
  'tahunAnggaran',
  'activeUserId',
  'opdChunkCount',
  'schemaVersion',
  'createdAt',
  'updatedAt',
]);

const REQUIRED_WORKSPACE_KEYS = [
  'uid',
  'tahunAnggaran',
  'activeUserId',
  'opdChunkCount',
  'schemaVersion',
  'createdAt',
  'updatedAt',
];

function isValidExistingWorkspaceDoc(data: Record<string, unknown>, uid: string): boolean {
  const keys = Object.keys(data);
  if (keys.some((k) => !ALLOWED_WORKSPACE_KEYS.has(k))) return false;
  if (REQUIRED_WORKSPACE_KEYS.some((k) => !(k in data))) return false;
  if (data.uid !== uid) return false;
  if (data.schemaVersion !== 1) return false;
  if (!isFirestoreTimestamp(data.createdAt)) return false;
  if (!isFirestoreTimestamp(data.updatedAt)) return false;
  if ('email' in data && (typeof data.email !== 'string' || data.email.length > 200)) return false;
  if (
    'displayName' in data &&
    (typeof data.displayName !== 'string' || data.displayName.length > 120)
  ) {
    return false;
  }
  if (
    typeof data.tahunAnggaran !== 'string' ||
    data.tahunAnggaran.length < 4 ||
    data.tahunAnggaran.length > 10
  ) {
    return false;
  }
  if (
    typeof data.activeUserId !== 'string' ||
    data.activeUserId.length === 0 ||
    data.activeUserId.length > 128
  ) {
    return false;
  }
  if (
    typeof data.opdChunkCount !== 'number' ||
    !Number.isInteger(data.opdChunkCount) ||
    data.opdChunkCount < 0 ||
    data.opdChunkCount > 50
  ) {
    return false;
  }
  return true;
}

export async function saveWorkspaceMeta(
  uid: string,
  meta: {
    email?: string | null;
    displayName?: string | null;
    tahunAnggaran: string;
    activeUserId: string;
    opdChunkCount: number;
  },
  existsInCloud: boolean
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const rawTahun = String(meta.tahunAnggaran || '').trim().slice(0, 10);
  const safeTahun = rawTahun.length >= 4 ? rawTahun : '2026';
  const safeActive = String(meta.activeUserId || '').trim().slice(0, 128) || 'usr-1';
  const safeChunkCount = Number.isFinite(meta.opdChunkCount)
    ? Math.max(0, Math.min(50, Math.trunc(meta.opdChunkCount)))
    : 0;

  const optional: Record<string, string> = {};
  if (meta.email && meta.email.trim()) optional.email = meta.email.trim().slice(0, 200);
  if (meta.displayName && meta.displayName.trim()) {
    optional.displayName = meta.displayName.trim().slice(0, 120);
  }

  const updatePayload = {
    ...optional,
    tahunAnggaran: safeTahun,
    activeUserId: safeActive,
    opdChunkCount: safeChunkCount,
    updatedAt: serverTimestamp(),
  };

  const createPayload = {
    uid,
    ...optional,
    tahunAnggaran: safeTahun,
    activeUserId: safeActive,
    opdChunkCount: safeChunkCount,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const migrateLegacyRootDoc = async (): Promise<void> => {
    await deleteDoc(ref);
    await setDoc(ref, createPayload);
  };

  try {
    if (existsInCloud) {
      try {
        await updateDoc(ref, updatePayload);
      } catch (err) {
        if (isMissingDocOrPermissionError(err)) {
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, createPayload);
          } else {
            const existingData = (snap.data() || {}) as Record<string, unknown>;
            if (!isValidExistingWorkspaceDoc(existingData, uid)) {
              console.warn(
                'Migrating legacy user workspace metadata doc:',
                Object.keys(existingData)
              );
              await migrateLegacyRootDoc();
            } else {
              console.warn('Workspace metadata update rejected despite valid local schema check', {
                existingKeys: Object.keys(existingData),
                updateKeys: Object.keys(updatePayload),
              });
              throw err;
            }
          }
        } else {
          throw err;
        }
      }
    } else {
      try {
        await setDoc(ref, createPayload);
      } catch (err) {
        if (isMissingDocOrPermissionError(err)) {
          const snap = await getDoc(ref);
          if (snap.exists()) {
            const existingData = (snap.data() || {}) as Record<string, unknown>;
            if (!isValidExistingWorkspaceDoc(existingData, uid)) {
              await migrateLegacyRootDoc();
            } else {
              await updateDoc(ref, updatePayload);
            }
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveListSection(
  uid: string,
  sectionId: ListSectionId,
  items: unknown[],
  existsInCloud: boolean
): Promise<void> {
  const path = `users/${uid}/sections/${sectionId}`;
  const ref = doc(db, 'users', uid, 'sections', sectionId);
  const cleanItems =
    sectionId === 'docTemplates'
      ? sanitizeDocTemplatesForCloud(items as DocumentTemplateConfig[])
      : stripUndefined(items.slice(0, 5000));
  const updatePayload = {
    items: cleanItems,
    updatedAt: serverTimestamp(),
  };
  const createPayload = {
    ownerId: uid,
    section: sectionId,
    items: cleanItems,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existsInCloud) {
      try {
        await updateDoc(ref, updatePayload);
      } catch (err) {
        if (isMissingDocOrPermissionError(err)) {
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, createPayload);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    } else {
      try {
        await setDoc(ref, createPayload);
      } catch (err) {
        if (isMissingDocOrPermissionError(err)) {
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, updatePayload);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveMapSection(
  uid: string,
  sectionId: MapSectionId,
  rawData: Record<string, unknown>,
  existsInCloud: boolean
): Promise<void> {
  const path = `users/${uid}/sections/${sectionId}`;
  const ref = doc(db, 'users', uid, 'sections', sectionId);
  const cleanData =
    sectionId === 'settings'
      ? sanitizeSettingsForCloud(rawData as unknown as AppSettings)
      : (stripUndefined(rawData) as Record<string, unknown>);
  const updatePayload = {
    data: cleanData,
    updatedAt: serverTimestamp(),
  };
  const createPayload = {
    ownerId: uid,
    section: sectionId,
    data: cleanData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existsInCloud) {
      try {
        await updateDoc(ref, updatePayload);
      } catch (err) {
        if (isMissingDocOrPermissionError(err)) {
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, createPayload);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    } else {
      try {
        await setDoc(ref, createPayload);
      } catch (err) {
        if (isMissingDocOrPermissionError(err)) {
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, updatePayload);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveOpdChunks(
  uid: string,
  items: MasterOpd[],
  previousChunkCount: number,
  previousChunkHashes: Map<number, string>,
  existingChunkIndices?: Set<number>
): Promise<{
  nextChunkCount: number;
  nextChunkHashes: Map<number, string>;
  nextChunkIndices: Set<number>;
  wroteAny: boolean;
}> {
  const chunks = chunkMasterOpd(items);
  const nextChunkHashes = new Map<number, string>();
  const nextChunkIndices = new Set<number>();
  let wroteAny = false;

  for (let idx = 0; idx < chunks.length; idx++) {
    const cleanItems = stripUndefined(chunks[idx]);
    const hash = JSON.stringify(cleanItems);
    nextChunkHashes.set(idx, hash);
    nextChunkIndices.add(idx);
    const existsInCloud = existingChunkIndices
      ? existingChunkIndices.has(idx)
      : idx < previousChunkCount || previousChunkHashes.has(idx);
    if (previousChunkHashes.get(idx) === hash && existsInCloud) {
      continue;
    }
    const chunkId = `chunk_${idx}`;
    const path = `users/${uid}/opdChunks/${chunkId}`;
    const ref = doc(db, 'users', uid, 'opdChunks', chunkId);
    const updatePayload = {
      items: cleanItems,
      updatedAt: serverTimestamp(),
    };
    const createPayload = {
      ownerId: uid,
      chunkIndex: idx,
      items: cleanItems,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      if (existsInCloud) {
        try {
          await updateDoc(ref, updatePayload);
        } catch (err) {
          if (isMissingDocOrPermissionError(err)) {
            const snap = await getDoc(ref);
            if (!snap.exists()) {
              await setDoc(ref, createPayload);
            } else {
              throw err;
            }
          } else {
            throw err;
          }
        }
      } else {
        try {
          await setDoc(ref, createPayload);
        } catch (err) {
          if (isMissingDocOrPermissionError(err)) {
            const snap = await getDoc(ref);
            if (snap.exists()) {
              await updateDoc(ref, updatePayload);
            } else {
              throw err;
            }
          } else {
            throw err;
          }
        }
      }
      wroteAny = true;
    } catch (error) {
      handleFirestoreError(
        error,
        existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
        path
      );
    }
  }

  for (let idx = chunks.length; idx < previousChunkCount; idx++) {
    if (existingChunkIndices && !existingChunkIndices.has(idx)) continue;
    const chunkId = `chunk_${idx}`;
    const path = `users/${uid}/opdChunks/${chunkId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'opdChunks', chunkId));
      wroteAny = true;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  return { nextChunkCount: chunks.length, nextChunkHashes, nextChunkIndices, wroteAny };
}

export function subscribeWorkspaceUpdates(
  uid: string,
  callbacks: {
    onSectionUpdate: (sectionId: SectionId, payload: unknown[] | Record<string, unknown>) => void;
    onOpdChunksUpdate: (
      items: MasterOpd[],
      chunkHashes: Map<number, string>,
      chunkCount: number,
      chunkIndices: Set<number>
    ) => void;
    onAssetsUpdate: (
      assets: Map<string, string>,
      assetChunkCounts: Map<string, number>,
      assetChunkIds: Set<string>
    ) => void;
    onError?: (error: unknown) => void;
  }
): () => void {
  const sectionsQuery = query(
    collection(db, 'users', uid, 'sections'),
    where('ownerId', '==', uid),
    limit(MAX_SECTIONS_QUERY)
  );
  const unsubSections = onSnapshot(
    sectionsQuery,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return;
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'removed') return;
        const sectionId = change.doc.id as SectionId;
        const d = change.doc.data();
        if (
          (sectionId === 'settings' || sectionId === 'rolePermissions') &&
          d.data &&
          typeof d.data === 'object'
        ) {
          callbacks.onSectionUpdate(sectionId, d.data as Record<string, unknown>);
        } else if (Array.isArray(d.items)) {
          callbacks.onSectionUpdate(sectionId, d.items as unknown[]);
        }
      });
    },
    (error) => {
      if (callbacks.onError) {
        callbacks.onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/sections`);
      }
    }
  );

  const chunksQuery = query(
    collection(db, 'users', uid, 'opdChunks'),
    where('ownerId', '==', uid),
    limit(MAX_OPD_CHUNKS_QUERY)
  );
  const unsubChunks = onSnapshot(
    chunksQuery,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return;
      const chunkDocs: { index: number; items: MasterOpd[] }[] = [];
      const chunkHashes = new Map<number, string>();
      const chunkIndices = new Set<number>();
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const idx = typeof d.chunkIndex === 'number' ? d.chunkIndex : 0;
        chunkIndices.add(idx);
        if (Array.isArray(d.items)) {
          const items = d.items as MasterOpd[];
          chunkDocs.push({ index: idx, items });
          chunkHashes.set(idx, JSON.stringify(stripUndefined(items)));
        }
      });
      chunkDocs.sort((a, b) => a.index - b.index);
      if (chunkDocs.length > 0) {
        callbacks.onOpdChunksUpdate(
          chunkDocs.flatMap((c) => c.items),
          chunkHashes,
          chunkDocs.length,
          chunkIndices
        );
      }
    },
    (error) => {
      if (callbacks.onError) {
        callbacks.onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/opdChunks`);
      }
    }
  );

  const assetsQuery = query(
    collection(db, 'users', uid, 'assetChunks'),
    where('ownerId', '==', uid),
    limit(MAX_ASSET_CHUNKS_QUERY)
  );
  const unsubAssets = onSnapshot(
    assetsQuery,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return;
      const rawAssets: RawAssetChunkDoc[] = [];
      const assetChunkIds = new Set<string>();
      snapshot.forEach((docSnap) => {
        assetChunkIds.add(docSnap.id);
        const d = docSnap.data();
        if (
          typeof d.assetKey === 'string' &&
          typeof d.chunkIndex === 'number' &&
          typeof d.totalChunks === 'number' &&
          typeof d.data === 'string'
        ) {
          rawAssets.push({
            assetKey: d.assetKey,
            chunkIndex: d.chunkIndex,
            totalChunks: d.totalChunks,
            data: d.data,
          });
        }
      });
      const reconstructed = reconstructAssets(rawAssets);
      callbacks.onAssetsUpdate(reconstructed.assets, reconstructed.chunkCounts, assetChunkIds);
    },
    (error) => {
      if (callbacks.onError) {
        callbacks.onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/assetChunks`);
      }
    }
  );

  return () => {
    unsubSections();
    unsubChunks();
    unsubAssets();
  };
}
