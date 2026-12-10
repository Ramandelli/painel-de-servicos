import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType, WidthType, BorderStyle, ShadingType, HeadingLevel } from 'docx';
import { saveAs } from 'file-saver';
import { Service } from '@/types';
import { format} from 'date-fns';
import { fmtDate } from './date-utils';

const cellBorder = { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' };
const cellBorders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

export async function exportServicesDOCX(services: Service[], title?: string): Promise<void> {
  const headerCells = ['Data', 'Empresa', 'Cidade', 'Serviço', 'Técnico', 'Status'];
  const colWidths = [1400, 2200, 1600, 1800, 1400, 960];
  const tableWidth = colWidths.reduce((a, b) => a + b, 0);

  const headerRow = new TableRow({
    children: headerCells.map((text, i) =>
      new TableCell({
        borders: cellBorders,
        width: { size: colWidths[i], type: WidthType.DXA },
        shading: { fill: '1F2937', type: ShadingType.CLEAR },
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        children: [new Paragraph({
          alignment: AlignmentType.LEFT,
          children: [new TextRun({ text, bold: true, font: 'Arial', size: 20, color: 'FFFFFF' })],
        })],
      })
    ),
  });

  const dataRows = services.map(s => {
    const cells = [
      fmtDate(s.serviceDate),
      s.companyName,
      s.city,
      s.description || '—',
      s.techName || '—',
      s.status,
    ];
    return new TableRow({
      children: cells.map((text, i) =>
        new TableCell({
          borders: cellBorders,
          width: { size: colWidths[i], type: WidthType.DXA },
          margins: { top: 40, bottom: 40, left: 80, right: 80 },
          children: [new Paragraph({
            children: [new TextRun({ text, font: 'Arial', size: 18 })],
          })],
        })
      ),
    });
  });

  const doc = new Document({
    styles: {
      default: { document: { run: { font: 'Arial', size: 22 } } },
    },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1000, right: 800, bottom: 1000, left: 800 },
        },
      },
      children: [
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 100 },
          children: [new TextRun({ text: title || 'RELATÓRIO DE SERVIÇOS', bold: true, font: 'Arial', size: 28 })],
        }),
        new Paragraph({
          spacing: { after: 300 },
          children: [new TextRun({ text: `Gerado em: ${format(new Date(), 'dd/MM/yyyy HH:mm')}  •  Total: ${services.length} serviço(s)`, font: 'Arial', size: 18, color: '666666' })],
        }),
        new Table({
          width: { size: tableWidth, type: WidthType.DXA },
          columnWidths: colWidths,
          rows: [headerRow, ...dataRows],
        }),
      ],
    }],
  });

  const buffer = await Packer.toBlob(doc);
  saveAs(buffer, `relatorio-servicos-${format(new Date(), 'yyyy-MM-dd')}.docx`);
}
