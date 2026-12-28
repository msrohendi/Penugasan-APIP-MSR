const MONTHS_ID_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTHS_ID_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const OFFICIAL_HOLIDAYS_2026_2027 = new Set<string>([
  '2026-01-01',
  '2026-02-17',
  '2026-03-19',
  '2026-03-20',
  '2026-03-21',
  '2026-04-03',
  '2026-05-01',
  '2026-05-14',
  '2026-05-27',
  '2026-06-01',
  '2026-08-17',
  '2026-12-25',
  '2027-01-01',
]);

export function formatDateId(isoDate: string, fullMonth = false): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  const day = String(parseInt(parts[2], 10)).padStart(2, '0');
  const monthName = fullMonth ? MONTHS_ID_FULL[monthIdx] : MONTHS_ID_SHORT[monthIdx];
  return `${day} ${monthName} ${year}`;
}

export function formatPeriodId(start: string, end: string): string {
  if (!start || !end) return '-';
  const s = start.split('-');
  const e = end.split('-');
  if (s.length !== 3 || e.length !== 3) return `${start} – ${end}`;
  const sDay = String(parseInt(s[2], 10)).padStart(2, '0');
  const eDay = String(parseInt(e[2], 10)).padStart(2, '0');
  const sMonth = MONTHS_ID_SHORT[Math.max(0, Math.min(11, parseInt(s[1], 10) - 1))];
  const eMonth = MONTHS_ID_SHORT[Math.max(0, Math.min(11, parseInt(e[1], 10) - 1))];
  if (s[0] === e[0] && s[1] === e[1]) {
    return `${sDay}–${eDay} ${eMonth} ${e[0]}`;
  }
  if (s[0] === e[0]) {
    return `${sDay} ${sMonth}–${eDay} ${eMonth} ${e[0]}`;
  }
  return `${sDay} ${sMonth} ${s[0]}–${eDay} ${eMonth} ${e[0]}`;
}

export function calculateWorkingDays(startIso: string, endIso: string): number {
  if (!startIso || !endIso) return 0;
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return 0;
  }
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(
      cur.getDate()
    ).padStart(2, '0')}`;
    if (day !== 0 && day !== 6 && !OFFICIAL_HOLIDAYS_2026_2027.has(iso)) {
      count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return Math.max(1, count);
}

export function formatNowTimestampId(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = MONTHS_ID_SHORT[now.getMonth()];
  const y = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${d} ${m} ${y}, ${hh}:${mm}`;
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatSpNumber(
  kodeKlasifikasi: string,
  seq: number,
  prefix: string,
  year: number
): string {
  const padded = String(seq).padStart(3, '0');
  return `${kodeKlasifikasi}/${padded}/${prefix}/${year}`;
}
