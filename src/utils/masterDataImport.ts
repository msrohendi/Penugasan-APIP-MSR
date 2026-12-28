import * as XLSX from 'xlsx';
import {
  AUDITI_CATEGORIES,
  AuditiCategory,
  IRBAN_OPTIONS,
  IrbanCode,
  MasterJenisPengawasan,
  MasterOpd,
  MasterPegawai,
  StatusSekolah,
} from '../types';
import { resolveOfficialPenanggungJawab } from './penanggungJawabMapping';

export interface ParsedImportRow<T> {
  rowNumber: number;
  data: T;
  warnings: string[];
}

export interface SkippedRowDetail {
  rowNumber: number;
  reason: string;
}

export interface ImportParseResult<T> {
  rows: ParsedImportRow<T>[];
  skipped: number;
  errors: string[];
  sheetName: string;
  detectedColumns?: string[];
  skippedDetails?: SkippedRowDetail[];
  delimiter?: string;
  totalRawRows?: number;
}

function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, '');
}

function detectCsvDelimiter(sampleText: string): string {
  const lines = sampleText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 5);
  if (lines.length === 0) return ',';

  const candidates = [';', ',', '\t'];
  let best = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    let totalCount = 0;
    for (const line of lines) {
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          totalCount += 1;
        }
      }
    }
    if (totalCount > bestScore) {
      bestScore = totalCount;
      best = delim;
    }
  }

  return bestScore > 0 ? best : ',';
}

function describeDelimiter(delim?: string): string {
  if (!delim) return '';
  if (delim === ';') return 'titik koma (;)';
  if (delim === '\t') return 'tab';
  return 'koma (,)';
}

interface LoadedSheetData {
  sheetName: string;
  rawRows: Record<string, unknown>[];
  detectedColumns: string[];
  delimiter?: string;
  error?: string;
}

async function readWorkbookFromFile(file: File): Promise<LoadedSheetData> {
  if (file.size === 0) {
    return {
      sheetName: '',
      rawRows: [],
      detectedColumns: [],
      error: `File "${file.name}" kosong (0 byte). Pastikan file sudah berisi data dan disimpan dengan benar.`,
    };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  let workbook: XLSX.WorkBook;
  let delimiter: string | undefined;

  if (ext === 'csv') {
    const rawText = await file.text();
    const cleanText = stripBom(rawText);
    if (!cleanText.trim()) {
      return {
        sheetName: '',
        rawRows: [],
        detectedColumns: [],
        error: `Isi file CSV "${file.name}" kosong. Pastikan baris judul kolom dan data sudah terisi.`,
      };
    }
    delimiter = detectCsvDelimiter(cleanText);
    workbook = XLSX.read(cleanText, {
      type: 'string',
      FS: delimiter,
      raw: true,
    });
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array' });
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return {
      sheetName: '',
      rawRows: [],
      detectedColumns: [],
      delimiter,
      error: `File "${file.name}" tidak memiliki sheet/lembar data yang dapat dibaca.`,
    };
  }

  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  // Ambil daftar nama kolom dari baris header sheet atau object pertama
  const headerMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });
  const firstRowHeaders = Array.isArray(headerMatrix[0])
    ? headerMatrix[0].map((h) => stripBom(String(h ?? '')).trim()).filter(Boolean)
    : [];
  const detectedColumns =
    firstRowHeaders.length > 0
      ? firstRowHeaders
      : rawRows[0]
      ? Object.keys(rawRows[0]).map((k) => stripBom(k).trim()).filter(Boolean)
      : [];

  if (detectedColumns.length === 1 && /[;\t]/.test(detectedColumns[0])) {
    return {
      sheetName,
      rawRows,
      detectedColumns,
      delimiter,
      error: `Seluruh judul kolom terbaca sebagai satu kolom ("${detectedColumns[0]}"). Pemisah kolom CSV tidak cocok — simpan ulang file sebagai Excel (.xlsx) atau CSV UTF-8 dengan pemisah titik koma (;) atau koma (,).`,
    };
  }

  if (rawRows.length === 0) {
    return {
      sheetName,
      rawRows: [],
      detectedColumns,
      delimiter,
      error:
        detectedColumns.length > 0
          ? `File hanya berisi baris judul kolom (${detectedColumns.join(', ')}) tanpa baris data di bawahnya.`
          : `Tidak ditemukan baris data di dalam file "${file.name}".`,
    };
  }

  return {
    sheetName,
    rawRows,
    detectedColumns,
    delimiter,
  };
}

function buildMissingColumnError(
  expectedLabel: string,
  detectedColumns: string[],
  delimiter?: string
): string {
  const parts: string[] = [
    `Tidak ditemukan baris valid. Pastikan file memiliki kolom ${expectedLabel}.`,
  ];
  if (detectedColumns.length > 0) {
    parts.push(`Kolom yang terdeteksi di file: ${detectedColumns.join(', ')}.`);
  }
  if (delimiter) {
    parts.push(`Pemisah CSV terdeteksi: ${describeDelimiter(delimiter)}.`);
  }
  return parts.join(' ');
}

function normalizeHeaderKey(key: string): string {
  return stripBom(key.toString())
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function buildNormalizedRow(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  Object.entries(raw).forEach(([k, v]) => {
    const norm = normalizeHeaderKey(k);
    if (!norm) return;
    out[norm] = v === null || v === undefined ? '' : stripBom(String(v)).trim();
  });
  return out;
}

function pickField(row: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    if (row[alias] !== undefined && row[alias] !== '') {
      return row[alias];
    }
  }
  return '';
}

