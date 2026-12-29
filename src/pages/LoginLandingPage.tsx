import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Minus,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import {
  PERMISSION_DEFINITIONS,
  UserProfile,
  UserRole,
} from '../types';
import { findPegawaiForUser } from '../utils/userProfilesSync';
import sumedangHero from '../assets/images/sumedang_civic_hero_1798547980834.jpg';
import msrLogo from '../assets/images/msr_logo_clean_1798536070572.jpg';

const SAMPLE_ROLES: {
  role: UserRole;
  displayName: string;
  summary: string;
}[] = [
  {
    role: 'Admin',
    displayName: 'Admin',
    summary: 'Pengaturan sistem, matriks hak akses, dan pengelolaan pengguna.',
  },
  {
    role: 'Inspektur',
    displayName: 'Inspektur',
    summary: 'Persetujuan akhir penugasan dan pemantauan seluruh wilayah.',
  },
  {
    role: 'Irban',
    displayName: 'Irban',
    summary: 'Verifikasi dan persetujuan tingkat wilayah Inspektur Pembantu.',
  },
  {
    role: 'Pengendali Teknis',
    displayName: 'Pengendali Teknis',
    summary: 'Verifikasi administrasi, supervisi mutu, dan penerbitan Nomor SP.',
  },
  {
    role: 'Ketua Tim',
    displayName: 'Ketua Tim',
    summary: 'Penyusunan usulan penugasan dan pembuatan dokumen audit tim.',
  },
  {
    role: 'Anggota',
    displayName: 'Anggota Tim',
    summary: 'Pemantauan progres lapangan dan akses dokumen penugasan.',
  },
];

const WORKFLOW_STEPS = [
  {
    number: '01.',
    title: 'Usulan Penugasan',
    desc: 'Ketua Tim atau pengusul menyusun daftar entitas auditi, dasar SP, jadwal, dan susunan tim APIP.',
  },
  {
    number: '02.',
    title: 'Verifikasi Administrasi',
    desc: 'Pengendali Teknis memeriksa kelengkapan dokumen, keaktifan pegawai, dan efektivitas jadwal.',
  },
  {
    number: '03.',
    title: 'Persetujuan Berjenjang',
    desc: 'Persetujuan dilakukan secara berurutan oleh Irban Wilayah dan Inspektur Daerah sebelum SP terbit.',
  },
  {
    number: '04.',
    title: 'Nomor SP & Monitoring',
    desc: 'Penerbitan Nomor SP, generator dokumen DOCX otomatis, serta pemantauan batas waktu penugasan.',
  },
];

function getRoleDisplayLabel(role: UserRole): string {
  return role === 'Anggota' ? 'Anggota Tim' : role;
}

