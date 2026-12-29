import { IrbanCode, MasterOpd, MasterPegawai, MasterPenanggungJawab } from '../types';

/**
 * Pemetaan resmi Wilayah Kerja / Penanggung Jawab Inspektorat Daerah Kabupaten Sumedang
 * berdasarkan Daftar_Wilayah_Kerja_Irban_Sumedang.
 */
export const KECAMATAN_PENANGGUNG_JAWAB: Record<string, IrbanCode> = {
  // Irban I (9 Kecamatan)
  jatinangor: 'Irban I',
  cimanggung: 'Irban I',
  tanjungsari: 'Irban I',
  sukasari: 'Irban I',
  pamulihan: 'Irban I',
  rancakalong: 'Irban I',
  ganeas: 'Irban I',
  situraja: 'Irban I',
  jatinunggal: 'Irban I',

  // Irban II (9 Kecamatan)
  'sumedang utara': 'Irban II',
  'sumedang selatan': 'Irban II',
  tanjungkerta: 'Irban II',
  tanjungmedar: 'Irban II',
  surian: 'Irban II',
  cimalaka: 'Irban II',
  cisarua: 'Irban II',
  darmaraja: 'Irban II',
  cibugel: 'Irban II',

  // Irban III (8 Kecamatan)
  paseh: 'Irban III',
  conggeang: 'Irban III',
  buahdua: 'Irban III',
  ujungjaya: 'Irban III',
  tomo: 'Irban III',
  jatigede: 'Irban III',
  cisitu: 'Irban III',
  wado: 'Irban III',
};

const KECAMATAN_KEYS_BY_LENGTH = Object.keys(KECAMATAN_PENANGGUNG_JAWAB).sort(
  (a, b) => b.length - a.length
);

