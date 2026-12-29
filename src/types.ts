export type AssignmentStatus =
  | 'Draft'
  | 'Diajukan'
  | 'Verifikasi'
  | 'Menunggu Persetujuan Irban'
  | 'Menunggu Persetujuan'
  | 'Disetujui'
  | 'Dikembalikan'
  | 'Diterbitkan'
  | 'Selesai';

export type IrbanCode =
  | 'Sekretariat'
  | 'Irban I'
  | 'Irban II'
  | 'Irban III'
  | 'Irban ARB'
  | 'Irban Khusus';

export const IRBAN_OPTIONS: IrbanCode[] = [
  'Sekretariat',
  'Irban I',
  'Irban II',
  'Irban III',
  'Irban ARB',
  'Irban Khusus',
];

export type AuditiCategory =
  | 'Pemda'
  | 'OPD'
  | 'BUMD'
  | 'BLUD'
  | 'Kelurahan'
  | 'Desa'
  | 'BUM Desa'
  | 'BUM Desa Bersama'
  | 'KDKMP'
  | 'PAUD'
  | 'Sekolah Formal'
  | 'Perorangan / Kelompok';

export const AUDITI_CATEGORIES: AuditiCategory[] = [
  'Pemda',
  'OPD',
  'BUMD',
  'BLUD',
  'Kelurahan',
  'Desa',
  'BUM Desa',
  'BUM Desa Bersama',
  'KDKMP',
  'PAUD',
  'Sekolah Formal',
  'Perorangan / Kelompok',
];

export type JenjangSekolah = 'SD' | 'SMP' | 'MI' | 'MTs' | 'SMA' | 'SMK';

export const JENJANG_SEKOLAH_OPTIONS: JenjangSekolah[] = [
  'SD',
  'SMP',
  'MI',
  'MTs',
  'SMA',
  'SMK',
];

export const JENJANG_PAUD_OPTIONS: string[] = ['PAUD', 'PAUDQ', 'TK', 'KB', 'TPA', 'SPS', 'RA'];

export type StatusSekolah = 'Negeri' | 'Swasta';

export const STATUS_SEKOLAH_OPTIONS: StatusSekolah[] = ['Negeri', 'Swasta'];

export type JenisPenugasan = string;

export type UserRole =
  | 'Admin'
  | 'Inspektur'
  | 'Irban'
  | 'Pengendali Teknis'
  | 'Ketua Tim'
  | 'Anggota';

export const USER_ROLE_OPTIONS: {
  role: UserRole;
  label: string;
  description: string;
  badgeClass: string;
}[] = [
  {
    role: 'Admin',
    label: 'Admin',
    description: 'Administrator sistem dengan kewenangan penuh mengelola matriks hak akses, role, pengguna, dan pengaturan aplikasi.',
    badgeClass: 'bg-danger-container text-on-danger-container',
  },
  {
    role: 'Inspektur',
    label: 'Inspektur',
    description: 'Persetujuan akhir, kebijakan pengawasan, dan pemantauan seluruh Penanggung Jawab.',
    badgeClass: 'bg-primary-container text-on-primary-container',
  },
  {
    role: 'Irban',
    label: 'Irban',
    description: 'Penanggung jawab wilayah, verifikasi & persetujuan tingkat Irban serta pemantauan.',
    badgeClass: 'bg-accent-cyan-container text-on-accent-cyan-container',
  },
  {
    role: 'Pengendali Teknis',
    label: 'Pengendali Teknis (Supervisor)',
    description: 'Verifikasi administrasi, supervisi mutu teknis, dan penerbitan Nomor SP.',
    badgeClass: 'bg-accent-purple-container text-on-accent-purple-container',
  },
  {
    role: 'Ketua Tim',
    label: 'Ketua Tim',
    description: 'Penyusunan usulan penugasan, pelaksanaan pengawasan, dan generate dokumen tim.',
    badgeClass: 'bg-success-container text-on-success-container',
  },
  {
    role: 'Anggota',
    label: 'Anggota',
    description: 'Pemantauan progres penugasan lapangan dan akses dokumen penugasan.',
    badgeClass: 'bg-warning-container text-on-warning-container',
  },
];

export type PermissionKey =
  | 'create_usulan'
  | 'verify_usulan'
  | 'approve_irban'
  | 'approve_inspektur'
  | 'issue_sp'
  | 'manage_monitoring'
  | 'generate_docs'
  | 'manage_master'
  | 'manage_settings'
  | 'view_audit_log';

