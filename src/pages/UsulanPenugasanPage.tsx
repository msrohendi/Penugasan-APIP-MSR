import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Save,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getTahunAnggaranOptions, useApipStore } from '../store/useApipStore';
import {
  IRBAN_OPTIONS,
  IrbanCode,
  JenisPenugasan,
  OpdTarget,
  TeamMember,
} from '../types';
import {
  calculateWorkingDays,
  formatDateId,
  formatRupiah,
} from '../utils/dateUtils';

const STEPS = [
  { id: 1, title: 'Informasi Umum' },
  { id: 2, title: 'Objek Pemeriksaan (OPD)' },
  { id: 3, title: 'Susunan Tim' },
  { id: 4, title: 'Jadwal dan Anggaran' },
  { id: 5, title: 'Review dan Pengajuan' },
];

export const UsulanPenugasanPage: React.FC = () => {
  const {
    assignments,
    editingAssignmentId,
    masterOpd,
    masterPegawai,
    masterJenisPengawasan,
    tahunAnggaran: globalTahun,
    settings,
    activeUser,
    hasPermission,
    getNextNomorRegister,
    createOrUpdateAssignment,
    setActiveRoute,
  } = useApipStore();

  const canCreateUsulan = hasPermission('create_usulan');

  const existing = useMemo(
    () => assignments.find((a) => a.id === editingAssignmentId) || null,
    [assignments, editingAssignmentId]
  );

  const [step, setStep] = useState(1);
  const [alert, setAlert] = useState<{ msg: string; type: 'success' | 'danger' } | null>(null);

  const [nomorRegister] = useState(existing?.nomorRegister || getNextNomorRegister());
  const [tahunAnggaran, setTahunAnggaran] = useState<number>(
    existing?.tahunAnggaran || globalTahun
  );
  const yearOptions = useMemo(
    () => getTahunAnggaranOptions(settings, tahunAnggaran),
    [settings, tahunAnggaran]
  );
  const [jenisPenugasan, setJenisPenugasan] = useState<JenisPenugasan>(
    existing?.jenisPenugasan || 'Audit Ketaatan'
  );
  const [irban, setIrban] = useState<IrbanCode>(existing?.irban || 'Irban II');
  const [namaPenugasan, setNamaPenugasan] = useState(
    existing?.namaPenugasan || 'Audit Operasional Pelayanan Administrasi Kependudukan'
  );
  const [uraianPenugasan, setUraianPenugasan] = useState(
    existing?.uraianPenugasan ||
      'Audit Operasional Pelayanan Administrasi Kependudukan Tahun Anggaran 2026'
  );
  const [dasarSp, setDasarSp] = useState(
    existing?.dasarSp ||
      'Program Kerja Pengawasan Tahunan (PKPT) Inspektorat Daerah Kabupaten Sumedang Tahun 2026 Nomor 700.1/PKPT/2026.'
  );

  const [modeReviewSheet, setModeReviewSheet] = useState<
    'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'
  >(existing?.modeReviewSheet || 'Satu Halaman per OPD');

  const initialIrban: IrbanCode = existing?.irban || 'Irban II';
  const initialOpdInIrban =
    masterOpd.find((o) => o.wilayahIrban === initialIrban) || masterOpd[0];

  const [opdTargets, setOpdTargets] = useState<OpdTarget[]>(
    existing?.opdTargets || [
      {
        id: 't-init-1',
        opdName: initialOpdInIrban?.nama || 'Dinas Kesehatan',
        auditiName: initialOpdInIrban?.pimpinan || 'dr. Dadang Sulaeman, M.Kes.',
        tujuanSppd: `Kantor ${initialOpdInIrban?.nama || 'Dinas Kesehatan'}`,
        alamat: initialOpdInIrban?.alamat || 'Kabupaten Sumedang',
      },
    ]
  );

  const [team, setTeam] = useState<TeamMember[]>(
    existing?.team || [
      {
        id: 'tm-init-1',
        role: 'Penanggung Jawab (PJ)',
        name: 'Drs. Hendra Wijaya, M.Si.',
        nip: '196904121995031002',
        pangkat: 'Pembina Utama Muda (IV/c)',
        jabatan: 'Inspektur Daerah',
        days: 2,
      },
      {
        id: 'tm-init-2',
        role: 'Pengendali Teknis (PT)',
        name: 'Ir. Agus Rahmat, M.T.',
        nip: '197408192000031004',
        pangkat: 'Pembina Tk. I (IV/b)',
        jabatan: 'Irban Wilayah II',
        days: 5,
      },
      {
        id: 'tm-init-3',
        role: 'Ketua Tim (KT)',
        name: 'Rina Marlina, S.E.',
        nip: '198511032010012011',
        pangkat: 'Penata Tk. I (III/d)',
        jabatan: 'Auditor Ahli Muda',
        days: 10,
      },
    ]
  );

  const [tanggalMulai, setTanggalMulai] = useState(existing?.tanggalMulai || '2027-01-05');
  const [tanggalSelesai, setTanggalSelesai] = useState(existing?.tanggalSelesai || '2027-01-16');
  const [kodeAkunAnggaran, setKodeAkunAnggaran] = useState(
    existing?.kodeAkunAnggaran || '5.1.02.04.01.0003'
  );
  const [alatAngkutan, setAlatAngkutan] = useState(
    existing?.alatAngkutan || 'Kendaraan Dinas / Roda Empat'
  );
  const [biayaEstimasi, setBiayaEstimasi] = useState<number>(existing?.biayaEstimasi || 7200000);

  const irbanOpdOptions = useMemo(
    () => masterOpd.filter((o) => o.wilayahIrban === irban),
    [irban, masterOpd]
  );

  const irbanPegawaiOptions = useMemo(
    () => masterPegawai.filter((p) => p.aktif && p.irban === irban),
    [irban, masterPegawai]
  );

  const outsideIrbanPegawaiOptions = useMemo(
    () => masterPegawai.filter((p) => p.aktif && p.irban !== irban),
    [irban, masterPegawai]
  );

  const [newMemberId, setNewMemberId] = useState(
    () =>
      masterPegawai.find((p) => p.aktif && p.irban === (existing?.irban || 'Irban II'))?.id || ''
  );
  const [newMemberRole, setNewMemberRole] = useState<TeamMember['role']>('Anggota Tim (AT)');
  const [newMemberDays, setNewMemberDays] = useState(8);

  // Modal Tambah Tim di luar Irban Penanggung Jawab
  const [outsideModalOpen, setOutsideModalOpen] = useState(false);
  const [outsideMemberId, setOutsideMemberId] = useState('');
  const [outsideMemberRole, setOutsideMemberRole] =
    useState<TeamMember['role']>('Anggota Tim (AT)');
  const [outsideMemberDays, setOutsideMemberDays] = useState(8);

  const hariKerja = useMemo(
    () => calculateWorkingDays(tanggalMulai, tanggalSelesai),
    [tanggalMulai, tanggalSelesai]
  );

  // Validasi duplikasi: jenisPenugasan + opdName yang sama pada tahun anggaran yang sama
  const duplicateConflicts = useMemo(() => {
    const conflicts: {
      opdName: string;
      nomorRegister: string;
      namaPenugasan: string;
      status: string;
    }[] = [];

    const targetNames = opdTargets.map((t) => t.opdName.trim().toLowerCase()).filter(Boolean);
    assignments.forEach((a) => {
      if (existing && a.id === existing.id) return;
      if (a.tahunAnggaran !== tahunAnggaran) return;
      if (a.jenisPenugasan !== jenisPenugasan) return;
      a.opdTargets.forEach((otherTarget) => {
        const lowerOther = otherTarget.opdName.trim().toLowerCase();
        if (targetNames.includes(lowerOther)) {
          if (
            !conflicts.some(
              (c) => c.nomorRegister === a.nomorRegister && c.opdName.toLowerCase() === lowerOther
            )
          ) {
            conflicts.push({
              opdName: otherTarget.opdName,
              nomorRegister: a.nomorRegister,
              namaPenugasan: a.namaPenugasan,
              status: a.status,
            });
          }
        }
      });
    });

    return conflicts;
  }, [assignments, existing, jenisPenugasan, opdTargets, tahunAnggaran]);

  // Deteksi bentrok jadwal pegawai (berdasarkan NIP) pada penugasan aktif lain yang rentang tanggalnya beririsan
  const employeeConflictMap = useMemo(() => {
    const map = new Map<
      string,
      { nomorRegister: string; namaPenugasan: string; periode: string; status: string }[]
    >();
    if (!tanggalMulai || !tanggalSelesai || tanggalMulai > tanggalSelesai) return map;

    assignments.forEach((a) => {
      if (existing && a.id === existing.id) return;
      if (a.status === 'Dikembalikan' || a.status === 'Selesai') return;
      if (!a.tanggalMulai || !a.tanggalSelesai) return;
      const overlaps = tanggalMulai <= a.tanggalSelesai && a.tanggalMulai <= tanggalSelesai;
      if (!overlaps) return;

      a.team.forEach((member) => {
        if (!member.nip) return;
        const list = map.get(member.nip) || [];
        list.push({
          nomorRegister: a.nomorRegister,
          namaPenugasan: a.namaPenugasan,
          periode: `${formatDateId(a.tanggalMulai)} – ${formatDateId(a.tanggalSelesai)}`,
          status: a.status,
        });
        map.set(member.nip, list);
      });
    });

    return map;
  }, [assignments, existing, tanggalMulai, tanggalSelesai]);

  const teamScheduleConflicts = useMemo(() => {
    const list: {
      name: string;
      nip: string;
      conflicts: { nomorRegister: string; namaPenugasan: string; periode: string; status: string }[];
    }[] = [];
    team.forEach((m) => {
      const hit = employeeConflictMap.get(m.nip);
      if (hit && hit.length > 0) {
        list.push({ name: m.name, nip: m.nip, conflicts: hit });
      }
    });
    return list;
  }, [employeeConflictMap, team]);

  const handleIrbanChange = (nextIrban: IrbanCode) => {
    setIrban(nextIrban);
    const nextFirstPeg = masterPegawai.find((p) => p.aktif && p.irban === nextIrban);
    setNewMemberId(nextFirstPeg?.id || '');
    // Jika masih membuat usulan baru dan target hanya 1, sesuaikan otomatis jika target lama di luar Irban baru
    if (!existing && opdTargets.length === 1) {
      const currentOpd = masterOpd.find((o) => o.nama === opdTargets[0]?.opdName);
      if (!currentOpd || currentOpd.wilayahIrban !== nextIrban) {
        const firstInNewIrban = masterOpd.find((o) => o.wilayahIrban === nextIrban);
        if (firstInNewIrban) {
          setOpdTargets([
            {
              id: opdTargets[0].id,
              opdName: firstInNewIrban.nama,
              auditiName: firstInNewIrban.pimpinan,
              tujuanSppd: `Kantor ${firstInNewIrban.nama}`,
              alamat: firstInNewIrban.alamat,
            },
          ]);
        }
      }
    }
  };

  const handleAddOpd = () => {
    const pool = irbanOpdOptions.length > 0 ? irbanOpdOptions : masterOpd;
    const nextOpd = pool.find((o) => !opdTargets.some((t) => t.opdName === o.nama)) || pool[0];
    if (!nextOpd) return;
    setOpdTargets((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}`,
        opdName: nextOpd.nama,
        auditiName: nextOpd.pimpinan,
        tujuanSppd: `Kantor ${nextOpd.nama}`,
        alamat: nextOpd.alamat,
      },
    ]);
  };

  const handleOpdChange = (id: string, selectedOpdName: string) => {
    const info = masterOpd.find((o) => o.nama === selectedOpdName);
    setOpdTargets((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              opdName: selectedOpdName,
              auditiName: info?.pimpinan || t.auditiName,
              tujuanSppd: `Kantor ${selectedOpdName}`,
              alamat: info?.alamat || t.alamat,
            }
          : t
      )
    );
  };

  const handleRemoveOpd = (id: string) => {
    if (opdTargets.length <= 1) return;
    setOpdTargets((prev) => prev.filter((t) => t.id !== id));
  };

  const handleAddMember = () => {
    const targetId = newMemberId || irbanPegawaiOptions[0]?.id;
    const peg = masterPegawai.find((p) => p.id === targetId);
    if (!peg) {
      setAlert({
        msg: `Tidak ada pegawai aktif di ${irban}. Gunakan tombol "Tim Luar Irban" untuk memilih dari Irban lain.`,
        type: 'danger',
      });
      return;
    }
    if (team.some((m) => m.nip === peg.nip)) {
      setAlert({
        msg: `${peg.nama} sudah tercantum dalam susunan tim penugasan ini.`,
        type: 'danger',
      });
      return;
    }
    setTeam((prev) => [
      ...prev,
      {
        id: `tm-${Date.now()}`,
        role: newMemberRole,
        name: peg.nama,
        nip: peg.nip,
        pangkat: peg.pangkat,
        jabatan: peg.jabatan,
        days: newMemberDays,
      },
    ]);
    setAlert(null);
  };

  const openOutsideModal = () => {
    const firstAvailable =
      outsideIrbanPegawaiOptions.find((p) => !team.some((m) => m.nip === p.nip)) ||
      outsideIrbanPegawaiOptions[0];
    setOutsideMemberId(firstAvailable?.id || '');
    setOutsideMemberRole('Anggota Tim (AT)');
    setOutsideMemberDays(Math.max(1, hariKerja || 8));
    setOutsideModalOpen(true);
  };

  const handleAddOutsideMember = (e: React.FormEvent) => {
    e.preventDefault();
    const peg = outsideIrbanPegawaiOptions.find((p) => p.id === outsideMemberId);
    if (!peg) return;
    if (team.some((m) => m.nip === peg.nip)) {
      setAlert({
        msg: `${peg.nama} sudah tercantum dalam susunan tim penugasan ini.`,
        type: 'danger',
      });
      setOutsideModalOpen(false);
      return;
    }
    setTeam((prev) => [
      ...prev,
      {
        id: `tm-${Date.now()}`,
        role: outsideMemberRole,
        name: peg.nama,
        nip: peg.nip,
        pangkat: peg.pangkat,
        jabatan: peg.jabatan,
        days: outsideMemberDays,
      },
    ]);
    setAlert(null);
    setOutsideModalOpen(false);
  };

  const handleRemoveMember = (id: string) => {
    if (team.length <= 1) return;
    setTeam((prev) => prev.filter((m) => m.id !== id));
  };

  const persist = (submitDirectly: boolean) => {
    if (!uraianPenugasan.trim()) {
      setStep(1);
      setAlert({ msg: 'Uraian penugasan wajib diisi.', type: 'danger' });
      return;
    }
    if (opdTargets.length === 0) {
      setStep(2);
      setAlert({ msg: 'Minimal satu objek pemeriksaan wajib dipilih.', type: 'danger' });
      return;
    }
    if (duplicateConflicts.length > 0) {
      const first = duplicateConflicts[0];
      setStep(2);
      setAlert({
        msg: `Usulan DITOLAK: Penugasan dengan jenis "${jenisPenugasan}" pada objek pemeriksaan "${first.opdName}" sudah terdaftar (${first.nomorRegister} — ${first.status}).`,
        type: 'danger',
      });
      return;
    }
    if (team.length === 0) {
      setStep(3);
      setAlert({ msg: 'Minimal satu personel tim wajib ditambahkan.', type: 'danger' });
      return;
    }

    const shortTitle =
      namaPenugasan.trim() ||
      uraianPenugasan.trim().split(' ').slice(0, 6).join(' ');

    createOrUpdateAssignment(
      {
        id: existing?.id,
        nomorRegister,
        tahunAnggaran,
        jenisPenugasan,
        irban,
        namaPenugasan: shortTitle,
        uraianPenugasan: uraianPenugasan.trim(),
        dasarSp: dasarSp.trim(),
        opdTargets,
        modeReviewSheet,
        team,
        tanggalMulai,
        tanggalSelesai,
        tanggalPengajuan: new Date().toISOString().slice(0, 10),
        hariKerja: Math.max(1, hariKerja),
        kodeAkunAnggaran: kodeAkunAnggaran.trim(),
        alatAngkutan,
        biayaEstimasi,
        status: submitDirectly ? 'Diajukan' : 'Draft',
        pengusulName: activeUser.name,
        verificationChecklist: existing?.verificationChecklist || {
          uraianDanDasar: true,
          dataOpdDanAuditi: true,
          susunanTimAktif: true,
          jadwalEfektif: true,
        },
      },
      submitDirectly
    );

    setAlert({
      msg: submitDirectly
        ? `Usulan penugasan ${nomorRegister} berhasil diajukan ke Operator untuk verifikasi administrasi.`
        : `Draft usulan ${nomorRegister} berhasil disimpan ke sistem.`,
      type: 'success',
    });
  };

  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div className="w-full flex flex-col gap-section">
      {/* Alert Status */}
      {alert && (
        <div
          role="status"
          className={`rounded-lg border px-gutter-md py-3 flex items-center justify-between gap-3 ${
            alert.type === 'success'
              ? 'border-success bg-success-container text-on-success-container'
              : 'border-danger bg-danger-container text-on-danger-container'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {alert.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden={true} />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden={true} />
            )}
            <span className="font-body text-body-md">{alert.msg}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {alert.type === 'success' && (
              <button
                type="button"
                onClick={() => setActiveRoute('daftar')}
                className="px-3 py-1 rounded bg-surface/80 font-label text-label-sm hover:bg-surface"
              >
                Lihat Daftar
              </button>
            )}
            <button
              type="button"
              onClick={() => setAlert(null)}
              aria-label="Tutup notifikasi"
              className="p-1 rounded hover:bg-surface/50"
            >
              <X className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>
        </div>
      )}

      {/* Banner Hak Akses */}
      {!canCreateUsulan && (
        <div
          role="status"
          className="rounded-lg border border-warning bg-warning-container/70 text-on-warning-container px-gutter-md py-3 flex items-center gap-2.5 font-body text-body-sm"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>
            Role aktif Anda (<strong>{activeUser.roleLabel}</strong>) tidak memiliki izin membuat
            atau mengajukan usulan baru. Beralih ke <strong>Ketua Tim</strong>,{' '}
            <strong>Pengendali Teknis</strong>, <strong>Irban</strong>, atau{' '}
            <strong>Inspektur</strong> untuk menyimpan atau mengajukan.
          </span>
        </div>
      )}

      {/* Indikator Tahapan Horizontal & Progres */}
      <section
        aria-label="Tahapan pengisian formulir"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="font-label text-label-lg text-on-surface">
            Progres Pengisian Usulan {existing ? `(Mode Edit ${existing.nomorRegister})` : ''}
          </span>
          <span className="font-label text-label-lg text-primary tabular-nums">
            Langkah {step} dari {STEPS.length} ({progressPct}%)
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-background overflow-hidden mb-gutter-lg">
          <div
            className="h-full bg-primary rounded-full transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {STEPS.map((s) => {
            const isCurrent = step === s.id;
            const isDone = s.id < step;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`w-full flex items-center gap-3 p-3 rounded-md border text-left transition-colors ${
                    isCurrent
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : isDone
                      ? 'border-success bg-success-container text-on-success-container'
                      : 'border-outline bg-surface text-on-surface-variant hover:bg-hover-tint'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-label text-label-sm shrink-0 tabular-nums ${
                      isCurrent
                        ? 'bg-primary text-on-primary'
                        : isDone
                        ? 'bg-success text-on-success'
                        : 'bg-background text-on-surface-variant'
                    }`}
                  >
                    {s.id}
                  </span>
                  <span className="font-label text-label-lg leading-tight">{s.title}</span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* Ringkasan Cepat Usulan */}
        <div className="mt-4 pt-3 border-t border-outline flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px]">
          <span className="font-mono text-primary tabular-nums">{nomorRegister}</span>
          <span className="text-on-surface-variant">
            TA <strong className="text-on-surface tabular-nums">{tahunAnggaran}</strong>
          </span>
          <span className="text-on-surface-variant">
            PJ: <strong className="text-on-surface">{irban}</strong>
          </span>
          <span className="text-on-surface-variant">
            Objek: <strong className="text-on-surface tabular-nums">{opdTargets.length}</strong>
          </span>
          <span className="text-on-surface-variant">
            Tim: <strong className="text-on-surface tabular-nums">{team.length} Personel</strong>
          </span>
          <span className="text-on-surface-variant">
            Durasi: <strong className="text-on-surface tabular-nums">{hariKerja} Hari Kerja</strong>
          </span>
          <span className="text-on-surface-variant">
            Biaya: <strong className="text-on-surface tabular-nums">{formatRupiah(biayaEstimasi)}</strong>
          </span>
          {teamScheduleConflicts.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-[11px]">
              <AlertTriangle className="w-3.5 h-3.5" />
              {teamScheduleConflicts.length} pegawai bentrok jadwal
            </span>
          )}
        </div>
      </section>

      {/* Card Formulir Multi-Step */}
      <form
        onSubmit={(e) => e.preventDefault()}
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-lg"
      >
        {/* LANGKAH 1 */}
        {step === 1 && (
          <div className="flex flex-col gap-gutter-md">
            <header className="pb-gutter-md border-b border-outline">
              <h2 className="font-headline text-headline-md text-on-surface">
                1. Informasi Umum Penugasan
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Lengkapi identitas dasar penugasan yang akan menjadi sumber data seluruh dokumen
                turunan.
              </p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Nomor Register (Otomatis)
                </span>
                <input
                  type="text"
                  value={nomorRegister}
                  readOnly
                  className="w-full h-11 px-3.5 rounded border border-outline bg-background text-on-surface-variant font-mono text-mono-sm"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Tahun Anggaran <span className="text-on-danger-container">*</span>
                </span>
                <select
                  value={tahunAnggaran}
                  onChange={(e) => setTahunAnggaran(Number(e.target.value))}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Jenis Penugasan <span className="text-on-danger-container">*</span>
                </span>
                <select
                  value={jenisPenugasan}
                  onChange={(e) => setJenisPenugasan(e.target.value as JenisPenugasan)}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
                >
                  {!masterJenisPengawasan.some(
                    (j) => j.aktif && j.nama === jenisPenugasan
                  ) && (
                    <option value={jenisPenugasan}>{jenisPenugasan}</option>
                  )}
                  {masterJenisPengawasan
                    .filter((j) => j.aktif)
                    .map((j) => (
                      <option key={j.id} value={j.nama}>
                        {j.nama}
                      </option>
                    ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Irban Penanggung Jawab <span className="text-on-danger-container">*</span>
                </span>
                <select
                  value={irban}
                  onChange={(e) => handleIrbanChange(e.target.value as IrbanCode)}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
                >
                  {IRBAN_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="font-label text-label-lg text-on-surface">
                  Judul Ringkas Penugasan <span className="text-on-danger-container">*</span>
                </span>
                <input
                  type="text"
                  value={namaPenugasan}
                  onChange={(e) => setNamaPenugasan(e.target.value)}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="font-label text-label-lg text-on-surface">
                  Uraian Penugasan <span className="text-on-danger-container">*</span>
                </span>
                <input
                  type="text"
                  value={uraianPenugasan}
                  onChange={(e) => setUraianPenugasan(e.target.value)}
                  required
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="font-label text-label-lg text-on-surface">
                  Dasar Surat Perintah (SP)
                </span>
                <textarea
                  rows={3}
                  value={dasarSp}
                  onChange={(e) => setDasarSp(e.target.value)}
                  className="w-full p-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
                />
              </label>
            </div>
          </div>
        )}

        {/* LANGKAH 2 */}
        {step === 2 && (
          <div className="flex flex-col gap-gutter-md">
            <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  2. Objek Pemeriksaan ({irban})
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Daftar entitas otomatis disortir sesuai wilayah{' '}
                  <span className="font-label text-on-surface">{irban}</span> (
                  {irbanOpdOptions.length} entitas tersedia).
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddOpd}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-primary-container text-on-primary-container font-label text-label-lg hover:opacity-90"
              >
                <Plus className="w-4 h-4" aria-hidden={true} />
                <span>Tambah Objek</span>
              </button>
            </header>

            {duplicateConflicts.length > 0 && (
              <div
                role="alert"
                className="rounded-md border border-danger bg-danger-container/70 px-4 py-3 flex items-start gap-2.5 text-on-danger-container"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1 font-body text-body-sm">
                  <span className="font-label text-label-sm">
                    Deteksi Duplikasi — Usulan Akan Ditolak:
                  </span>
                  {duplicateConflicts.map((c) => (
                    <span key={`${c.nomorRegister}-${c.opdName}`}>
                      Jenis <strong>{jenisPenugasan}</strong> pada objek{' '}
                      <strong>{c.opdName}</strong> sudah ada ({c.nomorRegister} — {c.status}).
                    </span>
                  ))}
                </div>
              </div>
            )}

            <label className="flex flex-col gap-1.5 max-w-md">
              <span className="font-label text-label-lg text-on-surface">Mode Review Sheet</span>
              <select
                value={modeReviewSheet}
                onChange={(e) =>
                  setModeReviewSheet(
                    e.target.value as 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'
                  )
                }
                className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
              >
                <option value="Satu Halaman per OPD">Satu Halaman per OPD</option>
                <option value="Gabungan Seluruh OPD">Gabungan Seluruh OPD</option>
              </select>
            </label>

            {irbanOpdOptions.length === 0 && (
              <div className="rounded-md border border-warning bg-warning-container/60 px-4 py-3 font-body text-body-sm text-on-warning-container">
                Belum ada entitas yang terdaftar di wilayah <strong>{irban}</strong>. Tambahkan
                entitas terlebih dahulu di menu <strong>Master Data</strong> atau ubah Irban
                Penanggung Jawab.
              </div>
            )}

            <div className="flex flex-col gap-4">
              {opdTargets.map((target, idx) => {
                const isTargetInIrban = irbanOpdOptions.some((o) => o.nama === target.opdName);
                const isTargetDuplicate = duplicateConflicts.some(
                  (c) => c.opdName.toLowerCase() === target.opdName.trim().toLowerCase()
                );
                return (
                  <div
                    key={target.id}
                    className={`rounded-md border p-gutter-md flex flex-col gap-3 ${
                      isTargetDuplicate
                        ? 'border-danger bg-danger-container/20'
                        : 'border-outline bg-background'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-label text-label-lg text-primary">
                          Objek Sasaran #{idx + 1}
                        </span>
                        {!isTargetInIrban && (
                          <span className="px-2 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm">
                            Di luar {irban}
                          </span>
                        )}
                        {isTargetDuplicate && (
                          <span className="px-2 py-0.5 rounded bg-danger-container text-on-danger-container font-label text-label-sm">
                            Duplikat ({jenisPenugasan})
                          </span>
                        )}
                      </div>
                      {opdTargets.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOpd(target.id)}
                          className="inline-flex items-center gap-1 text-on-danger-container font-label text-label-sm hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-lg text-on-surface">
                          Pilih Entitas ({irban})
                        </span>
                        <select
                          value={target.opdName}
                          onChange={(e) => handleOpdChange(target.id, e.target.value)}
                          className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
                        >
                          {!isTargetInIrban && target.opdName && (
                            <option value={target.opdName}>
                              {target.opdName} (di luar {irban})
                            </option>
                          )}
                          {irbanOpdOptions.map((o) => (
                            <option key={o.id} value={o.nama}>
                              [{o.kategori}
                              {o.jenjang ? ` · ${o.jenjang}` : ''}] {o.nama}
                            </option>
                          ))}
                        </select>
                      </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-lg text-on-surface">
                        Nama Auditi / Pimpinan
                      </span>
                      <input
                        type="text"
                        value={target.auditiName}
                        onChange={(e) =>
                          setOpdTargets((prev) =>
                            prev.map((t) =>
                              t.id === target.id ? { ...t, auditiName: e.target.value } : t
                            )
                          )
                        }
                        className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-lg text-on-surface">Tujuan SPPD</span>
                      <input
                        type="text"
                        value={target.tujuanSppd}
                        onChange={(e) =>
                          setOpdTargets((prev) =>
                            prev.map((t) =>
                              t.id === target.id ? { ...t, tujuanSppd: e.target.value } : t
                            )
                          )
                        }
                        className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-lg text-on-surface">Alamat OPD</span>
                      <input
                        type="text"
                        value={target.alamat}
                        onChange={(e) =>
                          setOpdTargets((prev) =>
                            prev.map((t) =>
                              t.id === target.id ? { ...t, alamat: e.target.value } : t
                            )
                          )
                        }
                        className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md"
                      />
                    </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* LANGKAH 3 */}
        {step === 3 && (
          <div className="flex flex-col gap-gutter-md">
            <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  3. Susunan Tim Pengawasan ({irban})
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Daftar pegawai otomatis disortir dari <strong>{irban}</strong> (
                  {irbanPegawaiOptions.length} pegawai aktif). Gunakan tombol di kanan untuk
                  menambah tim lintas Irban.
                </p>
              </div>
              <button
                type="button"
                onClick={openOutsideModal}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-primary bg-surface text-primary font-label text-label-sm hover:bg-primary/5"
              >
                <Users className="w-4 h-4" />
                <span>Tambah Tim di Luar {irban}</span>
              </button>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end p-gutter-md rounded-md bg-background border border-outline">
              <label className="md:col-span-5 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Pilih Pegawai Aktif ({irban})
                </span>
                <select
                  value={newMemberId || irbanPegawaiOptions[0]?.id || ''}
                  onChange={(e) => setNewMemberId(e.target.value)}
                  className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm"
                >
                  {irbanPegawaiOptions.length === 0 ? (
                    <option value="">Tidak ada pegawai aktif di {irban}</option>
                  ) : (
                    irbanPegawaiOptions.map((p) => {
                      const hasConflict = employeeConflictMap.has(p.nip);
                      return (
                        <option key={p.id} value={p.id}>
                          {p.nama} — {p.jabatan}
                          {hasConflict ? ' [Bentrok Jadwal]' : ''}
                        </option>
                      );
                    })
                  )}
                </select>
              </label>

              <label className="md:col-span-3 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Peran Tim</span>
                <select
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value as TeamMember['role'])}
                  className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm"
                >
                  <option value="Penanggung Jawab (PJ)">Penanggung Jawab (PJ)</option>
                  <option value="Pengendali Mutu (PM)">Pengendali Mutu (PM)</option>
                  <option value="Pengendali Teknis (PT)">Pengendali Teknis (PT)</option>
                  <option value="Ketua Tim (KT)">Ketua Tim (KT)</option>
                  <option value="Anggota Tim (AT)">Anggota Tim (AT)</option>
                </select>
              </label>

              <label className="md:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Hari</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={newMemberDays}
                  onChange={(e) => setNewMemberDays(Math.max(1, Number(e.target.value)))}
                  className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm tabular-nums"
                />
              </label>

              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddMember}
                  disabled={irbanPegawaiOptions.length === 0}
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded bg-primary-container text-on-primary-container font-label text-label-sm hover:opacity-90 disabled:opacity-40"
                >
                  <UserPlus className="w-4 h-4" aria-hidden={true} />
                  <span>Tambah</span>
                </button>
              </div>
            </div>

            {teamScheduleConflicts.length > 0 && (
              <div
                role="alert"
                className="rounded-md border border-warning bg-warning-container/70 px-4 py-3 flex items-start gap-2.5 text-on-warning-container"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1 font-body text-body-sm">
                  <span className="font-label text-label-sm">
                    Peringatan Bentrok Jadwal Tim ({teamScheduleConflicts.length} Pegawai):
                  </span>
                  {teamScheduleConflicts.map((item) => (
                    <span key={item.nip}>
                      <strong>{item.name}</strong> terjadwal bersamaan pada{' '}
                      {item.conflicts
                        .map((c) => `${c.nomorRegister} (${c.periode}, ${c.status})`)
                        .join('; ')}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-md border border-outline">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead className="bg-navy-header text-on-navy-header">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                      Peran Tim
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                      Nama Pegawai
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                      Asal Irban
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                      NIP
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                      Hari
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 font-label text-label-sm uppercase text-right"
                    >
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline bg-surface">
                  {team.map((m) => {
                    const originIrban = masterPegawai.find((p) => p.nip === m.nip)?.irban;
                    const isOutside = Boolean(originIrban && originIrban !== irban);
                    const memberConflicts = employeeConflictMap.get(m.nip) || [];
                    return (
                      <tr key={m.id} className={memberConflicts.length > 0 ? 'bg-warning-container/20' : ''}>
                        <td className="px-4 py-3 font-label text-label-lg text-on-surface">
                          {m.role}
                        </td>
                        <td className="px-4 py-3 font-body text-body-md text-on-surface">
                          <div className="flex flex-col gap-0.5">
                            <span>{m.name}</span>
                            {memberConflicts.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-label text-on-warning-container">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                Bentrok: {memberConflicts.map((c) => c.nomorRegister).join(', ')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {originIrban ? (
                            <span
                              className={`inline-flex px-2 py-0.5 rounded font-label text-label-sm ${
                                isOutside
                                  ? 'bg-warning-container text-on-warning-container'
                                  : 'bg-success-container text-on-success-container'
                              }`}
                            >
                              {isOutside ? `Luar • ${originIrban}` : originIrban}
                            </span>
                          ) : (
                            <span className="font-body text-body-sm text-on-surface-variant">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {m.nip}
                        </td>
                        <td className="px-4 py-3 font-body text-body-md tabular-nums">
                          {m.days} Hari
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m.id)}
                            disabled={team.length <= 1}
                            aria-label={`Hapus ${m.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container disabled:opacity-40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LANGKAH 4 */}
        {step === 4 && (
          <div className="flex flex-col gap-gutter-md">
            <header className="pb-gutter-md border-b border-outline">
              <h2 className="font-headline text-headline-md text-on-surface">
                4. Jadwal Pelaksanaan dan Anggaran SPPD
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Tentukan periode penugasan, hari kerja efektif (otomatis memperhitungkan akhir pekan
                &amp; libur nasional), serta parameter administrasi SPPD.
              </p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">Tanggal Mulai</span>
                <input
                  type="date"
                  value={tanggalMulai}
                  onChange={(e) => setTanggalMulai(e.target.value)}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">Tanggal Selesai</span>
                <input
                  type="date"
                  value={tanggalSelesai}
                  onChange={(e) => setTanggalSelesai(e.target.value)}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Hari Kerja Efektif (Otomatis)
                </span>
                <input
                  type="text"
                  readOnly
                  value={`${hariKerja} Hari Kerja`}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-background text-primary font-label text-label-lg tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Estimasi Biaya SPPD (Rp)
                </span>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={biayaEstimasi}
                  onChange={(e) => setBiayaEstimasi(Number(e.target.value) || 0)}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">Kode Akun Anggaran</span>
                <input
                  type="text"
                  value={kodeAkunAnggaran}
                  onChange={(e) => setKodeAkunAnggaran(e.target.value)}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">Alat Angkutan</span>
                <select
                  value={alatAngkutan}
                  onChange={(e) => setAlatAngkutan(e.target.value)}
                  className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md"
                >
                  <option value="Kendaraan Dinas / Roda Empat">Kendaraan Dinas / Roda Empat</option>
                  <option value="Kendaraan Umum">Kendaraan Umum</option>
                  <option value="Kendaraan Operasional Roda Dua">
                    Kendaraan Operasional Roda Dua
                  </option>
                </select>
              </label>
            </div>

            {teamScheduleConflicts.length > 0 && (
              <div
                role="alert"
                className="rounded-md border border-warning bg-warning-container/70 px-4 py-3 flex items-start gap-2.5 text-on-warning-container"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1 font-body text-body-sm">
                  <span className="font-label text-label-sm">
                    Bentrok Jadwal Terdeteksi pada Periode Ini:
                  </span>
                  {teamScheduleConflicts.map((item) => (
                    <span key={item.nip}>
                      <strong>{item.name}</strong> juga ditugaskan di{' '}
                      {item.conflicts.map((c) => `${c.nomorRegister} (${c.periode})`).join(', ')}.
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* LANGKAH 5 */}
        {step === 5 && (
          <div className="flex flex-col gap-gutter-md">
            <header className="pb-gutter-md border-b border-outline">
              <h2 className="font-headline text-headline-md text-on-surface">
                5. Review dan Pengajuan Usulan
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Periksa kembali seluruh ringkasan data sebelum diajukan ke Operator untuk verifikasi
                administrasi.
              </p>
            </header>

            {duplicateConflicts.length > 0 && (
              <div
                role="alert"
                className="rounded-md border border-danger bg-danger-container/70 px-4 py-3 flex items-start gap-2.5 text-on-danger-container"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1 font-body text-body-sm">
                  <span className="font-label text-label-sm">
                    Pengajuan Tidak Dapat Diproses — Duplikasi Jenis &amp; Objek Pemeriksaan:
                  </span>
                  {duplicateConflicts.map((c) => (
                    <span key={`${c.nomorRegister}-${c.opdName}`}>
                      Jenis <strong>{jenisPenugasan}</strong> pada objek{' '}
                      <strong>{c.opdName}</strong> sudah terdaftar ({c.nomorRegister} — {c.status}).
                    </span>
                  ))}
                </div>
              </div>
            )}

            {teamScheduleConflicts.length > 0 && (
              <div
                role="alert"
                className="rounded-md border border-warning bg-warning-container/70 px-4 py-3 flex items-start gap-2.5 text-on-warning-container"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1 font-body text-body-sm">
                  <span className="font-label text-label-sm">
                    Catatan Bentrok Jadwal Tim ({teamScheduleConflicts.length} Pegawai):
                  </span>
                  {teamScheduleConflicts.map((item) => (
                    <span key={item.nip}>
                      <strong>{item.name}</strong> bertabrakan dengan{' '}
                      {item.conflicts.map((c) => `${c.nomorRegister} (${c.periode})`).join(', ')}.
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-md border border-outline bg-background p-gutter-md grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Nomor Register
                </div>
                <div className="font-mono text-mono-sm text-primary tabular-nums">
                  {nomorRegister}
                </div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Jenis &amp; Irban
                </div>
                <div className="font-body text-body-md text-on-surface">
                  {jenisPenugasan} • {irban}
                </div>
              </div>
              <div className="md:col-span-2">
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Uraian Penugasan
                </div>
                <div className="font-body text-body-md text-on-surface">{uraianPenugasan}</div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Objek Pemeriksaan ({opdTargets.length} OPD)
                </div>
                <div className="font-body text-body-md text-on-surface">
                  {opdTargets.map((o) => o.opdName).join(', ')}
                </div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Periode
                </div>
                <div className="font-body text-body-md text-on-surface tabular-nums">
                  {formatDateId(tanggalMulai)} – {formatDateId(tanggalSelesai)} ({hariKerja} Hari
                  Kerja)
                </div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Susunan Tim
                </div>
                <div className="font-body text-body-md text-on-surface tabular-nums">
                  {team.length} Personel ({team.map((m) => m.name.split(',')[0]).join(', ')})
                </div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Anggaran SPPD
                </div>
                <div className="font-body text-body-md text-on-surface tabular-nums">
                  {formatRupiah(biayaEstimasi)} ({kodeAkunAnggaran})
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Aksi Wizard */}
        <footer className="pt-gutter-md border-t border-outline flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={!canCreateUsulan}
            onClick={() => persist(false)}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-surface text-on-surface border border-outline hover:bg-hover-tint disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Save className="w-4 h-4" aria-hidden={true} />
            <span className="font-label text-label-lg">Simpan Draft</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-surface text-on-surface border border-outline hover:bg-hover-tint disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden={true} />
              <span className="font-label text-label-lg">Sebelumnya</span>
            </button>

            <button
              type="button"
              disabled={step === STEPS.length && !canCreateUsulan}
              onClick={() => {
                if (step < STEPS.length) {
                  setStep((s) => s + 1);
                } else {
                  persist(true);
                }
              }}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity shadow-sm"
            >
              <span className="font-label text-label-lg">
                {step === STEPS.length ? 'Ajukan Usulan' : 'Selanjutnya'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>
        </footer>
      </form>

      {/* Modal Tambah Tim di Luar Irban Penanggung Jawab */}
      {outsideModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Tambah Tim di Luar ${irban}`}
        >
          <form
            onSubmit={handleAddOutsideMember}
            className="w-full max-w-lg rounded-lg bg-surface border border-outline shadow-xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline">
              <div>
                <h2 className="font-display text-display-sm text-on-surface">
                  Tambah Tim di Luar {irban}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Pilih pegawai aktif lintas Irban sebagai anggota pendukung penugasan ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOutsideModalOpen(false)}
                aria-label="Tutup modal tim luar Irban"
                className="w-8 h-8 rounded border border-outline inline-flex items-center justify-center text-on-surface-variant hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex flex-col gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Pegawai Aktif dari Irban Lain
                </span>
                <select
                  required
                  value={outsideMemberId}
                  onChange={(e) => setOutsideMemberId(e.target.value)}
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                >
                  {outsideIrbanPegawaiOptions.length === 0 ? (
                    <option value="">Tidak ada pegawai aktif di Irban lain</option>
                  ) : (
                    outsideIrbanPegawaiOptions.map((p) => {
                      const alreadyInTeam = team.some((m) => m.nip === p.nip);
                      return (
                        <option key={p.id} value={p.id} disabled={alreadyInTeam}>
                          [{p.irban}] {p.nama} — {p.jabatan}
                          {alreadyInTeam ? ' (Sudah di tim)' : ''}
                        </option>
                      );
                    })
                  )}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Peran Tim
                  </span>
                  <select
                    value={outsideMemberRole}
                    onChange={(e) => setOutsideMemberRole(e.target.value as TeamMember['role'])}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    <option value="Penanggung Jawab (PJ)">Penanggung Jawab (PJ)</option>
                    <option value="Pengendali Mutu (PM)">Pengendali Mutu (PM)</option>
                    <option value="Pengendali Teknis (PT)">Pengendali Teknis (PT)</option>
                    <option value="Ketua Tim (KT)">Ketua Tim (KT)</option>
                    <option value="Anggota Tim (AT)">Anggota Tim (AT)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Jumlah Hari Penugasan
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={outsideMemberDays}
                    onChange={(e) => setOutsideMemberDays(Math.max(1, Number(e.target.value)))}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-outline bg-background">
              <button
                type="button"
                onClick={() => setOutsideModalOpen(false)}
                className="h-10 px-4 rounded border border-outline bg-surface font-label text-label-sm text-on-surface hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!outsideMemberId}
                className="h-10 inline-flex items-center gap-1.5 px-5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95 disabled:opacity-40"
              >
                <UserPlus className="w-4 h-4" />
                <span>Tambahkan ke Tim</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