function normalizeText(value?: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[.,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanKecamatanName(value?: string): string {
  return normalizeText(value)
    .replace(/^(kecamatan|kec)\s+/i, '')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Mencari Penanggung Jawab (Irban I / II / III) berdasarkan lokasi Kecamatan
 * (baik dari kolom `kecamatan` maupun diekstrak dari `alamat` / `nama`).
 */
export function getPenanggungJawabByKecamatan(
  kecamatan?: string,
  alamat?: string,
  nama?: string
): IrbanCode | undefined {
  const cleanKec = cleanKecamatanName(kecamatan);
  if (cleanKec && cleanKec !== '-') {
    if (KECAMATAN_PENANGGUNG_JAWAB[cleanKec]) {
      return KECAMATAN_PENANGGUNG_JAWAB[cleanKec];
    }
    for (const key of KECAMATAN_KEYS_BY_LENGTH) {
      const re = new RegExp(`\\b${escapeRegExp(key)}\\b`, 'i');
      if (re.test(cleanKec)) {
        return KECAMATAN_PENANGGUNG_JAWAB[key];
      }
    }
  }

  const haystacks = [alamat, nama].map((h) => normalizeText(h)).filter(Boolean);
  for (const text of haystacks) {
    // Prioritaskan pola eksplisit "kec <nama kecamatan>"
    for (const key of KECAMATAN_KEYS_BY_LENGTH) {
      const re = new RegExp(`\\b(?:kecamatan|kec)\\s+${escapeRegExp(key)}\\b`, 'i');
      if (re.test(text)) {
        return KECAMATAN_PENANGGUNG_JAWAB[key];
      }
    }
    // Cadangan: nama kecamatan berdiri sendiri di teks alamat
    for (const key of KECAMATAN_KEYS_BY_LENGTH) {
      const re = new RegExp(`\\b${escapeRegExp(key)}\\b`, 'i');
      if (re.test(text)) {
        return KECAMATAN_PENANGGUNG_JAWAB[key];
      }
    }
  }

  return undefined;
}

const OPD_EXACT_PATTERNS: { irban: IrbanCode; patterns: RegExp[] }[] = [
  // ======================== Irban I ========================
  {
    irban: 'Irban I',
    patterns: [
      /sekretariat\s+(dewan\s+perwakilan\s+rakyat\s+daerah|dprd)/,
      /dinas\s+pertanian\s+dan\s+ketahanan\s+pangan/,
      /dinas\s+perikanan\s+dan\s+peternakan/,
      /dinas\s+pemberdayaan\s+masyarakat\s+dan\s+desa/,
      /\bdinas\s+sosial\b/,
      /dinas\s+pengen?dalian\s+penduduk.*keluarga\s+berencana/,
      /\bdppkbp3a\b/,
      /dinas\s+kependudukan\s+dan\s+p?e?n?catatan\s+sipil/,
      /satuan\s+polisi\s+pamong\s+praja/,
      /\bsatpol\s*pp\b/,
      /dinas\s+tenaga\s+kerja\s+dan\s+transmigrasi/,
      /dinas\s+komunikasi.*(informasi|informatika).*statistik/,
      /\bdiskominfosanditik\b/,
    ],
  },
  // ======================== Irban II ========================
  {
    irban: 'Irban II',
    patterns: [
      /\bdinas\s+pendidikan\b/,
      /dinas\s+lingkungan\s+hidup\s+dan\s+kehutanan/,
      /\bbadan\s+pendapatan\s+daerah\b/,
      /\bbadan\s+keuangan\s+dan\s+aset\s+daerah\b/,
      /dinas\s+pariwisata.*kebudayaan.*olah\s*raga/,
      /\bdisparbudpora\b/,
      /\bdinas\s+perhubungan\b/,
      /badan\s+perencanaan\s+pembangunan.*penelitian/,
      /\bbapppeda\b/,
      /\binspektorat\s+daerah\b/,
    ],
  },
  // ======================== Irban III ========================
  {
    irban: 'Irban III',
    patterns: [
      /^sekretariat\s+daerah\b/,
      /\bdinas\s+kesehatan\b/,
      /dinas\s+koperasi.*perdagangan.*perindustrian/,
      /\bdiskop\s*ukmpp\b/,
      /dinas\s+penanaman\s+modal\s+dan\s+pelayanan\s+terpadu\s+satu\s+pintu/,
      /\bdpmptsp\b/,
      /dinas\s+arsip\s+dan\s+perpustakaan/,
      /badan\s+kesatuan\s+bangsa\s+dan\s+politik/,
      /\bkesbangpol\b/,
      /badan\s+penanggulangan\s+bencana\s+daerah/,
      /\bbpbd\b/,
      /dinas\s+perumahan.*kawasan\s+pe?r?mukiman.*pertanahan/,
      /dinas\s+pekerjaan\s+umum\s+dan\s+tata\s+ruang/,
      /badan\s+kepegawaian\s+dan\s+(pelatihan|pengembangan)\s+sumber\s+daya\s+manusia/,
      /\bbkpsdm\b/,
    ],
  },
];

const BUMD_PATTERNS: { irban: IrbanCode; patterns: RegExp[] }[] = [
  {
    irban: 'Irban I',
    patterns: [/\bbank\s+sumedang\b/, /\bbpr\s+bank\s+sumedang\b/],
  },
  {
    irban: 'Irban II',
    patterns: [
      /\btirta\s+medal\b/,
      /\bair\s+minum\b/,
      /\blembaga\s+keuangan\s+mikro\b/,
      /\blkm\s+sumedang\b/,
    ],
  },
  {
    irban: 'Irban III',
    patterns: [/\bkampung\s+makmur\b/],
  },
];

/**
 * Menentukan Penanggung Jawab resmi untuk satu Entitas Auditi:
 * - OPD & BUMD mengikuti daftar resmi instansi (termasuk 26 Kecamatan sebagai OPD).
 * - Di luar OPD & BUMD (BLUD, Kelurahan, Desa, BUM Desa, BUM Desa Bersama, KDKMP,
 *   PAUD, Sekolah Formal, Perorangan / Kelompok) disesuaikan dengan Lokasi Kecamatan.
 * - Pemda tidak dipaksa ke satu kecamatan.
 */
export function resolveOfficialPenanggungJawab(
  entity: Pick<MasterOpd, 'kategori' | 'nama' | 'kecamatan' | 'alamat'>
): IrbanCode | undefined {
  const normNama = normalizeText(entity.nama);

  if (entity.kategori === 'OPD') {
    // Cek jika OPD berupa Kecamatan
    if (/^(kecamatan|kec)\s+/.test(normNama)) {
      return getPenanggungJawabByKecamatan(normNama);
    }
    for (const group of OPD_EXACT_PATTERNS) {
      if (group.patterns.some((re) => re.test(normNama))) {
        return group.irban;
      }
    }
    return undefined;
  }

  if (entity.kategori === 'BUMD') {
    for (const group of BUMD_PATTERNS) {
      if (group.patterns.some((re) => re.test(normNama))) {
        return group.irban;
      }
    }
    return undefined;
  }

  if (entity.kategori === 'Pemda') {
    return undefined;
  }

  // Untuk seluruh kategori di luar OPD & BUMD: sesuaikan dengan lokasi Kecamatan
  return getPenanggungJawabByKecamatan(entity.kecamatan, entity.alamat, entity.nama);
}

/**
 * Menyesuaikan properti `wilayahIrban` seluruh daftar entitas sesuai pemetaan resmi.
 */
export function applyOfficialPenanggungJawab(items: MasterOpd[]): {
  next: MasterOpd[];
  updatedCount: number;
} {
  let updatedCount = 0;
  const next = items.map((item) => {
    const mapped = resolveOfficialPenanggungJawab(item);
    if (mapped && mapped !== item.wilayahIrban) {
      updatedCount += 1;
      return { ...item, wilayahIrban: mapped };
    }
    return item;
  });
  return { next, updatedCount };
}

const PJ_JABATAN_ALIASES: { matchPj: RegExp; matchPegawai: RegExp }[] = [
  {
    matchPj: /\binspektur(\s+daerah)?\b(?!\s+pembantu)/,
    matchPegawai: /\binspektur(\s+daerah)?\b(?!\s+pembantu)/,
  },
  {
    matchPj: /\bsekretariat\b|\bsekretaris\s+inspektorat\b/,
    matchPegawai: /\bsekretaris(\s+inspektorat)?(\s+daerah)?\b/,
  },
  {
    matchPj: /\b(?:irban|inspektur\s+pembantu)\s+(?:wilayah\s+)?(?:iii|3)\b/,
    matchPegawai: /\b(?:irban|inspektur\s+pembantu)\s+(?:wilayah\s+)?(?:iii|3)\b/,
  },
  {
    matchPj: /\b(?:irban|inspektur\s+pembantu)\s+(?:wilayah\s+)?(?:ii|2)\b/,
    matchPegawai: /\b(?:irban|inspektur\s+pembantu)\s+(?:wilayah\s+)?(?:ii|2)\b/,
  },
  {
    matchPj: /\b(?:irban|inspektur\s+pembantu)\s+(?:wilayah\s+)?(?:i|1)\b(?!\w)/,
    matchPegawai: /\b(?:irban|inspektur\s+pembantu)\s+(?:wilayah\s+)?(?:i|1)\b(?!\w)/,
  },
  {
    matchPj: /\b(?:irban|inspektur\s+pembantu)\s+arb\b|akuntabilitas\s+(&|dan)\s+reformasi\s+birokrasi/,
    matchPegawai: /\b(?:irban|inspektur\s+pembantu)\s+arb\b|\bpejabat\s+arb\b/,
  },
  {
    matchPj: /\b(?:irban|inspektur\s+pembantu)\s+khusus\b|investigasi/,
    matchPegawai: /\b(?:irban|inspektur\s+pembantu)\s+khusus\b|\b(?:irban|inspektur\s+pembantu)\s+investigasi\b/,
  },
];

/**
 * Mencari Pegawai APIP yang jabatannya paling sesuai dengan Jabatan / unit Penanggung Jawab.
 * Memprioritaskan pegawai berstatus aktif, kecocokan persis, alias struktural APIP, lalu contains.
 */
export function findPegawaiForPenanggungJawab(
  pegawaiList: MasterPegawai[],
  pj: Pick<MasterPenanggungJawab, 'nama' | 'jabatan'>
): MasterPegawai | undefined {
  if (!Array.isArray(pegawaiList) || pegawaiList.length === 0) return undefined;

  const targetJab = normalizeText(pj.jabatan);
  const targetNama = normalizeText(pj.nama);
  const hasValidJab = targetJab !== '' && targetJab !== '-';

  const sortedPegawai = [...pegawaiList].sort((a, b) => Number(b.aktif) - Number(a.aktif));

  // 1. Kecocokan persis jabatan
  if (hasValidJab) {
    const exact = sortedPegawai.find((p) => normalizeText(p.jabatan) === targetJab);
    if (exact) return exact;
  }

  // 2. Alias struktural pimpinan unit (Inspektur / Sekretaris / Irban I, II, III, ARB, Khusus)
  const pjCombined = `${targetNama} ${targetJab}`.trim();
  for (const rule of PJ_JABATAN_ALIASES) {
    if (rule.matchPj.test(targetJab) || rule.matchPj.test(pjCombined)) {
      const matched = sortedPegawai.find((p) => rule.matchPegawai.test(normalizeText(p.jabatan)));
      if (matched) return matched;
    }
  }

  // 3. Kecocokan parsial (contains) dua arah pada jabatan
  if (hasValidJab && targetJab.length >= 6) {
    const partial = sortedPegawai.find((p) => {
      const pegJab = normalizeText(p.jabatan);
      return pegJab && pegJab !== '-' && (pegJab.includes(targetJab) || targetJab.includes(pegJab));
    });
    if (partial) return partial;
  }

  return undefined;
}

/**
 * Menyesuaikan `pejabatNama` dan `nip` pada daftar Penanggung Jawab berdasarkan
 * kecocokan `jabatan` dengan Data Pegawai APIP.
 */
export function syncPenanggungJawabFromPegawai(
  pjList: MasterPenanggungJawab[],
  pegawaiList: MasterPegawai[]
): { next: MasterPenanggungJawab[]; updatedCount: number; matchedCount: number } {
  let updatedCount = 0;
  let matchedCount = 0;

  const next = pjList.map((pj) => {
    const peg = findPegawaiForPenanggungJawab(pegawaiList, pj);
    if (!peg) return pj;
    matchedCount += 1;
    const nextPejabat = peg.nama.trim() || pj.pejabatNama;
    const nextNip = peg.nip.trim() || pj.nip;
    if (nextPejabat !== pj.pejabatNama || nextNip !== pj.nip) {
      updatedCount += 1;
      return {
        ...pj,
        pejabatNama: nextPejabat,
        nip: nextNip,
      };
    }
    return pj;
  });

  return { next, updatedCount, matchedCount };
}

const CANONICAL_PJ_ORDER = [
  'inspektur',
  'sekretariat',
  'irban i',
  'irban ii',
  'irban iii',
  'irban arb',
  'irban khusus',
];

/**
 * Memastikan unit Inspektur (PJ-01) tersedia tanpa menimpa data Pejabat & NIP unit yang sudah ada.
 */
export function ensureCanonicalPenanggungJawab(
  pjList: MasterPenanggungJawab[],
  defaults: MasterPenanggungJawab[]
): MasterPenanggungJawab[] {
  const hasInspektur = pjList.some((item) => normalizeText(item.nama) === 'inspektur');
  if (hasInspektur) return pjList;
  const defaultInspektur = defaults.find((item) => normalizeText(item.nama) === 'inspektur');
  if (!defaultInspektur) return pjList;
  return [defaultInspektur, ...pjList];
}

/**
 * Mengurutkan unit Penanggung Jawab sesuai susunan resmi
 * (Inspektur, Sekretariat, Irban I, Irban II, Irban III, Irban ARB, Irban Khusus, lalu unit tambahan)
 * dan merapikan kode urutnya secara berurutan (PJ-01 s.d. PJ-07, ...).
 */
export function normalizePenanggungJawabOrder(
  pjList: MasterPenanggungJawab[]
): MasterPenanggungJawab[] {
  const indexed = pjList.map((item, idx) => ({ item, idx }));
  indexed.sort((a, b) => {
    const rankA = CANONICAL_PJ_ORDER.indexOf(normalizeText(a.item.nama));
    const rankB = CANONICAL_PJ_ORDER.indexOf(normalizeText(b.item.nama));
    const orderA = rankA === -1 ? CANONICAL_PJ_ORDER.length : rankA;
    const orderB = rankB === -1 ? CANONICAL_PJ_ORDER.length : rankB;
    if (orderA !== orderB) return orderA - orderB;
    return a.idx - b.idx;
  });

  return indexed.map(({ item }, idx) => ({
    ...item,
    kode: `PJ-${String(idx + 1).padStart(2, '0')}`,
  }));
}