export function normalizeIrban(raw: string): { value: IrbanCode; matched: boolean } {
  const s = raw.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!s) return { value: 'Irban I', matched: false };

  if (s.includes('sekretariat') || s === 'sekre' || s === 'sekret') {
    return { value: 'Sekretariat', matched: true };
  }
  if (s.includes('arb') || s.includes('reformasi') || s.includes('pencegahan')) {
    return { value: 'Irban ARB', matched: true };
  }
  if (s.includes('khusus') || s.includes('investigasi') || s === 'irban v' || s === 'irban 5' || s === '5') {
    return { value: 'Irban Khusus', matched: true };
  }
  if (s === 'irban iii' || s === 'irban 3' || s === 'wilayah iii' || s === 'wilayah 3' || s === 'iii' || s === '3') {
    return { value: 'Irban III', matched: true };
  }
  if (s === 'irban ii' || s === 'irban 2' || s === 'wilayah ii' || s === 'wilayah 2' || s === 'ii' || s === '2') {
    return { value: 'Irban II', matched: true };
  }
  if (s === 'irban i' || s === 'irban 1' || s === 'wilayah i' || s === 'wilayah 1' || s === 'i' || s === '1') {
    return { value: 'Irban I', matched: true };
  }

  const exact = IRBAN_OPTIONS.find((opt) => opt.toLowerCase() === s);
  if (exact) return { value: exact, matched: true };

  return { value: 'Irban I', matched: false };
}

const PAUD_JENJANG_SET = new Set(['paud', 'paudq', 'tk', 'kb', 'kober', 'tpa', 'sps', 'ra', 'ba', 'ta']);

function isPaudHint(rawJenjang: string, nama: string): boolean {
  const j = rawJenjang.toLowerCase().trim();
  if (j && (PAUD_JENJANG_SET.has(j) || /\b(paud|paudq|kober|taman kanak|kelompok bermain|raudhatul)\b/.test(j))) {
    return true;
  }
  const s = nama.toLowerCase();
  return /\b(paud|paudq|tk|tkn|tkit|kb|kober|ra|taman kanak|kelompok bermain|raudhatul)\b/.test(s);
}

export function inferCategoryFromName(nama: string): AuditiCategory {
  const s = nama.toLowerCase();
  if (/\b(pemda|pemkab|pemerintah daerah|tingkat pemda|kabupaten sumedang$)\b/.test(s)) return 'Pemda';
  if (/\b(kdkmp|koperasi desa|koperasi kelurahan|merah putih)\b/.test(s)) return 'KDKMP';
  if (/\b(bum\s*desa\s*bersama|bumdesma|bumdes\s*bersama)\b/.test(s)) return 'BUM Desa Bersama';
  if (/\b(bum\s*desa|bumdes)\b/.test(s)) return 'BUM Desa';
  if (/\bkelurahan\b/.test(s)) return 'Kelurahan';
  if (/\b(paud|paudq|tk|tkn|tkit|kb|kober|ra|tpa|sps|taman kanak|kelompok bermain|raudhatul)\b/.test(s)) {
    return 'PAUD';
  }
  if (/\b(smp|smpn|mts|smp negeri|sd|sdn|sd negeri|mi|sma|sman|smk|smkn)\b/.test(s)) {
    return 'Sekolah Formal';
  }
  if (/\bdesa\b/.test(s)) return 'Desa';
  if (/\b(perumda|pdam|bumd|bpr|perseroda|pt\.?\s)\b/.test(s)) return 'BUMD';
  if (/\b(rsud|puskesmas|blud|uptd kesehatan)\b/.test(s)) return 'BLUD';
  if (/\b(perorangan|kelompok|pokmas|poktan|gapoktan|lsm|yayasan|ormas)\b/.test(s)) {
    return 'Perorangan / Kelompok';
  }
  return 'OPD';
}

export function inferJenjangFromName(nama: string, rawHint?: string): string {
  const combined = `${rawHint || ''} ${nama}`.toLowerCase();
  if (/\b(mts|mtsn|tsanawiyah)\b/.test(combined)) return 'MTs';
  if (/\b(smp|smpn|smp negeri|sekolah menengah pertama)\b/.test(combined)) return 'SMP';
  if (/\b(smk|smkn|kejuruan)\b/.test(combined)) return 'SMK';
  if (/\b(sma|sman|sekolah menengah atas|man\b)\b/.test(combined)) return 'SMA';
  if (/\b(mi|min|ibtidaiyah)\b/.test(combined)) return 'MI';
  if (/\b(sd|sdn|sd negeri|sekolah dasar)\b/.test(combined)) return 'SD';
  if (/\b(paudq|paud qu|paud al.?qur)\b/.test(combined)) return 'PAUDQ';
  if (/\b(tk|tkn|tkit|taman kanak)\b/.test(combined)) return 'TK';
  if (/\b(kb|kober|kelompok bermain)\b/.test(combined)) return 'KB';
  if (/\b(tpa|penitipan anak)\b/.test(combined)) return 'TPA';
  if (/\b(sps|satuan paud sejenis)\b/.test(combined)) return 'SPS';
  if (/\b(ra|ra\/ba\/ta|raudhatul athfal)\b/.test(combined)) return 'RA';
  if (/\bpaud\b/.test(combined)) return 'PAUD';
  return 'SD';
}

export function normalizeJenjang(raw: string, nameHint: string, rawCatHint?: string): string {
  const s = raw.toLowerCase().trim();
  if (!s) return inferJenjangFromName(nameHint, rawCatHint);
  if (s === 'sd' || s.includes('sdn') || s.includes('sekolah dasar')) return 'SD';
  if (s === 'smp' || s.includes('smpn') || s.includes('menengah pertama')) return 'SMP';
  if (s === 'mi' || s.includes('ibtidaiyah')) return 'MI';
  if (s === 'mts' || s.includes('tsanawiyah')) return 'MTs';
  if (s === 'sma' || s.includes('sman') || s.includes('menengah atas')) return 'SMA';
  if (s === 'smk' || s.includes('smkn') || s.includes('kejuruan')) return 'SMK';
  if (s === 'paudq' || s.includes('paudq') || s.includes('paud-q')) return 'PAUDQ';
  if (s === 'tk' || s === 'tkit' || s === 'tkn' || s.includes('taman kanak')) return 'TK';
  if (s === 'kb' || s === 'kober' || s.includes('kelompok bermain')) return 'KB';
  if (s === 'tpa' || s.includes('penitipan anak')) return 'TPA';
  if (s === 'sps' || s.includes('sejenis')) return 'SPS';
  if (s === 'ra' || s.startsWith('ra/') || s.includes('raudhatul')) return 'RA';
  if (s === 'paud') return 'PAUD';
  return raw.trim();
}