export const PERMISSION_DEFINITIONS: {
  key: PermissionKey;
  label: string;
  group: 'Penugasan' | 'Persetujuan' | 'Dokumen & Monitoring' | 'Administrasi';
}[] = [
  { key: 'create_usulan', label: 'Buat & Edit Usulan', group: 'Penugasan' },
  { key: 'verify_usulan', label: 'Verifikasi Administrasi', group: 'Persetujuan' },
  { key: 'approve_irban', label: 'Persetujuan Irban', group: 'Persetujuan' },
  { key: 'approve_inspektur', label: 'Persetujuan Inspektur', group: 'Persetujuan' },
  { key: 'issue_sp', label: 'Terbitkan Nomor SP', group: 'Persetujuan' },
  { key: 'manage_monitoring', label: 'Update Progres Monitoring', group: 'Dokumen & Monitoring' },
  { key: 'generate_docs', label: 'Generate & Unduh Dokumen', group: 'Dokumen & Monitoring' },
  { key: 'manage_master', label: 'Kelola Master Data', group: 'Administrasi' },
  { key: 'manage_settings', label: 'Kelola Pengaturan & Role', group: 'Administrasi' },
  { key: 'view_audit_log', label: 'Lihat & Ekspor Audit Log', group: 'Administrasi' },
];

export type RolePermissionMap = Record<UserRole, PermissionKey[]>;

export type SystemAuditCategory =
  | 'Usulan'
  | 'Verifikasi'
  | 'Persetujuan'
  | 'Nomor SP'
  | 'Monitoring'
  | 'Dokumen'
  | 'Master Data'
  | 'Pengaturan'
  | 'Role & Akses';

export interface SystemAuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  actorIrban?: IrbanCode;
  category: SystemAuditCategory;
  action: string;
  targetRef?: string;
  detail: string;
  irban?: IrbanCode;
}

export type NavRoute =
  | 'dashboard'
  | 'usulan'
  | 'daftar'
  | 'verifikasi'
  | 'persetujuan-irban'
  | 'persetujuan-inspektur'
  | 'nomor-sp'
  | 'generator'
  | 'monitoring'
  | 'arsip'
  | 'master'
  | 'pengaturan';

export interface UserProfile {
  id: string;
  name: string;
  initials: string;
  role: UserRole;
  roleLabel: string;
  nip: string;
  irban?: IrbanCode;
  avatarColor: string;
}

export interface TeamMember {
  id: string;
  role:
    | 'Penanggung Jawab (PJ)'
    | 'Pengendali Mutu (PM)'
    | 'Pengendali Teknis (PT)'
    | 'Ketua Tim (KT)'
    | 'Anggota Tim (AT)';
  name: string;
  nip: string;
  pangkat: string;
  jabatan: string;
  days: number;
}

export interface OpdTarget {
  id: string;
  opdName: string;
  auditiName: string;
  tujuanSppd: string;
  alamat: string;
}

export interface ApprovalLog {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  note: string;
  statusTo: AssignmentStatus;
}

export interface GeneratedDocument {
  id: string;
  assignmentId: string;
  nomorRegister: string;
  docTypeIndex: number; // 1..8
  docTypeName: string;
  fileName: string;
  templateVersion: string;
  generatedAt: string;
  version: string;
  folderPath: string;
  sizeLabel: string;
}

export interface VerificationChecklist {
  uraianDanDasar: boolean;
  dataOpdDanAuditi: boolean;
  susunanTimAktif: boolean;
  jadwalEfektif: boolean;
}

export interface AssignmentRecord {
  id: string;
  nomorRegister: string;
  tahunAnggaran: number;
  jenisPenugasan: JenisPenugasan;
  irban: IrbanCode;
  namaPenugasan: string;
  uraianPenugasan: string;
  dasarSp: string;
  opdTargets: OpdTarget[];
  modeReviewSheet: 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD';
  team: TeamMember[];
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  tanggalPengajuan: string; // YYYY-MM-DD
  hariKerja: number;
  kodeAkunAnggaran: string;
  alatAngkutan: string;
  biayaEstimasi: number;
  status: AssignmentStatus;
  version: string;
  nomorSp?: string;
  tanggalSp?: string;
  pengusulName: string;
  verificationChecklist: VerificationChecklist;
  catatanTerakhir?: string;
  progressPercent: number;
  logs: ApprovalLog[];
}

export interface MasterOpd {
  id: string;
  kode: string;
  kategori: AuditiCategory;
  nama: string;
  pimpinan: string;
  alamat: string;
  wilayahIrban: IrbanCode;
  // Data khusus Sekolah Formal
  npsn?: string;
  jenjang?: string;
  statusSekolah?: StatusSekolah;
  desa?: string;
  kecamatan?: string;
  // Data khusus Perorangan / Kelompok
  nik?: string;
  noKontak?: string;
}

