import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Briefcase,
  CheckCircle2,
  Eye,
  FileDown,
  FileSearch,
  FileSignature,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  Stamp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BASELINE_COUNTS_TA2026,
  MONTHLY_TREND_2025,
  MONTHLY_TREND_2026,
} from '../data/seedData';
import { useApipStore } from '../store/useApipStore';
import {
  AUDITI_CATEGORIES,
  AuditiCategory,
  AssignmentRecord,
  IRBAN_OPTIONS,
} from '../types';
import { formatDateId } from '../utils/dateUtils';
import { inferCategoryFromName } from '../utils/masterDataImport';
import { getSpAlerts, SP_EXPIRING_SOON_DAYS } from '../utils/spDeadline';
import { SpDeadlineBadge } from '../components/SpDeadlineBadge';
import { StatusBadge } from '../components/StatusBadge';

const OBJECT_CATEGORY_COLORS: Record<AuditiCategory, string> = {
  Pemda: '#1E3A8A',
  OPD: '#2457D6',
  BUMD: '#7652D6',
  BLUD: '#20B8C4',
  Kelurahan: '#0EA5E9',
  Desa: '#18A66A',
  'BUM Desa': '#10B981',
  'BUM Desa Bersama': '#6366F1',
  KDKMP: '#EF4444',
  PAUD: '#F59E0B',
  'Sekolah Formal': '#EC4899',
  'Perorangan / Kelompok': '#8B5CF6',
};

