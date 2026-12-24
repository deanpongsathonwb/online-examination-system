import { getLogoDataUri } from './logo';

function sanitizeCsvFormula(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
): boolean {
  if (rows.length === 0) return false;

  const escapeCell = (cell: string | number): string => {
    const raw = String(cell ?? '');
    const safe = sanitizeCsvFormula(raw);
    if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\r\n');

  // UTF-8 BOM for Thai characters in Excel
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return true;
}

export interface PrintReportOptions {
  title: string;
  systemName: string;
  systemOwner: string;
  generatedAtLabel: string;
  generatedAtValue: string;
  preparedByLabel: string;
  preparedByValue: string;
  bodyHtml: string;
  orientation?: 'portrait' | 'landscape';
}

function waitForImagesAndPrint(doc: Document, win: Window): void {
  const imgs = Array.from(doc.querySelectorAll('img'));
  imgs.forEach((img) => {
    img.setAttribute('referrerpolicy', 'no-referrer');
  });

  const pending = imgs.filter((img) => !img.complete);
  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      win.focus();
      win.print();
    } catch {
      // Ignore print cancellation errors
    }
  };

  if (pending.length === 0) {
    setTimeout(triggerPrint, 120);
    return;
  }

  let remaining = pending.length;
  const onDone = () => {
    remaining -= 1;
    if (remaining <= 0) {
      setTimeout(triggerPrint, 100);
    }
  };

  pending.forEach((img) => {
    img.addEventListener('load', onDone, { once: true });
    img.addEventListener('error', onDone, { once: true });
  });

  // Fallback timeout in case an external image stalls
  setTimeout(triggerPrint, 2500);
}

export function printHtmlReport(options: PrintReportOptions): boolean {
  const orientation = options.orientation ?? 'portrait';
  const computedFont = window.getComputedStyle(document.body).fontFamily;
  const logoUrl = getLogoDataUri();

  const stylesheetLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map((link) => `<link rel="stylesheet" href="${(link as HTMLLinkElement).href}" />`)
    .join('\n');

  const fontFaceRules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule instanceof CSSFontFaceRule) {
          fontFaceRules.push(rule.cssText);
        }
      }
    } catch {
      // Cross-origin stylesheet; handled via stylesheetLinks
    }
  }

  const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${options.title}</title>
  ${stylesheetLinks}
  <style>
    ${fontFaceRules.join('\n')}
    @page {
      size: A4 ${orientation};
      margin: 14mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      font-family: ${computedFont};
      margin: 0;
      padding: 16px;
      color: #0f172a;
      background: #ffffff;
      font-size: 13px;
      line-height: 1.5;
    }
    .report-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #cbd5e1;
      padding-bottom: 12px;
      margin-bottom: 16px;
      gap: 16px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand img {
      width: 36px;
      height: 36px;
    }
    .brand-title {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }
    .brand-sub {
      font-size: 12px;
      color: #475569;
      margin: 2px 0 0;
    }
    .report-meta {
      text-align: right;
      font-size: 11px;
      color: #475569;
    }
    h1 {
      font-size: 18px;
      font-weight: 700;
      margin: 0 0 12px;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 16px;
      break-inside: avoid;
    }
    .summary-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px 10px;
      background: #f8fafc;
    }
    .summary-label {
      font-size: 11px;
      color: #64748b;
    }
    .summary-value {
      font-size: 14px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      margin-top: 2px;
    }
    table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: 12px;
    }
    thead {
      display: table-header-group;
    }
    tr {
      break-inside: avoid;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      overflow-wrap: break-word;
    }
    th {
      background: #f1f5f9;
      font-weight: 600;
    }
    td.num {
      font-variant-numeric: tabular-nums;
    }
    .signature-block {
      margin-top: 28px;
      display: flex;
      justify-content: flex-end;
      break-inside: avoid;
    }
    .signature-box {
      width: 220px;
      text-align: center;
      font-size: 12px;
      color: #334155;
    }
    .signature-line {
      border-bottom: 1px solid #94a3b8;
      height: 36px;
      margin-bottom: 6px;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="report-header">
    <div class="brand">
      <img src="${logoUrl}" alt="${options.systemName}" referrerpolicy="no-referrer" />
      <div>
        <p class="brand-title">${options.systemName}</p>
        <p class="brand-sub">${options.systemOwner}</p>
      </div>
    </div>
    <div class="report-meta">
      <div>${options.generatedAtLabel}: ${options.generatedAtValue}</div>
      <div>${options.preparedByLabel}: ${options.preparedByValue}</div>
    </div>
  </div>
  ${options.bodyHtml}
  <div class="signature-block">
    <div class="signature-box">
      <div class="signature-line"></div>
      <div>${options.preparedByValue}</div>
      <div>${options.preparedByLabel}</div>
    </div>
  </div>
</body>
</html>`;

  const printWindow = window.open('', '_blank', 'width=960,height=720');
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    waitForImagesAndPrint(printWindow.document, printWindow);
    return true;
  }

  // GAS iframe-safe hidden iframe fallback when popups are blocked
  try {
    const existingFrame = document.getElementById('gas-print-frame');
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'gas-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    const frameWin = iframe.contentWindow;
    if (!frameDoc || !frameWin) {
      iframe.remove();
      return false;
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();
    waitForImagesAndPrint(frameDoc, frameWin);
    return true;
  } catch {
    return false;
  }
}