export function normalizeStatusSekolah(raw: string, nameHint: string): StatusSekolah {
  const s = raw.toLowerCase().trim();
  if (s.includes('swasta') || s === 's' || s.includes('private')) return 'Swasta';
  if (s.includes('negeri') || s === 'n' || s.includes('public')) return 'Negeri';
  if (/\b(sdn|smpn|sman|smkn|min|mtsn|man|tkn|negeri)\b/i.test(nameHint)) return 'Negeri';
  return 'Swasta';
}

export function normalizeCategory(
  raw: string,
  nameHint: string
): { value: AuditiCategory; matched: boolean } {
  const s = raw.toLowerCase().trim();
  if (!s) {
    return { value: inferCategoryFromName(nameHint), matched: false };
  }
  const upper = raw.toUpperCase().trim();
  const exact = AUDITI_CATEGORIES.find((cat) => cat.toUpperCase() === upper);
  if (exact) return { value: exact, matched: true };

  if (s.includes('pemda') || s.includes('pemkab') || s.includes('pemerintah daerah')) {
    return { value: 'Pemda', matched: true };
  }
  if (s.includes('bumd') || s.includes('perumda') || s.includes('pdam') || s.includes('bpr')) {
    return { value: 'BUMD', matched: true };
  }
  if (s.includes('blud') || s.includes('rsud') || s.includes('puskesmas')) {
    return { value: 'BLUD', matched: true };
  }
  if (s.includes('kdkmp') || s.includes('koperasi desa') || s.includes('koperasi kelurahan') || s.includes('merah putih')) {
    return { value: 'KDKMP', matched: true };
  }
  if (s.includes('bum desa bersama') || s.includes('bumdesma') || s.includes('bumdes bersama')) {
    return { value: 'BUM Desa Bersama', matched: true };
  }
  if (s.includes('bum desa') || s.includes('bumdes')) {
    return { value: 'BUM Desa', matched: true };
  }
  if (s.includes('kelurahan')) {
    return { value: 'Kelurahan', matched: true };
  }
  if (s.includes('desa') || s.includes('pemdes')) {
    return { value: 'Desa', matched: true };
  }
  if (
    s.includes('paud') ||
    s.includes('paudq') ||
    s.includes('tk') ||
    s.includes('kb') ||
    s.includes('kober') ||
    s.includes('tpa') ||
    s.includes('sps') ||
    s === 'ra' ||
    s.includes('ra/')
  ) {
    return { value: 'PAUD', matched: true };
  }
  if (
    s.includes('sekolah formal') ||
    s.includes('sekolah') ||
    s.includes('smp') ||
    s.includes('sekolah menengah pertama') ||
    s === 'sd' ||
    s.includes('sdn') ||
    s.includes('sekolah dasar') ||
    s === 'mi' ||
    s === 'mts' ||
    s === 'sma' ||
    s === 'smk'
  ) {
    return { value: 'Sekolah Formal', matched: true };
  }
  if (s.includes('opd') || s.includes('skpd') || s.includes('dinas') || s.includes('badan') || s.includes('kecamatan') || s.includes('setda')) {
    return { value: 'OPD', matched: true };
  }
  if (s.includes('perorangan') || s.includes('kelompok') || s.includes('pokmas') || s.includes('individu')) {
    return { value: 'Perorangan / Kelompok', matched: true };
  }

  return { value: inferCategoryFromName(nameHint), matched: false };
}

function normalizeAktif(raw: string): boolean {
  if (!raw) return true;
  const s = raw.toLowerCase().trim();
  if (['nonaktif', 'non aktif', 'tidak aktif', 'tidak', 'no', 'false', '0', 'inactive'].includes(s)) {
    return false;
  }
  return true;
}

function makeCodePrefix(kategori: AuditiCategory): string {
  switch (kategori) {
    case 'Pemda':
      return 'PEMDA';
    case 'BUMD':
      return 'BUMD';
    case 'BLUD':
      return 'BLUD';
    case 'Kelurahan':
      return 'KEL';
    case 'Desa':
      return 'DESA';
    case 'BUM Desa':
      return 'BUMDES';
    case 'BUM Desa Bersama':
      return 'BUMDESMA';
    case 'KDKMP':
      return 'KDKMP';
    case 'PAUD':
      return 'PAUD';
    case 'Sekolah Formal':
      return 'SF';
    case 'Perorangan / Kelompok':
      return 'PK';
    default:
      return 'OPD';
  }
}

