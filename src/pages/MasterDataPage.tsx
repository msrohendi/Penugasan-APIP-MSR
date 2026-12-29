import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { PenanggungJawabPanel } from '../components/master/PenanggungJawabPanel';
import { JabatanPanel } from '../components/master/JabatanPanel';
import { PangkatPanel } from '../components/master/PangkatPanel';
import { DocumentTemplatePanel } from '../components/settings/DocumentTemplatePanel';
import {
  AUDITI_CATEGORIES,
  AuditiCategory,
  IRBAN_OPTIONS,
  IrbanCode,
  JabatanKelompok,
  JENJANG_PAUD_OPTIONS,
  JENJANG_SEKOLAH_OPTIONS,
  MasterJenisPengawasan,
  MasterOpd,
  MasterPegawai,
  STATUS_SEKOLAH_OPTIONS,
  StatusSekolah,
} from '../types';
import { inferJabatanKelompok } from '../utils/jabatanPangkatSync';
import {
  downloadJenisPengawasanTemplate,
  downloadOpdTemplate,
  downloadPaudTemplate,
  downloadPegawaiTemplate,
  downloadSekolahTemplate,
  exportJenisPengawasanToExcel,
  exportOpdToExcel,
  exportPaudToExcel,
  exportPegawaiToExcel,
  exportSekolahToExcel,
  generateNextJenisCode,
  generateNextOpdCode,
  ImportParseResult,
  parseJenisPengawasanFile,
  parseOpdFile,
  parsePaudFile,
  parsePegawaiFile,
  parseSekolahFile,
} from '../utils/masterDataImport';
import { getPenanggungJawabByKecamatan } from '../utils/penanggungJawabMapping';

const CATEGORY_STYLE: Record<AuditiCategory, string> = {
  Pemda: 'bg-navy-header text-on-navy-header border border-navy-header',
  OPD: 'bg-primary/10 text-primary border border-primary/20',
  BUMD: 'bg-accent-purple/10 text-accent-purple border border-accent-purple/20',
  BLUD: 'bg-accent-cyan/15 text-on-surface border border-accent-cyan/30',
  Kelurahan: 'bg-primary-container/70 text-on-primary-container border border-primary/20',
  Desa: 'bg-success-container text-on-success-container border border-success-container',
  'BUM Desa': 'bg-success-container/70 text-on-success-container border border-success/30',
  'BUM Desa Bersama': 'bg-accent-purple-container/70 text-on-accent-purple-container border border-accent-purple/30',
  KDKMP: 'bg-danger-container/60 text-on-danger-container border border-danger/30',
  PAUD: 'bg-warning-container text-on-warning-container border border-warning-container',
  'Sekolah Formal': 'bg-danger-container/70 text-on-danger-container border border-danger-container',
  'Perorangan / Kelompok': 'bg-accent-purple/10 text-accent-purple border border-accent-purple/30',
};

const IRBAN_BADGE_STYLE: Record<IrbanCode, string> = {
  Sekretariat: 'bg-accent-cyan/15 text-on-surface',
  'Irban I': 'bg-primary/10 text-primary',
  'Irban II': 'bg-success-container text-on-success-container',
  'Irban III': 'bg-accent-purple/10 text-accent-purple',
  'Irban ARB': 'bg-warning-container text-on-warning-container',
  'Irban Khusus': 'bg-danger-container/80 text-on-danger-container',
};

type OpdSortKey =
  | 'default'
  | 'nama'
  | 'jenjang'
  | 'statusSekolah'
  | 'desa'
  | 'kecamatan'
  | 'wilayahIrban';

function isKecamatanEntity(o: MasterOpd): boolean {
  return /^(kec\.?|kecamatan)\s+/i.test(o.nama.trim());
}

function getKecamatanValue(o: MasterOpd): string {
  if (o.kecamatan && o.kecamatan.trim() && o.kecamatan.trim() !== '-') {
    return o.kecamatan.trim();
  }
  if (isKecamatanEntity(o)) {
    return o.nama.replace(/^(kec\.?|kecamatan)\s+/i, '').trim();
  }
  const match = (o.alamat || '').match(/kec(?:amatan)?\.?\s+([^,;|]+)/i);
  if (match && match[1]) {
    return match[1].trim();
  }
  return '';
}

function compareOptionalText(a: string, b: string, dir: 'asc' | 'desc'): number {
  const cleanA = a.trim() === '-' ? '' : a.trim();
  const cleanB = b.trim() === '-' ? '' : b.trim();
  if (!cleanA && !cleanB) return 0;
  if (!cleanA) return 1;
  if (!cleanB) return -1;
  return (
    cleanA.localeCompare(cleanB, 'id', { sensitivity: 'base', numeric: true }) *
    (dir === 'asc' ? 1 : -1)
  );
}

