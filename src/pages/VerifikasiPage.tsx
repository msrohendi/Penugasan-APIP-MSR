import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Inbox,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { AssignmentRecord, VerificationChecklist } from '../types';
import { formatDateId, formatPeriodId } from '../utils/dateUtils';
import { StatusBadge } from '../components/StatusBadge';

interface VerifikasiPageProps {
  onInspect: (assignment: AssignmentRecord) => void;
}

const CHECKLIST_ITEMS: Array<{
  key: keyof VerificationChecklist;
  title: string;
  desc: string;
}> = [
  {
    key: 'uraianDanDasar',
    title: 'Uraian Penugasan & Dasar Surat Perintah',
    desc: 'Sesuai PKPT Inspektorat Daerah Kabupaten Sumedang Tahun 2026.',
  },
  {
    key: 'dataOpdDanAuditi',
    title: 'Data Objek Pemeriksaan (OPD & Auditi)',
    desc: 'Alamat, nama auditi, tujuan SPPD, dan mode Review Sheet terisi lengkap.',
  },
  {
    key: 'susunanTimAktif',
    title: 'Susunan Tim & Keaktifan Pegawai',
    desc: 'Seluruh anggota berstatus aktif dan tidak terdapat duplikasi peran tim.',
  },
  {
    key: 'jadwalEfektif',
    title: 'Jadwal Kerja Efektif & Hari Libur',
    desc: 'Perhitungan hari penugasan telah memperhitungkan kalender hari libur resmi.',
  },
];

