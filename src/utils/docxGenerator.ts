import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { AppSettings, AssignmentRecord, DocumentTemplateConfig } from '../types';
import { formatDateId, formatRupiah } from './dateUtils';

const thinBorder = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: 'CBD5E1',
};

const tableBorders = {
  top: thinBorder,
  bottom: thinBorder,
  left: thinBorder,
  right: thinBorder,
  insideHorizontal: thinBorder,
  insideVertical: thinBorder,
};

function makeCell(text: string, bold = false, bg?: string, widthPct?: number) {
  return new TableCell({
    width: widthPct ? { size: widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: bg ? { fill: bg } : undefined,
    children: [
      new Paragraph({
        spacing: { before: 80, after: 80 },
        children: [
          new TextRun({
            text,
            bold,
            size: 20,
            font: 'Calibri',
            color: bg === '101B3D' ? 'FFFFFF' : '17233F',
          }),
        ],
      }),
    ],
  });
}

function dataUrlToUint8Array(dataUrl: string): {
  bytes: Uint8Array;
  type: 'png' | 'jpg';
} | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) return null;
    const isPng = parts[0].includes('image/png');
    const isJpeg = parts[0].includes('image/jpeg') || parts[0].includes('image/jpg');
    if (!isPng && !isJpeg) return null;
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, type: isPng ? 'png' : 'jpg' };
  } catch {
    return null;
  }
}

function buildKopSurat(settings: AppSettings): Paragraph[] {
  if (settings.kopDinasUseInDocx && settings.kopDinasDataUrl) {
    const parsed = dataUrlToUint8Array(settings.kopDinasDataUrl);
    if (parsed) {
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [
            new ImageRun({
              data: parsed.bytes,
              type: parsed.type,
              transformation: {
                width: 600,
                height: 110,
              },
            }),
          ],
        }),
      ];
    }
  }

  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: 'PEMERINTAH KABUPATEN SUMEDANG',
          bold: true,
          size: 26,
          font: 'Calibri',
          color: '101B3D',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: settings.instansi.toUpperCase(),
          bold: true,
          size: 30,
          font: 'Calibri',
          color: '101B3D',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      border: {
        bottom: {
          color: '101B3D',
          space: 6,
          style: BorderStyle.DOUBLE,
          size: 12,
        },
      },
      children: [
        new TextRun({
          text: `${settings.alamatInstansi} | Telp. ${settings.telepon} | Email: ${settings.email}`,
          size: 18,
          font: 'Calibri',
          color: '475569',
        }),
      ],
    }),
  ];
}

