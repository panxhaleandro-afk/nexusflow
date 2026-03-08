import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface InvoiceLine {
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
  line_total: number;
}

interface SellerInfo {
  company_name?: string | null;
  vat_number?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  iban?: string | null;
  bic?: string | null;
  logoBase64?: string | null;
}

interface InvoiceData {
  invoice_number: string;
  issue_date: string;
  due_date: string | null;
  subtotal: number;
  vat_amount: number;
  total: number;
  notes: string | null;
  peppol_id: string | null;
  clients: {
    company_name: string;
    vat_number: string | null;
    address: string | null;
    postal_code: string | null;
    city: string | null;
  } | null;
  invoice_lines: InvoiceLine[];
}

// --- Design tokens ---
const NAVY = [30, 41, 59] as const;       // #1E293B
const GOLD = [184, 134, 11] as const;     // #B8860B
const SLATE = [71, 85, 105] as const;     // #475569
const LIGHT_BG = [248, 250, 252] as const; // #F8FAFC
const WARM_BG = [253, 246, 227] as const;  // #FDF6E3
const WHITE = [255, 255, 255] as const;

function generateStructuredCommunication(invoiceNumber: string): string {
  const digits = invoiceNumber.replace(/\D/g, "").slice(0, 10).padStart(10, "0");
  const num = BigInt(digits);
  let check = Number(num % 97n);
  if (check === 0) check = 97;
  const full = digits + check.toString().padStart(2, "0");
  return `+++${full.slice(0, 3)}/${full.slice(3, 7)}/${full.slice(7)}+++`;
}

function fmtDate(d: string | null): string {
  if (!d) return "—";
  const dt = new Date(d);
  return `${dt.getDate().toString().padStart(2, "0")}/${(dt.getMonth() + 1).toString().padStart(2, "0")}/${dt.getFullYear()}`;
}

function fmtCurrency(n: number): string {
  return `€ ${n.toFixed(2).replace(".", ",")}`;
}

function drawRoundedRect(doc: jsPDF, x: number, y: number, w: number, h: number, r: number, fill: readonly [number, number, number]) {
  doc.setFillColor(fill[0], fill[1], fill[2]);
  doc.roundedRect(x, y, w, h, r, r, "F");
}