export function generateNextOpdCode(existing: MasterOpd[], kategori: AuditiCategory): string {
  const prefix = makeCodePrefix(kategori);
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  existing.forEach((o) => {
    const m = o.kode.match(regex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return `${prefix}-${String(maxNum + 1).padStart(2, '0')}`;
}

export async function parseOpdFile(
  file: File,
  existingOpd: MasterOpd[],
  forcedCategory?: AuditiCategory
): Promise<ImportParseResult<Omit<MasterOpd, 'id'>>> {
  const loaded = await readWorkbookFromFile(file);
  if (loaded.error) {
    return {
      rows: [],
      skipped: 0,
      errors: [loaded.error],
      sheetName: loaded.sheetName,
      detectedColumns: loaded.detectedColumns,
      delimiter: loaded.delimiter,
      totalRawRows: loaded.rawRows.length,
    };
  }
  const { sheetName, rawRows, detectedColumns, delimiter } = loaded;

  const rows: ParsedImportRow<Omit<MasterOpd, 'id'>>[] = [];
  const errors: string[] = [];
  const skippedDetails: SkippedRowDetail[] = [];
  let skipped = 0;

  const runningCounters: Record<string, number> = {};
  AUDITI_CATEGORIES.forEach((cat) => {
    const prefix = makeCodePrefix(cat);
    const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
    let maxNum = 0;
    existingOpd.forEach((o) => {
      const m = o.kode.match(regex);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    runningCounters[cat] = maxNum;
  });

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // 1-indexed + header
    const norm = buildNormalizedRow(raw);
    const nama = pickField(norm, [
      'nama',
      'nama_opd',
      'nama_entitas',
      'nama_unit',
      'nama_instansi',
      'nama_lembaga',
      'nama_sekolah',
      'nama_desa',
      'instansi',
      'unit_kerja',
      'auditi',
      'opd',
    ]);
    if (!nama) {
      skipped += 1;
      const hasAnyValue = Object.values(norm).some((v) => v !== '');
      if (hasAnyValue) {
        skippedDetails.push({
          rowNumber,
          reason: 'Kolom Nama / Nama Entitas kosong.',
        });
      }
      return;
    }

    const warnings: string[] = [];
    const rawKategori = pickField(norm, [
      'kategori',
      'jenis',
      'tipe',
      'kelompok',
      'jenis_entitas',
      'jenis_auditi',
      'category',
    ]);
    const rawNpsn = pickField(norm, ['npsn', 'no_npsn', 'nomor_npsn']);
    const rawJenjang = pickField(norm, ['jenjang', 'jenjang_pendidikan', 'tingkat', 'level']);
    const rawStatusSekolah = pickField(norm, ['status_sekolah', 'status', 'negeri_swasta']);
    const rawDesa = pickField(norm, ['desa', 'kelurahan', 'desa_kelurahan', 'desa_kel', 'nama_desa']);
    const rawKecamatan = pickField(norm, ['kecamatan', 'kec', 'nama_kecamatan']);
    const rawNik = pickField(norm, ['nik', 'nik_pimpinan', 'no_ktp', 'ktp', 'nomor_induk_kependudukan']);
    const rawNoKontak = pickField(norm, [
      'no_kontak',
      'kontak',
      'no_hp',
      'hp',
      'telepon',
      'telp',
      'no_telp',
      'wa',
      'whatsapp',
    ]);

    const catResult = forcedCategory
      ? { value: forcedCategory, matched: true }
      : !rawKategori && (rawNpsn || rawJenjang)
      ? {
          value: (isPaudHint(rawJenjang, nama) ? 'PAUD' : 'Sekolah Formal') as AuditiCategory,
          matched: true,
        }
      : normalizeCategory(rawKategori, nama);

    if (!catResult.matched) {
      warnings.push(
        rawKategori
          ? `Kategori "${rawKategori}" tidak dikenali, ditetapkan ke ${catResult.value}.`
          : `Kategori otomatis terdeteksi: ${catResult.value}.`
      );
    }

    const rawIrban = pickField(norm, [
      'penanggung_jawab',
      'pj',
      'wilayah_irban',
      'irban',
      'wilayah',
      'pengampu',
      'irban_pengampu',
      'unit_irban',
    ]);
    const irbanResult = normalizeIrban(rawIrban);
    if (!irbanResult.matched) {
      warnings.push(
        rawIrban
          ? `Penanggung Jawab "${rawIrban}" tidak dikenali, ditetapkan ke ${irbanResult.value}.`
          : `Penanggung Jawab kosong, ditetapkan default ke ${irbanResult.value}.`
      );
    }

    let kode = pickField(norm, [
      'kode',
      'kode_opd',
      'kode_entitas',
      'kode_unit',
      'id_unit',
      'npsn',
      'kode_desa',
    ]);
    if (!kode) {
      runningCounters[catResult.value] = (runningCounters[catResult.value] || 0) + 1;
      kode = `${makeCodePrefix(catResult.value)}-${String(runningCounters[catResult.value]).padStart(2, '0')}`;
    }

    const pimpinan =
      pickField(norm, [
        'pimpinan',
        'nama_pimpinan',
        'kepala',
        'kepala_dinas',
        'kepala_sekolah',
        'kepala_desa',
        'kades',
        'direktur',
        'nama_auditi',
      ]) || '-';

    const alamat =
      pickField(norm, ['alamat', 'lokasi', 'alamat_kantor', 'alamat_lengkap', 'jalan']) ||
      'Kabupaten Sumedang';

    const autoMappedIrban = !rawIrban
      ? resolveOfficialPenanggungJawab({
          kategori: catResult.value,
          nama,
          kecamatan: rawKecamatan,
          alamat,
        })
      : undefined;
    const finalIrban: IrbanCode = autoMappedIrban || irbanResult.value;
    if (autoMappedIrban) {
      // Hapus peringatan default kosong jika sudah terpetakan otomatis
      const emptyIdx = warnings.findIndex((w) => w.startsWith('Penanggung Jawab kosong'));
      if (emptyIdx !== -1) warnings.splice(emptyIdx, 1);
    }

    const isEducation = catResult.value === 'Sekolah Formal' || catResult.value === 'PAUD';

    rows.push({
      rowNumber,
      data: {
        kode,
        kategori: catResult.value,
        nama,
        pimpinan,
        alamat,
        wilayahIrban: finalIrban,
        ...(rawNik ? { nik: rawNik } : {}),
        ...(rawNoKontak ? { noKontak: rawNoKontak } : {}),
        ...(isEducation
          ? {
              npsn: rawNpsn || kode,
              jenjang: normalizeJenjang(
                rawJenjang,
                nama,
                catResult.value === 'PAUD' ? 'PAUD' : rawKategori
              ),
              statusSekolah: normalizeStatusSekolah(rawStatusSekolah, nama),
              desa: rawDesa || '-',
              kecamatan: rawKecamatan || '-',
            }
          : rawKecamatan
          ? {
              kecamatan: rawKecamatan,
            }
          : {}),
      },
      warnings,
    });
  });

  if (rows.length === 0) {
    errors.push(
      buildMissingColumnError('"Nama" atau "Nama Entitas"', detectedColumns, delimiter)
    );
  }

  return {
    rows,
    skipped,
    errors,
    sheetName,
    detectedColumns,
    skippedDetails,
    delimiter,
    totalRawRows: rawRows.length,
  };
}

async function parseEducationFile(
  file: File,
  existingOpd: MasterOpd[],
  targetCategory: 'Sekolah Formal' | 'PAUD'
): Promise<ImportParseResult<Omit<MasterOpd, 'id'>>> {
  const loaded = await readWorkbookFromFile(file);
  if (loaded.error) {
    return {
      rows: [],
      skipped: 0,
      errors: [loaded.error],
      sheetName: loaded.sheetName,
      detectedColumns: loaded.detectedColumns,
      delimiter: loaded.delimiter,
      totalRawRows: loaded.rawRows.length,
    };
  }
  const { sheetName, rawRows, detectedColumns, delimiter } = loaded;

  const rows: ParsedImportRow<Omit<MasterOpd, 'id'>>[] = [];
  const errors: string[] = [];
  const skippedDetails: SkippedRowDetail[] = [];
  let skipped = 0;

  const prefix = targetCategory === 'PAUD' ? 'PAUD' : 'SF';
  let seq = 0;
  const seqRegex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  existingOpd.forEach((o) => {
    const m = o.kode.match(seqRegex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > seq) seq = n;
    }
  });

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const norm = buildNormalizedRow(raw);
    const nama = pickField(norm, [
      'nama_entitas',
      'nama_sekolah',
      'nama_paud',
      'nama_lembaga',
      'nama',
      'sekolah',
      'paud',
      'satuan_pendidikan',
      'unit_kerja',
    ]);
    if (!nama) {
      skipped += 1;
      const hasAnyValue = Object.values(norm).some((v) => v !== '');
      if (hasAnyValue) {
        skippedDetails.push({
          rowNumber,
          reason: 'Kolom Nama Entitas kosong.',
        });
      }
      return;
    }

    const warnings: string[] = [];
    const rawNpsn = pickField(norm, ['npsn', 'no_npsn', 'nomor_npsn', 'kode', 'kode_sekolah']);
    let npsn = rawNpsn.replace(/\s+/g, '');
    if (!npsn) {
      seq += 1;
      npsn = `${prefix}-${String(seq).padStart(2, '0')}`;
      warnings.push('NPSN kosong, diberi kode sementara.');
    }

    const rawJenjang = pickField(norm, ['jenjang', 'jenjang_pendidikan', 'tingkat', 'level']);
    const jenjang = normalizeJenjang(
      rawJenjang,
      nama,
      targetCategory === 'PAUD' ? 'PAUD' : undefined
    );
    if (!rawJenjang) {
      warnings.push(`Jenjang otomatis terdeteksi: ${jenjang}.`);
    }

    const rawStatus = pickField(norm, ['status', 'status_sekolah', 'negeri_swasta']);
    const statusSekolah = normalizeStatusSekolah(rawStatus, nama);
    if (!rawStatus) {
      warnings.push(`Status otomatis terdeteksi: ${statusSekolah}.`);
    }

    const alamat = pickField(norm, ['alamat', 'lokasi', 'alamat_lengkap', 'jalan']) || '-';
    const desa =
      pickField(norm, ['desa', 'kelurahan', 'desa_kelurahan', 'desa_kel', 'nama_desa']) || '-';
    const kecamatan = pickField(norm, ['kecamatan', 'kec', 'nama_kecamatan']) || '-';

    const rawIrban = pickField(norm, [
      'penanggung_jawab',
      'pj',
      'wilayah_irban',
      'irban',
      'wilayah',
      'pengampu',
      'unit_irban',
    ]);
    const irbanResult = normalizeIrban(rawIrban);
    if (!irbanResult.matched) {
      warnings.push(
        rawIrban
          ? `Penanggung Jawab "${rawIrban}" tidak dikenali, ditetapkan ke ${irbanResult.value}.`
          : `Penanggung Jawab kosong, ditetapkan default ke ${irbanResult.value}.`
      );
    }

    const pimpinan =
      pickField(norm, ['kepala_sekolah', 'kepsek', 'pimpinan', 'nama_pimpinan']) || '-';

    const autoMappedIrban = !rawIrban
      ? resolveOfficialPenanggungJawab({
          kategori: targetCategory,
          nama,
          kecamatan,
          alamat,
        })
      : undefined;
    const finalIrban: IrbanCode = autoMappedIrban || irbanResult.value;
    if (autoMappedIrban) {
      const emptyIdx = warnings.findIndex((w) => w.startsWith('Penanggung Jawab kosong'));
      if (emptyIdx !== -1) warnings.splice(emptyIdx, 1);
    }

    rows.push({
      rowNumber,
      data: {
        kode: npsn,
        npsn,
        kategori: targetCategory,
        nama,
        jenjang,
        statusSekolah,
        pimpinan,
        alamat,
        desa,
        kecamatan,
        wilayahIrban: finalIrban,
      },
      warnings,
    });
  });

  if (rows.length === 0) {
    errors.push(
      buildMissingColumnError('"NPSN" dan "Nama Entitas"', detectedColumns, delimiter)
    );
  }

  return {
    rows,
    skipped,
    errors,
    sheetName,
    detectedColumns,
    skippedDetails,
    delimiter,
    totalRawRows: rawRows.length,
  };
}