function buildSignatureBlock(settings: AppSettings, assignment: AssignmentRecord): Paragraph[] {
  const dateText = assignment.tanggalSp
    ? formatDateId(assignment.tanggalSp, true)
    : formatDateId(assignment.tanggalPengajuan, true);

  return [
    new Paragraph({ spacing: { before: 320 } }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: `Sumedang, ${dateText}`,
          size: 21,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 640 },
      children: [
        new TextRun({
          text: 'INSPEKTUR DAERAH KABUPATEN SUMEDANG,',
          bold: true,
          size: 21,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: settings.inspekturNama,
          bold: true,
          underline: {},
          size: 21,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: settings.inspekturPangkat,
          size: 20,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [
        new TextRun({
          text: `NIP. ${settings.inspekturNip}`,
          size: 20,
          font: 'Calibri',
        }),
      ],
    }),
  ];
}

export async function generateAndDownloadDocx(
  assignment: AssignmentRecord,
  docTypeName: string,
  fileName: string,
  settings: AppSettings,
  templateConfig?: DocumentTemplateConfig
): Promise<Blob> {
  const opdList = assignment.opdTargets.map((t) => t.opdName).join(', ');
  const nomorSpDisplay = assignment.nomorSp || '(Menunggu Penerbitan Nomor SP)';
  const titleDisplay = (templateConfig?.headerTitle || docTypeName).toUpperCase();
  const openingText = templateConfig?.openingText?.trim();
  const closingNote =
    templateConfig?.closingNote?.trim() ||
    `Mode Review Sheet — ${assignment.modeReviewSheet}. Alat angkutan: ${assignment.alatAngkutan}. Dokumen ini dihasilkan otomatis melalui Sistem Informasi Penugasan APIP Kabupaten Sumedang.`;
  const tplVersionTag = templateConfig?.templateVersion
    ? ` (Versi Template: ${templateConfig.templateVersion})`
    : '';

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableBorders,
    rows: [
      new TableRow({
        children: [
          makeCell('Nomor Register', true, 'F4F6FB', 32),
          makeCell(assignment.nomorRegister, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Nomor Surat Perintah', true, 'F4F6FB', 32),
          makeCell(nomorSpDisplay, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Jenis Penugasan / Irban', true, 'F4F6FB', 32),
          makeCell(`${assignment.jenisPenugasan} — ${assignment.irban}`, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Nama Penugasan', true, 'F4F6FB', 32),
          makeCell(assignment.namaPenugasan, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Uraian / Ruang Lingkup', true, 'F4F6FB', 32),
          makeCell(assignment.uraianPenugasan, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Dasar Penugasan', true, 'F4F6FB', 32),
          makeCell(assignment.dasarSp, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Objek Pemeriksaan (OPD)', true, 'F4F6FB', 32),
          makeCell(opdList, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Periode Pelaksanaan', true, 'F4F6FB', 32),
          makeCell(
            `${formatDateId(assignment.tanggalMulai, true)} s.d. ${formatDateId(
              assignment.tanggalSelesai,
              true
            )} (${assignment.hariKerja} Hari Kerja)`,
            false,
            undefined,
            68
          ),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Kode Akun & Estimasi Biaya', true, 'F4F6FB', 32),
          makeCell(
            `${assignment.kodeAkunAnggaran} — ${formatRupiah(assignment.biayaEstimasi)}`,
            false,
            undefined,
            68
          ),
        ],
      }),
    ],
  });

  const teamTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableBorders,
    rows: [
      new TableRow({
        children: [
          makeCell('No', true, '101B3D', 8),
          makeCell('Peran Tim', true, '101B3D', 28),
          makeCell('Nama Pegawai', true, '101B3D', 30),
          makeCell('NIP', true, '101B3D', 22),
          makeCell('Hari', true, '101B3D', 12),
        ],
      }),
      ...assignment.team.map(
        (member, idx) =>
          new TableRow({
            children: [
              makeCell(String(idx + 1), false, undefined, 8),
              makeCell(member.role, false, undefined, 28),
              makeCell(member.name, false, undefined, 30),
              makeCell(member.nip, false, undefined, 22),
              makeCell(`${member.days} Hari`, false, undefined, 12),
            ],
          })
      ),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          ...buildKopSurat(settings),
          new Paragraph({ spacing: { before: 240 } }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            heading: HeadingLevel.HEADING_2,
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: titleDisplay,
                bold: true,
                underline: {},
                size: 26,
                font: 'Calibri',
                color: '101B3D',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: openingText ? 160 : 200 },
            children: [
              new TextRun({
                text: `Nomor: ${nomorSpDisplay}`,
                size: 21,
                font: 'Calibri',
                color: '17233F',
              }),
            ],
          }),
          ...(openingText
            ? [
                new Paragraph({
                  spacing: { after: 180 },
                  children: [
                    new TextRun({
                      text: openingText,
                      size: 20,
                      font: 'Calibri',
                      color: '1E293B',
                    }),
                  ],
                }),
              ]
            : []),
          infoTable,
          new Paragraph({ spacing: { before: 240, after: 100 }, children: [
            new TextRun({
              text: 'SUSUNAN TIM PENGAWASAN',
              bold: true,
              size: 22,
              font: 'Calibri',
              color: '101B3D',
            }),
          ] }),
          teamTable,
          new Paragraph({
            spacing: { before: 200 },
            children: [
              new TextRun({
                text: `Catatan: ${closingNote}${tplVersionTag}`,
                italics: true,
                size: 18,
                font: 'Calibri',
                color: '64748B',
              }),
            ],
          }),
          ...buildSignatureBlock(settings, assignment),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return blob;
}
