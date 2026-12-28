import React, { useMemo, useState } from 'react';
import { FileText, Hash, Stamp } from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { formatDateId, formatSpNumber } from '../utils/dateUtils';
import { StatusBadge } from '../components/StatusBadge';

export const NomorSpPage: React.FC = () => {
  const {
    assignments,
    settings,
    tahunAnggaran,
    issueNomorSp,
    openAssignmentInGenerator,
  } = useApipStore();

  const readyQueue = useMemo(
    () => assignments.filter((a) => a.status === 'Disetujui'),
    [assignments]
  );

  const issuedList = useMemo(
    () => assignments.filter((a) => Boolean(a.nomorSp)),
    [assignments]
  );

  const nextAutoSp = formatSpNumber(
    settings.kodeKlasifikasiSp,
    settings.nomorSpTerakhir + 1,
    settings.prefixNomorSp,
    tahunAnggaran
  );

  const [selectedId, setSelectedId] = useState<string>(readyQueue[0]?.id || '');
  const [customSp, setCustomSp] = useState('');
  const [tanggalSp, setTanggalSp] = useState(new Date().toISOString().slice(0, 10));

  const targetAssignment =
    readyQueue.find((a) => a.id === selectedId) || readyQueue[0] || null;

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetAssignment) return;
    issueNomorSp(targetAssignment.id, customSp || undefined, tanggalSp);
    setCustomSp('');
  };

  return (
    <div className="flex flex-col gap-section">
      {/* Form Penerbitan Nomor SP */}
      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              PENERBITAN NOMOR SURAT PERINTAH (SP)
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Penomoran otomatis berurutan tanpa duplikasi sesuai format klasifikasi arsip.
            </p>
          </div>
          <div className="px-4 py-2 rounded-md bg-primary-container text-on-primary-container font-mono text-mono-sm tabular-nums">
            Berikutnya: {nextAutoSp}
          </div>
        </header>

        {!targetAssignment ? (
          <div className="py-8 text-center font-body text-body-md text-on-surface-variant">
            Tidak ada penugasan berstatus Disetujui yang menunggu penerbitan Nomor SP.
          </div>
        ) : (
          <form
            onSubmit={handleIssue}
            className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end"
          >
            <label className="md:col-span-5 flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-on-surface">
                Penugasan Disetujui
              </span>
              <select
                value={targetAssignment.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary"
              >
                {readyQueue.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nomorRegister} — {a.namaPenugasan}
                  </option>
                ))}
              </select>
            </label>

            <label className="md:col-span-3 flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-on-surface">
                Nomor SP (Kosong = Otomatis)
              </span>
              <input
                type="text"
                value={customSp}
                onChange={(e) => setCustomSp(e.target.value)}
                placeholder={nextAutoSp}
                className="h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-mono text-mono-sm focus:border-primary"
              />
            </label>

            <label className="md:col-span-2 flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-on-surface">Tanggal SP</span>
              <input
                type="date"
                value={tanggalSp}
                onChange={(e) => setTanggalSp(e.target.value)}
                className="h-11 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm tabular-nums"
              />
            </label>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-lg shadow-sm whitespace-nowrap"
              >
                <Stamp className="w-4 h-4" aria-hidden={true} />
                <span>Terbitkan SP</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Register Nomor SP Terbit */}
      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Hash className="w-5 h-5 text-primary" aria-hidden={true} />
            <h2 className="font-headline text-headline-md text-on-surface">
              REGISTER NOMOR SP TERBIT
            </h2>
          </div>
          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
            {issuedList.length} SP tercatat
          </span>
        </header>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Nomor SP Resmi</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Nomor Register</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Nama Penugasan</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Tanggal SP</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Status</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase text-right">
                  Dokumen
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {issuedList.map((a) => (
                <tr key={a.id} className="hover:bg-hover-tint">
                  <td className="px-4 py-3.5 font-mono text-mono-sm text-primary tabular-nums whitespace-nowrap">
                    {a.nomorSp}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {a.nomorRegister}
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-md text-on-surface">
                    {a.namaPenugasan}
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                    {a.tanggalSp ? formatDateId(a.tanggalSp) : '-'}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={a.status} compact />
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => openAssignmentInGenerator(a.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline text-primary hover:bg-primary-container font-label text-label-sm"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Generator</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