export async function parseSekolahFile(
  file: File,
  existingOpd: MasterOpd[]
): Promise<ImportParseResult<Omit<MasterOpd, 'id'>>> {
  return parseEducationFile(file, existingOpd, 'Sekolah Formal');
}

export async function parsePaudFile(
  file: File,
  existingOpd: MasterOpd[]
): Promise<ImportParseResult<Omit<MasterOpd, 'id'>>> {
  return parseEducationFile(file, existingOpd, 'PAUD');
}

export async function parsePegawaiFile(
  file: File
): Promise<ImportParseResult<Omit<MasterPegawai, 'id'>>> {
  const loaded = await readWorkbookFromFile(file);
  if (loaded.error) {
    return {
      rows: [],
      skipped: 0,
      errors: [loaded.error],
      sheetName: loaded.sheetName,
      detectedColumns: loaded.detectedColumns,
      delimiter: loaded.delimiter,
      totalRawRows: loaded.rawRows.length,
    };
  }
  const { sheetName, rawRows, detectedColumns, delimiter } = loaded;

  const rows: ParsedImportRow<Omit<MasterPegawai, 'id'>>[] = [];
  const errors: string[] = [];
  let skipped = 0;

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const norm = buildNormalizedRow(raw);
    const nama = pickField(norm, ['nama', 'nama_pegawai', 'nama_lengkap', 'nama_dan_gelar', 'pegawai']);
    const rawNip = pickField(norm, ['nip', 'nomor_induk', 'nip_pegawai', 'nik']);
    const nip = rawNip.replace(/\s+/g, '');

    if (!nama || !nip) {
      if (nama || nip) {
        errors.push(`Baris ${rowNumber}: NIP dan Nama Pegawai wajib diisi.`);
      }
      skipped += 1;
      return;
    }

    const warnings: string[] = [];
    const pangkat =
      pickField(norm, ['pangkat', 'golongan', 'pangkat_golongan', 'pangkat_gol', 'gol']) ||
      'Penata Muda Tk. I (III/b)';
    const jabatan =
      pickField(norm, ['jabatan', 'posisi', 'peran', 'jabatan_fungsional']) ||
      'Auditor Ahli Pertama';

    const rawIrban = pickField(norm, [
      'penanggung_jawab',
      'pj',
      'irban',
      'wilayah_irban',
      'wilayah',
      'unit',
      'unit_kerja',
    ]);
    const irbanResult = normalizeIrban(rawIrban);
    if (!irbanResult.matched) {
      warnings.push(
        rawIrban
          ? `Penanggung Jawab "${rawIrban}" tidak dikenali, ditetapkan ke ${irbanResult.value}.`
          : `Penanggung Jawab kosong, ditetapkan default ke ${irbanResult.value}.`
      );
    }

    const rawAktif = pickField(norm, ['status', 'aktif', 'status_aktif', 'keterangan']);
    const aktif = normalizeAktif(rawAktif);

    rows.push({
      rowNumber,
      data: {
        nip,
        nama,
        pangkat,
        jabatan,
        irban: irbanResult.value,
        aktif,
      },
      warnings,
    });
  });

  if (rows.length === 0 && errors.length === 0) {
    errors.push(buildMissingColumnError('"NIP" dan "Nama"', detectedColumns, delimiter));
  }

  return {
    rows,
    skipped,
    errors,
    sheetName,
    detectedColumns,
    delimiter,
    totalRawRows: rawRows.length,
  };
}