export function generateInvoicePdf(invoice: InvoiceData, seller?: SellerInfo | null) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 18;
  const rightCol = pageW - margin;
  const contentW = rightCol - margin;
  const s = seller || {};

  // ━━━ HEADER SECTION ━━━
  let y = 14;

  // Logo (left, bigger with breathing room)
  if (s.logoBase64) {
    try {
      doc.addImage(s.logoBase64, "PNG", margin, y, 40, 20);
    } catch { /* skip */ }
  }

  // Seller info (top-right)
  let sellerY = y + 2;
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(s.company_name || "[Votre société]", rightCol, sellerY, { align: "right" });
  sellerY += 5;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  if (s.address) { doc.text(s.address, rightCol, sellerY, { align: "right" }); sellerY += 4; }
  if (s.postal_code || s.city) {
    doc.text(`${s.postal_code || ""} ${s.city || ""}`.trim(), rightCol, sellerY, { align: "right" });
    sellerY += 4;
  }
  if (s.vat_number) { doc.text(`TVA : ${s.vat_number}`, rightCol, sellerY, { align: "right" }); sellerY += 4; }
  if (s.phone) { doc.text(s.phone, rightCol, sellerY, { align: "right" }); sellerY += 4; }
  if (s.email) { doc.text(s.email, rightCol, sellerY, { align: "right" }); sellerY += 4; }

  // Gold accent line
  y = Math.max(y + 26, sellerY + 4);
  doc.setDrawColor(GOLD[0], GOLD[1], GOLD[2]);
  doc.setLineWidth(0.8);
  doc.line(margin, y, rightCol, y);

  // ━━━ TITLE ━━━
  y += 10;
  doc.setFontSize(28);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text("FACTURE", margin, y);

  y += 6;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(GOLD[0], GOLD[1], GOLD[2]);
  doc.text(`N° ${invoice.invoice_number}`, margin, y);

  // ━━━ CLIENT & METADATA BOXES ━━━
  y += 10;
  const boxH = 32;
  const boxW = (contentW - 8) / 2;

  // Client box (left)
  drawRoundedRect(doc, margin, y, boxW, boxH, 3, LIGHT_BG);
  let cy = y + 6;
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("CLIENT", margin + 6, cy);
  cy += 5;

  const client = invoice.clients;
  if (client) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(client.company_name, margin + 6, cy);
    cy += 4.5;
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    if (client.address) { doc.text(client.address, margin + 6, cy); cy += 4; }
    if (client.postal_code || client.city) {
      doc.text(`${client.postal_code ?? ""} ${client.city ?? ""}`.trim(), margin + 6, cy);
      cy += 4;
    }
    if (client.vat_number) {
      doc.setFont("helvetica", "bold");
      doc.text(`TVA : ${client.vat_number}`, margin + 6, cy);
    }
  }

  // Metadata box (right)
  const metaX = margin + boxW + 8;
  drawRoundedRect(doc, metaX, y, boxW, boxH, 3, LIGHT_BG);
  let my = y + 6;
  const metaItems = [
    ["DATE D'ÉMISSION", fmtDate(invoice.issue_date)],
    ["DATE D'ÉCHÉANCE", fmtDate(invoice.due_date)],
  ];
  if (invoice.peppol_id) metaItems.push(["PEPPOL ID", invoice.peppol_id]);

  metaItems.forEach(([label, value]) => {
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text(label, metaX + 6, my);
    my += 4;
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(value, metaX + 6, my);
    my += 7;
  });

  // ━━━ LINES TABLE ━━━
  y += boxH + 10;

  const lines = invoice.invoice_lines || [];
  const tableBody = lines.map((l) => [
    l.description,
    l.quantity.toFixed(2).replace(".", ","),
    fmtCurrency(l.unit_price),
    `${l.vat_rate}%`,
    fmtCurrency(l.line_total),
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Description", "Qté", "Prix unitaire", "TVA", "Total HTVA"]],
    body: tableBody,
    styles: { fontSize: 9, cellPadding: 4, lineColor: [226, 232, 240], lineWidth: 0.1 },
    headStyles: {
      fillColor: [NAVY[0], NAVY[1], NAVY[2]],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 8,
      cellPadding: 5,
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "right", cellWidth: 20 },
      2: { halign: "right", cellWidth: 28 },
      3: { halign: "right", cellWidth: 18 },
      4: { halign: "right", cellWidth: 30 },
    },
    alternateRowStyles: { fillColor: [LIGHT_BG[0], LIGHT_BG[1], LIGHT_BG[2]] },
    bodyStyles: { textColor: [NAVY[0], NAVY[1], NAVY[2]] },
  });

  // ━━━ TOTALS ━━━
  const finalY = (doc as any).lastAutoTable?.finalY ?? y + 20;
  let totY = finalY + 10;
  const totLabelX = rightCol - 60;

  // Subtotal
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("Sous-total HTVA", totLabelX, totY);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(fmtCurrency(invoice.subtotal), rightCol, totY, { align: "right" });
  totY += 6;

  // VAT
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("TVA (21%)", totLabelX, totY);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(fmtCurrency(invoice.vat_amount), rightCol, totY, { align: "right" });
  totY += 4;

  // Separator
  doc.setDrawColor(GOLD[0], GOLD[1], GOLD[2]);
  doc.setLineWidth(0.6);
  doc.line(totLabelX, totY, rightCol, totY);
  totY += 6;

  // Total TTC — accent color, large
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(GOLD[0], GOLD[1], GOLD[2]);
  doc.text("Total TTC", totLabelX, totY);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(fmtCurrency(invoice.total), rightCol, totY, { align: "right" });

  // ━━━ PAYMENT BOX ━━━
  totY += 14;
  const structComm = generateStructuredCommunication(invoice.invoice_number);
  const payBoxH = s.iban ? 20 : 16;

  drawRoundedRect(doc, margin, totY - 5, contentW, payBoxH, 3, WARM_BG);

  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("COMMUNICATION STRUCTURÉE", margin + 6, totY);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(structComm, margin + 6, totY + 7);

  if (s.iban) {
    const ibanX = margin + 90;
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text("IBAN", ibanX, totY);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(`${s.iban}${s.bic ? `  ·  BIC: ${s.bic}` : ""}`, ibanX, totY + 7);
  }

  // ━━━ FOOTER ━━━
  totY += payBoxH + 6;
  if (invoice.notes) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text(`Remarques : ${invoice.notes}`, margin, totY);
    totY += 6;
  }

  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(180, 180, 180);
  doc.text("Facture conforme EN 16931 — TVA belge applicable", margin, totY);

  // Bottom gold line
  const pageH = doc.internal.pageSize.getHeight();
  doc.setDrawColor(GOLD[0], GOLD[1], GOLD[2]);
  doc.setLineWidth(0.8);
  doc.line(margin, pageH - 10, rightCol, pageH - 10);

  doc.save(`${invoice.invoice_number}.pdf`);
}
