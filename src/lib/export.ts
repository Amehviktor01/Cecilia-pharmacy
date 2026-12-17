export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (cell: string | number) => {
    const s = String(cell ?? '');
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function printPDF(title: string, bodyHtml: string) {
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return;
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; padding: 40px; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    h2 { font-size: 15px; margin: 24px 0 8px; color: #0f766e; text-transform: uppercase; letter-spacing: 0.05em; }
    .org { text-align: center; border-bottom: 3px solid #0f766e; padding-bottom: 16px; margin-bottom: 24px; }
    .org .name { font-size: 20px; font-weight: 700; color: #0f766e; }
    .org .sub { font-size: 12px; color: #64748b; margin-top: 4px; }
    .meta { display: flex; justify-content: space-between; font-size: 12px; color: #475569; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
    th { background: #0f766e; color: #fff; text-align: left; padding: 8px 10px; }
    td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .totals { margin-top: 12px; width: 280px; margin-left: auto; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; font-size: 13px; }
    .totals .grand { border-top: 2px solid #0f766e; font-weight: 700; font-size: 15px; margin-top: 4px; padding-top: 8px; }
    .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 300);
}

export function pdfHeader(title: string, metaLeft: string, metaRight: string): string {
  return `
    <div class="org">
      <div class="name">Cecilia Memorial Hospital</div>
      <div class="sub">Pharmacy Store &mdash; All amounts in Nigerian Naira (&#8358;, NGN)</div>
    </div>
    <h1>${title}</h1>
    <div class="meta"><span>${metaLeft}</span><span>${metaRight}</span></div>`;
}

export function pdfFooter(): string {
  const today = new Date().toLocaleDateString('en-NG', { year: 'numeric', month: 'long', day: 'numeric' });
  return `<div class="footer"><span>Generated ${today}</span><span>Cecilia Memorial Hospital Pharmacy Store</span></div>`;
}