const OPD_TEMPLATE_ROWS = [
  {
    Kode: 'PEMDA-01',
    Kategori: 'Pemda',
    Nama: 'Pemerintah Daerah Kabupaten Sumedang',
    Pimpinan: 'Sekretaris Daerah Kabupaten Sumedang',
    Alamat: 'Jl. Prabu Geusan Ulun No. 36, Sumedang Selatan',
    'Penanggung Jawab': 'Irban I',
  },
  {
    Kode: 'OPD-10',
    Kategori: 'OPD',
    Nama: 'Dinas Perhubungan',
    Pimpinan: 'Drs. Suriatno, M.Si.',
    Alamat: 'Jl. Prabu Geusan Ulun No. 45, Sumedang Selatan',
    'Penanggung Jawab': 'Irban I',
  },
  {
    Kode: 'BUMD-02',
    Kategori: 'BUMD',
    Nama: 'Perumda Air Minum Tirta Medal',
    Pimpinan: 'Rd. Moch. Taufik Suriakusumah, S.E.',
    Alamat: 'Jl. Raya Cimalaka No. 18, Kab. Sumedang',
    'Penanggung Jawab': 'Irban II',
  },
  {
    Kode: 'BLUD-02',
    Kategori: 'BLUD',
    Nama: 'UPTD Puskesmas Situ',
    Pimpinan: 'dr. Hj. Neni Kartika',
    Alamat: 'Jl. Prabu Gajah Agung No. 15, Sumedang Utara',
    'Penanggung Jawab': 'Irban III',
  },
  {
    Kode: 'DESA-02',
    Kategori: 'Desa',
    Nama: 'Desa Cimalaka',
    Pimpinan: 'Asep Hendra',
    Alamat: 'Jl. Raya Cimalaka No. 02, Kec. Cimalaka',
    'Penanggung Jawab': 'Irban ARB',
  },
  {
    Kode: 'PAUD-02',
    Kategori: 'PAUD',
    Nama: 'PAUD KB Melati',
    Pimpinan: 'Rina Kusmiati, S.Pd.AUD',
    Alamat: 'Dusun Sukamulya, Kec. Sumedang Utara',
    'Penanggung Jawab': 'Irban III',
  },
  {
    Kode: '20208742',
    Kategori: 'Sekolah Formal',
    NPSN: '20208742',
    Nama: 'SDN Panyingkiran I',
    Jenjang: 'SD',
    Status: 'Negeri',
    Pimpinan: 'Tatang Suryana, S.Pd.',
    Alamat: 'Jl. Panyingkiran No. 08',
    Desa: 'Situ',
    Kecamatan: 'Sumedang Utara',
    'Penanggung Jawab': 'Irban III',
  },
  {
    Kode: '20208415',
    Kategori: 'Sekolah Formal',
    NPSN: '20208415',
    Nama: 'SMPN 1 Sumedang',
    Jenjang: 'SMP',
    Status: 'Negeri',
    Pimpinan: 'Drs. H. Dedi Hermawan, M.Pd.',
    Alamat: 'Jl. Pangeran Geusan Ulun No. 11',
    Desa: 'Regol Wetan',
    Kecamatan: 'Sumedang Selatan',
    'Penanggung Jawab': 'Irban Khusus',
  },
];