export interface MasterPegawai {
  id: string;
  nip: string;
  nama: string;
  pangkat: string;
  jabatan: string;
  irban: IrbanCode;
  aktif: boolean;
}

export interface MasterJenisPengawasan {
  id: string;
  kode: string;
  nama: string;
  deskripsi: string;
  aktif: boolean;
}

export interface MasterPenanggungJawab {
  id: string;
  kode: string;
  nama: string;
  pejabatNama: string;
  nip: string;
  jabatan: string;
  deskripsi: string;
  aktif: boolean;
}

export type JabatanKelompok =
  | 'Struktural'
  | 'Jabatan Fungsional'
  | 'Fungsional Auditor'
  | 'Fungsional PPUPD'
  | 'Pelaksana';

export const JABATAN_KELOMPOK_OPTIONS: JabatanKelompok[] = [
  'Struktural',
  'Jabatan Fungsional',
  'Fungsional Auditor',
  'Fungsional PPUPD',
  'Pelaksana',
];

export interface MasterJabatan {
  id: string;
  kode: string;
  nama: string;
  kelompok: JabatanKelompok;
  deskripsi: string;
  aktif: boolean;
}

export interface MasterPangkat {
  id: string;
  kode: string;
  pangkat: string;
  golongan: string;
  keterangan: string;
  aktif: boolean;
}

export interface AppSettings {
  instansi: string;
  alamatInstansi: string;
  telepon: string;
  email: string;
  kodeKlasifikasiSp: string;
  prefixNomorSp: string;
  nomorSpTerakhir: number;
  inspekturNama: string;
  inspekturNip: string;
  inspekturPangkat: string;
  defaultTahunAnggaran: number;
  tahunAnggaranMulai: number;
  tahunAnggaranSelesai: number;
  autoArchiveDrivePath: string;
  // Informasi Lembaga: Koneksi GDrive & Aset Visual
  gdriveFolderName: string;
  gdriveFolderId?: string;
  gdriveAutoUpload: boolean;
  kopDinasDataUrl?: string;
  kopDinasFileName?: string;
  kopDinasUseInDocx: boolean;
  logoAplikasiDataUrl?: string;
  logoAplikasiFileName?: string;
}

export interface BackupPayload {
  version: string;
  appName: string;
  exportedAt: string;
  data: {
    assignments: AssignmentRecord[];
    documents: GeneratedDocument[];
    masterOpd: MasterOpd[];
    masterPegawai: MasterPegawai[];
    masterJenisPengawasan: MasterJenisPengawasan[];
    masterPenanggungJawab?: MasterPenanggungJawab[];
    masterJabatan?: MasterJabatan[];
    masterPangkat?: MasterPangkat[];
    settings: AppSettings;
    notifications: NotificationItem[];
    activeUserId: string;
    tahunAnggaran: number;
    userProfiles?: UserProfile[];
    rolePermissions?: RolePermissionMap;
    auditLogs?: SystemAuditLog[];
    docTemplates?: DocumentTemplateConfig[];
  };
}

export interface DocumentTemplateConfig {
  index: number;
  name: string;
  shortName: string;
  subtitle: string;
  templateVersion: string;
  group: 'primary' | 'purple' | 'cyan';
  enabled: boolean;
  headerTitle: string;
  openingText: string;
  closingNote: string;
  customFileName?: string;
  customFileDataUrl?: string;
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
  route: NavRoute;
  assignmentId?: string;
}