export const MasterDataPage: React.FC = () => {
  const {
    masterOpd,
    masterPegawai,
    masterJenisPengawasan,
    masterPenanggungJawab,
    masterJabatan,
    masterPangkat,
    docTemplates,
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
    showToast,
  } = useApipStore();

  const [tab, setTab] = useState<'opd' | 'pegawai' | 'jenis' | 'pj' | 'jabatan' | 'pangkat' | 'template'>('opd');
  const [searchQuery, setSearchQuery] = useState('');

  const jabatanKelompokByName = useMemo(() => {
    const map = new Map<string, JabatanKelompok>();
    masterJabatan.forEach((j) => {
      map.set(j.nama.trim().toLowerCase(), j.kelompok);
    });
    return map;
  }, [masterJabatan]);
  const [irbanFilter, setIrbanFilter] = useState<IrbanCode | 'ALL'>('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<AuditiCategory | 'ALL'>('ALL');

  // Sortir & Filter Panel Spesifik (OPD, Desa, PAUD, Sekolah Formal)
  const [sortKey, setSortKey] = useState<OpdSortKey>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [opdTypeFilter, setOpdTypeFilter] = useState<'ALL' | 'OPD' | 'KECAMATAN'>('ALL');
  const [jenjangFilter, setJenjangFilter] = useState<string>('ALL');
  const [statusSekolahFilter, setStatusSekolahFilter] = useState<'ALL' | StatusSekolah>('ALL');
  const [desaFilter, setDesaFilter] = useState<string>('ALL');
  const [kecamatanFilter, setKecamatanFilter] = useState<string>('ALL');

  // Form OPD / Entitas
  const [opdKode, setOpdKode] = useState('');
  const [opdKategori, setOpdKategori] = useState<AuditiCategory>('OPD');
  const [opdNama, setOpdNama] = useState('');
  const [opdPimpinan, setOpdPimpinan] = useState('');
  const [opdAlamat, setOpdAlamat] = useState('');
  const [opdIrban, setOpdIrban] = useState<IrbanCode>('Irban I');
  // Field khusus Sekolah Formal & PAUD (plus Kecamatan untuk OPD/Desa)
  const [opdNpsn, setOpdNpsn] = useState('');
  const [opdJenjang, setOpdJenjang] = useState('SD');
  const [opdStatusSekolah, setOpdStatusSekolah] = useState<StatusSekolah>('Negeri');
  const [opdDesa, setOpdDesa] = useState('');
  const [opdKecamatan, setOpdKecamatan] = useState('');
  // Field khusus Perorangan / Kelompok
  const [opdNik, setOpdNik] = useState('');
  const [opdNoKontak, setOpdNoKontak] = useState('');

  const isSekolahView = tab === 'opd' && kategoriFilter === 'Sekolah Formal';
  const isPaudView = tab === 'opd' && kategoriFilter === 'PAUD';
  const isEducationView = isSekolahView || isPaudView;
  const isPeroranganView = tab === 'opd' && kategoriFilter === 'Perorangan / Kelompok';
  const isOpdView = tab === 'opd' && kategoriFilter === 'OPD';
  const isDesaView = tab === 'opd' && kategoriFilter === 'Desa';
  const isEducationForm = opdKategori === 'Sekolah Formal' || opdKategori === 'PAUD';
  const isPeroranganForm = opdKategori === 'Perorangan / Kelompok';
  const isSekolahForm = isEducationForm;
  const showPanelSortBar = isOpdView || isDesaView || isEducationView;

  const resetPanelSortFilters = () => {
    setSortKey('default');
    setSortDir('asc');
    setOpdTypeFilter('ALL');
    setJenjangFilter('ALL');
    setStatusSekolahFilter('ALL');
    setDesaFilter('ALL');
    setKecamatanFilter('ALL');
  };

  const toggleSort = (key: OpdSortKey) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortKey('default');
      setSortDir('asc');
    }
  };

  const hasActivePanelControls =
    sortKey !== 'default' ||
    opdTypeFilter !== 'ALL' ||
    jenjangFilter !== 'ALL' ||
    statusSekolahFilter !== 'ALL' ||
    desaFilter !== 'ALL' ||
    kecamatanFilter !== 'ALL' ||
    irbanFilter !== 'ALL';

  const renderSortIcon = (key: OpdSortKey, className = 'w-3.5 h-3.5') => {
    if (sortKey !== key) return <ArrowUpDown className={`${className} opacity-50`} />;
    return sortDir === 'asc' ? (
      <ArrowUp className={className} />
    ) : (
      <ArrowDown className={className} />
    );
  };

  // Form Pegawai
  const [pegNip, setPegNip] = useState('');
  const [pegNama, setPegNama] = useState('');
  const [pegPangkat, setPegPangkat] = useState('Penata Muda Tk. I (III/b)');
  const [pegJabatan, setPegJabatan] = useState('Auditor Ahli Pertama');
  const [pegIrban, setPegIrban] = useState<IrbanCode>('Irban II');

  // Form Jenis Pengawasan
  const [jenisKode, setJenisKode] = useState('');
  const [jenisNama, setJenisNama] = useState('');
  const [jenisDeskripsi, setJenisDeskripsi] = useState('');

  // Modal Import Excel / CSV
  const [importOpen, setImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [importTargetCategory, setImportTargetCategory] = useState<AuditiCategory | 'MULTI' | ''>('');
  const [confirmReplaceChecked, setConfirmReplaceChecked] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [opdPreview, setOpdPreview] = useState<ImportParseResult<Omit<MasterOpd, 'id'>> | null>(
    null
  );
  const [pegPreview, setPegPreview] = useState<
    ImportParseResult<Omit<MasterPegawai, 'id'>> | null
  >(null);
  const [jenisPreview, setJenisPreview] = useState<
    ImportParseResult<Omit<MasterJenisPengawasan, 'id'>> | null
  >(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit Modals
  const [editingOpd, setEditingOpd] = useState<MasterOpd | null>(null);
  const [editingPegawai, setEditingPegawai] = useState<MasterPegawai | null>(null);
  const [editingJenis, setEditingJenis] = useState<MasterJenisPengawasan | null>(null);

  // Modal Pulihkan Data Bawaan (OPD, BLUD, Sekolah Formal, dll.)
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreSelection, setRestoreSelection] = useState<AuditiCategory[]>([
    'OPD',
    'BLUD',
    'Sekolah Formal',
  ]);

  const toggleRestoreCategory = (cat: AuditiCategory) => {
    setRestoreSelection((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleConfirmRestore = () => {
    restoreDefaultOpdCategories(restoreSelection);
    setRestoreOpen(false);
  };

  // Counters per Irban (for active tab)
  const irbanCounts = useMemo(() => {
    const counts: Record<IrbanCode, number> = {
      Sekretariat: 0,
      'Irban I': 0,
      'Irban II': 0,
      'Irban III': 0,
      'Irban ARB': 0,
      'Irban Khusus': 0,
    };
    if (tab === 'opd') {
      masterOpd.forEach((o) => {
        if (counts[o.wilayahIrban] !== undefined) counts[o.wilayahIrban] += 1;
      });
    } else {
      masterPegawai.forEach((p) => {
        if (counts[p.irban] !== undefined) counts[p.irban] += 1;
      });
    }
    return counts;
  }, [masterOpd, masterPegawai, tab]);

  // Counters per Kategori (Entitas)
  const kategoriCounts = useMemo(() => {
    const counts: Record<AuditiCategory, number> = {
      Pemda: 0,
      OPD: 0,
      BUMD: 0,
      BLUD: 0,
      Kelurahan: 0,
      Desa: 0,
      'BUM Desa': 0,
      'BUM Desa Bersama': 0,
      KDKMP: 0,
      PAUD: 0,
      'Sekolah Formal': 0,
      'Perorangan / Kelompok': 0,
    };
    masterOpd.forEach((o) => {
      if (irbanFilter === 'ALL' || o.wilayahIrban === irbanFilter) {
        counts[o.kategori] = (counts[o.kategori] || 0) + 1;
      }
    });
    return counts;
  }, [irbanFilter, masterOpd]);

  const activeCategoryRecords = useMemo(() => {
    if (kategoriFilter === 'ALL') return masterOpd;
    return masterOpd.filter((o) => o.kategori === kategoriFilter);
  }, [kategoriFilter, masterOpd]);

  const kecamatanOptions = useMemo(() => {
    const set = new Set<string>();
    activeCategoryRecords.forEach((o) => {
      const kec = getKecamatanValue(o);
      if (kec) set.add(kec);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
  }, [activeCategoryRecords]);

  const desaOptions = useMemo(() => {
    const set = new Set<string>();
    activeCategoryRecords.forEach((o) => {
      const d = (o.desa || '').trim();
      if (d && d !== '-') set.add(d);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
  }, [activeCategoryRecords]);

  const jenjangOptions = useMemo(() => {
    const base = isPaudView ? JENJANG_PAUD_OPTIONS : JENJANG_SEKOLAH_OPTIONS;
    const set = new Set<string>(base);
    activeCategoryRecords.forEach((o) => {
      const j = (o.jenjang || '').trim();
      if (j && j !== '-') set.add(j);
    });
    return Array.from(set);
  }, [activeCategoryRecords, isPaudView]);

  const filteredOpd = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = masterOpd.filter((o) => {
      if (irbanFilter !== 'ALL' && o.wilayahIrban !== irbanFilter) return false;
      if (kategoriFilter !== 'ALL' && o.kategori !== kategoriFilter) return false;
      if (isOpdView) {
        if (opdTypeFilter === 'OPD' && isKecamatanEntity(o)) return false;
        if (opdTypeFilter === 'KECAMATAN' && !isKecamatanEntity(o)) return false;
      }
      if (isDesaView && kecamatanFilter !== 'ALL') {
        if (getKecamatanValue(o).toLowerCase() !== kecamatanFilter.toLowerCase()) return false;
      }
      if (isEducationView) {
        if (jenjangFilter !== 'ALL' && (o.jenjang || '').toLowerCase() !== jenjangFilter.toLowerCase()) {
          return false;
        }
        if (statusSekolahFilter !== 'ALL' && (o.statusSekolah || 'Negeri') !== statusSekolahFilter) {
          return false;
        }
        if (desaFilter !== 'ALL' && (o.desa || '').trim().toLowerCase() !== desaFilter.toLowerCase()) {
          return false;
        }
        if (kecamatanFilter !== 'ALL') {
          if (getKecamatanValue(o).toLowerCase() !== kecamatanFilter.toLowerCase()) return false;
        }
      }
      if (!q) return true;
      return (
        o.kode.toLowerCase().includes(q) ||
        o.nama.toLowerCase().includes(q) ||
        o.pimpinan.toLowerCase().includes(q) ||
        o.alamat.toLowerCase().includes(q) ||
        o.kategori.toLowerCase().includes(q) ||
        o.wilayahIrban.toLowerCase().includes(q) ||
        (o.npsn || '').toLowerCase().includes(q) ||
        (o.jenjang || '').toLowerCase().includes(q) ||
        (o.statusSekolah || '').toLowerCase().includes(q) ||
        (o.desa || '').toLowerCase().includes(q) ||
        (o.nik || '').toLowerCase().includes(q) ||
        (o.noKontak || '').toLowerCase().includes(q) ||
        getKecamatanValue(o).toLowerCase().includes(q)
      );
    });

    if (sortKey === 'default') return list;

    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'nama':
          cmp = compareOptionalText(a.nama, b.nama, sortDir);
          break;
        case 'jenjang':
          cmp = compareOptionalText(a.jenjang || '', b.jenjang || '', sortDir);
          break;
        case 'statusSekolah':
          cmp = compareOptionalText(a.statusSekolah || 'Negeri', b.statusSekolah || 'Negeri', sortDir);
          break;
        case 'desa':
          cmp = compareOptionalText(a.desa || '', b.desa || '', sortDir);
          break;
        case 'kecamatan':
          cmp = compareOptionalText(getKecamatanValue(a), getKecamatanValue(b), sortDir);
          break;
        case 'wilayahIrban':
          cmp = compareOptionalText(a.wilayahIrban, b.wilayahIrban, sortDir);
          break;
        default:
          cmp = 0;
      }
      if (cmp !== 0) return cmp;
      return a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base', numeric: true });
    });
  }, [
    desaFilter,
    irbanFilter,
    isDesaView,
    isEducationView,
    isOpdView,
    jenjangFilter,
    kategoriFilter,
    kecamatanFilter,
    masterOpd,
    opdTypeFilter,
    searchQuery,
    sortDir,
    sortKey,
    statusSekolahFilter,
  ]);

  const filteredPegawai = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masterPegawai.filter((p) => {
      if (irbanFilter !== 'ALL' && p.irban !== irbanFilter) return false;
      if (!q) return true;
      return (
        p.nip.toLowerCase().includes(q) ||
        p.nama.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q) ||
        p.pangkat.toLowerCase().includes(q) ||
        p.irban.toLowerCase().includes(q)
      );
    });
  }, [irbanFilter, masterPegawai, searchQuery]);

  const filteredJenis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return masterJenisPengawasan;
    return masterJenisPengawasan.filter(
      (j) =>
        j.kode.toLowerCase().includes(q) ||
        j.nama.toLowerCase().includes(q) ||
        j.deskripsi.toLowerCase().includes(q)
    );
  }, [masterJenisPengawasan, searchQuery]);

  const handleSubmitOpd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!opdNama.trim()) return;
    if (opdKategori === 'Sekolah Formal' || opdKategori === 'PAUD') {
      const cleanNpsn = opdNpsn.trim().replace(/\s+/g, '');
      const kode = cleanNpsn || generateNextOpdCode(masterOpd, opdKategori);
      addMasterOpd({
        kode,
        npsn: cleanNpsn || kode,
        kategori: opdKategori,
        nama: opdNama.trim(),
        jenjang: opdJenjang,
        statusSekolah: opdStatusSekolah,
        pimpinan: opdPimpinan.trim() || '-',
        alamat: opdAlamat.trim() || '-',
        desa: opdDesa.trim() || '-',
        kecamatan: opdKecamatan.trim() || '-',
        wilayahIrban: opdIrban,
      });
      setOpdNpsn('');
      setOpdNama('');
      setOpdPimpinan('');
      setOpdAlamat('');
      setOpdDesa('');
      setOpdKecamatan('');
      return;
    }
    addMasterOpd({
      kode: opdKode.trim() || generateNextOpdCode(masterOpd, opdKategori),
      kategori: opdKategori,
      nama: opdNama.trim(),
      pimpinan: opdPimpinan.trim() || '-',
      alamat: opdAlamat.trim() || 'Kabupaten Sumedang',
      kecamatan: opdKecamatan.trim() || undefined,
      nik: opdKategori === 'Perorangan / Kelompok' ? opdNik.trim() || undefined : undefined,
      noKontak:
        opdKategori === 'Perorangan / Kelompok' ? opdNoKontak.trim() || undefined : undefined,
      wilayahIrban: opdIrban,
    });
    setOpdKode('');
    setOpdNama('');
    setOpdPimpinan('');
    setOpdAlamat('');
    setOpdKecamatan('');
    setOpdNik('');
    setOpdNoKontak('');
  };

  const handleSubmitPegawai = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pegNama.trim() || !pegNip.trim()) return;
    addMasterPegawai({
      nip: pegNip.trim().replace(/\s+/g, ''),
      nama: pegNama.trim(),
      pangkat: pegPangkat.trim(),
      jabatan: pegJabatan.trim(),
      irban: pegIrban,
      aktif: true,
    });
    setPegNip('');
    setPegNama('');
  };

  const handleSubmitJenis = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jenisNama.trim()) return;
    addMasterJenisPengawasan({
      kode: jenisKode.trim() || generateNextJenisCode(masterJenisPengawasan),
      nama: jenisNama.trim(),
      deskripsi: jenisDeskripsi.trim() || '-',
      aktif: true,
    });
    setJenisKode('');
    setJenisNama('');
    setJenisDeskripsi('');
  };

  const openImportModal = () => {
    setImportOpen(true);
    setImportMode('append');
    setImportTargetCategory(tab === 'opd' && kategoriFilter !== 'ALL' ? kategoriFilter : '');
    setConfirmReplaceChecked(false);
    setImportFileName('');
    setImportError(null);
    setOpdPreview(null);
    setPegPreview(null);
    setJenisPreview(null);
  };

  const closeImportModal = () => {
    setImportOpen(false);
    setImportTargetCategory('');
    setConfirmReplaceChecked(false);
    setImportFileName('');
    setImportError(null);
    setOpdPreview(null);
    setPegPreview(null);
    setJenisPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSelectImportTarget = (next: AuditiCategory | 'MULTI') => {
    setImportTargetCategory(next);
    setConfirmReplaceChecked(false);
    setImportFileName('');
    setImportError(null);
    setOpdPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const isImportTargetSelected = tab !== 'opd' || importTargetCategory !== '';
  const isImportTargetPaud = tab === 'opd' && importTargetCategory === 'PAUD';
  const isImportTargetSekolah = tab === 'opd' && importTargetCategory === 'Sekolah Formal';
  const isImportTargetEducation = isImportTargetPaud || isImportTargetSekolah;
  const importTargetCount =
    tab === 'opd'
      ? importTargetCategory === 'MULTI'
        ? masterOpd.length
        : importTargetCategory
        ? masterOpd.filter((o) => o.kategori === importTargetCategory).length
        : 0
      : tab === 'pegawai'
      ? masterPegawai.length
      : masterJenisPengawasan.length;
  const importTargetLabel =
    tab === 'opd'
      ? importTargetCategory === 'MULTI'
        ? 'seluruh entitas (lintas kategori)'
        : importTargetCategory === 'PAUD'
        ? 'PAUD / KB'
        : importTargetCategory || 'entitas'
      : tab === 'pegawai'
      ? 'pegawai'
      : 'jenis pengawasan';

  const processSelectedFile = async (file: File) => {
    if (tab === 'opd' && !importTargetCategory) {
      const msg =
        'Pilih terlebih dahulu jenis entitas tujuan (mis. OPD, BLUD, Desa, PAUD, Sekolah Formal) sebelum mengunggah file.';
      setImportError(msg);
      showToast(msg, 'danger');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    setImportError(null);
    setOpdPreview(null);
    setPegPreview(null);
    setJenisPreview(null);
    setConfirmReplaceChecked(false);
    setImportFileName(file.name);

    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      const msg = `Format file "${file.name}" (${ext ? `.${ext}` : 'tanpa ekstensi'}) tidak didukung. Gunakan file Excel (.xlsx, .xls) atau CSV (.csv).`;
      setImportError(msg);
      showToast(msg, 'danger');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size === 0) {
      const msg = `File "${file.name}" kosong (0 byte). Pastikan file sudah berisi data sebelum diunggah.`;
      setImportError(msg);
      showToast(msg, 'danger');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setImportLoading(true);
    try {
      if (tab === 'opd') {
        const result =
          importTargetCategory === 'PAUD'
            ? await parsePaudFile(file, masterOpd)
            : importTargetCategory === 'Sekolah Formal'
            ? await parseSekolahFile(file, masterOpd)
            : importTargetCategory === 'MULTI'
            ? await parseOpdFile(file, masterOpd)
            : await parseOpdFile(file, masterOpd, importTargetCategory as AuditiCategory);
        setOpdPreview(result);
        if (result.rows.length === 0 && result.errors.length > 0) {
          showToast(`Upload gagal: ${result.errors[0]}`, 'danger');
        } else if (result.errors.length > 0) {
          showToast(`Ditemukan ${result.errors.length} catatan/kesalahan saat membaca file.`, 'info');
        }
      } else if (tab === 'pegawai') {
        const result = await parsePegawaiFile(file);
        setPegPreview(result);
        if (result.rows.length === 0 && result.errors.length > 0) {
          showToast(`Upload gagal: ${result.errors[0]}`, 'danger');
        }
      } else {
        const result = await parseJenisPengawasanFile(file, masterJenisPengawasan);
        setJenisPreview(result);
        if (result.rows.length === 0 && result.errors.length > 0) {
          showToast(`Upload gagal: ${result.errors[0]}`, 'danger');
        }
      }
    } catch (err) {
      const detail = err instanceof Error && err.message ? err.message : 'Kesalahan tidak diketahui';
      const msg = `Gagal membaca file "${file.name}" (${detail}). Pastikan file Excel/CSV tidak rusak, tidak terkunci kata sandi, dan disimpan dalam format .xlsx atau CSV UTF-8.`;
      setImportError(msg);
      showToast('Gagal membaca file Excel/CSV. Lihat penjelasan di jendela upload.', 'danger');
    } finally {
      setImportLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processSelectedFile(file);
  };

  const handleConfirmImport = () => {
    if (tab === 'opd' && opdPreview && opdPreview.rows.length > 0) {
      if (!importTargetCategory) return;
      if (importMode === 'replace' && !confirmReplaceChecked) return;
      const scopedCategory =
        importTargetCategory !== 'MULTI' ? importTargetCategory : undefined;
      importMasterOpd(
        opdPreview.rows.map((r) => r.data),
        importMode,
        scopedCategory
      );
      if (scopedCategory) {
        setKategoriFilter(scopedCategory);
        resetPanelSortFilters();
      }
      closeImportModal();
    } else if (tab === 'pegawai' && pegPreview && pegPreview.rows.length > 0) {
      importMasterPegawai(
        pegPreview.rows.map((r) => r.data),
        importMode
      );
      closeImportModal();
    } else if (tab === 'jenis' && jenisPreview && jenisPreview.rows.length > 0) {
      importMasterJenisPengawasan(
        jenisPreview.rows.map((r) => r.data),
        importMode
      );
      closeImportModal();
    }
  };

  const handleSaveEditOpd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOpd || !editingOpd.nama.trim()) return;
    if (editingOpd.kategori === 'Sekolah Formal' || editingOpd.kategori === 'PAUD') {
      const cleanNpsn = (editingOpd.npsn || editingOpd.kode || '').trim().replace(/\s+/g, '');
      const kode = cleanNpsn || generateNextOpdCode(masterOpd, editingOpd.kategori);
      updateMasterOpd(editingOpd.id, {
        kode,
        npsn: cleanNpsn || kode,
        kategori: editingOpd.kategori,
        nama: editingOpd.nama.trim(),
        jenjang: editingOpd.jenjang || (editingOpd.kategori === 'PAUD' ? 'PAUD' : 'SD'),
        statusSekolah: editingOpd.statusSekolah || 'Negeri',
        pimpinan: editingOpd.pimpinan.trim() || '-',
        alamat: editingOpd.alamat.trim() || '-',
        desa: (editingOpd.desa || '').trim() || '-',
        kecamatan: (editingOpd.kecamatan || '').trim() || '-',
        wilayahIrban: editingOpd.wilayahIrban,
      });
      setEditingOpd(null);
      return;
    }
    updateMasterOpd(editingOpd.id, {
      kode: editingOpd.kode.trim() || generateNextOpdCode(masterOpd, editingOpd.kategori),
      kategori: editingOpd.kategori,
      nama: editingOpd.nama.trim(),
      pimpinan: editingOpd.pimpinan.trim() || '-',
      alamat: editingOpd.alamat.trim() || 'Kabupaten Sumedang',
      kecamatan: (editingOpd.kecamatan || '').trim() || undefined,
      nik:
        editingOpd.kategori === 'Perorangan / Kelompok'
          ? (editingOpd.nik || '').trim() || undefined
          : undefined,
      noKontak:
        editingOpd.kategori === 'Perorangan / Kelompok'
          ? (editingOpd.noKontak || '').trim() || undefined
          : undefined,
      wilayahIrban: editingOpd.wilayahIrban,
    });
    setEditingOpd(null);
  };

  const handleSaveEditPegawai = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPegawai || !editingPegawai.nama.trim() || !editingPegawai.nip.trim()) return;
    updateMasterPegawai(editingPegawai.id, {
      nip: editingPegawai.nip.trim().replace(/\s+/g, ''),
      nama: editingPegawai.nama.trim(),
      pangkat: editingPegawai.pangkat.trim(),
      jabatan: editingPegawai.jabatan.trim(),
      irban: editingPegawai.irban,
      aktif: editingPegawai.aktif,
    });
    setEditingPegawai(null);
  };

  const handleSaveEditJenis = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJenis || !editingJenis.nama.trim()) return;
    updateMasterJenisPengawasan(editingJenis.id, {
      kode: editingJenis.kode.trim() || generateNextJenisCode(masterJenisPengawasan),
      nama: editingJenis.nama.trim(),
      deskripsi: editingJenis.deskripsi.trim() || '-',
      aktif: editingJenis.aktif,
    });
    setEditingJenis(null);
  };

  const activeTotalCount = tab === 'opd' ? masterOpd.length : masterPegawai.length;
  const activePreview =
    tab === 'opd' ? opdPreview : tab === 'pegawai' ? pegPreview : jenisPreview;
  const activePreviewCount = activePreview?.rows.length || 0;
  const activeWarningCount =
    activePreview?.rows.filter((r) => r.warnings.length > 0).length || 0;
  const activeErrors = activePreview?.errors || [];
  const activeSkippedCount = activePreview?.skipped || 0;
  const activeSkippedDetails = activePreview?.skippedDetails || [];
  const activeDetectedColumns = activePreview?.detectedColumns || [];
  const activeDelimiter = activePreview?.delimiter;

  return (
    <div className="flex flex-col gap-section">
      {/* Top Toolbar: Tabs + Excel/CSV Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 bg-surface border border-outline rounded-lg p-1.5">
          <button
            type="button"
            onClick={() => {
              setTab('opd');
              setSearchQuery('');
              setIrbanFilter('ALL');
              setKategoriFilter('ALL');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md font-label text-label-lg transition-colors ${
              tab === 'opd'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-hover-tint'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Entitas Auditi ({masterOpd.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('pegawai');
              setSearchQuery('');
              setIrbanFilter('ALL');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md font-label text-label-lg transition-colors ${
              tab === 'pegawai'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-hover-tint'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Data Pegawai APIP ({masterPegawai.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('jenis');
              setSearchQuery('');
              setIrbanFilter('ALL');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md font-label text-label-lg transition-colors ${
              tab === 'jenis'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-hover-tint'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Jenis Pengawasan ({masterJenisPengawasan.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('pj');
              setSearchQuery('');
              setIrbanFilter('ALL');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md font-label text-label-lg transition-colors ${
              tab === 'pj'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-hover-tint'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Penanggung Jawab ({masterPenanggungJawab.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('jabatan');
              setSearchQuery('');
              setIrbanFilter('ALL');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md font-label text-label-lg transition-colors ${
              tab === 'jabatan'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-hover-tint'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>Jabatan ({masterJabatan.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('pangkat');
              setSearchQuery('');
              setIrbanFilter('ALL');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md font-label text-label-lg transition-colors ${
              tab === 'pangkat'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-hover-tint'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Pangkat ({masterPangkat.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('template');
              setSearchQuery('');
              setIrbanFilter('ALL');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md font-label text-label-lg transition-colors ${
              tab === 'template'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-hover-tint'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Template Dokumen ({docTemplates.length})</span>
          </button>
        </div>

        {tab !== 'pj' && tab !== 'jabatan' && tab !== 'pangkat' && tab !== 'template' && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              tab === 'opd'
                ? isPaudView
                  ? exportPaudToExcel(masterOpd.filter((o) => o.kategori === 'PAUD'))
                  : isSekolahView
                  ? exportSekolahToExcel(masterOpd.filter((o) => o.kategori === 'Sekolah Formal'))
                  : exportOpdToExcel(masterOpd)
                : tab === 'pegawai'
                ? exportPegawaiToExcel(masterPegawai)
                : exportJenisPengawasanToExcel(masterJenisPengawasan)
            }
            className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-md border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor Excel</span>
          </button>
          <button
            type="button"
            onClick={() =>
              tab === 'opd'
                ? isPaudView
                  ? downloadPaudTemplate('xlsx')
                  : isSekolahView
                  ? downloadSekolahTemplate('xlsx')
                  : downloadOpdTemplate('xlsx')
                : tab === 'pegawai'
                ? downloadPegawaiTemplate('xlsx')
                : downloadJenisPengawasanTemplate('xlsx')
            }
            className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-md border border-outline bg-surface text-on-surface-variant font-label text-label-sm hover:bg-hover-tint"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Template .xlsx</span>
          </button>
          {tab === 'opd' && (
            <>
              <button
                type="button"
                onClick={() => syncMasterOpdPenanggungJawab()}
                title="Sesuaikan Penanggung Jawab (Irban I, II, III) untuk OPD, BUMD, dan entitas lain berdasarkan lokasi Kecamatan"
                className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-md border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint"
              >
                <ShieldCheck className="w-4 h-4 text-primary" />
                <span>Sesuaikan PJ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const emptyCats = (['OPD', 'BLUD', 'Sekolah Formal'] as AuditiCategory[]).filter(
                    (cat) => !masterOpd.some((o) => o.kategori === cat)
                  );
                  setRestoreSelection(
                    emptyCats.length > 0 ? emptyCats : ['OPD', 'BLUD', 'Sekolah Formal']
                  );
                  setRestoreOpen(true);
                }}
                className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-md border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Pulihkan Data</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={openImportModal}
            className="h-10 inline-flex items-center gap-1.5 px-4 rounded-md bg-primary text-on-primary font-label text-label-sm shadow-sm hover:opacity-95"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Excel / CSV</span>
          </button>
        </div>
        )}
      </div>

      {/* Pilihan autocomplete dari Master Jabatan & Pangkat untuk form Pegawai */}
      <datalist id="master-jabatan-options">
        {masterJabatan
          .filter((j) => j.aktif)
          .map((j) => (
            <option key={j.id} value={j.nama}>
              {j.kelompok}
            </option>
          ))}
      </datalist>
      <datalist id="master-pangkat-options">
        {masterPangkat
          .filter((p) => p.aktif)
          .map((p) => (
            <option key={p.id} value={`${p.pangkat} (${p.golongan})`} />
          ))}
      </datalist>

      {/* Pembagian Penanggung Jawab Filter Strip (only for Entitas & Pegawai) */}
      {tab !== 'jenis' && tab !== 'pj' && tab !== 'jabatan' && tab !== 'pangkat' && (
        <section
          aria-label="Filter Penanggung Jawab"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3"
        >
          <button
            type="button"
            onClick={() => setIrbanFilter('ALL')}
            className={`text-left rounded-lg border px-4 py-3 transition-colors ${
              irbanFilter === 'ALL'
                ? 'border-primary bg-primary/5 shadow-sm'
                : 'border-outline bg-surface hover:bg-hover-tint'
            }`}
          >
            <div className="font-label text-label-sm text-on-surface-variant truncate">
              Semua PJ
            </div>
            <div className="font-display text-display-sm text-on-surface tabular-nums mt-0.5">
              {activeTotalCount}
            </div>
          </button>
          {IRBAN_OPTIONS.map((irban) => {
            const active = irbanFilter === irban;
            return (
              <button
                key={irban}
                type="button"
                onClick={() => setIrbanFilter(active ? 'ALL' : irban)}
                className={`text-left rounded-lg border px-4 py-3 transition-colors ${
                  active
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'border-outline bg-surface hover:bg-hover-tint'
                }`}
              >
                <div className="font-label text-label-sm text-on-surface-variant truncate">
                  {irban}
                </div>
                <div className="font-display text-display-sm text-on-surface tabular-nums mt-0.5">
                  {irbanCounts[irban]}
                </div>
              </button>
            );
          })}
        </section>
      )}

      {tab === 'opd' ? (
        <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          {/* Form Tambah Entitas / Sekolah Formal */}
          <form
            onSubmit={handleSubmitOpd}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pb-gutter-md border-b border-outline"
          >
            <label className="md:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Kategori</span>
              <select
                value={opdKategori}
                onChange={(e) => {
                  const next = e.target.value as AuditiCategory;
                  setOpdKategori(next);
                  if (next === 'Sekolah Formal') {
                    setOpdJenjang('SD');
                    setKategoriFilter('Sekolah Formal');
                    resetPanelSortFilters();
                  } else if (next === 'PAUD') {
                    setOpdJenjang('KB');
                    setKategoriFilter('PAUD');
                    resetPanelSortFilters();
                  }
                }}
                className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
              >
                {AUDITI_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            {isSekolahForm ? (
              <>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">NPSN</span>
                  <input
                    type="text"
                    required
                    value={opdNpsn}
                    onChange={(e) => setOpdNpsn(e.target.value)}
                    placeholder="20208742"
                    className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                  />
                </label>
                <label className="md:col-span-4 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Entitas
                  </span>
                  <input
                    type="text"
                    required
                    value={opdNama}
                    onChange={(e) => setOpdNama(e.target.value)}
                    placeholder={
                      opdKategori === 'PAUD'
                        ? 'Mis. PAUD KB Melati / TK Negeri Pembina'
                        : 'Mis. SDN Panyingkiran I / SMPN 1 Sumedang'
                    }
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">Jenjang</span>
                  <select
                    value={opdJenjang}
                    onChange={(e) => setOpdJenjang(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    {(opdKategori === 'PAUD' ? JENJANG_PAUD_OPTIONS : JENJANG_SEKOLAH_OPTIONS).map(
                      (j) => (
                        <option key={j} value={j}>
                          {j}
                        </option>
                      )
                    )}
                  </select>
                </label>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">Status</span>
                  <select
                    value={opdStatusSekolah}
                    onChange={(e) => setOpdStatusSekolah(e.target.value as StatusSekolah)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    {STATUS_SEKOLAH_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="md:col-span-4 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">Alamat</span>
                  <input
                    type="text"
                    value={opdAlamat}
                    onChange={(e) => setOpdAlamat(e.target.value)}
                    placeholder="Jl. ..."
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">Desa</span>
                  <input
                    type="text"
                    value={opdDesa}
                    onChange={(e) => setOpdDesa(e.target.value)}
                    placeholder="Nama Desa/Kel."
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Kecamatan
                  </span>
                  <input
                    type="text"
                    value={opdKecamatan}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOpdKecamatan(val);
                      const mapped = getPenanggungJawabByKecamatan(val);
                      if (mapped) setOpdIrban(mapped);
                    }}
                    placeholder="Nama Kecamatan"
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Penanggung Jawab
                  </span>
                  <select
                    value={opdIrban}
                    onChange={(e) => setOpdIrban(e.target.value as IrbanCode)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    {IRBAN_OPTIONS.map((irban) => (
                      <option key={irban} value={irban}>
                        {irban}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{opdKategori === 'PAUD' ? 'Tambah PAUD' : 'Tambah Sekolah'}</span>
                  </button>
                </div>
              </>
            ) : isPeroranganForm ? (
              <>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Kode (Opsional)
                  </span>
                  <input
                    type="text"
                    value={opdKode}
                    onChange={(e) => setOpdKode(e.target.value)}
                    placeholder={generateNextOpdCode(masterOpd, opdKategori)}
                    className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                  />
                </label>
                <label className="md:col-span-4 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Entitas ({opdKategori})
                  </span>
                  <input
                    type="text"
                    required
                    value={opdNama}
                    onChange={(e) => setOpdNama(e.target.value)}
                    placeholder="Mis. Kelompok Tani / Nama Perorangan"
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-3 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">NIK</span>
                  <input
                    type="text"
                    value={opdNik}
                    onChange={(e) => setOpdNik(e.target.value)}
                    placeholder="16 digit NIK"
                    className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                  />
                </label>
                <label className="md:col-span-3 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Pimpinan
                  </span>
                  <input
                    type="text"
                    value={opdPimpinan}
                    onChange={(e) => setOpdPimpinan(e.target.value)}
                    placeholder="Nama pimpinan / ketua / ybs"
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-4 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">Alamat</span>
                  <input
                    type="text"
                    value={opdAlamat}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOpdAlamat(val);
                      const mapped = getPenanggungJawabByKecamatan(undefined, val);
                      if (mapped) setOpdIrban(mapped);
                    }}
                    placeholder="Jl. ... / Dusun / Desa / Kec."
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-3 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    No Kontak
                  </span>
                  <input
                    type="text"
                    value={opdNoKontak}
                    onChange={(e) => setOpdNoKontak(e.target.value)}
                    placeholder="Mis. 0812xxxxxxxx"
                    className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                  />
                </label>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Penanggung Jawab
                  </span>
                  <select
                    value={opdIrban}
                    onChange={(e) => setOpdIrban(e.target.value as IrbanCode)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    {IRBAN_OPTIONS.map((irban) => (
                      <option key={irban} value={irban}>
                        {irban}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="md:col-span-3">
                  <button
                    type="submit"
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Perorangan / Kelompok</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Kode (Opsional)
                  </span>
                  <input
                    type="text"
                    value={opdKode}
                    onChange={(e) => setOpdKode(e.target.value)}
                    placeholder={generateNextOpdCode(masterOpd, opdKategori)}
                    className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                  />
                </label>
                <label className="md:col-span-4 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Entitas ({opdKategori})
                  </span>
                  <input
                    type="text"
                    required
                    value={opdNama}
                    onChange={(e) => setOpdNama(e.target.value)}
                    placeholder="Mis. Perumda / Desa / Dinas / Puskesmas"
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-4 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Pimpinan / Auditi
                  </span>
                  <input
                    type="text"
                    value={opdPimpinan}
                    onChange={(e) => setOpdPimpinan(e.target.value)}
                    placeholder="Kepala Dinas / Direktur / Kades"
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-3 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Penanggung Jawab
                  </span>
                  <select
                    value={opdIrban}
                    onChange={(e) => setOpdIrban(e.target.value as IrbanCode)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    {IRBAN_OPTIONS.map((irban) => (
                      <option key={irban} value={irban}>
                        {irban}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="md:col-span-4 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">Alamat</span>
                  <input
                    type="text"
                    value={opdAlamat}
                    onChange={(e) => setOpdAlamat(e.target.value)}
                    placeholder="Jl. ... / Dusun / Desa"
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <label className="md:col-span-3 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Kecamatan (Opsional)
                  </span>
                  <input
                    type="text"
                    value={opdKecamatan}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOpdKecamatan(val);
                      if (opdKategori !== 'OPD' && opdKategori !== 'BUMD' && opdKategori !== 'Pemda') {
                        const mapped = getPenanggungJawabByKecamatan(val);
                        if (mapped) setOpdIrban(mapped);
                      }
                    }}
                    placeholder="Mis. Sumedang Selatan"
                    className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                  />
                </label>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Entitas</span>
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Filter Kategori + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setKategoriFilter('ALL');
                  resetPanelSortFilters();
                }}
                className={`px-3 py-1.5 rounded border font-label text-label-sm transition-colors ${
                  kategoriFilter === 'ALL'
                    ? 'bg-navy-header text-on-navy-header border-navy-header'
                    : 'bg-background text-on-surface-variant border-outline hover:bg-hover-tint'
                }`}
              >
                Semua ({irbanFilter === 'ALL' ? masterOpd.length : irbanCounts[irbanFilter]})
              </button>
              {AUDITI_CATEGORIES.map((cat) => {
                const active = kategoriFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      const next = active ? 'ALL' : cat;
                      setKategoriFilter(next);
                      resetPanelSortFilters();
                      if (next !== 'ALL') {
                        setOpdKategori(next);
                        if (next === 'PAUD') setOpdJenjang('KB');
                        if (next === 'Sekolah Formal') setOpdJenjang('SD');
                      }
                    }}
                    className={`px-3 py-1.5 rounded border font-label text-label-sm transition-colors ${
                      active
                        ? 'bg-navy-header text-on-navy-header border-navy-header'
                        : 'bg-background text-on-surface-variant border-outline hover:bg-hover-tint'
                    }`}
                  >
                    {cat} ({kategoriCounts[cat]})
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEducationView
                    ? `Cari NPSN, ${isPaudView ? 'PAUD' : 'sekolah'}, desa, kecamatan...`
                    : isDesaView
                    ? 'Cari kode, desa, kades, kecamatan...'
                    : 'Cari kode, nama, pimpinan, kecamatan...'
                }
                className="w-full h-9 pl-9 pr-3 rounded border border-outline bg-background font-body text-body-sm"
              />
            </div>
          </div>

          {/* Panel Tombol Sortir & Filter Spesifik (OPD, Desa, PAUD, Sekolah Formal) */}
          {showPanelSortBar && (
            <div className="flex flex-col gap-2.5 px-3.5 py-3 rounded-md border border-outline bg-background">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-label text-label-sm uppercase text-on-surface-variant mr-1">
                    Sortir:
                  </span>

                  {isOpdView && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleSort('nama')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'nama'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>OPD</span>
                        {renderSortIcon('nama')}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSort('kecamatan')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'kecamatan'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Kecamatan</span>
                        {renderSortIcon('kecamatan')}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSort('wilayahIrban')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'wilayahIrban'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Penanggung Jawab</span>
                        {renderSortIcon('wilayahIrban')}
                      </button>
                    </>
                  )}

                  {isDesaView && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleSort('kecamatan')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'kecamatan'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Kecamatan</span>
                        {renderSortIcon('kecamatan')}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSort('wilayahIrban')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'wilayahIrban'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Penanggung Jawab</span>
                        {renderSortIcon('wilayahIrban')}
                      </button>
                    </>
                  )}

                  {isEducationView && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleSort('jenjang')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'jenjang'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Jenjang</span>
                        {renderSortIcon('jenjang')}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSort('statusSekolah')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'statusSekolah'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Status</span>
                        {renderSortIcon('statusSekolah')}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSort('desa')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'desa'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Desa</span>
                        {renderSortIcon('desa')}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSort('kecamatan')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'kecamatan'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Kecamatan</span>
                        {renderSortIcon('kecamatan')}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSort('wilayahIrban')}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded border font-label text-label-sm transition-colors ${
                          sortKey === 'wilayahIrban'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
                        }`}
                      >
                        <span>Penanggung Jawab</span>
                        {renderSortIcon('wilayahIrban')}
                      </button>
                    </>
                  )}
                </div>

                {hasActivePanelControls && (
                  <button
                    type="button"
                    onClick={() => {
                      resetPanelSortFilters();
                      setIrbanFilter('ALL');
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded border border-outline bg-surface font-label text-label-sm text-on-surface-variant hover:text-on-surface hover:bg-hover-tint"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline/60">
                <span className="font-label text-label-sm uppercase text-on-surface-variant mr-1">
                  Saring:
                </span>

                {isOpdView && (
                  <select
                    aria-label="Filter OPD atau Kecamatan"
                    value={opdTypeFilter}
                    onChange={(e) =>
                      setOpdTypeFilter(e.target.value as 'ALL' | 'OPD' | 'KECAMATAN')
                    }
                    className="h-8 px-2.5 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    <option value="ALL">Semua OPD &amp; Kecamatan</option>
                    <option value="OPD">Hanya OPD (Dinas/Badan)</option>
                    <option value="KECAMATAN">Hanya Kecamatan</option>
                  </select>
                )}

                {isEducationView && (
                  <>
                    <select
                      aria-label="Filter Jenjang"
                      value={jenjangFilter}
                      onChange={(e) => setJenjangFilter(e.target.value)}
                      className="h-8 px-2.5 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      <option value="ALL">Semua Jenjang</option>
                      {jenjangOptions.map((j) => (
                        <option key={j} value={j}>
                          {j}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter Status"
                      value={statusSekolahFilter}
                      onChange={(e) =>
                        setStatusSekolahFilter(e.target.value as 'ALL' | StatusSekolah)
                      }
                      className="h-8 px-2.5 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      <option value="ALL">Semua Status</option>
                      {STATUS_SEKOLAH_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter Desa"
                      value={desaFilter}
                      onChange={(e) => setDesaFilter(e.target.value)}
                      className="h-8 px-2.5 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      <option value="ALL">Semua Desa</option>
                      {desaOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                {(isDesaView || isEducationView) && (
                  <select
                    aria-label="Filter Kecamatan"
                    value={kecamatanFilter}
                    onChange={(e) => setKecamatanFilter(e.target.value)}
                    className="h-8 px-2.5 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    <option value="ALL">Semua Kecamatan</option>
                    {kecamatanOptions.map((kec) => (
                      <option key={kec} value={kec}>
                        {kec}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Filter Penanggung Jawab"
                  value={irbanFilter}
                  onChange={(e) => setIrbanFilter(e.target.value as IrbanCode | 'ALL')}
                  className="h-8 px-2.5 rounded border border-outline bg-surface font-body text-body-sm"
                >
                  <option value="ALL">Semua Penanggung Jawab</option>
                  {IRBAN_OPTIONS.map((irban) => (
                    <option key={irban} value={irban}>
                      {irban}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-md border border-outline">
            {isEducationView ? (
              <table className="w-full text-left border-collapse">
                <thead className="bg-navy-header text-on-navy-header">
                  <tr>
                    <th className="px-2.5 py-2.5 font-label text-label-sm uppercase whitespace-nowrap w-[88px]">
                      NPSN
                    </th>
                    <th className="px-2.5 py-2.5 font-label text-label-sm uppercase w-[200px]">
                      <button
                        type="button"
                        onClick={() => toggleSort('nama')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Nama Entitas</span>
                        {renderSortIcon('nama', 'w-3 h-3')}
                      </button>
                    </th>
                    <th className="px-2 py-2.5 font-label text-label-sm uppercase whitespace-nowrap w-[78px]">
                      <button
                        type="button"
                        onClick={() => toggleSort('jenjang')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Jenjang</span>
                        {renderSortIcon('jenjang', 'w-3 h-3')}
                      </button>
                    </th>
                    <th className="px-2 py-2.5 font-label text-label-sm uppercase whitespace-nowrap w-[76px]">
                      <button
                        type="button"
                        onClick={() => toggleSort('statusSekolah')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Status</span>
                        {renderSortIcon('statusSekolah', 'w-3 h-3')}
                      </button>
                    </th>
                    <th className="px-2.5 py-2.5 font-label text-label-sm uppercase">Alamat</th>
                    <th className="px-2.5 py-2.5 font-label text-label-sm uppercase w-[108px]">
                      <button
                        type="button"
                        onClick={() => toggleSort('desa')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Desa</span>
                        {renderSortIcon('desa', 'w-3 h-3')}
                      </button>
                    </th>
                    <th className="px-2.5 py-2.5 font-label text-label-sm uppercase w-[112px]">
                      <button
                        type="button"
                        onClick={() => toggleSort('kecamatan')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Kecamatan</span>
                        {renderSortIcon('kecamatan', 'w-3 h-3')}
                      </button>
                    </th>
                    <th className="px-2 py-2.5 font-label text-label-sm uppercase whitespace-nowrap w-[102px]">
                      <button
                        type="button"
                        onClick={() => toggleSort('wilayahIrban')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Irban</span>
                        {renderSortIcon('wilayahIrban', 'w-3 h-3')}
                      </button>
                    </th>
                    <th className="sticky right-0 z-10 bg-navy-header border-l border-white/10 px-2.5 py-2.5 font-label text-label-sm uppercase text-right whitespace-nowrap w-[76px]">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline bg-surface">
                  {filteredOpd.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                      >
                        Tidak ada data {isPaudView ? 'PAUD' : 'Sekolah Formal'} yang sesuai dengan
                        filter atau pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredOpd.map((o) => (
                      <tr key={o.id} className="group hover:bg-hover-tint align-top">
                        <td className="px-2.5 py-2.5 font-mono text-mono-sm text-primary tabular-nums whitespace-nowrap">
                          {o.npsn || o.kode}
                        </td>
                        <td className="px-2.5 py-2.5 font-body text-body-sm font-medium text-on-surface max-w-[210px] break-words leading-snug">
                          {o.nama}
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap">
                          <span className="inline-flex px-2 py-0.5 rounded bg-primary/10 text-primary font-label text-label-sm">
                            {o.jenjang || (isPaudView ? 'PAUD' : '-')}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded font-label text-label-sm ${
                              o.statusSekolah === 'Swasta'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-success-container text-on-success-container'
                            }`}
                          >
                            {o.statusSekolah || 'Negeri'}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 font-body text-body-sm text-on-surface-variant max-w-[220px] break-words leading-snug">
                          {o.alamat}
                        </td>
                        <td className="px-2.5 py-2.5 font-body text-body-sm text-on-surface max-w-[115px] break-words leading-snug">
                          {o.desa || '-'}
                        </td>
                        <td className="px-2.5 py-2.5 font-body text-body-sm text-on-surface max-w-[120px] break-words leading-snug">
                          {getKecamatanValue(o) || '-'}
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded font-label text-label-sm ${
                              IRBAN_BADGE_STYLE[o.wilayahIrban]
                            }`}
                          >
                            {o.wilayahIrban}
                          </span>
                        </td>
                        <td className="sticky right-0 z-10 bg-surface group-hover:bg-hover-tint border-l border-outline/60 px-2.5 py-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingOpd({ ...o })}
                              aria-label={`Edit ${o.nama}`}
                              title={`Edit ${o.kategori}`}
                              className="inline-flex items-center justify-center w-7 h-7 rounded border border-outline text-primary hover:bg-primary/10"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMasterOpd(o.id)}
                              aria-label={`Hapus ${o.nama}`}
                              title={`Hapus ${o.kategori}`}
                              className="inline-flex items-center justify-center w-7 h-7 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : isPeroranganView ? (
              <table className="w-full text-left border-collapse min-w-[960px]">
                <thead className="bg-navy-header text-on-navy-header">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">Kode</th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">Kategori</th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">
                      <button
                        type="button"
                        onClick={() => toggleSort('nama')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Nama Entitas</span>
                        {renderSortIcon('nama', 'w-3.5 h-3.5')}
                      </button>
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">
                      NIK / Nama Pimpinan
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">Alamat</th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">No Kontak</th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">
                      <button
                        type="button"
                        onClick={() => toggleSort('wilayahIrban')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Penanggung Jawab</span>
                        {renderSortIcon('wilayahIrban', 'w-3.5 h-3.5')}
                      </button>
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline bg-surface">
                  {filteredOpd.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                      >
                        Belum ada data Perorangan / Kelompok yang sesuai dengan filter atau pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredOpd.map((o) => (
                      <tr key={o.id} className="hover:bg-hover-tint">
                        <td className="px-4 py-3 font-mono text-mono-sm text-primary whitespace-nowrap">
                          {o.kode}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded font-label text-label-sm ${
                              CATEGORY_STYLE[o.kategori]
                            }`}
                          >
                            {o.kategori}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-body text-body-md text-on-surface">
                          {o.nama}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-mono-sm text-on-surface">
                            {o.nik || '-'}
                          </div>
                          <div className="font-body text-body-sm text-on-surface-variant">
                            {o.pimpinan || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                          {o.alamat || '-'}
                        </td>
                        <td className="px-4 py-3 font-mono text-mono-sm text-on-surface whitespace-nowrap">
                          {o.noKontak || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded font-label text-label-sm ${
                              IRBAN_BADGE_STYLE[o.wilayahIrban]
                            }`}
                          >
                            {o.wilayahIrban}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingOpd({ ...o })}
                              aria-label={`Edit ${o.nama}`}
                              title="Edit Entitas"
                              className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary/10"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMasterOpd(o.id)}
                              aria-label={`Hapus ${o.nama}`}
                              title="Hapus Entitas"
                              className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse min-w-[860px]">
                <thead className="bg-navy-header text-on-navy-header">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">Kode / NPSN</th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">Kategori</th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">
                      <button
                        type="button"
                        onClick={() => toggleSort('nama')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Nama Entitas</span>
                        {renderSortIcon('nama', 'w-3.5 h-3.5')}
                      </button>
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase">Pimpinan</th>
                    {(isOpdView || isDesaView) && (
                      <th className="px-4 py-3 font-label text-label-sm uppercase">
                        <button
                          type="button"
                          onClick={() => toggleSort('kecamatan')}
                          className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                        >
                          <span>Kecamatan</span>
                          {renderSortIcon('kecamatan', 'w-3.5 h-3.5')}
                        </button>
                      </th>
                    )}
                    <th className="px-4 py-3 font-label text-label-sm uppercase">
                      <button
                        type="button"
                        onClick={() => toggleSort('wilayahIrban')}
                        className="inline-flex items-center gap-1 uppercase hover:opacity-85"
                      >
                        <span>Penanggung Jawab</span>
                        {renderSortIcon('wilayahIrban', 'w-3.5 h-3.5')}
                      </button>
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline bg-surface">
                  {filteredOpd.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isOpdView || isDesaView ? 7 : 6}
                        className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                      >
                        Tidak ada data entitas yang sesuai dengan filter atau pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredOpd.map((o) => {
                      const kec = getKecamatanValue(o);
                      return (
                        <tr key={o.id} className="hover:bg-hover-tint">
                          <td className="px-4 py-3 font-mono text-mono-sm text-primary whitespace-nowrap">
                            {o.kategori === 'Sekolah Formal' || o.kategori === 'PAUD'
                              ? o.npsn || o.kode
                              : o.kode}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded font-label text-label-sm ${
                                CATEGORY_STYLE[o.kategori]
                              }`}
                            >
                              {o.kategori}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-body text-body-md text-on-surface">{o.nama}</div>
                            <div className="font-body text-body-sm text-on-surface-variant">
                              {o.kategori === 'Sekolah Formal' || o.kategori === 'PAUD'
                                ? `${o.jenjang || '-'} • ${o.statusSekolah || 'Negeri'} • ${
                                    o.alamat
                                  }${o.desa && o.desa !== '-' ? `, Desa ${o.desa}` : ''}${
                                    kec ? `, Kec. ${kec}` : ''
                                  }`
                                : o.alamat}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                            {o.pimpinan}
                          </td>
                          {(isOpdView || isDesaView) && (
                            <td className="px-4 py-3 font-body text-body-sm text-on-surface whitespace-nowrap">
                              {kec || '-'}
                            </td>
                          )}
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded font-label text-label-sm ${
                                IRBAN_BADGE_STYLE[o.wilayahIrban]
                              }`}
                            >
                              {o.wilayahIrban}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingOpd({ ...o })}
                                aria-label={`Edit ${o.nama}`}
                                title="Edit Entitas"
                                className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary/10"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteMasterOpd(o.id)}
                                aria-label={`Hapus ${o.nama}`}
                                title="Hapus Entitas"
                                className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </section>
      ) : tab === 'pegawai' ? (
        <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <form
            onSubmit={handleSubmitPegawai}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pb-gutter-md border-b border-outline"
          >
            <label className="md:col-span-3 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">NIP</span>
              <input
                type="text"
                required
                value={pegNip}
                onChange={(e) => setPegNip(e.target.value)}
                placeholder="199001012015011001"
                className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
              />
            </label>
            <label className="md:col-span-3 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Nama &amp; Gelar
              </span>
              <input
                type="text"
                required
                value={pegNama}
                onChange={(e) => setPegNama(e.target.value)}
                placeholder="Nama Pegawai"
                className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
              />
            </label>
            <label className="md:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Jabatan</span>
              <input
                type="text"
                list="master-jabatan-options"
                value={pegJabatan}
                onChange={(e) => setPegJabatan(e.target.value)}
                className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
              />
            </label>
            <label className="md:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Pangkat</span>
              <input
                type="text"
                list="master-pangkat-options"
                value={pegPangkat}
                onChange={(e) => setPegPangkat(e.target.value)}
                className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
              />
            </label>
            <label className="md:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Penanggung Jawab
              </span>
              <select
                value={pegIrban}
                onChange={(e) => setPegIrban(e.target.value as IrbanCode)}
                className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
              >
                {IRBAN_OPTIONS.map((irban) => (
                  <option key={irban} value={irban}>
                    {irban}
                  </option>
                ))}
              </select>
            </label>
            <div className="md:col-span-12 flex justify-end">
              <button
                type="submit"
                className="h-10 inline-flex items-center justify-center gap-1.5 px-4 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Pegawai</span>
              </button>
            </div>
          </form>

          {/* Search Pegawai */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-body text-body-sm text-on-surface-variant">
              Menampilkan{' '}
              <span className="font-label text-on-surface tabular-nums">
                {filteredPegawai.length}
              </span>{' '}
              dari{' '}
              <span className="font-label text-on-surface tabular-nums">
                {masterPegawai.length}
              </span>{' '}
              pegawai
              {irbanFilter !== 'ALL' ? ` di ${irbanFilter}` : ''}.
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari NIP, nama, jabatan..."
                className="w-full h-9 pl-9 pr-3 rounded border border-outline bg-background font-body text-body-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-outline">
            <table className="w-full text-left border-collapse min-w-[860px]">
              <thead className="bg-navy-header text-on-navy-header">
                <tr>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">NIP</th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">Nama Pegawai</th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">Jabatan</th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">Penanggung Jawab</th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">Status</th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline bg-surface">
                {filteredPegawai.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                    >
                      Tidak ada data pegawai yang sesuai dengan filter atau pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredPegawai.map((p) => (
                    <tr key={p.id} className="hover:bg-hover-tint">
                      <td className="px-4 py-3 font-mono text-mono-sm text-primary tabular-nums whitespace-nowrap">
                        {p.nip}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-body text-body-md text-on-surface">{p.nama}</div>
                        <div className="font-body text-body-sm text-on-surface-variant">
                          {p.pangkat}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-body text-body-sm text-on-surface">{p.jabatan}</div>
                        <div className="mt-0.5">
                          <span className="inline-flex px-2 py-0.5 rounded bg-background border border-outline font-label text-[10px] text-on-surface-variant">
                            {jabatanKelompokByName.get(p.jabatan.trim().toLowerCase()) ||
                              inferJabatanKelompok(p.jabatan)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded font-label text-label-sm ${
                            IRBAN_BADGE_STYLE[p.irban]
                          }`}
                        >
                          {p.irban}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => togglePegawaiAktif(p.id)}
                          className={`px-3 py-1 rounded font-label text-label-sm ${
                            p.aktif
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-draft-surface text-on-draft-surface'
                          }`}
                        >
                          {p.aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingPegawai({ ...p })}
                            aria-label={`Edit ${p.nama}`}
                            title="Edit Pegawai"
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary/10"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMasterPegawai(p.id)}
                            aria-label={`Hapus ${p.nama}`}
                            title="Hapus Pegawai"
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                          >
                            <Trash2 className="w-4 h-4" />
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
      ) : tab === 'pj' ? (
        <PenanggungJawabPanel />
      ) : tab === 'jabatan' ? (
        <JabatanPanel />
      ) : tab === 'pangkat' ? (
        <PangkatPanel />
      ) : tab === 'template' ? (
        <DocumentTemplatePanel />
      ) : (
        <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <form
            onSubmit={handleSubmitJenis}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pb-gutter-md border-b border-outline"
          >
            <label className="md:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Kode (Opsional)
              </span>
              <input
                type="text"
                value={jenisKode}
                onChange={(e) => setJenisKode(e.target.value)}
                placeholder={generateNextJenisCode(masterJenisPengawasan)}
                className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
              />
            </label>
            <label className="md:col-span-4 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Nama Jenis Pengawasan
              </span>
              <input
                type="text"
                required
                value={jenisNama}
                onChange={(e) => setJenisNama(e.target.value)}
                placeholder="Mis. Audit Tujuan Tertentu / Asistensi"
                className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
              />
            </label>
            <label className="md:col-span-4 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Deskripsi / Keterangan
              </span>
              <input
                type="text"
                value={jenisDeskripsi}
                onChange={(e) => setJenisDeskripsi(e.target.value)}
                placeholder="Uraian singkat ruang lingkup pengawasan..."
                className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
              />
            </label>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Jenis</span>
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-body text-body-sm text-on-surface-variant">
              Menampilkan{' '}
              <span className="font-label text-on-surface tabular-nums">
                {filteredJenis.length}
              </span>{' '}
              dari{' '}
              <span className="font-label text-on-surface tabular-nums">
                {masterJenisPengawasan.length}
              </span>{' '}
              jenis pengawasan. Jenis yang berstatus <strong>Aktif</strong> otomatis muncul di
              formulir Usulan Penugasan.
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode, nama, keterangan..."
                className="w-full h-9 pl-9 pr-3 rounded border border-outline bg-background font-body text-body-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-outline">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="bg-navy-header text-on-navy-header">
                <tr>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">Kode</th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">
                    Jenis Pengawasan
                  </th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">Keterangan</th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase">Status</th>
                  <th className="px-4 py-3 font-label text-label-sm uppercase text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline bg-surface">
                {filteredJenis.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                    >
                      Tidak ada jenis pengawasan yang sesuai dengan pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredJenis.map((j) => (
                    <tr key={j.id} className="hover:bg-hover-tint">
                      <td className="px-4 py-3 font-mono text-mono-sm text-primary whitespace-nowrap">
                        {j.kode}
                      </td>
                      <td className="px-4 py-3 font-body text-body-md text-on-surface whitespace-nowrap">
                        {j.nama}
                      </td>
                      <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                        {j.deskripsi}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleJenisPengawasanAktif(j.id)}
                          className={`px-3 py-1 rounded font-label text-label-sm ${
                            j.aktif
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-draft-surface text-on-draft-surface'
                          }`}
                        >
                          {j.aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingJenis({ ...j })}
                            aria-label={`Edit ${j.nama}`}
                            title="Edit Jenis Pengawasan"
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary/10"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMasterJenisPengawasan(j.id)}
                            aria-label={`Hapus ${j.nama}`}
                            title="Hapus Jenis Pengawasan"
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                          >
                            <Trash2 className="w-4 h-4" />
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
      )}

      {/* Modal Upload Excel / CSV */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Import Data Excel atau CSV"
        >
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-lg bg-surface border border-outline shadow-xl flex flex-col">
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline">
              <div>
                <h2 className="font-display text-display-sm text-on-surface">
                  Upload{' '}
                  {tab === 'opd'
                    ? importTargetCategory === 'PAUD'
                      ? 'Master PAUD / KB'
                      : importTargetCategory === 'Sekolah Formal'
                      ? 'Master Sekolah Formal'
                      : importTargetCategory && importTargetCategory !== 'MULTI'
                      ? `Master ${importTargetCategory}`
                      : 'Master Entitas Auditi'
                    : tab === 'pegawai'
                    ? 'Master Pegawai APIP'
                    : 'Master Jenis Pengawasan'}{' '}
                  (Excel / CSV)
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {tab === 'opd'
                    ? importTargetCategory === ''
                      ? 'Langkah 1: Pilih terlebih dahulu entitas tujuan agar data yang diganti/digabung sesuai sasaran.'
                      : importTargetCategory === 'PAUD'
                      ? 'Semua baris otomatis masuk ke kategori PAUD/KB. Data entitas lain tidak ikut terhapus.'
                      : importTargetCategory === 'Sekolah Formal'
                      ? 'Semua baris otomatis masuk ke kategori Sekolah Formal. Data entitas lain tidak ikut terhapus.'
                      : importTargetCategory === 'MULTI'
                      ? 'Mode multi-kategori membaca kolom "Kategori" pada file (Pemda, OPD, BUMD, BLUD, Kelurahan, Desa, BUM Desa, BUM Desa Bersama, KDKMP, PAUD, Sekolah Formal, Perorangan / Kelompok).'
                      : `Semua baris otomatis masuk ke kategori ${importTargetCategory}. Data entitas lain tetap aman.`
                    : tab === 'pegawai'
                    ? 'Mendukung NIP, Nama, Pangkat, Jabatan, Penanggung Jawab (Sekretariat, Irban I, II, III, ARB, Khusus), dan Status Aktif.'
                    : 'Mendukung Kode, Jenis Pengawasan, Keterangan/Deskripsi, dan Status Aktif.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeImportModal}
                aria-label="Tutup modal import"
                className="w-8 h-8 rounded border border-outline inline-flex items-center justify-center text-on-surface-variant hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex flex-col gap-5">
              {/* Langkah 1: Pilih Entitas Tujuan (khusus tab Entitas/OPD) */}
              {tab === 'opd' && (
                <div className="rounded-md border border-outline bg-background p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-label text-label-sm uppercase text-on-surface">
                        1. Pilih Entitas Tujuan Upload <span className="text-on-danger-container">*</span>
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Pastikan sesuai dengan isi file untuk menghindari data entitas lain tertimpa.
                      </p>
                    </div>
                    {importTargetCategory && (
                      <span className="inline-flex px-2.5 py-1 rounded bg-primary/10 text-primary font-label text-label-sm">
                        Target: {importTargetCategory === 'MULTI' ? 'Multi-Kategori' : importTargetCategory} ({importTargetCount} data)
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {AUDITI_CATEGORIES.map((cat) => {
                      const count = masterOpd.filter((o) => o.kategori === cat).length;
                      const selected = importTargetCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleSelectImportTarget(cat)}
                          className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded border text-left transition-colors ${
                            selected
                              ? 'border-primary bg-primary text-on-primary shadow-sm'
                              : 'border-outline bg-surface text-on-surface hover:bg-hover-tint'
                          }`}
                        >
                          <span className="font-label text-label-sm truncate">{cat}</span>
                          <span
                            className={`font-mono text-mono-sm tabular-nums ${
                              selected ? 'text-on-primary/90' : 'text-on-surface-variant'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => handleSelectImportTarget('MULTI')}
                      className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded border text-left transition-colors ${
                        importTargetCategory === 'MULTI'
                          ? 'border-navy-header bg-navy-header text-on-navy-header shadow-sm'
                          : 'border-outline bg-surface text-on-surface hover:bg-hover-tint'
                      }`}
                    >
                      <span className="font-label text-label-sm truncate">Multi-Kategori</span>
                      <span
                        className={`font-mono text-mono-sm tabular-nums ${
                          importTargetCategory === 'MULTI'
                            ? 'text-on-navy-header/90'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {masterOpd.length}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Template Download Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline bg-background px-4 py-3">
                <div className="font-body text-body-sm text-on-surface">
                  Belum punya format file
                  {tab === 'opd' && importTargetCategory && importTargetCategory !== 'MULTI'
                    ? ` ${importTargetCategory}`
                    : ''}
                  ? Unduh contoh template terlebih dahulu.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      tab === 'opd'
                        ? isImportTargetPaud
                          ? downloadPaudTemplate('xlsx')
                          : isImportTargetSekolah
                          ? downloadSekolahTemplate('xlsx')
                          : downloadOpdTemplate('xlsx')
                        : tab === 'pegawai'
                        ? downloadPegawaiTemplate('xlsx')
                        : downloadJenisPengawasanTemplate('xlsx')
                    }
                    className="h-8 px-3 rounded border border-outline bg-surface font-label text-label-sm text-primary hover:bg-hover-tint"
                  >
                    Unduh .xlsx
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      tab === 'opd'
                        ? isImportTargetPaud
                          ? downloadPaudTemplate('csv')
                          : isImportTargetSekolah
                          ? downloadSekolahTemplate('csv')
                          : downloadOpdTemplate('csv')
                        : tab === 'pegawai'
                        ? downloadPegawaiTemplate('csv')
                        : downloadJenisPengawasanTemplate('csv')
                    }
                    className="h-8 px-3 rounded border border-outline bg-surface font-label text-label-sm text-primary hover:bg-hover-tint"
                  >
                    Unduh .csv
                  </button>
                </div>
              </div>

              {/* Drag and Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (isImportTargetSelected) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => {
                  if (!isImportTargetSelected) {
                    showToast(
                      'Pilih terlebih dahulu entitas tujuan upload di bagian atas.',
                      'danger'
                    );
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className={`rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
                  !isImportTargetSelected
                    ? 'cursor-not-allowed border-outline bg-draft-surface/50 opacity-75'
                    : isDragging
                    ? 'cursor-pointer border-primary bg-primary/5'
                    : 'cursor-pointer border-outline bg-background hover:border-primary/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  disabled={!isImportTargetSelected}
                  onChange={handleFileChange}
                  className="hidden"
                />
                <FileSpreadsheet
                  className={`w-8 h-8 mx-auto mb-2 ${
                    isImportTargetSelected ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                />
                <div className="font-label text-label-lg text-on-surface">
                  {!isImportTargetSelected
                    ? 'Pilih Entitas Tujuan di atas terlebih dahulu'
                    : importLoading
                    ? 'Membaca file...'
                    : importFileName
                    ? `File dipilih: ${importFileName}`
                    : `Klik atau seret file .xlsx, .xls, atau .csv ${
                        tab === 'opd' && importTargetCategory !== 'MULTI'
                          ? `untuk ${importTargetCategory}`
                          : ''
                      } ke sini`}
                </div>
                <div className="font-body text-body-sm text-on-surface-variant mt-1">
                  {tab === 'opd'
                    ? isImportTargetEducation
                      ? 'Kolom yang dikenali: NPSN, Nama Entitas, Jenjang, Status, Alamat, Desa, Kecamatan, Penanggung Jawab (mendukung koma maupun titik koma)'
                      : importTargetCategory === 'MULTI'
                      ? 'Kolom yang dikenali: Kode/NPSN, Kategori, Nama, Jenjang, Status, NIK, Pimpinan, Alamat, No Kontak, Desa, Kecamatan, Penanggung Jawab'
                      : importTargetCategory === 'Perorangan / Kelompok'
                      ? 'Kolom yang dikenali: Kode (opsional), Kategori, Nama Entitas, NIK, Nama Pimpinan, Alamat, No Kontak, Penanggung Jawab'
                      : 'Kolom yang dikenali: Kode (opsional), Nama, Pimpinan, Alamat, Kecamatan (opsional), Penanggung Jawab'
                    : tab === 'pegawai'
                    ? 'Kolom yang dikenali: NIP, Nama, Pangkat, Jabatan, Penanggung Jawab, Status'
                    : 'Kolom yang dikenali: Kode, Jenis Pengawasan, Keterangan, Status'}
                </div>
              </div>

              {/* Mode Import */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'append'}
                      onChange={() => {
                        setImportMode('append');
                        setConfirmReplaceChecked(false);
                      }}
                      className="accent-primary"
                    />
                    <span className="font-body text-body-sm text-on-surface">
                      Gabungkan &amp; perbarui jika{' '}
                      {tab === 'opd'
                        ? isImportTargetEducation
                          ? 'NPSN / kode'
                          : 'kode / NPSN / nama'
                        : tab === 'pegawai'
                        ? 'NIP'
                        : 'kode/nama jenis'}{' '}
                      sudah ada
                    </span>
                  </label>
                  <label
                    className={`inline-flex items-center gap-2 ${
                      isImportTargetSelected ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="importMode"
                      disabled={!isImportTargetSelected}
                      checked={importMode === 'replace'}
                      onChange={() => {
                        setImportMode('replace');
                        setConfirmReplaceChecked(false);
                      }}
                      className="accent-primary"
                    />
                    <span className="font-body text-body-sm text-on-danger-container">
                      Ganti seluruh data{' '}
                      {tab === 'opd'
                        ? !importTargetCategory
                          ? 'entitas (pilih entitas dulu)'
                          : importTargetCategory === 'MULTI'
                          ? `entitas lintas kategori (${masterOpd.length} data)`
                          : `${importTargetLabel} (${importTargetCount} data)`
                        : tab === 'pegawai'
                        ? 'pegawai'
                        : 'jenis pengawasan'}{' '}
                      yang ada
                    </span>
                  </label>
                </div>

                {tab === 'opd' && importMode === 'replace' && importTargetCategory && (
                  <div className="rounded-md border border-danger-container bg-danger-container/25 px-4 py-3 flex flex-col gap-2">
                    <div className="flex items-start gap-2 font-body text-body-sm text-on-danger-container">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {importTargetCategory === 'MULTI' ? (
                          <>
                            <strong>Perhatian:</strong> Mode ini akan menimpa{' '}
                            <strong>seluruh {masterOpd.length} data di semua kategori</strong>{' '}
                            (Pemda, OPD, BUMD, BLUD, Desa, PAUD, Sekolah Formal).
                          </>
                        ) : (
                          <>
                            Mode ini hanya akan mengganti{' '}
                            <strong>
                              {importTargetCount} data pada kategori {importTargetLabel}
                            </strong>
                            . Data kategori lainnya tetap aman dan tidak akan terhapus.
                          </>
                        )}
                      </span>
                    </div>
                    <label className="inline-flex items-center gap-2 pl-6 cursor-pointer font-label text-label-sm text-on-danger-container">
                      <input
                        type="checkbox"
                        checked={confirmReplaceChecked}
                        onChange={(e) => setConfirmReplaceChecked(e.target.checked)}
                        className="w-4 h-4 accent-primary"
                      />
                      <span>
                        Saya yakin ingin menimpa data{' '}
                        {importTargetCategory === 'MULTI'
                          ? 'seluruh entitas lintas kategori'
                          : importTargetLabel}
                        .
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* Penjelasan Error / Kegagalan Upload */}
              {(importError || activeErrors.length > 0) && (
                <div
                  role="alert"
                  className="rounded-md border border-danger-container bg-danger-container/35 px-4 py-3 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2 font-label text-label-sm text-on-danger-container">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Upload Tidak Berhasil — Penyebab &amp; Saran Perbaikan</span>
                  </div>
                  {importError && (
                    <p className="font-body text-body-sm text-on-danger-container pl-6">
                      {importError}
                    </p>
                  )}
                  {activeErrors.map((err, i) => (
                    <p
                      key={i}
                      className="font-body text-body-sm text-on-danger-container pl-6"
                    >
                      • {err}
                    </p>
                  ))}
                  {activeDetectedColumns.length > 0 && (
                    <div className="pl-6 font-body text-body-sm text-on-surface-variant">
                      Kolom terdeteksi:{' '}
                      <span className="font-mono text-mono-sm text-on-surface">
                        {activeDetectedColumns.join(', ')}
                      </span>
                      {activeDelimiter && (
                        <>
                          {' '}
                          • Pemisah CSV:{' '}
                          <span className="font-mono text-mono-sm text-on-surface">
                            {activeDelimiter === ';'
                              ? 'titik koma (;)'
                              : activeDelimiter === '\t'
                              ? 'tab'
                              : 'koma (,)'}
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Keterangan Baris Dilewati */}
              {activeSkippedCount > 0 && (
                <div className="rounded-md border border-warning-container bg-warning-container/40 px-4 py-3 flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 font-label text-label-sm text-on-warning-container">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{activeSkippedCount} baris dilewati saat pembacaan file</span>
                  </div>
                  {activeSkippedDetails.length > 0 ? (
                    <ul className="pl-6 space-y-0.5 font-body text-body-sm text-on-warning-container">
                      {activeSkippedDetails.slice(0, 8).map((d) => (
                        <li key={`${d.rowNumber}-${d.reason}`}>
                          • Baris {d.rowNumber}: {d.reason}
                        </li>
                      ))}
                      {activeSkippedDetails.length > 8 && (
                        <li>
                          • ...dan {activeSkippedDetails.length - 8} baris lainnya dilewati.
                        </li>
                      )}
                    </ul>
                  ) : (
                    <p className="pl-6 font-body text-body-sm text-on-warning-container">
                      Baris kosong di bagian akhir atau tanpa isi otomatis diabaikan.
                    </p>
                  )}
                </div>
              )}

              {/* Preview Summary & Table */}
              {activePreviewCount > 0 && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 font-label text-label-sm text-on-success-container bg-success-container px-3 py-1 rounded">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {activePreviewCount} baris siap diimpor
                        {activeDelimiter
                          ? ` (CSV ${
                              activeDelimiter === ';'
                                ? 'titik koma'
                                : activeDelimiter === '\t'
                                ? 'tab'
                                : 'koma'
                            })`
                          : ''}
                      </span>
                    </div>
                    {activeWarningCount > 0 && (
                      <div className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-warning-container bg-warning-container px-3 py-1 rounded">
                        <AlertTriangle className="w-4 h-4" />
                        <span>{activeWarningCount} baris dinormalisasi otomatis</span>
                      </div>
                    )}
                  </div>

                  <div className="max-h-64 overflow-auto rounded-md border border-outline">
                    {tab === 'opd' && opdPreview ? (
                      isImportTargetEducation ? (
                        <table className="w-full text-left border-collapse min-w-[920px]">
                          <thead className="bg-navy-header text-on-navy-header sticky top-0">
                            <tr>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">NPSN</th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Nama Entitas
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Jenjang
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Status
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Alamat
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">Desa</th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Kecamatan
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Penanggung Jawab
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Catatan
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-outline bg-surface">
                            {opdPreview.rows.map((r) => (
                              <tr key={r.rowNumber}>
                                <td className="px-3 py-2 font-mono text-mono-sm text-primary whitespace-nowrap">
                                  {r.data.npsn || r.data.kode}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                  {r.data.nama}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                  {r.data.jenjang || '-'}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                  {r.data.statusSekolah || '-'}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface-variant">
                                  {r.data.alamat}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                  {r.data.desa || '-'}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                  {r.data.kecamatan || '-'}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                  {r.data.wilayahIrban}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-warning-container">
                                  {r.warnings.length > 0 ? r.warnings.join(' ') : 'OK'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <table className="w-full text-left border-collapse min-w-[680px]">
                          <thead className="bg-navy-header text-on-navy-header sticky top-0">
                            <tr>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Kode / NPSN
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Kategori
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">Nama</th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Pimpinan
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Irban
                              </th>
                              <th className="px-3 py-2 font-label text-label-sm uppercase">
                                Catatan
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-outline bg-surface">
                            {opdPreview.rows.map((r) => (
                              <tr key={r.rowNumber}>
                                <td className="px-3 py-2 font-mono text-mono-sm text-primary whitespace-nowrap">
                                  {r.data.npsn || r.data.kode}
                                </td>
                                <td className="px-3 py-2 font-label text-label-sm whitespace-nowrap">
                                  <span
                                    className={`inline-flex px-2 py-0.5 rounded ${
                                      CATEGORY_STYLE[r.data.kategori]
                                    }`}
                                  >
                                    {r.data.kategori}
                                  </span>
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface">
                                  {r.data.nama}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface-variant">
                                  {r.data.pimpinan}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                  {r.data.wilayahIrban}
                                </td>
                                <td className="px-3 py-2 font-body text-body-sm text-on-warning-container">
                                  {r.warnings.length > 0 ? r.warnings.join(' ') : 'OK'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )
                    ) : pegPreview ? (
                      <table className="w-full text-left border-collapse min-w-[680px]">
                        <thead className="bg-navy-header text-on-navy-header sticky top-0">
                          <tr>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">NIP</th>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">Nama</th>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">Jabatan</th>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">Irban</th>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">Status</th>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">Catatan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline bg-surface">
                          {pegPreview.rows.map((r) => (
                            <tr key={r.rowNumber}>
                              <td className="px-3 py-2 font-mono text-mono-sm text-primary whitespace-nowrap">
                                {r.data.nip}
                              </td>
                              <td className="px-3 py-2 font-body text-body-sm text-on-surface">
                                {r.data.nama}
                              </td>
                              <td className="px-3 py-2 font-body text-body-sm text-on-surface-variant">
                                {r.data.jabatan}
                              </td>
                              <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                {r.data.irban}
                              </td>
                              <td className="px-3 py-2 font-body text-body-sm">
                                {r.data.aktif ? 'Aktif' : 'Nonaktif'}
                              </td>
                              <td className="px-3 py-2 font-body text-body-sm text-on-warning-container">
                                {r.warnings.length > 0 ? r.warnings.join(' ') : 'OK'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : jenisPreview ? (
                      <table className="w-full text-left border-collapse min-w-[600px]">
                        <thead className="bg-navy-header text-on-navy-header sticky top-0">
                          <tr>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">Kode</th>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">
                              Jenis Pengawasan
                            </th>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">
                              Keterangan
                            </th>
                            <th className="px-3 py-2 font-label text-label-sm uppercase">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline bg-surface">
                          {jenisPreview.rows.map((r) => (
                            <tr key={r.rowNumber}>
                              <td className="px-3 py-2 font-mono text-mono-sm text-primary whitespace-nowrap">
                                {r.data.kode}
                              </td>
                              <td className="px-3 py-2 font-body text-body-sm text-on-surface whitespace-nowrap">
                                {r.data.nama}
                              </td>
                              <td className="px-3 py-2 font-body text-body-sm text-on-surface-variant">
                                {r.data.deskripsi}
                              </td>
                              <td className="px-3 py-2 font-body text-body-sm whitespace-nowrap">
                                {r.data.aktif ? 'Aktif' : 'Nonaktif'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : null}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-outline bg-background">
              <button
                type="button"
                onClick={closeImportModal}
                className="h-10 px-4 rounded border border-outline bg-surface font-label text-label-sm text-on-surface hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  activePreviewCount === 0 ||
                  importLoading ||
                  (tab === 'opd' && !importTargetCategory) ||
                  (tab === 'opd' && importMode === 'replace' && !confirmReplaceChecked)
                }
                onClick={handleConfirmImport}
                className="h-10 px-5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Konfirmasi Import ({activePreviewCount})
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Pulihkan Data Bawaan */}
      {restoreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pulihkan Data Bawaan Entitas"
        >
          <div className="w-full max-w-lg rounded-lg bg-surface border border-outline shadow-xl flex flex-col overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline">
              <div>
                <h2 className="font-display text-display-sm text-on-surface">
                  Pulihkan Data Bawaan
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  Menambahkan kembali data bawaan yang hilang tanpa menghapus data lain (seperti
                  hasil upload PAUD/KB).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestoreOpen(false)}
                aria-label="Tutup modal pulihkan data"
                className="w-8 h-8 rounded border border-outline inline-flex items-center justify-center text-on-surface-variant hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex flex-col gap-2.5">
              {AUDITI_CATEGORIES.map((cat) => {
                const count = masterOpd.filter((o) => o.kategori === cat).length;
                const checked = restoreSelection.includes(cat);
                return (
                  <label
                    key={cat}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md border cursor-pointer transition-colors ${
                      checked
                        ? 'border-primary bg-primary/5'
                        : 'border-outline bg-background hover:bg-hover-tint'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRestoreCategory(cat)}
                        className="w-4 h-4 accent-primary"
                      />
                      <span className="font-label text-label-sm text-on-surface">{cat}</span>
                    </div>
                    <span
                      className={`font-body text-body-sm tabular-nums ${
                        count === 0 ? 'text-on-danger-container font-medium' : 'text-on-surface-variant'
                      }`}
                    >
                      {count === 0 ? 'Kosong (0 data)' : `${count} data saat ini`}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-outline bg-background">
              <button
                type="button"
                onClick={() => setRestoreOpen(false)}
                className="h-10 px-4 rounded border border-outline bg-surface font-label text-label-sm text-on-surface hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={restoreSelection.length === 0}
                onClick={handleConfirmRestore}
                className="h-10 inline-flex items-center gap-1.5 px-5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Pulihkan Terpilih ({restoreSelection.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Entitas Auditi */}
      {editingOpd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Data Entitas Auditi"
        >
          <form
            onSubmit={handleSaveEditOpd}
            className="w-full max-w-2xl rounded-lg bg-surface border border-outline shadow-xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline">
              <div>
                <h2 className="font-display text-display-sm text-on-surface">
                  Edit Entitas Auditi
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Perbarui data {editingOpd.kode} — {editingOpd.nama}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOpd(null)}
                aria-label="Tutup modal edit entitas"
                className="w-8 h-8 rounded border border-outline inline-flex items-center justify-center text-on-surface-variant hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {editingOpd.kategori === 'Sekolah Formal' || editingOpd.kategori === 'PAUD' ? (
                <>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">NPSN</span>
                    <input
                      type="text"
                      required
                      value={editingOpd.npsn || editingOpd.kode}
                      onChange={(e) =>
                        setEditingOpd({
                          ...editingOpd,
                          npsn: e.target.value,
                          kode: e.target.value,
                        })
                      }
                      className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Kategori
                    </span>
                    <select
                      value={editingOpd.kategori}
                      onChange={(e) => {
                        const nextCat = e.target.value as AuditiCategory;
                        setEditingOpd({
                          ...editingOpd,
                          kategori: nextCat,
                          jenjang:
                            nextCat === 'PAUD'
                              ? editingOpd.jenjang || 'KB'
                              : nextCat === 'Sekolah Formal'
                              ? editingOpd.jenjang || 'SD'
                              : editingOpd.jenjang,
                        });
                      }}
                      className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      {AUDITI_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Nama Entitas
                    </span>
                    <input
                      type="text"
                      required
                      value={editingOpd.nama}
                      onChange={(e) => setEditingOpd({ ...editingOpd, nama: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Jenjang
                    </span>
                    <select
                      value={
                        editingOpd.jenjang || (editingOpd.kategori === 'PAUD' ? 'PAUD' : 'SD')
                      }
                      onChange={(e) => setEditingOpd({ ...editingOpd, jenjang: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      {!(
                        editingOpd.kategori === 'PAUD'
                          ? JENJANG_PAUD_OPTIONS
                          : JENJANG_SEKOLAH_OPTIONS
                      ).some((j) => j === editingOpd.jenjang) &&
                        editingOpd.jenjang && (
                          <option value={editingOpd.jenjang}>{editingOpd.jenjang}</option>
                        )}
                      {(editingOpd.kategori === 'PAUD'
                        ? JENJANG_PAUD_OPTIONS
                        : JENJANG_SEKOLAH_OPTIONS
                      ).map((j) => (
                        <option key={j} value={j}>
                          {j}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">Status</span>
                    <select
                      value={editingOpd.statusSekolah || 'Negeri'}
                      onChange={(e) =>
                        setEditingOpd({
                          ...editingOpd,
                          statusSekolah: e.target.value as StatusSekolah,
                        })
                      }
                      className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      {STATUS_SEKOLAH_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm text-on-surface-variant">Alamat</span>
                    <input
                      type="text"
                      value={editingOpd.alamat}
                      onChange={(e) => setEditingOpd({ ...editingOpd, alamat: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">Desa</span>
                    <input
                      type="text"
                      value={editingOpd.desa || ''}
                      onChange={(e) => setEditingOpd({ ...editingOpd, desa: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Kecamatan
                    </span>
                    <input
                      type="text"
                      value={editingOpd.kecamatan || ''}
                      onChange={(e) =>
                        setEditingOpd({ ...editingOpd, kecamatan: e.target.value })
                      }
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Penanggung Jawab
                    </span>
                    <select
                      value={editingOpd.wilayahIrban}
                      onChange={(e) =>
                        setEditingOpd({
                          ...editingOpd,
                          wilayahIrban: e.target.value as IrbanCode,
                        })
                      }
                      className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      {IRBAN_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Kepala Sekolah (Opsional)
                    </span>
                    <input
                      type="text"
                      value={editingOpd.pimpinan}
                      onChange={(e) => setEditingOpd({ ...editingOpd, pimpinan: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">Kode</span>
                    <input
                      type="text"
                      required
                      value={editingOpd.kode}
                      onChange={(e) => setEditingOpd({ ...editingOpd, kode: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Kategori
                    </span>
                    <select
                      value={editingOpd.kategori}
                      onChange={(e) =>
                        setEditingOpd({
                          ...editingOpd,
                          kategori: e.target.value as AuditiCategory,
                        })
                      }
                      className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      {AUDITI_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Nama Entitas
                    </span>
                    <input
                      type="text"
                      required
                      value={editingOpd.nama}
                      onChange={(e) => setEditingOpd({ ...editingOpd, nama: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>

                  {editingOpd.kategori === 'Perorangan / Kelompok' && (
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">NIK</span>
                      <input
                        type="text"
                        value={editingOpd.nik || ''}
                        onChange={(e) => setEditingOpd({ ...editingOpd, nik: e.target.value })}
                        placeholder="16 digit NIK"
                        className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                      />
                    </label>
                  )}

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      {editingOpd.kategori === 'Perorangan / Kelompok'
                        ? 'Nama Pimpinan'
                        : 'Nama Pimpinan / Auditi'}
                    </span>
                    <input
                      type="text"
                      value={editingOpd.pimpinan}
                      onChange={(e) => setEditingOpd({ ...editingOpd, pimpinan: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Penanggung Jawab
                    </span>
                    <select
                      value={editingOpd.wilayahIrban}
                      onChange={(e) =>
                        setEditingOpd({
                          ...editingOpd,
                          wilayahIrban: e.target.value as IrbanCode,
                        })
                      }
                      className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                    >
                      {IRBAN_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">Alamat</span>
                    <input
                      type="text"
                      value={editingOpd.alamat}
                      onChange={(e) => setEditingOpd({ ...editingOpd, alamat: e.target.value })}
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>

                  {editingOpd.kategori === 'Perorangan / Kelompok' && (
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        No Kontak
                      </span>
                      <input
                        type="text"
                        value={editingOpd.noKontak || ''}
                        onChange={(e) =>
                          setEditingOpd({ ...editingOpd, noKontak: e.target.value })
                        }
                        placeholder="Mis. 0812xxxxxxxx"
                        className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                      />
                    </label>
                  )}

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Kecamatan (Opsional)
                    </span>
                    <input
                      type="text"
                      value={editingOpd.kecamatan || ''}
                      onChange={(e) =>
                        setEditingOpd({ ...editingOpd, kecamatan: e.target.value })
                      }
                      placeholder="Mis. Sumedang Selatan"
                      className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                    />
                  </label>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-outline bg-background">
              <button
                type="button"
                onClick={() => setEditingOpd(null)}
                className="h-10 px-4 rounded border border-outline bg-surface font-label text-label-sm text-on-surface hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-10 inline-flex items-center gap-1.5 px-5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Edit Pegawai APIP */}
      {editingPegawai && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Data Pegawai APIP"
        >
          <form
            onSubmit={handleSaveEditPegawai}
            className="w-full max-w-2xl rounded-lg bg-surface border border-outline shadow-xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline">
              <div>
                <h2 className="font-display text-display-sm text-on-surface">
                  Edit Data Pegawai APIP
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  NIP {editingPegawai.nip} — {editingPegawai.nama}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPegawai(null)}
                aria-label="Tutup modal edit pegawai"
                className="w-8 h-8 rounded border border-outline inline-flex items-center justify-center text-on-surface-variant hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">NIP</span>
                <input
                  type="text"
                  required
                  value={editingPegawai.nip}
                  onChange={(e) => setEditingPegawai({ ...editingPegawai, nip: e.target.value })}
                  className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Nama &amp; Gelar
                </span>
                <input
                  type="text"
                  required
                  value={editingPegawai.nama}
                  onChange={(e) => setEditingPegawai({ ...editingPegawai, nama: e.target.value })}
                  className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Pangkat</span>
                <input
                  type="text"
                  list="master-pangkat-options"
                  value={editingPegawai.pangkat}
                  onChange={(e) =>
                    setEditingPegawai({ ...editingPegawai, pangkat: e.target.value })
                  }
                  className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Jabatan</span>
                <input
                  type="text"
                  list="master-jabatan-options"
                  value={editingPegawai.jabatan}
                  onChange={(e) =>
                    setEditingPegawai({ ...editingPegawai, jabatan: e.target.value })
                  }
                  className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Penanggung Jawab
                </span>
                <select
                  value={editingPegawai.irban}
                  onChange={(e) =>
                    setEditingPegawai({ ...editingPegawai, irban: e.target.value as IrbanCode })
                  }
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                >
                  {IRBAN_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Status</span>
                <select
                  value={editingPegawai.aktif ? 'aktif' : 'nonaktif'}
                  onChange={(e) =>
                    setEditingPegawai({ ...editingPegawai, aktif: e.target.value === 'aktif' })
                  }
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                >
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-outline bg-background">
              <button
                type="button"
                onClick={() => setEditingPegawai(null)}
                className="h-10 px-4 rounded border border-outline bg-surface font-label text-label-sm text-on-surface hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-10 inline-flex items-center gap-1.5 px-5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Modal Edit Jenis Pengawasan */}
      {editingJenis && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Jenis Pengawasan"
        >
          <form
            onSubmit={handleSaveEditJenis}
            className="w-full max-w-xl rounded-lg bg-surface border border-outline shadow-xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline">
              <div>
                <h2 className="font-display text-display-sm text-on-surface">
                  Edit Jenis Pengawasan
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {editingJenis.kode} — {editingJenis.nama}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingJenis(null)}
                aria-label="Tutup modal edit jenis pengawasan"
                className="w-8 h-8 rounded border border-outline inline-flex items-center justify-center text-on-surface-variant hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Kode</span>
                <input
                  type="text"
                  required
                  value={editingJenis.kode}
                  onChange={(e) => setEditingJenis({ ...editingJenis, kode: e.target.value })}
                  className="h-10 px-3 rounded border border-outline bg-background font-mono text-mono-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Status</span>
                <select
                  value={editingJenis.aktif ? 'aktif' : 'nonaktif'}
                  onChange={(e) =>
                    setEditingJenis({ ...editingJenis, aktif: e.target.value === 'aktif' })
                  }
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                >
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Nama Jenis Pengawasan
                </span>
                <input
                  type="text"
                  required
                  value={editingJenis.nama}
                  onChange={(e) => setEditingJenis({ ...editingJenis, nama: e.target.value })}
                  className="h-10 px-3 rounded border border-outline bg-background font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Deskripsi / Keterangan
                </span>
                <textarea
                  rows={3}
                  value={editingJenis.deskripsi}
                  onChange={(e) =>
                    setEditingJenis({ ...editingJenis, deskripsi: e.target.value })
                  }
                  className="p-3 rounded border border-outline bg-background font-body text-body-sm"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-outline bg-background">
              <button
                type="button"
                onClick={() => setEditingJenis(null)}
                className="h-10 px-4 rounded border border-outline bg-surface font-label text-label-sm text-on-surface hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-10 inline-flex items-center gap-1.5 px-5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