const SEKOLAH_TEMPLATE_ROWS = [
  {
    NPSN: '20208742',
    'Nama Entitas': 'SDN Panyingkiran I',
    Jenjang: 'SD',
    Status: 'Negeri',
    Alamat: 'Jl. Panyingkiran No. 08',
    Desa: 'Situ',
    Kecamatan: 'Sumedang Utara',
    'Penanggung Jawab': 'Irban III',
  },
  {
    NPSN: '20208415',
    'Nama Entitas': 'SMPN 1 Sumedang',
    Jenjang: 'SMP',
    Status: 'Negeri',
    Alamat: 'Jl. Pangeran Geusan Ulun No. 11',
    Desa: 'Regol Wetan',
    Kecamatan: 'Sumedang Selatan',
    'Penanggung Jawab': 'Irban Khusus',
  },
];

const PEGAWAI_TEMPLATE_ROWS = [
  {
    NIP: '198605122011011005',
    Nama: 'Irwan Setiawan, S.E., M.Ak.',
    Pangkat: 'Penata Tk. I (III/d)',
    Jabatan: 'Auditor Ahli Muda',
    Irban: 'Irban ARB',
    Status: 'Aktif',
  },
  {
    NIP: '199108242019032009',
    Nama: 'Dewi Lestari, S.Ak.',
    Pangkat: 'Penata Muda Tk. I (III/b)',
    Jabatan: 'Auditor Ahli Pertama',
    Irban: 'Irban I',
    Status: 'Aktif',
  },
];

export function downloadOpdTemplate(format: 'xlsx' | 'csv'): void {
  const ws = XLSX.utils.json_to_sheet(OPD_TEMPLATE_ROWS);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 16 },
    { wch: 12 },
    { wch: 36 },
    { wch: 10 },
    { wch: 10 },
    { wch: 30 },
    { wch: 36 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master_Entitas');

  if (format === 'csv') {
    XLSX.writeFile(wb, 'Template_Master_OPD_Entitas_APIP.csv', { bookType: 'csv' });
  } else {
    XLSX.writeFile(wb, 'Template_Master_OPD_Entitas_APIP.xlsx');
  }
}

export function downloadSekolahTemplate(format: 'xlsx' | 'csv'): void {
  const ws = XLSX.utils.json_to_sheet(SEKOLAH_TEMPLATE_ROWS);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 34 },
    { wch: 10 },
    { wch: 10 },
    { wch: 34 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sekolah_Formal');

  if (format === 'csv') {
    XLSX.writeFile(wb, 'Template_Sekolah_Formal_APIP.csv', { bookType: 'csv' });
  } else {
    XLSX.writeFile(wb, 'Template_Sekolah_Formal_APIP.xlsx');
  }
}

