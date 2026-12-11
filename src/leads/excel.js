import fs from 'node:fs';
import ExcelJS from 'exceljs';
import { HEADERS, rowOf } from './columns.js';

const WIDTHS = { Name: 20, 'WhatsApp Name': 18, Phone: 17, Goal: 18, 'Plan Interest': 16, 'Preferred Time': 16, 'Visit / Trial': 20, Source: 22, 'Ad / Campaign': 24, Status: 24, Notes: 50, 'Team Notes': 40, 'Last Message': 50, 'Last Updated': 20 };

/** The whole lead list as an .xlsx workbook, rebuilt from the conversation store. */
export function buildWorkbook(conversations) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Body Temple WhatsApp Bot';
  const ws = wb.addWorksheet('Leads', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = HEADERS.map((h) => ({ header: h, key: h, width: WIDTHS[h] ?? 13 }));
  for (const c of conversations) ws.addRow(rowOf(c));

  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF111111' } };
  header.alignment = { vertical: 'middle' };
  header.height = 22;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: HEADERS.length } };
  for (const key of ['Notes', 'Team Notes', 'Last Message']) ws.getColumn(key).alignment = { wrapText: true, vertical: 'top' };
  return wb;
}

export async function writeExcel(file, conversations) {
  const tmp = `${file}.tmp.xlsx`;
  await buildWorkbook(conversations).xlsx.writeFile(tmp);
  fs.renameSync(tmp, file);
}

export const excelBuffer = (conversations) => buildWorkbook(conversations).xlsx.writeBuffer();