export const VerifikasiPage: React.FC<VerifikasiPageProps> = ({ onInspect }) => {
  const { assignments, verifyAssignment } = useApipStore();

  const queue = useMemo(
    () => assignments.filter((a) => a.status === 'Verifikasi' || a.status === 'Diajukan'),
    [assignments]
  );

  const returnedCount = useMemo(
    () => assignments.filter((a) => a.status === 'Dikembalikan').length,
    [assignments]
  );

  const verifiedCount = useMemo(
    () =>
      assignments.filter((a) =>
        [
          'Menunggu Persetujuan Irban',
          'Menunggu Persetujuan',
          'Disetujui',
          'Diterbitkan',
          'Selesai',
        ].includes(a.status)
      ).length,
    [assignments]
  );

  const [selectedId, setSelectedId] = useState<string | null>(queue[0]?.id || null);
  const [checklist, setChecklist] = useState<VerificationChecklist>({
    uraianDanDasar: true,
    dataOpdDanAuditi: true,
    susunanTimAktif: true,
    jadwalEfektif: true,
  });
  const [note, setNote] = useState('');
  const [alert, setAlert] = useState<{ msg: string; type: 'success' | 'danger' } | null>(null);

  const selected = useMemo(
    () => queue.find((a) => a.id === selectedId) || queue[0] || null,
    [queue, selectedId]
  );

  useEffect(() => {
    if (selected) {
      setChecklist(selected.verificationChecklist);
      setNote('');
    }
  }, [selected?.id]);

  const handleDecision = (type: 'approve' | 'return') => {
    if (!selected) return;
    if (type === 'return' && !note.trim()) {
      setAlert({
        msg: `Catatan wajib diisi sebelum mengembalikan usulan ${selected.nomorRegister} ke Pengusul.`,
        type: 'danger',
      });
      return;
    }

    if (
      type === 'approve' &&
      (!checklist.uraianDanDasar ||
        !checklist.dataOpdDanAuditi ||
        !checklist.susunanTimAktif ||
        !checklist.jadwalEfektif)
    ) {
      setAlert({
        msg: 'Seluruh item checklist kelengkapan wajib dicentang sebelum meneruskan ke Irban.',
        type: 'danger',
      });
      return;
    }

    verifyAssignment(selected.id, type, checklist, note);
    setAlert({
      msg:
        type === 'approve'
          ? `Usulan ${selected.nomorRegister} lolos verifikasi administrasi dan diteruskan ke Irban untuk persetujuan.`
          : `Usulan ${selected.nomorRegister} dikembalikan ke Pengusul beserta catatan revisi.`,
      type: 'success',
    });
    setNote('');
  };

  return (
    <div className="flex flex-col gap-section">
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
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden={true} />
            <span className="font-body text-body-md">{alert.msg}</span>
          </div>
          <button
            type="button"
            onClick={() => setAlert(null)}
            aria-label="Tutup notifikasi"
            className="p-1 rounded hover:bg-surface/50"
          >
            <X className="w-4 h-4" aria-hidden={true} />
          </button>
        </div>
      )}

      {/* Ringkasan Antrean Operator */}
      <section
        aria-label="Ringkasan verifikasi"
        className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md"
      >
        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-accent-purple-container text-on-accent-purple-container flex items-center justify-center shrink-0">
            <Inbox className="w-5 h-5" aria-hidden={true} />
          </div>
          <div>
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Antrean Verifikasi
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {queue.length} Usulan
            </div>
          </div>
        </article>

        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <CheckCheck className="w-5 h-5" aria-hidden={true} />
          </div>
          <div>
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Lolos Verifikasi
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {verifiedCount} Usulan
            </div>
          </div>
        </article>

        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
            <RotateCcw className="w-5 h-5" aria-hidden={true} />
          </div>
          <div>
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Dikembalikan
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {returnedCount} Usulan
            </div>
          </div>
        </article>
      </section>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Kiri: Antrean Usulan Masuk */}
        <section
          aria-label="Daftar antrean verifikasi"
          className="lg:col-span-5 bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-3"
        >
          <header className="pb-3 border-b border-outline flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-on-surface">ANTREAN USULAN MASUK</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-accent-purple-container text-on-accent-purple-container font-label text-label-sm tabular-nums">
              {queue.length}
            </span>
          </header>

          {queue.length === 0 ? (
            <div className="py-10 text-center font-body text-body-sm text-on-surface-variant">
              Seluruh usulan telah selesai diverifikasi.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {queue.map((item) => {
                const isSelected = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setAlert(null);
                    }}
                    className={`w-full text-left p-3.5 rounded-md border transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary-container text-on-primary-container'
                        : 'border-outline bg-surface hover:bg-hover-tint'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-mono-sm text-primary tabular-nums">
                        {item.nomorRegister}
                      </span>
                      <StatusBadge status={item.status} compact />
                    </div>
                    <div className="font-title text-title-md text-on-surface">
                      {item.namaPenugasan}
                    </div>
                    <div
                      className={`font-body text-body-sm ${
                        isSelected ? 'text-on-primary-container' : 'text-on-surface-variant'
                      }`}
                    >
                      {item.opdTargets[0]?.opdName} • {item.irban} •{' '}
                      {formatDateId(item.tanggalPengajuan)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Kanan: Panel Pemeriksaan Kelengkapan */}
        <section
          aria-label="Panel pemeriksaan kelengkapan administrasi"
          className="lg:col-span-7 bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
        >
          {!selected ? (
            <div className="py-16 text-center font-body text-body-md text-on-surface-variant">
              Pilih usulan di sebelah kiri untuk melakukan pemeriksaan administrasi.
            </div>
          ) : (
            <>
              <header className="pb-gutter-md border-b border-outline flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-mono-sm text-primary tabular-nums">
                      {selected.nomorRegister}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-background text-on-surface-variant font-label text-label-sm">
                      Versi Data {selected.version}
                    </span>
                  </div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {selected.namaPenugasan}
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {selected.opdTargets.map((o) => o.opdName).join(', ')} • {selected.irban} •
                    Pengusul: {selected.pengusulName} •{' '}
                    {formatPeriodId(selected.tanggalMulai, selected.tanggalSelesai)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onInspect(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline text-on-surface font-label text-label-sm hover:bg-hover-tint whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden={true} />
                  <span>Lihat Detail Penuh</span>
                </button>
              </header>

              {/* Checklist Kelengkapan Administrasi */}
              <div className="flex flex-col gap-3">
                <h3 className="font-title text-title-md text-on-surface">
                  Checklist Kelengkapan Administrasi
                </h3>

                {CHECKLIST_ITEMS.map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start gap-3 p-3 rounded-md border border-outline bg-background cursor-pointer hover:border-primary/40 transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={checklist[item.key]}
                      onChange={(e) =>
                        setChecklist((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-0.5 w-4 h-4 rounded border-outline text-primary accent-primary focus:ring-primary"
                    />
                    <div>
                      <div className="font-label text-label-lg text-on-surface">{item.title}</div>
                      <div className="font-body text-body-sm text-on-surface-variant">
                        {item.desc}
                      </div>
                    </div>
                  </label>
                ))}
              </div>

              {/* Catatan Verifikasi */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Catatan Verifikasi (Wajib diisi jika dikembalikan)
                </span>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Tuliskan catatan kelengkapan atau alasan pengembalian usulan..."
                  className="w-full p-3.5 rounded border border-outline bg-surface text-on-surface placeholder:text-on-surface-variant font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </label>

              {/* Tombol Keputusan Operator */}
              <footer className="pt-gutter-md border-t border-outline flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => handleDecision('return')}
                  className="inline-flex items-center gap-2 px-gutter-md py-2.5 rounded border border-danger bg-surface text-on-danger-container hover:bg-danger-container font-label text-label-lg transition-colors"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden={true} />
                  <span>Kembalikan ke Pengusul</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDecision('approve')}
                  className="inline-flex items-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-lg shadow-sm transition-opacity"
                >
                  <Send className="w-4 h-4" aria-hidden={true} />
                  <span>Lolos Verifikasi → Teruskan ke Irban</span>
                </button>
              </footer>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
