import { JabatanKelompok, MasterJabatan, MasterPangkat, MasterPegawai } from '../types';

const STANDARD_PANGKAT_BY_GOL: Record<string, string> = {
  'IV/e': 'Pembina Utama',
  'IV/d': 'Pembina Utama Madya',
  'IV/c': 'Pembina Utama Muda',
  'IV/b': 'Pembina Tk. I',
  'IV/a': 'Pembina',
  'III/d': 'Penata Tk. I',
  'III/c': 'Penata',
  'III/b': 'Penata Muda Tk. I',
  'III/a': 'Penata Muda',
  'II/d': 'Pengatur Tk. I',
  'II/c': 'Pengatur',
  'II/b': 'Pengatur Muda Tk. I',
  'II/a': 'Pengatur Muda',
  'I/d': 'Juru Tk. I',
  'I/c': 'Juru',
  'I/b': 'Juru Muda Tk. I',
  'I/a': 'Juru Muda',
};

const STANDARD_GOL_BY_PANGKAT: Record<string, string> = Object.entries(
  STANDARD_PANGKAT_BY_GOL
).reduce<Record<string, string>>((acc, [gol, pangkat]) => {
  acc[normalizeKey(pangkat)] = gol;
  return acc;
}, {});

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\btingkat\b/g, 'tk')
    .replace(/tk\.\s*/g, 'tk ')
    .replace(/[.,()/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatGolongan(raw: string): string {
  const m = raw.trim().match(/\b(IV|III|II|I|IX|VIII|VII|VI|V|X|XI|XII)\s*\/\s*([a-e])\b/i);
  if (!m) return '';
  return `${m[1].toUpperCase()}/${m[2].toLowerCase()}`;
}

function getGolonganLabel(golongan: string): string {
  const roman = golongan.trim().match(/^(IV|III|II|I|IX|VIII|VII|VI|V|X|XI|XII)\b/i);
  if (roman) return `Golongan ${roman[1].toUpperCase()}`;
  return 'Dari Data Pegawai APIP';
}

export function inferJabatanKelompok(nama: string): JabatanKelompok {
  const lower = nama.toLowerCase();
  if (
    /\b(inspektur|sekretaris|irban|kepala|kasubag|kasubbag|kabag|kasi|camat|pengendali teknis)\b/.test(
      lower
    ) &&
    !/\bauditor\b/.test(lower)
  ) {
    return 'Struktural';
  }
  if (/\bauditor\b/.test(lower)) return 'Fungsional Auditor';
  if (/\bppupd\b|pengawas\s+penyelenggaraan/.test(lower)) return 'Fungsional PPUPD';
  if (
    /\b(jabatan fungsional|fungsional|perencana|analis kebijakan|analis sdm|analis kepegawaian|analis hukum|analis keuangan|pranata komputer|pranata humas|pranata keuangan|arsiparis|pustakawan|statistisi|asesor|assessor|penyuluh|pengelola pengadaan|penilai|penerjemah|mediator|sandiman|manggala|widyaiswara)\b/.test(
      lower
    ) ||
    /\b(ahli utama|ahli madya|ahli muda|ahli pertama|penyelia|mahir|terampil|pemula)\b/.test(lower)
  ) {
    return 'Jabatan Fungsional';
  }
  return 'Pelaksana';
}

/**
 * Mengurai berbagai format penulisan Pangkat & Golongan pada Data Pegawai APIP, misalnya:
 * - "Pembina Utama Muda (IV/c)"
 * - "Penata Tk. I - III/d"
 * - "III/b - Penata Muda Tk. I"
 * - "III/c"
 * - "Penata Muda"
 * - "Golongan IX" / "PPPK IX"
 */
export function parsePangkatString(
  raw: string
): { kode: string; pangkat: string; golongan: string; keterangan: string } | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return null;

  let golongan = formatGolongan(trimmed);
  let pangkat = '';

  // Format PPPK / Golongan Romawi tanpa huruf (mis. "Golongan IX", "PPPK - IX")
  if (!golongan) {
    const pppkMatch = trimmed.match(/\b(?:gol(?:ongan)?\.?\s*)?(XVII|XVI|XV|XIV|XIII|XII|XI|IX|X|VIII|VII|VI|V)\b/i);
    if (pppkMatch) {
      golongan = `Gol. ${pppkMatch[1].toUpperCase()}`;
    }
  }

  // Pisahkan bagian pangkat dari golongan
  pangkat = trimmed
    .replace(/\(\s*(?:IV|III|II|I|IX|VIII|VII|VI|V|X|XI|XII)\s*\/\s*[a-e]\s*\)/gi, '')
    .replace(/\b(?:IV|III|II|I|IX|VIII|VII|VI|V|X|XI|XII)\s*\/\s*[a-e]\b/gi, '')
    .replace(/^[\s,;\-–—/|]+|[\s,;\-–—/|]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Normalisasi jika hanya golongan PNS yang diisi
  if (!pangkat && golongan && STANDARD_PANGKAT_BY_GOL[golongan]) {
    pangkat = STANDARD_PANGKAT_BY_GOL[golongan];
  }

  // Normalisasi jika hanya nama pangkat PNS yang diisi
  if (pangkat && !golongan) {
    const inferredGol = STANDARD_GOL_BY_PANGKAT[normalizeKey(pangkat)];
    if (inferredGol) {
      golongan = inferredGol;
    }
  }

  const finalPangkat = pangkat || trimmed;
  const finalGolongan = golongan || '-';
  const finalKode = golongan || '';

  return {
    kode: finalKode,
    pangkat: finalPangkat,
    golongan: finalGolongan,
    keterangan: golongan ? getGolonganLabel(golongan) : 'Dari Data Pegawai APIP',
  };
}

/**
 * Menambahkan nama Jabatan dari Data Pegawai APIP yang belum ada di Master Jabatan.
 * Seluruh data Jabatan yang sudah ada tidak diubah atau dihapus.
 */
export function syncJabatanFromPegawai(
  jabatanList: MasterJabatan[],
  pegawaiList: MasterPegawai[]
): { next: MasterJabatan[]; addedCount: number } {
  let upgradedCount = 0;
  const upgradedList = jabatanList.map((item) => {
    if (
      item.deskripsi === 'Ditambahkan otomatis dari Data Pegawai APIP.' &&
      item.kelompok === 'Pelaksana'
    ) {
      const inferred = inferJabatanKelompok(item.nama);
      if (inferred !== item.kelompok) {
        upgradedCount += 1;
        return { ...item, kelompok: inferred };
      }
    }
    return item;
  });

  const existingKeys = new Set(upgradedList.map((j) => normalizeKey(j.nama)));
  let maxNum = 0;
  upgradedList.forEach((item) => {
    const m = item.kode.match(/^JB-(\d+)$/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  });

  const additions: MasterJabatan[] = [];
  const baseStamp = Date.now();

  pegawaiList.forEach((peg, idx) => {
    const rawNama = (peg.jabatan || '').trim();
    if (!rawNama || rawNama === '-') return;
    const key = normalizeKey(rawNama);
    if (!key || existingKeys.has(key)) return;

    existingKeys.add(key);
    maxNum += 1;
    additions.push({
      id: `jab-peg-${baseStamp}-${idx}`,
      kode: `JB-${String(maxNum).padStart(2, '0')}`,
      nama: rawNama,
      kelompok: inferJabatanKelompok(rawNama),
      deskripsi: 'Ditambahkan otomatis dari Data Pegawai APIP.',
      aktif: true,
    });
  });

  if (additions.length === 0 && upgradedCount === 0) {
    return { next: jabatanList, addedCount: 0 };
  }

  return {
    next: [...upgradedList, ...additions],
    addedCount: additions.length + upgradedCount,
  };
}

/**
 * Menambahkan Kode, Pangkat, dan Golongan dari Data Pegawai APIP yang belum ada di Master Pangkat.
 * Seluruh data Pangkat yang sudah ada tidak diubah atau dihapus.
 */
export function syncPangkatFromPegawai(
  pangkatList: MasterPangkat[],
  pegawaiList: MasterPegawai[]
): { next: MasterPangkat[]; addedCount: number } {
  const existingGolKeys = new Set(
    pangkatList
      .map((p) => p.golongan.trim().toLowerCase())
      .filter((g) => g && g !== '-')
  );
  const existingNameKeys = new Set(pangkatList.map((p) => normalizeKey(p.pangkat)));

  let maxFallbackNum = 0;
  pangkatList.forEach((item) => {
    const m = item.kode.match(/^PKT-(\d+)$/i);
    if (m) maxFallbackNum = Math.max(maxFallbackNum, parseInt(m[1], 10));
  });

  const additions: MasterPangkat[] = [];
  const baseStamp = Date.now();

  pegawaiList.forEach((peg, idx) => {
    const parsed = parsePangkatString(peg.pangkat || '');
    if (!parsed) return;

    const golKey = parsed.golongan.trim().toLowerCase();
    const nameKey = normalizeKey(parsed.pangkat);
    const hasGolMatch = golKey && golKey !== '-' && existingGolKeys.has(golKey);
    const hasNameMatch = nameKey !== '' && existingNameKeys.has(nameKey);
    if (hasGolMatch || hasNameMatch) return;

    if (golKey && golKey !== '-') existingGolKeys.add(golKey);
    if (nameKey) existingNameKeys.add(nameKey);

    let kode = parsed.kode;
    if (!kode) {
      maxFallbackNum += 1;
      kode = `PKT-${String(maxFallbackNum).padStart(2, '0')}`;
    }

    additions.push({
      id: `pkt-peg-${baseStamp}-${idx}`,
      kode,
      pangkat: parsed.pangkat,
      golongan: parsed.golongan,
      keterangan: parsed.keterangan,
      aktif: true,
    });
  });

  if (additions.length === 0) {
    return { next: pangkatList, addedCount: 0 };
  }

  return {
    next: [...pangkatList, ...additions],
    addedCount: additions.length,
  };
}