export function downloadPegawaiTemplate(format: 'xlsx' | 'csv'): void {
  const ws = XLSX.utils.json_to_sheet(PEGAWAI_TEMPLATE_ROWS);
  ws['!cols'] = [{ wch: 22 }, { wch: 30 }, { wch: 26 }, { wch: 24 }, { wch: 16 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master_Pegawai');

  if (format === 'csv') {
    XLSX.writeFile(wb, 'Template_Master_Pegawai_APIP.csv', { bookType: 'csv' });
  } else {
    XLSX.writeFile(wb, 'Template_Master_Pegawai_APIP.xlsx');
  }
}

export function exportOpdToExcel(items: MasterOpd[]): void {
  const data = items.map((o) => ({
    Kode: o.kode,
    Kategori: o.kategori,
    NPSN: o.npsn || '',
    Nama: o.nama,
    Jenjang: o.jenjang || '',
    Status: o.statusSekolah || '',
    NIK: o.nik || '',
    Pimpinan: o.pimpinan,
    Alamat: o.alamat,
    'No Kontak': o.noKontak || '',
    Desa: o.desa || '',
    Kecamatan: o.kecamatan || '',
    'Penanggung Jawab': o.wilayahIrban,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 20 },
    { wch: 12 },
    { wch: 36 },
    { wch: 10 },
    { wch: 10 },
    { wch: 20 },
    { wch: 30 },
    { wch: 36 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 18 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master_Entitas');
  XLSX.writeFile(wb, 'Data_Master_Entitas_APIP_Sumedang.xlsx');
}

export function exportSekolahToExcel(items: MasterOpd[]): void {
  const data = items.map((o) => ({
    NPSN: o.npsn || o.kode,
    'Nama Entitas': o.nama,
    Jenjang: o.jenjang || '-',
    Status: o.statusSekolah || '-',
    Alamat: o.alamat,
    Desa: o.desa || '-',
    Kecamatan: o.kecamatan || '-',
    'Penanggung Jawab': o.wilayahIrban,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 34 },
    { wch: 10 },
    { wch: 10 },
    { wch: 34 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sekolah_Formal');
  XLSX.writeFile(wb, 'Data_Sekolah_Formal_APIP_Sumedang.xlsx');
}

const PAUD_TEMPLATE_ROWS = [
  {
    NPSN: '69758210',
    'Nama Entitas': 'KB AL-AZHAR',
    Jenjang: 'KB',
    Status: 'Swasta',
    Alamat: 'Dusun Cipeundeuy RT 05 RW 12',
    Desa: 'Cipacing',
    Kecamatan: 'Jatinangor',
    'Penanggung Jawab': 'Irban II',
  },
  {
    NPSN: '69849891',
    'Nama Entitas': 'TK ILMA BA ITS',
    Jenjang: 'TK',
    Status: 'Swasta',
    Alamat: 'Cibiru',
    Desa: 'Cipacing',
    Kecamatan: 'Jatinangor',
    'Penanggung Jawab': 'Irban II',
  },
  {
    NPSN: '70046206',
    'Nama Entitas': 'PAUDQ Al Hikmah',
    Jenjang: 'PAUDQ',
    Status: 'Swasta',
    Alamat: 'Dusun Baturumpil',
    Desa: 'Cisempur',
    Kecamatan: 'Jatinangor',
    'Penanggung Jawab': 'Irban II',
  },
];

export function downloadPaudTemplate(format: 'xlsx' | 'csv'): void {
  const ws = XLSX.utils.json_to_sheet(PAUD_TEMPLATE_ROWS);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 32 },
    { wch: 10 },
    { wch: 10 },
    { wch: 34 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'PAUD_KB');
  if (format === 'csv') {
    XLSX.writeFile(wb, 'Template_PAUD_KB_APIP.csv', { bookType: 'csv' });
  } else {
    XLSX.writeFile(wb, 'Template_PAUD_KB_APIP.xlsx');
  }
}

export function exportPaudToExcel(items: MasterOpd[]): void {
  const data = items.map((o) => ({
    NPSN: o.npsn || o.kode,
    'Nama Entitas': o.nama,
    Jenjang: o.jenjang || '-',
    Status: o.statusSekolah || '-',
    Alamat: o.alamat,
    Desa: o.desa || '-',
    Kecamatan: o.kecamatan || '-',
    'Penanggung Jawab': o.wilayahIrban,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 34 },
    { wch: 10 },
    { wch: 10 },
    { wch: 34 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'PAUD_KB');
  XLSX.writeFile(wb, 'Data_PAUD_KB_APIP_Sumedang.xlsx');
}

export function exportPegawaiToExcel(items: MasterPegawai[]): void {
  const data = items.map((p) => ({
    NIP: p.nip,
    Nama: p.nama,
    Pangkat: p.pangkat,
    Jabatan: p.jabatan,
    Irban: p.irban,
    Status: p.aktif ? 'Aktif' : 'Nonaktif',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [{ wch: 22 }, { wch: 30 }, { wch: 26 }, { wch: 24 }, { wch: 16 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master_Pegawai');
  XLSX.writeFile(wb, 'Data_Master_Pegawai_APIP_Sumedang.xlsx');
}

export function generateNextJenisCode(existing: MasterJenisPengawasan[]): string {
  let maxNum = 0;
  existing.forEach((j) => {
    const m = j.kode.match(/^JP-(\d+)$/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return `JP-${String(maxNum + 1).padStart(2, '0')}`;
}

export async function parseJenisPengawasanFile(
  file: File,
  existing: MasterJenisPengawasan[]
): Promise<ImportParseResult<Omit<MasterJenisPengawasan, 'id'>>> {
  const loaded = await readWorkbookFromFile(file);
  if (loaded.error) {
    return {
      rows: [],
      skipped: 0,
      errors: [loaded.error],
      sheetName: loaded.sheetName,
      detectedColumns: loaded.detectedColumns,
      delimiter: loaded.delimiter,
      totalRawRows: loaded.rawRows.length,
    };
  }
  const { sheetName, rawRows, detectedColumns, delimiter } = loaded;

  const rows: ParsedImportRow<Omit<MasterJenisPengawasan, 'id'>>[] = [];
  const errors: string[] = [];
  let skipped = 0;

  let seq = 0;
  existing.forEach((j) => {
    const m = j.kode.match(/^JP-(\d+)$/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > seq) seq = n;
    }
  });

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const norm = buildNormalizedRow(raw);
    const nama = pickField(norm, [
      'nama',
      'jenis_pengawasan',
      'nama_jenis',
      'jenis',
      'jenis_penugasan',
      'kegiatan',
    ]);
    if (!nama) {
      skipped += 1;
      return;
    }

    const rawKode = pickField(norm, ['kode', 'kode_jenis', 'id']);
    let kode = rawKode;
    if (!kode) {
      seq += 1;
      kode = `JP-${String(seq).padStart(2, '0')}`;
    }

    const deskripsi =
      pickField(norm, ['deskripsi', 'keterangan', 'uraian', 'penjelasan', 'catatan']) || '-';
    const rawAktif = pickField(norm, ['status', 'aktif', 'status_aktif']);
    const aktif = normalizeAktif(rawAktif);

    rows.push({
      rowNumber,
      data: {
        kode,
        nama,
        deskripsi,
        aktif,
      },
      warnings: [],
    });
  });

  if (rows.length === 0) {
    errors.push(
      buildMissingColumnError('"Nama" atau "Jenis Pengawasan"', detectedColumns, delimiter)
    );
  }

  return {
    rows,
    skipped,
    errors,
    sheetName,
    detectedColumns,
    delimiter,
    totalRawRows: rawRows.length,
  };
}

const JENIS_TEMPLATE_ROWS = [
  {
    Kode: 'JP-08',
    'Jenis Pengawasan': 'Asistensi / Bimbingan Teknis',
    Keterangan: 'Pemberian bimbingan teknis dan penguatan kapabilitas pengelolaan keuangan daerah.',
    Status: 'Aktif',
  },
  {
    Kode: 'JP-09',
    'Jenis Pengawasan': 'Audit Tujuan Tertentu',
    Keterangan: 'Audit atas hal spesifik di luar lingkup audit kinerja atau audit ketaatan rutin.',
    Status: 'Aktif',
  },
];

export function downloadJenisPengawasanTemplate(format: 'xlsx' | 'csv'): void {
  const ws = XLSX.utils.json_to_sheet(JENIS_TEMPLATE_ROWS);
  ws['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 56 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Jenis_Pengawasan');
  if (format === 'csv') {
    XLSX.writeFile(wb, 'Template_Jenis_Pengawasan_APIP.csv', { bookType: 'csv' });
  } else {
    XLSX.writeFile(wb, 'Template_Jenis_Pengawasan_APIP.xlsx');
  }
}

export function exportJenisPengawasanToExcel(items: MasterJenisPengawasan[]): void {
  const data = items.map((j) => ({
    Kode: j.kode,
    'Jenis Pengawasan': j.nama,
    Keterangan: j.deskripsi,
    Status: j.aktif ? 'Aktif' : 'Nonaktif',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 56 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Jenis_Pengawasan');
  XLSX.writeFile(wb, 'Data_Jenis_Pengawasan_APIP_Sumedang.xlsx');
}