export const LoginLandingPage: React.FC = () => {
  const {
    userProfiles,
    masterPegawai,
    masterOpd,
    assignments,
    rolePermissions,
    settings,
    tahunAnggaran,
    theme,
    toggleTheme,
    loginAsUser,
  } = useApipStore();

  const [mode, setMode] = useState<'role' | 'pegawai'>('role');
  const [searchQuery, setSearchQuery] = useState('');

  const representativeByRole = useMemo(() => {
    const map = new Map<UserRole, UserProfile>();
    for (const spec of SAMPLE_ROLES) {
      const match = userProfiles.find((u) => u.role === spec.role);
      if (match) map.set(spec.role, match);
    }
    return map;
  }, [userProfiles]);

  const [selectedRole, setSelectedRole] = useState<UserRole>('Admin');
  const [selectedPegawaiUserId, setSelectedPegawaiUserId] = useState<string>(
    () => userProfiles[0]?.id || ''
  );

  const selectedRoleAccount = representativeByRole.get(selectedRole) || userProfiles[0];

  const filteredPegawaiUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return userProfiles
      .map((user) => ({
        user,
        pegawai: findPegawaiForUser(user, masterPegawai),
      }))
      .filter(({ user, pegawai }) => {
        if (!q) return true;
        return (
          user.name.toLowerCase().includes(q) ||
          user.nip.toLowerCase().includes(q) ||
          user.roleLabel.toLowerCase().includes(q) ||
          (pegawai?.jabatan || '').toLowerCase().includes(q) ||
          (user.irban || '').toLowerCase().includes(q)
        );
      });
  }, [masterPegawai, searchQuery, userProfiles]);

  const activePegawaiUser = useMemo(
    () =>
      userProfiles.find((u) => u.id === selectedPegawaiUserId) ||
      filteredPegawaiUsers[0]?.user ||
      userProfiles[0],
    [filteredPegawaiUsers, selectedPegawaiUserId, userProfiles]
  );

  const targetAccount = mode === 'role' ? selectedRoleAccount : activePegawaiUser;

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetAccount) return;
    loginAsUser(targetAccount.id);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeAssignmentCount = assignments.filter((a) => a.status !== 'Selesai').length;
  const activePegawaiCount = masterPegawai.filter((p) => p.aktif).length;

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      {/* Top Bar — 3 clean single-line zones */}
      <header className="sticky top-0 z-30 border-b border-outline bg-surface/95 backdrop-blur-sm">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#login-panel"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-headline text-[17px] font-bold tracking-tight text-on-surface whitespace-nowrap shrink-0"
          >
            Penugasan APIP Sumedang
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-[14px] font-medium text-on-surface-variant"
          >
            <button
              type="button"
              onClick={() => scrollToSection('alur')}
              className="hover:text-on-surface hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Alur Kerja
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('hak-akses')}
              className="hover:text-on-surface hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Hak Akses
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('login-panel')}
              className="hover:text-on-surface hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pilih Peran
            </button>
          </nav>

          <button
            type="button"
            onClick={() => scrollToSection('login-panel')}
            className="px-4 py-2 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            Masuk Sistem
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-[1280px] mx-auto px-6 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Column: Heading + Interactive Role Login Panel */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-3">
                <p className="text-[13px] font-medium text-on-surface-variant">
                  {settings.instansi} <span aria-hidden="true">·</span> Tahun Anggaran{' '}
                  <span className="tabular-nums">{tahunAnggaran}</span>
                </p>
                <h1 className="font-headline text-[clamp(2rem,3.4vw,2.9rem)] leading-[1.12] tracking-[-0.02em] font-bold text-on-surface text-balance">
                  Sistem Penugasan &amp; Pengawasan APIP
                </h1>
                <p className="text-[15px] leading-[1.6] text-on-surface-variant max-w-[54ch]">
                  Masuk sesuai peran Anda untuk mengelola usulan penugasan, verifikasi administrasi,
                  persetujuan berjenjang, penerbitan Nomor SP, hingga pemantauan lapangan.
                </p>
              </div>

              {/* Role-Based Login Card (Single elevation) */}
              <form
                id="login-panel"
                onSubmit={handleLogin}
                className="bg-surface border border-outline rounded-lg p-5 sm:p-6 flex flex-col gap-4 scroll-mt-24"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-headline text-[16px] font-bold text-on-surface">
                    Pilih Akses Masuk
                  </h2>
                  <div
                    role="tablist"
                    aria-label="Metode pilih akun"
                    className="inline-flex items-center gap-1 p-1 rounded-md bg-background border border-outline"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'role'}
                      onClick={() => setMode('role')}
                      className={`px-3 py-1.5 text-[12px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'role'
                          ? 'bg-surface text-on-surface shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Contoh per Role
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'pegawai'}
                      onClick={() => setMode('pegawai')}
                      className={`px-3 py-1.5 text-[12px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'pegawai'
                          ? 'bg-surface text-on-surface shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Pegawai APIP
                    </button>
                  </div>
                </div>

                {mode === 'role' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SAMPLE_ROLES.map((spec) => {
                      const account = representativeByRole.get(spec.role);
                      const permCount = (rolePermissions[spec.role] || []).length;
                      const isSelected = selectedRole === spec.role;
                      return (
                        <button
                          key={spec.role}
                          type="button"
                          onClick={() => setSelectedRole(spec.role)}
                          aria-pressed={isSelected}
                          className={`text-left p-3 rounded-md border transition-colors flex flex-col gap-1 min-h-[78px] ${
                            isSelected
                              ? 'border-primary bg-primary-container/50 text-on-surface'
                              : 'border-outline bg-background/60 hover:bg-hover-tint text-on-surface'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-on-surface truncate">
                              {spec.displayName}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-on-surface-variant shrink-0">
                              {permCount}/{PERMISSION_DEFINITIONS.length} izin
                            </span>
                          </div>
                          <span className="text-[12px] text-on-surface-variant truncate">
                            {account ? account.name : 'Akun belum ditetapkan'}
                          </span>
                          <span className="text-[11px] leading-[1.35] text-on-surface-variant line-clamp-1">
                            {spec.summary}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden={true}
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama pegawai, NIP, jabatan, atau role..."
                        className="w-full h-10 pl-9 pr-3 rounded-md border border-outline bg-background text-[13px] text-on-surface"
                      />
                    </div>
                    <div className="max-h-[252px] overflow-y-auto flex flex-col gap-1.5 pr-1">
                      {filteredPegawaiUsers.length === 0 ? (
                        <div className="py-6 text-center text-[13px] text-on-surface-variant">
                          Pegawai tidak ditemukan.
                        </div>
                      ) : (
                        filteredPegawaiUsers.map(({ user, pegawai }) => {
                          const isSelected = activePegawaiUser?.id === user.id;
                          return (
                            <button
                              key={user.id}
                              type="button"
                              onClick={() => setSelectedPegawaiUserId(user.id)}
                              aria-pressed={isSelected}
                              className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors flex items-center justify-between gap-3 ${
                                isSelected
                                  ? 'border-primary bg-primary-container/50'
                                  : 'border-outline bg-background/60 hover:bg-hover-tint'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[13px] font-semibold text-on-surface truncate">
                                  {user.name}
                                </div>
                                <div className="text-[11px] text-on-surface-variant truncate tabular-nums">
                                  <span className="font-mono">{user.nip}</span>
                                  <span aria-hidden="true"> · </span>
                                  <span>{pegawai ? pegawai.jabatan : 'Administrator Sistem'}</span>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-[12px] font-semibold text-primary whitespace-nowrap">
                                  {getRoleDisplayLabel(user.role)}
                                </div>
                                <div className="text-[11px] text-on-surface-variant whitespace-nowrap">
                                  {user.irban || 'Seluruh Wilayah'}
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {targetAccount && (
                  <div className="pt-3 border-t border-outline flex flex-col gap-3">
                    <div className="text-[12px] text-on-surface-variant flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>Masuk sebagai</span>
                      <strong className="text-on-surface">{targetAccount.name}</strong>
                      <span aria-hidden="true">·</span>
                      <span>{targetAccount.roleLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {(rolePermissions[targetAccount.role] || []).length}/
                        {PERMISSION_DEFINITIONS.length} izin aktif
                      </span>
                    </div>
                    <button
                      type="submit"
                      className="w-full min-h-[44px] px-5 py-2.5 rounded-md bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <span>
                        Masuk sebagai{' '}
                        {mode === 'role'
                          ? getRoleDisplayLabel(selectedRole)
                          : targetAccount.name}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden={true} />
                    </button>
                  </div>
                )}

                <p className="text-[12px] text-on-surface-variant leading-relaxed">
                  Daftar contoh hak akses sementara dapat langsung digunakan untuk simulasi peran.
                  Pembagian role pegawai dan izin fitur dapat diubah oleh Admin pada menu Pengaturan.
                </p>
              </form>
            </div>

            {/* Right Column: Civic Architectural Visual */}
            <div className="lg:col-span-6 relative rounded-lg overflow-hidden border border-outline bg-gradient-to-br from-[#101B3D] via-[#1C336B] to-[#2457D6] min-h-[320px] lg:min-h-[540px] flex flex-col justify-end">
              <img
                src={sumedangHero}
                alt="Gedung perkantoran pemerintahan Kabupaten Sumedang dengan latar perbukitan hijau"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0B1224]/92 via-[#101B3D]/35 to-transparent"
              />

              {/* Subtle Top Institutional Mark */}
              <div className="absolute top-5 left-5 right-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {settings.logoAplikasiDataUrl ? (
                    <div className="w-10 h-10 rounded-md bg-surface/95 p-1 flex items-center justify-center shadow-sm">
                      <img
                        src={settings.logoAplikasiDataUrl}
                        alt="Logo Inspektorat Daerah Kabupaten Sumedang"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-md bg-[#101B3D]/80 backdrop-blur-sm border border-white/20 text-white flex items-center justify-center">
                      <Building2 className="w-5 h-5" aria-hidden={true} />
                    </div>
                  )}
                  <span className="text-[13px] font-semibold text-white drop-shadow-sm">
                    Pemerintah Kabupaten Sumedang
                  </span>
                </div>
              </div>

              {/* Bottom Live Workspace Facts (Real Store Data) */}
              <div className="relative z-10 p-6 lg:p-8 flex flex-col gap-5 text-white">
                <div className="max-w-lg">
                  <h2 className="font-headline text-[22px] lg:text-[26px] font-bold leading-snug text-balance">
                    Tata kelola pengawasan daerah yang tertib, transparan, dan terintegrasi.
                  </h2>
                </div>
                <div className="grid grid-cols-3 gap-4 pt-5 border-t border-white/20">
                  <div>
                    <div className="font-headline text-[26px] lg:text-[30px] font-bold leading-none tabular-nums">
                      {activeAssignmentCount}
                    </div>
                    <div className="mt-1.5 text-[12px] text-white/80">Penugasan aktif</div>
                  </div>
                  <div>
                    <div className="font-headline text-[26px] lg:text-[30px] font-bold leading-none tabular-nums">
                      {activePegawaiCount}
                    </div>
                    <div className="mt-1.5 text-[12px] text-white/80">Pegawai APIP</div>
                  </div>
                  <div>
                    <div className="font-headline text-[26px] lg:text-[30px] font-bold leading-none tabular-nums">
                      {masterOpd.length}
                    </div>
                    <div className="mt-1.5 text-[12px] text-white/80">Entitas auditi</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 01: Workflow */}
        <section id="alur" className="border-t border-outline bg-surface scroll-mt-16">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 flex flex-col gap-8">
            <div className="max-w-2xl flex flex-col gap-2">
              <p className="text-[13px] font-semibold text-primary">01. Alur Kerja</p>
              <h2 className="font-headline text-[24px] lg:text-[28px] font-bold tracking-tight text-on-surface text-balance">
                Dari usulan penugasan hingga arsip digital dalam satu rangkaian kerja
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {WORKFLOW_STEPS.map((step) => (
                <article
                  key={step.number}
                  className="pt-5 border-t border-outline flex flex-col gap-2"
                >
                  <span className="font-mono text-[13px] font-semibold text-primary tabular-nums">
                    {step.number}
                  </span>
                  <h3 className="font-headline text-[17px] font-bold text-on-surface">
                    {step.title}
                  </h3>
                  <p className="text-[14px] leading-[1.6] text-on-surface-variant">{step.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Section 02: Live Permission Matrix */}
        <section id="hak-akses" className="border-t border-outline bg-background scroll-mt-16">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 flex flex-col gap-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl flex flex-col gap-2">
                <p className="text-[13px] font-semibold text-primary">02. Matriks Hak Akses</p>
                <h2 className="font-headline text-[24px] lg:text-[28px] font-bold tracking-tight text-on-surface text-balance">
                  Pembagian contoh kewenangan untuk 6 peran APIP
                </h2>
                <p className="text-[14px] leading-[1.6] text-on-surface-variant">
                  Tabel ini membaca langsung konfigurasi hak akses aktif di aplikasi dan dapat
                  disesuaikan kembali oleh Admin kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('login-panel')}
                className="px-4 py-2 rounded-md border border-outline bg-surface text-on-surface text-[13px] font-semibold hover:bg-hover-tint transition-colors whitespace-nowrap shrink-0"
              >
                Pilih Peran &amp; Masuk
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-outline bg-surface">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead className="bg-navy-header text-on-navy-header">
                  <tr>
                    <th className="px-4 py-3 text-[12px] font-semibold">Modul / Kewenangan</th>
                    {SAMPLE_ROLES.map((spec) => (
                      <th
                        key={spec.role}
                        className="px-3 py-3 text-[12px] font-semibold text-center whitespace-nowrap"
                      >
                        {spec.displayName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {PERMISSION_DEFINITIONS.map((perm) => (
                    <tr key={perm.key} className="hover:bg-hover-tint/70">
                      <td className="px-4 py-3 text-[13px] text-on-surface">
                        <span className="font-medium">{perm.label}</span>
                        <span className="text-on-surface-variant text-[12px]">
                          {' '}
                          <span aria-hidden="true">·</span> {perm.group}
                        </span>
                      </td>
                      {SAMPLE_ROLES.map((spec) => {
                        const allowed = (rolePermissions[spec.role] || []).includes(perm.key);
                        return (
                          <td key={spec.role} className="px-3 py-3 text-center">
                            {allowed ? (
                              <span
                                className="inline-flex items-center justify-center text-success"
                                title={`${spec.displayName}: diizinkan`}
                                aria-label="Diizinkan"
                              >
                                <Check className="w-4 h-4" strokeWidth={2.75} aria-hidden={true} />
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center justify-center text-on-surface-variant/40"
                                title={`${spec.displayName}: tidak diizinkan`}
                                aria-label="Tidak diizinkan"
                              >
                                <Minus className="w-4 h-4" aria-hidden={true} />
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Deep Navy Footer */}
      <footer className="bg-sidebar text-on-sidebar border-t border-white/10">
        <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-col gap-1 text-center sm:text-left">
            <div className="font-headline text-[15px] font-bold text-white">
              {settings.instansi}
            </div>
            <div className="text-[12px] text-white/70">{settings.alamatInstansi}</div>
            <div className="text-[12px] text-white/60">
              {settings.telepon} <span aria-hidden="true">·</span> {settings.email}
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-white/20 text-[12px] font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              aria-label={theme === 'dark' ? 'Ubah ke Mode Siang' : 'Ubah ke Mode Malam'}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-warning" aria-hidden={true} />
                  <span>Siang</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4" aria-hidden={true} />
                  <span>Malam</span>
                </>
              )}
            </button>
            <img
              src={msrLogo}
              alt="MSR - Kang Uchie"
              referrerPolicy="no-referrer"
              className="h-10 w-auto object-contain mix-blend-lighten select-none"
            />
          </div>
        </div>
      </footer>
    </div>
  );
};