export const DOC_TEMPLATES: DocumentTemplateConfig[] = [
  {
    index: 1,
    name: 'Kartu Penugasan & Surat Pengantar',
    shortName: 'Kartu Penugasan',
    subtitle: 'Format .docx · Template Resmi v2.4',
    templateVersion: 'TPL-KP-v2.4',
    group: 'primary',
    enabled: true,
    headerTitle: 'KARTU PENUGASAN & SURAT PENGANTAR',
    openingText:
      'Dalam rangka pelaksanaan Program Kerja Pengawasan Tahunan (PKPT), bersama ini disampaikan Kartu Penugasan dan Surat Pengantar tim pengawasan.',
    closingNote:
      'Kartu penugasan ini wajib dilampirkan pada berkas kendali mutu penugasan pengawasan.',
  },
  {
    index: 2,
    name: 'Surat Perintah (SP)',
    shortName: 'Surat Perintah',
    subtitle: 'Format .docx · Dasar Penugasan Resmi',
    templateVersion: 'TPL-SP-v2.4',
    group: 'primary',
    enabled: true,
    headerTitle: 'SURAT PERINTAH TUGAS',
    openingText:
      'Inspektur Daerah Kabupaten Sumedang menugaskan pegawai yang tercantum di bawah ini untuk melaksanakan tugas pengawasan sesuai ruang lingkup dan jadwal yang ditetapkan.',
    closingNote:
      'Demikian Surat Perintah ini dibuat untuk dilaksanakan dengan penuh tanggung jawab dan menyampaikan laporan hasil pengawasan.',
  },
  {
    index: 3,
    name: 'SPPD Depan',
    shortName: 'SPPD Depan',
    subtitle: 'Format .docx · Perjalanan Dinas',
    templateVersion: 'TPL-SPPD-v2.4',
    group: 'primary',
    enabled: true,
    headerTitle: 'SURAT PERJALANAN DINAS (SPPD)',
    openingText:
      'Dokumen perintah perjalanan dinas dalam daerah bagi tim pengawasan Inspektorat Daerah Kabupaten Sumedang.',
    closingNote:
      'Biaya perjalanan dinas dibebankan pada DPA Inspektorat Daerah Kabupaten Sumedang sesuai kode akun anggaran yang berlaku.',
  },
  {
    index: 4,
    name: 'SPPD Belakang',
    shortName: 'SPPD Belakang',
    subtitle: 'Format .docx · Lembar Pengesahan',
    templateVersion: 'TPL-SPPD-B-v2.4',
    group: 'primary',
    enabled: true,
    headerTitle: 'LEMBAR PENGESAHAN SPPD (BELAKANG)',
    openingText:
      'Lembar pencatatan keberangkatan, kedatangan, dan pengesahan pejabat di lokasi objek pengawasan.',
    closingNote:
      'Telah diperiksa dengan keterangan bahwa perjalanan dinas tersebut benar dilaksanakan atas perintah pejabat berwenang.',
  },
  {
    index: 5,
    name: 'Review Sheet Inspektur',
    shortName: 'RS Inspektur',
    subtitle: 'Format .docx · Per OPD',
    templateVersion: 'TPL-RS-INS-v2.1',
    group: 'purple',
    enabled: true,
    headerTitle: 'REVIEW SHEET INSPEKTUR DAERAH',
    openingText:
      'Lembar reviu berjenjang tingkat Inspektur Daerah atas kertas kerja dan rancangan laporan hasil pengawasan.',
    closingNote:
      'Setiap catatan reviu agar ditindaklanjuti sebelum penerbitan laporan hasil pengawasan final.',
  },
  {
    index: 6,
    name: 'Review Sheet Pengendali Mutu',
    shortName: 'RS Pengendali Mutu',
    subtitle: 'Format .docx · Per OPD',
    templateVersion: 'TPL-RS-PM-v2.1',
    group: 'purple',
    enabled: true,
    headerTitle: 'REVIEW SHEET PENGENDALI MUTU',
    openingText:
      'Lembar reviu pengendalian mutu oleh Inspektur Pembantu (Irban) atas pelaksanaan dan substansi hasil pengawasan.',
    closingNote:
      'Pastikan seluruh bukti dukung dan simpulan telah memenuhi standar mutu pengawasan APIP.',
  },
  {
    index: 7,
    name: 'Review Sheet Pengendali Teknis',
    shortName: 'RS Pengendali Teknis',
    subtitle: 'Format .docx · Per OPD',
    templateVersion: 'TPL-RS-PT-v2.1',
    group: 'purple',
    enabled: true,
    headerTitle: 'REVIEW SHEET PENGENDALI TEKNIS',
    openingText:
      'Lembar reviu teknis oleh Supervisor / Pengendali Teknis terhadap kecukupan prosedur dan kertas kerja tim.',
    closingNote:
      'Ketua Tim wajib memberikan tanggapan penyelesaian atas seluruh poin reviu teknis.',
  },
  {
    index: 8,
    name: 'SPTJM',
    shortName: 'SPTJM',
    subtitle: 'Format .docx · Pertanggungjawaban',
    templateVersion: 'TPL-SPTJM-v2.0',
    group: 'cyan',
    enabled: true,
    headerTitle: 'SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK (SPTJM)',
    openingText:
      'Dengan ini menyatakan bertanggung jawab penuh secara mutlak atas kebenaran data, pelaksanaan tugas, dan pertanggungjawaban biaya penugasan.',
    closingNote:
      'Apabila di kemudian hari terdapat ketidaksesuaian, penanda tangan bersedia mempertanggungjawabkan sesuai ketentuan perundang-undangan.',
  },
];
