import React, { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, RotateCcw, ShieldCheck, UserCheck } from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { AssignmentRecord } from '../types';
import { formatDateId, formatPeriodId, formatRupiah } from '../utils/dateUtils';
import { StatusBadge } from '../components/StatusBadge';

interface PersetujuanPageProps {
  mode: 'irban' | 'inspektur';
  onInspect: (assignment: AssignmentRecord) => void;
}

export const PersetujuanPage: React.FC<PersetujuanPageProps> = ({ mode, onInspect }) => {
  const { assignments, approveIrban, approveInspektur } = useApipStore();

  const targetStatus =
    mode === 'irban' ? 'Menunggu Persetujuan Irban' : 'Menunggu Persetujuan';

  const queue = useMemo(
    () => assignments.filter((a) => a.status === targetStatus),
    [assignments, targetStatus]
  );

  const [selectedId, setSelectedId] = useState<string | null>(queue[0]?.id || null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(
    () => queue.find((a) => a.id === selectedId) || queue[0] || null,
    [queue, selectedId]
  );

  const handleAction = (decision: 'approve' | 'return') => {
    if (!selected) return;
    if (decision === 'return' && !note.trim()) {
      setError('Catatan wajib diisi saat mengembalikan usulan ke Pengusul.');
      return;
    }
    setError(null);
    if (mode === 'irban') {
      approveIrban(selected.id, decision, note);
    } else {
      approveInspektur(selected.id, decision, note);
    }
    setNote('');
  };

  const Icon = mode === 'irban' ? UserCheck : ShieldCheck;
  const heading =
    mode === 'irban' ? 'Antrean Persetujuan Irban' : 'Antrean Persetujuan Inspektur';
  const approveLabel =
    mode === 'irban'
      ? 'Setujui & Teruskan ke Inspektur'
      : 'Setujui Penugasan → Siap Terbit SP';

  return (
    <div className="flex flex-col gap-section">
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5" aria-hidden={true} />
          </div>
          <div>
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Menunggu Keputusan
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {queue.length} Usulan
            </div>
          </div>
        </article>
        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden={true} />
          </div>
          <div>
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Sudah Disetujui
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {
                assignments.filter((a) =>
                  mode === 'irban'
                    ? ['Menunggu Persetujuan', 'Disetujui', 'Diterbitkan', 'Selesai'].includes(
                        a.status
                      )
                    : ['Disetujui', 'Diterbitkan', 'Selesai'].includes(a.status)
                ).length
              }{' '}
              Usulan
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
              {assignments.filter((a) => a.status === 'Dikembalikan').length} Usulan
            </div>
          </div>
        </article>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-5 bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-3">
          <header className="pb-3 border-b border-outline flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-on-surface uppercase">
              {heading}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums">
              {queue.length}
            </span>
          </header>

          {queue.length === 0 ? (
            <div className="py-10 text-center font-body text-body-sm text-on-surface-variant">
              Tidak ada usulan yang menunggu persetujuan pada tahap ini.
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
                      setError(null);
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
                    <div className="font-body text-body-sm text-on-surface-variant">
                      {item.opdTargets[0]?.opdName} • {item.irban} •{' '}
                      {formatDateId(item.tanggalPengajuan)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          {!selected ? (
            <div className="py-16 text-center font-body text-body-md text-on-surface-variant">
              Pilih salah satu usulan dari antrean untuk ditinjau dan disetujui.
            </div>
          ) : (
            <>
              <header className="pb-gutter-md border-b border-outline flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-mono-sm text-primary tabular-nums">
                      {selected.nomorRegister}
                    </span>
                    <StatusBadge status={selected.status} compact />
                  </div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {selected.namaPenugasan}
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {selected.jenisPenugasan} • {selected.irban} • {selected.pengusulName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onInspect(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline text-on-surface font-label text-label-sm hover:bg-hover-tint"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Detail Lengkap</span>
                </button>
              </header>

              <div className="rounded-md border border-outline bg-background p-gutter-md grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <div className="font-label text-label-sm text-on-surface-variant uppercase">
                    Uraian Penugasan
                  </div>
                  <div className="font-body text-body-md text-on-surface mt-0.5">
                    {selected.uraianPenugasan}
                  </div>
                </div>
                <div>
                  <div className="font-label text-label-sm text-on-surface-variant uppercase">
                    OPD Sasaran
                  </div>
                  <div className="font-body text-body-sm text-on-surface mt-0.5">
                    {selected.opdTargets.map((o) => o.opdName).join(', ')}
                  </div>
                </div>
                <div>
                  <div className="font-label text-label-sm text-on-surface-variant uppercase">
                    Periode &amp; Hari Kerja
                  </div>
                  <div className="font-body text-body-sm text-on-surface mt-0.5 tabular-nums">
                    {formatPeriodId(selected.tanggalMulai, selected.tanggalSelesai)} (
                    {selected.hariKerja} hari)
                  </div>
                </div>
                <div>
                  <div className="font-label text-label-sm text-on-surface-variant uppercase">
                    Jumlah Tim
                  </div>
                  <div className="font-body text-body-sm text-on-surface mt-0.5 tabular-nums">
                    {selected.team.length} Personel
                  </div>
                </div>
                <div>
                  <div className="font-label text-label-sm text-on-surface-variant uppercase">
                    Estimasi Anggaran
                  </div>
                  <div className="font-body text-body-sm text-on-surface mt-0.5 tabular-nums">
                    {formatRupiah(selected.biayaEstimasi)}
                  </div>
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Disposisi / Catatan {mode === 'irban' ? 'Irban' : 'Inspektur Daerah'}
                </span>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setError(null);
                  }}
                  placeholder="Tuliskan catatan persetujuan atau alasan pengembalian..."
                  className="w-full p-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                />
                {error && (
                  <span className="font-label text-label-sm text-on-danger-container">{error}</span>
                )}
              </label>

              <footer className="pt-gutter-md border-t border-outline flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => handleAction('return')}
                  className="inline-flex items-center gap-2 px-gutter-md py-2.5 rounded border border-danger bg-surface text-on-danger-container hover:bg-danger-container font-label text-label-lg"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Kembalikan</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAction('approve')}
                  className="inline-flex items-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-lg shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{approveLabel}</span>
                </button>
              </footer>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