interface DashboardPageProps {
  onInspect: (assignment: AssignmentRecord) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onInspect }) => {
  const {
    assignments,
    masterOpd,
    masterPenanggungJawab,
    tahunAnggaran,
    setActiveRoute,
    setEditingAssignmentId,
    openAssignmentForEdit,
    openAssignmentInGenerator,
  } = useApipStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredBar, setHoveredBar] = useState<string | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const [chartScope, setChartScope] = useState<'ALL' | 'YEAR'>('ALL');
  const [irbanChartMode, setIrbanChartMode] = useState<'STACKED' | 'TOTAL'>('STACKED');

  const spAlerts = useMemo(() => getSpAlerts(assignments), [assignments]);
  const spExpiredCount = useMemo(
    () =>
      spAlerts.filter((item) => item.info.level === 'expired' || item.info.level === 'due-today')
        .length,
    [spAlerts]
  );
  const spSoonCount = spAlerts.length - spExpiredCount;

  const stats = useMemo(() => {
    const yearMultiplier = tahunAnggaran === 2026 ? 1 : 0.82;
    const selesaiLive = assignments.filter((a) => a.status === 'Selesai').length;
    const diterbitkanLive = assignments.filter((a) => a.status === 'Diterbitkan').length;
    const verifikasiLive = assignments.filter(
      (a) => a.status === 'Verifikasi' || a.status === 'Diajukan'
    ).length;
    const persetujuanLive = assignments.filter(
      (a) =>
        a.status === 'Menunggu Persetujuan' ||
        a.status === 'Menunggu Persetujuan Irban' ||
        a.status === 'Disetujui'
    ).length;
    const irbanWait = assignments.filter(
      (a) => a.status === 'Menunggu Persetujuan Irban'
    ).length;
    const inspekturWait = assignments.filter((a) => a.status === 'Menunggu Persetujuan').length;

    if (tahunAnggaran === 2026) {
      const selesai = BASELINE_COUNTS_TA2026.selesai + selesaiLive;
      const diterbitkan = BASELINE_COUNTS_TA2026.diterbitkan + diterbitkanLive;
      const verifikasi = BASELINE_COUNTS_TA2026.verifikasi + verifikasiLive;
      const persetujuan = BASELINE_COUNTS_TA2026.persetujuan + persetujuanLive;
      const total = BASELINE_COUNTS_TA2026.total + assignments.length;
      return {
        total,
        selesai,
        diterbitkan,
        verifikasi,
        persetujuan,
        irbanLabel: 5 + irbanWait,
        inspekturLabel: 2 + inspekturWait,
      };
    }

    if (tahunAnggaran === 2025) {
      const total = Math.round((BASELINE_COUNTS_TA2026.total + assignments.length) * yearMultiplier);
      const selesai = Math.round(total * 0.72);
      const diterbitkan = Math.round(total * 0.16);
      const verifikasi = Math.round(total * 0.07);
      const persetujuan = Math.max(0, total - selesai - diterbitkan - verifikasi);
      return {
        total,
        selesai,
        diterbitkan,
        verifikasi,
        persetujuan,
        irbanLabel: 3,
        inspekturLabel: 2,
      };
    }

    const yearAssignments = assignments.filter((a) => a.tahunAnggaran === tahunAnggaran);
    const selesai = yearAssignments.filter((a) => a.status === 'Selesai').length;
    const diterbitkan = yearAssignments.filter((a) => a.status === 'Diterbitkan').length;
    const verifikasi = yearAssignments.filter(
      (a) => a.status === 'Verifikasi' || a.status === 'Diajukan'
    ).length;
    const persetujuan = yearAssignments.filter(
      (a) =>
        a.status === 'Menunggu Persetujuan' ||
        a.status === 'Menunggu Persetujuan Irban' ||
        a.status === 'Disetujui'
    ).length;
    return {
      total: yearAssignments.length,
      selesai,
      diterbitkan,
      verifikasi,
      persetujuan,
      irbanLabel: yearAssignments.filter((a) => a.status === 'Menunggu Persetujuan Irban').length,
      inspekturLabel: yearAssignments.filter((a) => a.status === 'Menunggu Persetujuan').length,
    };
  }, [assignments, tahunAnggaran]);

  const donutData = useMemo(() => {
    const sum = stats.selesai + stats.diterbitkan + stats.verifikasi + stats.persetujuan || 1;
    const sPct = (stats.selesai / sum) * 100;
    const dPct = (stats.diterbitkan / sum) * 100;
    const vPct = (stats.verifikasi / sum) * 100;
    const pPct = (stats.persetujuan / sum) * 100;
    return [
      {
        label: 'Selesai',
        count: stats.selesai,
        pct: sPct,
        color: '#18A66A',
        dotClass: 'bg-success',
        offset: 0,
      },
      {
        label: 'Diterbitkan',
        count: stats.diterbitkan,
        pct: dPct,
        color: '#2457D6',
        dotClass: 'bg-primary',
        offset: -sPct,
      },
      {
        label: 'Verifikasi',
        count: stats.verifikasi,
        pct: vPct,
        color: '#7652D6',
        dotClass: 'bg-accent-purple',
        offset: -(sPct + dPct),
      },
      {
        label: 'Persetujuan',
        count: stats.persetujuan,
        pct: pPct,
        color: '#F59E0B',
        dotClass: 'bg-warning',
        offset: -(sPct + dPct + vPct),
      },
    ];
  }, [stats]);

  const monthlyTrend = useMemo(() => {
    if (tahunAnggaran === 2026) return MONTHLY_TREND_2026;
    if (tahunAnggaran === 2025) return MONTHLY_TREND_2025;
    const palette = [
      { month: 'Jul', m: 7, color: '#2457D6' },
      { month: 'Agu', m: 8, color: '#18A66A' },
      { month: 'Sep', m: 9, color: '#7652D6' },
      { month: 'Okt', m: 10, color: '#F59E0B' },
      { month: 'Nov', m: 11, color: '#20B8C4' },
      { month: 'Des', m: 12, color: '#3978E8' },
    ];
    const yearAssignments = assignments.filter((a) => a.tahunAnggaran === tahunAnggaran);
    return palette.map((slot) => ({
      month: slot.month,
      color: slot.color,
      count: yearAssignments.filter((a) => {
        const d = a.tanggalMulai || a.tanggalPengajuan || '';
        const monthNum = parseInt(d.slice(5, 7), 10);
        return monthNum === slot.m;
      }).length,
    }));
  }, [assignments, tahunAnggaran]);
  const maxTrend = Math.max(...monthlyTrend.map((m) => m.count), 1);

  const actionQueue = useMemo(() => {
    return assignments
      .filter((a) =>
        [
          'Menunggu Persetujuan',
          'Menunggu Persetujuan Irban',
          'Verifikasi',
          'Diajukan',
          'Dikembalikan',
          'Disetujui',
        ].includes(a.status)
      )
      .slice(0, 4);
  }, [assignments]);

  const yearAssignmentCount = useMemo(
    () => assignments.filter((a) => a.tahunAnggaran === tahunAnggaran).length,
    [assignments, tahunAnggaran]
  );

  const chartAssignments = useMemo(() => {
    if (chartScope === 'YEAR') {
      return assignments.filter((a) => a.tahunAnggaran === tahunAnggaran);
    }
    return assignments;
  }, [assignments, chartScope, tahunAnggaran]);

  const irbanChartData = useMemo(() => {
    const seen = new Set<string>();
    const unitNames: string[] = [];
    const addUnit = (name?: string) => {
      const clean = (name || '').trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        unitNames.push(clean);
      }
    };
    IRBAN_OPTIONS.forEach(addUnit);
    masterPenanggungJawab.forEach((pj) => {
      if (pj.aktif) addUnit(pj.nama);
    });
    chartAssignments.forEach((a) => addUnit(a.irban));

    return unitNames.map((irban) => {
      const list = chartAssignments.filter((a) => a.irban === irban);
      const selesai = list.filter((a) => a.status === 'Selesai').length;
      const berjalan = list.filter((a) => a.status === 'Diterbitkan').length;
      const proses = list.filter((a) =>
        [
          'Diajukan',
          'Verifikasi',
          'Menunggu Persetujuan Irban',
          'Menunggu Persetujuan',
          'Disetujui',
        ].includes(a.status)
      ).length;
      const draftRevisi = list.filter(
        (a) => a.status === 'Draft' || a.status === 'Dikembalikan'
      ).length;
      return {
        irban,
        Selesai: selesai,
        Berjalan: berjalan,
        Proses: proses,
        'Draft/Revisi': draftRevisi,
        Total: list.length,
        total: list.length,
      };
    });
  }, [chartAssignments, masterPenanggungJawab]);

  const irbanTotals = useMemo(() => {
    const selesai = irbanChartData.reduce((acc, r) => acc + r.Selesai, 0);
    const berjalan = irbanChartData.reduce((acc, r) => acc + r.Berjalan, 0);
    const proses = irbanChartData.reduce((acc, r) => acc + r.Proses, 0);
    const draftRevisi = irbanChartData.reduce((acc, r) => acc + r['Draft/Revisi'], 0);
    return {
      selesai,
      berjalan,
      proses,
      draftRevisi,
      total: chartAssignments.length,
    };
  }, [chartAssignments.length, irbanChartData]);

  const masterCategoryByName = useMemo(() => {
    const map = new Map<string, AuditiCategory>();
    masterOpd.forEach((opd) => {
      const key = opd.nama.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!map.has(key)) {
        map.set(key, opd.kategori);
      }
    });
    return map;
  }, [masterOpd]);

  const objectCategoryChartData = useMemo(() => {
    const counts = new Map<AuditiCategory, number>();
    const assignmentSets = new Map<AuditiCategory, Set<string>>();
    AUDITI_CATEGORIES.forEach((cat) => {
      counts.set(cat, 0);
      assignmentSets.set(cat, new Set<string>());
    });

    chartAssignments.forEach((asg) => {
      asg.opdTargets.forEach((target) => {
        const key = (target.opdName || '').trim().toLowerCase().replace(/\s+/g, ' ');
        const matched = masterCategoryByName.get(key) || inferCategoryFromName(target.opdName || '');
        const category: AuditiCategory = AUDITI_CATEGORIES.includes(matched) ? matched : 'OPD';
        counts.set(category, (counts.get(category) || 0) + 1);
        assignmentSets.get(category)?.add(asg.id);
      });
    });

    return AUDITI_CATEGORIES.map((kategori) => ({
      kategori,
      jumlahObjek: counts.get(kategori) || 0,
      jumlahPenugasan: assignmentSets.get(kategori)?.size || 0,
      color: OBJECT_CATEGORY_COLORS[kategori],
    }));
  }, [chartAssignments, masterCategoryByName]);

  const totalObjekCounted = useMemo(
    () => objectCategoryChartData.reduce((acc, item) => acc + item.jumlahObjek, 0),
    [objectCategoryChartData]
  );

  const filteredTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = assignments.filter((a) => {
      if (!q) return true;
      const opds = a.opdTargets.map((o) => o.opdName).join(' ');
      const ketua = a.team.find((m) => m.role.includes('Ketua'))?.name || '';
      return `${a.nomorRegister} ${a.namaPenugasan} ${opds} ${a.irban} ${ketua} ${a.status}`
        .toLowerCase()
        .includes(q);
    });
    return list.slice(0, 8);
  }, [assignments, searchQuery]);

  const getQueueShortLabel = (status: AssignmentRecord['status']) => {
    if (status === 'Menunggu Persetujuan' || status === 'Menunggu Persetujuan Irban') {
      return { label: 'Persetujuan', cls: 'bg-warning-container text-on-warning-container' };
    }
    if (status === 'Verifikasi' || status === 'Diajukan') {
      return {
        label: 'Verifikasi',
        cls: 'bg-accent-purple-container text-on-accent-purple-container',
      };
    }
    if (status === 'Dikembalikan') {
      return { label: 'Dikembalikan', cls: 'bg-danger-container text-on-danger-container' };
    }
    return { label: 'Disetujui', cls: 'bg-success-container text-on-success-container' };
  };

  const getQueueSubtitle = (a: AssignmentRecord) => {
    if (a.status === 'Menunggu Persetujuan') return `${a.nomorRegister} • Menunggu Inspektur`;
    if (a.status === 'Menunggu Persetujuan Irban') return `${a.nomorRegister} • Menunggu Irban`;
    if (a.status === 'Verifikasi' || a.status === 'Diajukan') return `${a.nomorRegister} • Operator`;
    if (a.status === 'Dikembalikan') return `${a.nomorRegister} • Perlu Perbaikan Tim`;
    return `${a.nomorRegister} • Siap Terbit Nomor SP`;
  };

  return (
    <div className="flex flex-col gap-section">
      {/* Peringatan Otomatis SP Mendekati / Lewat Batas Waktu */}
      {spAlerts.length > 0 && (
        <section
          aria-label="Pengingat otomatis batas waktu Surat Perintah"
          className={`rounded-lg border p-gutter-md flex flex-col gap-3 ${
            spExpiredCount > 0
              ? 'bg-danger-container/30 border-danger/45'
              : 'bg-warning-container/35 border-warning/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
                  spExpiredCount > 0
                    ? 'bg-danger text-on-danger'
                    : 'bg-warning text-on-warning'
                }`}
              >
                <AlertTriangle className="w-5 h-5" aria-hidden={true} />
              </div>
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  PENGINGAT BATAS WAKTU SURAT PERINTAH (SP)
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {spExpiredCount > 0 && (
                    <span>
                      <strong className="text-on-danger-container">{spExpiredCount} SP</strong> lewat
                      / berakhir hari ini
                    </span>
                  )}
                  {spExpiredCount > 0 && spSoonCount > 0 && ' • '}
                  {spSoonCount > 0 && (
                    <span>
                      <strong className="text-on-warning-container">{spSoonCount} SP</strong> akan
                      berakhir dalam ≤ {SP_EXPIRING_SOON_DAYS} hari
                    </span>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveRoute('monitoring')}
              className="px-3.5 py-2 rounded bg-surface border border-outline text-on-surface hover:bg-hover-tint font-label text-label-sm whitespace-nowrap"
            >
              Pantau di Monitoring
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {spAlerts.slice(0, 3).map(({ assignment, info }) => (
              <button
                key={assignment.id}
                type="button"
                onClick={() => onInspect(assignment)}
                className="text-left rounded-md border border-outline bg-surface px-3.5 py-2.5 hover:bg-hover-tint transition-colors flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-primary tabular-nums truncate">
                    {assignment.nomorSp || assignment.nomorRegister}
                  </span>
                  <SpDeadlineBadge info={info} />
                </div>
                <div className="font-label text-label-sm text-on-surface truncate">
                  {assignment.namaPenugasan}
                </div>
                <div className="font-body text-[11px] text-on-surface-variant tabular-nums truncate">
                  {assignment.irban} • Selesai {formatDateId(assignment.tanggalSelesai)}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Baris 1: 5 Summary Cards */}
      <section
        aria-label="Ringkasan statistik penugasan"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-gutter-md items-stretch"
      >
        <button
          type="button"
          onClick={() => setActiveRoute('daftar')}
          className="text-left rounded-lg bg-primary text-on-primary p-5 shadow-sm flex items-center gap-4 hover:opacity-95 transition-opacity"
        >
          <div className="w-12 h-12 rounded-full bg-surface text-primary flex items-center justify-center shrink-0">
            <Briefcase className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase opacity-90">Total Penugasan</div>
            <div className="font-display text-display-lg tabular-nums">{stats.total}</div>
            <div className="font-body text-body-sm opacity-90 tabular-nums">
              {tahunAnggaran === 2026
                ? '+12,4% vs TW lalu'
                : tahunAnggaran === 2025
                ? 'Realisasi TA 2025'
                : `Data aktual TA ${tahunAnggaran}`}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveRoute('verifikasi')}
          className="text-left rounded-lg bg-success text-on-success p-5 shadow-sm flex items-center gap-4 hover:opacity-95 transition-opacity"
        >
          <div className="w-12 h-12 rounded-full bg-surface text-on-success-container flex items-center justify-center shrink-0">
            <FileSearch className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase">Menunggu Verifikasi</div>
            <div className="font-display text-display-lg tabular-nums">{stats.verifikasi}</div>
            <div className="font-body text-body-sm tabular-nums">
              {stats.total > 0
                ? `${((stats.verifikasi / stats.total) * 100).toFixed(1).replace('.', ',')}% dari total`
                : '0,0% dari total'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveRoute('persetujuan-inspektur')}
          className="text-left rounded-lg bg-accent-purple text-on-accent-purple p-5 shadow-sm flex items-center gap-4 hover:opacity-95 transition-opacity"
        >
          <div className="w-12 h-12 rounded-full bg-surface text-accent-purple flex items-center justify-center shrink-0">
            <Stamp className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase opacity-90">Menunggu Persetujuan</div>
            <div className="font-display text-display-lg tabular-nums">{stats.persetujuan}</div>
            <div className="font-body text-body-sm opacity-90 tabular-nums">
              {stats.irbanLabel} Irban • {stats.inspekturLabel} Inspektur
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveRoute('generator')}
          className="text-left rounded-lg bg-warning text-on-warning p-5 shadow-sm flex items-center gap-4 hover:opacity-95 transition-opacity"
        >
          <div className="w-12 h-12 rounded-full bg-surface text-on-warning-container flex items-center justify-center shrink-0">
            <FileSignature className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase">Penugasan Diterbitkan</div>
            <div className="font-display text-display-lg tabular-nums">{stats.diterbitkan}</div>
            <div className="font-body text-body-sm tabular-nums">
              {tahunAnggaran === 2026 ? '+8 SP bulan ini' : `${stats.diterbitkan} SP aktif`}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveRoute('arsip')}
          className="text-left rounded-lg bg-accent-cyan text-on-accent-cyan p-5 shadow-sm flex items-center gap-4 hover:opacity-95 transition-opacity"
        >
          <div className="w-12 h-12 rounded-full bg-surface text-on-accent-cyan-container flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase">Penugasan Selesai</div>
            <div className="font-display text-display-lg tabular-nums">{stats.selesai}</div>
            <div className="font-body text-body-sm tabular-nums">
              {stats.total > 0
                ? `${((stats.selesai / stats.total) * 100).toFixed(1).replace('.', ',')}% terealisasi`
                : '0,0% terealisasi'}
            </div>
          </div>
        </button>
      </section>

      {/* Baris 2: 3 Area Visualisasi Informasi */}
      <section
        aria-label="Visualisasi analitik penugasan"
        className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch"
      >
        {/* Area 1: Donut Chart Komposisi Status */}
        <article className="lg:col-span-4 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col justify-between">
          <header className="mb-gutter-md flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-on-surface">KOMPOSISI STATUS</h2>
            <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
              TA {tahunAnggaran}
            </span>
          </header>

          <div className="flex flex-col sm:flex-row items-center gap-gutter-lg my-auto">
            <div className="relative w-44 h-44 shrink-0">
              <svg
                viewBox="0 0 42 42"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label="Grafik donat komposisi status penugasan"
              >
                <circle
                  cx="21"
                  cy="21"
                  r="15.915"
                  fill="transparent"
                  stroke="var(--color-outline)"
                  strokeWidth="5.5"
                />
                {donutData.map((seg) => (
                  <circle
                    key={seg.label}
                    cx="21"
                    cy="21"
                    r="15.915"
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth={hoveredSegment === seg.label ? '6.6' : '5.5'}
                    strokeDasharray={`${seg.pct.toFixed(1)} ${(100 - seg.pct).toFixed(1)}`}
                    strokeDashoffset={seg.offset.toFixed(1)}
                    className="transition-all duration-150 cursor-pointer"
                    onMouseEnter={() => setHoveredSegment(seg.label)}
                    onMouseLeave={() => setHoveredSegment(null)}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                  {hoveredSegment
                    ? donutData.find((d) => d.label === hoveredSegment)?.count
                    : stats.total}
                </span>
                <span className="font-label text-label-sm text-on-surface-variant uppercase">
                  {hoveredSegment || 'TOTAL'}
                </span>
              </div>
            </div>

            <ul className="flex-1 flex flex-col gap-2.5 w-full">
              {donutData.map((seg) => (
                <li
                  key={seg.label}
                  onMouseEnter={() => setHoveredSegment(seg.label)}
                  onMouseLeave={() => setHoveredSegment(null)}
                  className={`flex items-center justify-between gap-2 px-1.5 py-0.5 rounded transition-colors cursor-default ${
                    hoveredSegment === seg.label ? 'bg-hover-tint' : ''
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                    <span className="font-body text-body-sm text-on-surface">{seg.label}</span>
                  </span>
                  <span className="font-label text-label-lg text-on-surface tabular-nums">
                    {seg.count} ({seg.pct.toFixed(1).replace('.', ',')}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </article>

        {/* Area 2: Bar Chart Tren Penugasan Per Bulan */}
        <article className="lg:col-span-4 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col justify-between">
          <header className="mb-gutter-md flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-on-surface">
              TREN PENUGASAN BULANAN
            </h2>
            <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
              Jul–Des {tahunAnggaran}
            </span>
          </header>

          <div>
            <div className="h-48 flex items-end justify-between gap-3 pt-6 pb-2 border-b border-outline">
              {monthlyTrend.map((item) => {
                const heightPct = Math.max(16, Math.round((item.count / maxTrend) * 94));
                const isHovered = hoveredBar === item.month;
                return (
                  <div
                    key={item.month}
                    className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer"
                    onMouseEnter={() => setHoveredBar(item.month)}
                    onMouseLeave={() => setHoveredBar(null)}
                  >
                    <span
                      className={`font-label text-label-sm tabular-nums transition-colors ${
                        isHovered ? 'text-primary font-bold' : 'text-on-surface'
                      }`}
                    >
                      {item.count}
                    </span>
                    <div
                      className="w-full max-w-10 rounded-t-sm transition-all duration-200"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: item.color,
                        opacity: hoveredBar && !isHovered ? 0.55 : 1,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3 pt-2">
              {monthlyTrend.map((item) => (
                <span
                  key={item.month}
                  className={`flex-1 text-center font-label text-label-sm ${
                    hoveredBar === item.month ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {item.month}
                </span>
              ))}
            </div>
          </div>
        </article>

        {/* Area 3: Daftar Aktivitas Terbaru / Perlu Tindakan */}
        <article className="lg:col-span-4 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col justify-between">
          <header className="mb-gutter-md flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BellRing className="w-5 h-5 text-warning" aria-hidden={true} />
              <h2 className="font-headline text-headline-md text-on-surface">PERLU TINDAKAN</h2>
            </div>
            <span className="font-label text-label-sm text-primary tabular-nums">
              {actionQueue.length} Antrean
            </span>
          </header>

          {actionQueue.length === 0 ? (
            <div className="py-8 text-center font-body text-body-sm text-on-surface-variant">
              Seluruh usulan telah ditindaklanjuti.
            </div>
          ) : (
            <ul className="divide-y divide-outline my-auto">
              {actionQueue.map((item) => {
                const badge = getQueueShortLabel(item.status);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onInspect(item)}
                      className="w-full py-2.5 px-1 -mx-1 rounded flex items-center justify-between gap-3 text-left hover:bg-hover-tint transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-title text-title-md text-on-surface truncate">
                          {item.namaPenugasan}
                        </div>
                        <div className="font-body text-body-sm text-on-surface-variant truncate tabular-nums">
                          {getQueueSubtitle(item)}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>

      {/* Baris 2B: Grafik Recharts Rekapitulasi per Irban & per Jenis Objek Pengawasan */}
      <section
        aria-label="Rekapitulasi penugasan per Irban dan objek pengawasan"
        className="flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              REKAPITULASI PENUGASAN
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Distribusi penugasan aktif berdasarkan Penanggung Jawab dan kategori objek pengawasan.
            </p>
          </div>
          <div className="inline-flex items-center rounded-md border border-outline bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setChartScope('ALL')}
              className={`px-3 py-1.5 rounded font-label text-label-sm transition-colors ${
                chartScope === 'ALL'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Semua Tahun ({assignments.length})
            </button>
            <button
              type="button"
              onClick={() => setChartScope('YEAR')}
              className={`px-3 py-1.5 rounded font-label text-label-sm transition-colors tabular-nums ${
                chartScope === 'YEAR'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              TA {tahunAnggaran} ({yearAssignmentCount})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          {/* Grafik Recharts: Rekapitulasi Penugasan per Tim Irban */}
          <article className="lg:col-span-6 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-3">
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Rekapitulasi Penugasan per Tim Irban
                </h3>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Rincian jumlah dan status penugasan di setiap tim Irban / Penanggung Jawab
                </p>
              </div>
              <div className="inline-flex items-center rounded border border-outline bg-background p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIrbanChartMode('STACKED')}
                  className={`px-2.5 py-1 rounded font-label text-[11px] transition-colors ${
                    irbanChartMode === 'STACKED'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Per Status
                </button>
                <button
                  type="button"
                  onClick={() => setIrbanChartMode('TOTAL')}
                  className={`px-2.5 py-1 rounded font-label text-[11px] transition-colors ${
                    irbanChartMode === 'TOTAL'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Total
                </button>
              </div>
            </header>

            <div className="grid grid-cols-4 gap-2">
              <div className="rounded border border-outline bg-background px-2.5 py-1.5">
                <div className="font-label text-[10px] uppercase text-on-surface-variant">Total</div>
                <div className="font-title text-sm text-on-surface tabular-nums">
                  {irbanTotals.total}
                </div>
              </div>
              <div className="rounded border border-outline bg-background px-2.5 py-1.5">
                <div className="font-label text-[10px] uppercase text-on-surface-variant">Selesai</div>
                <div className="font-title text-sm text-success tabular-nums">
                  {irbanTotals.selesai}
                </div>
              </div>
              <div className="rounded border border-outline bg-background px-2.5 py-1.5">
                <div className="font-label text-[10px] uppercase text-on-surface-variant">Berjalan</div>
                <div className="font-title text-sm text-primary tabular-nums">
                  {irbanTotals.berjalan}
                </div>
              </div>
              <div className="rounded border border-outline bg-background px-2.5 py-1.5">
                <div className="font-label text-[10px] uppercase text-on-surface-variant">Proses</div>
                <div className="font-title text-sm text-warning tabular-nums">
                  {irbanTotals.proses + irbanTotals.draftRevisi}
                </div>
              </div>
            </div>

            {chartAssignments.length === 0 ? (
              <div className="h-[280px] flex flex-col items-center justify-center text-center rounded-md border border-dashed border-outline bg-background px-4">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Belum ada data penugasan pada TA {tahunAnggaran}.
                </p>
                <button
                  type="button"
                  onClick={() => setChartScope('ALL')}
                  className="mt-2 font-label text-label-sm text-primary hover:underline"
                >
                  Tampilkan semua tahun
                </button>
              </div>
            ) : (
              <div className="w-full h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={irbanChartData}
                    margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--color-outline)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="irban"
                      tick={{ fontSize: 11, fill: 'var(--color-on-surface-variant)' }}
                      axisLine={{ stroke: 'var(--color-outline)' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: 'var(--color-on-surface-variant)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(76, 126, 243, 0.08)' }}
                      contentStyle={{
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-on-surface)',
                        border: '1px solid var(--color-outline)',
                        borderRadius: '8px',
                        fontSize: '12px',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.16)',
                      }}
                      itemStyle={{ color: 'var(--color-on-surface)' }}
                      labelStyle={{ color: 'var(--color-on-surface)', fontWeight: 600 }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    {irbanChartMode === 'STACKED' ? (
                      <>
                        <Bar dataKey="Selesai" stackId="a" fill="#18A66A" maxBarSize={44} />
                        <Bar dataKey="Berjalan" stackId="a" fill="#2457D6" maxBarSize={44} />
                        <Bar dataKey="Proses" stackId="a" fill="#7652D6" maxBarSize={44} />
                        <Bar
                          dataKey="Draft/Revisi"
                          stackId="a"
                          fill="#F59E0B"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={44}
                        />
                      </>
                    ) : (
                      <Bar
                        dataKey="Total"
                        name="Total Penugasan"
                        fill="var(--color-primary)"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={44}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </article>

          {/* Grafik Recharts: Rekapitulasi Penugasan per Jenis Objek Pengawasan */}
          <article className="lg:col-span-6 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-3">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Penugasan per Jenis Objek Pengawasan
                </h3>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Jumlah entitas auditi yang dicakup (Pemda, OPD, BUMD, BLUD, Kelurahan, Desa, BUMDes, KDKMP, dll.)
                </p>
              </div>
              <span className="px-2.5 py-1 rounded bg-background border border-outline font-label text-[11px] text-on-surface tabular-nums whitespace-nowrap">
                {totalObjekCounted} objek
              </span>
            </header>

            {totalObjekCounted === 0 ? (
              <div className="h-[280px] flex flex-col items-center justify-center text-center rounded-md border border-dashed border-outline bg-background px-4">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Belum ada objek pengawasan tercatat pada TA {tahunAnggaran}.
                </p>
                <button
                  type="button"
                  onClick={() => setChartScope('ALL')}
                  className="mt-2 font-label text-label-sm text-primary hover:underline"
                >
                  Tampilkan semua tahun
                </button>
              </div>
            ) : (
              <div className="w-full h-[340px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={objectCategoryChartData}
                    layout="vertical"
                    margin={{ top: 6, right: 24, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--color-outline)"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: 'var(--color-on-surface-variant)' }}
                      axisLine={{ stroke: 'var(--color-outline)' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="kategori"
                      width={130}
                      tick={{ fontSize: 11, fill: 'var(--color-on-surface)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(36, 87, 214, 0.06)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const row = payload[0].payload as (typeof objectCategoryChartData)[number];
                        return (
                          <div className="rounded-lg border border-outline bg-surface px-3 py-2 shadow-md text-xs">
                            <div className="font-label text-on-surface mb-1">{row.kategori}</div>
                            <div className="text-on-surface-variant tabular-nums">
                              Jumlah Objek:{' '}
                              <strong className="text-on-surface">{row.jumlahObjek}</strong>
                            </div>
                            <div className="text-on-surface-variant tabular-nums">
                              Penugasan Terkait:{' '}
                              <strong className="text-on-surface">{row.jumlahPenugasan}</strong>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="jumlahObjek"
                      name="Jumlah Objek"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={24}
                    >
                      {objectCategoryChartData.map((entry) => (
                        <Cell key={entry.kategori} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </article>
        </div>
      </section>

      {/* Baris 3: Tabel Kinerja Penugasan */}
      <section
        aria-label="Tabel ringkasan penugasan"
        className="bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              RINGKASAN KINERJA PENUGASAN
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Data penugasan terpusat Inspektorat Daerah Kabupaten Sumedang (Single Source of Truth)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden={true}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor, OPD, ketua tim..."
                aria-label="Cari penugasan"
                className="h-10 pl-9 pr-3.5 rounded border border-outline bg-background text-on-surface placeholder:text-on-surface-variant font-body text-body-sm focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none w-64"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingAssignmentId(null);
                setActiveRoute('usulan');
              }}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary text-on-primary hover:opacity-95 transition-opacity shadow-sm whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden={true} />
              <span className="font-label text-label-lg">Buat Usulan Baru</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Nomor
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Nama Penugasan
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  OPD
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Irban
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Ketua Tim
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Tanggal Penugasan
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {filteredTableRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center font-body text-body-sm text-on-surface-variant"
                  >
                    Tidak ada penugasan yang sesuai dengan pencarian &ldquo;{searchQuery}&rdquo;.
                  </td>
                </tr>
              ) : (
                filteredTableRows.map((row) => {
                  const ketua =
                    row.team.find((m) => m.role.includes('Ketua'))?.name ||
                    row.team[0]?.name ||
                    '-';
                  const opdLabel =
                    row.opdTargets.length > 1
                      ? `${row.opdTargets[0].opdName} (+${row.opdTargets.length - 1})`
                      : row.opdTargets[0]?.opdName || '-';

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-hover-tint transition-colors duration-100"
                    >
                      <td className="px-4 py-3.5 font-mono text-mono-sm text-primary tabular-nums whitespace-nowrap">
                        {row.nomorRegister}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-md text-on-surface">
                        {row.namaPenugasan}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant">
                        {opdLabel}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface whitespace-nowrap">
                        {row.irban}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface whitespace-nowrap">
                        {ketua}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                        {formatDateId(row.tanggalPengajuan)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={row.status} compact />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {row.status === 'Diterbitkan' ? (
                          <button
                            type="button"
                            onClick={() => openAssignmentInGenerator(row.id)}
                            aria-label={`Unduh dokumen ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <FileDown className="w-4 h-4" aria-hidden={true} />
                          </button>
                        ) : row.status === 'Draft' || row.status === 'Dikembalikan' ? (
                          <button
                            type="button"
                            onClick={() => openAssignmentForEdit(row.id)}
                            aria-label={`Perbaiki usulan ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <Pencil className="w-4 h-4" aria-hidden={true} />
                          </button>
                        ) : row.status === 'Selesai' ? (
                          <button
                            type="button"
                            onClick={() => onInspect(row)}
                            aria-label={`Lihat arsip ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <FolderOpen className="w-4 h-4" aria-hidden={true} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onInspect(row)}
                            aria-label={`Lihat detail ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <Eye className="w-4 h-4" aria-hidden={true} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="text-center py-2 text-on-surface-variant">
        <p className="font-body text-body-sm">
          Diperbarui 28 Des 2026 • Sistem Informasi Penugasan APIP • Inspektorat Daerah Kabupaten
          Sumedang
        </p>
      </footer>
    </div>
  );
};
