import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface POLine {
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
  line_total: number;
}

interface SupplierInfo {
  company_name: string;
  vat_number: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
}

interface SellerInfo {
  company_name?: string | null;
  vat_number?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  logoBase64?: string | null;
  accent_color?: string | null;
  secondary_color?: string | null;
}

interface POData {
  po_number: string;
  issue_date: string;
  validity_date: string | null;
  subtotal: number;
  vat_amount: number;
  total: number;
  notes: string | null;
  supplier: SupplierInfo | null;
  purchase_order_lines: POLine[];
}

type RGB = readonly [number, number, number];

function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return [parseInt(h.substring(0, 2), 16), parseInt(h.substring(2, 4), 16), parseInt(h.substring(4, 6), 16)] as const;
}

const SLATE: RGB = [100, 116, 139];
const LIGHT_BG: RGB = [248, 250, 252];

function fmtDate(d: string | null): string {
  if (!d) return "—";
  const dt = new Date(d);
  return `${dt.getDate().toString().padStart(2, "0")}/${(dt.getMonth() + 1).toString().padStart(2, "0")}/${dt.getFullYear()}`;
}

function fmtCurrency(n: number): string {
  return `€ ${n.toFixed(2).replace(".", ",")}`;
}

function drawRoundedRect(doc: jsPDF, x: number, y: number, w: number, h: number, r: number, fill: RGB, stroke?: RGB) {
  doc.setFillColor(fill[0], fill[1], fill[2]);
  if (stroke) {
    doc.setDrawColor(stroke[0], stroke[1], stroke[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, w, h, r, r, "FD");
  } else {
    doc.roundedRect(x, y, w, h, r, r, "F");
  }
}

export async function generatePurchaseOrderPdf(po: POData, seller?: SellerInfo | null) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 20;
  const rightCol = pageW - margin;
  const contentW = rightCol - margin;
  const s = seller || {};

  const ACCENT: RGB = hexToRgb(s.accent_color || "#B8860B");
  const PRIMARY: RGB = hexToRgb(s.secondary_color || "#1E293B");
  const ACCENT_LIGHT: RGB = [
    Math.min(255, ACCENT[0] + Math.round((255 - ACCENT[0]) * 0.92)),
    Math.min(255, ACCENT[1] + Math.round((255 - ACCENT[1]) * 0.92)),
    Math.min(255, ACCENT[2] + Math.round((255 - ACCENT[2]) * 0.92)),
  ] as const;

  // Top accent strip
  doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.rect(0, 0, pageW, 3, "F");

  let y = 16;

  // Logo
  let logoBottomY = y;
  if (s.logoBase64) {
    try {
      const img = new Image();
      img.src = s.logoBase64;
      const natW = img.naturalWidth || 200;
      const natH = img.naturalHeight || 200;
      const maxW = 60, maxH = 40;
      const ratio = Math.min(maxW / natW, maxH / natH);
      doc.addImage(s.logoBase64, "PNG", margin, y, natW * ratio, natH * ratio);
      logoBottomY = y + natH * ratio;
    } catch { /* skip */ }
  }

  // Emitter (buyer) info — right aligned
  let sellerY = y + 2;
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(s.company_name || "[Votre société]", rightCol, sellerY, { align: "right" });
  sellerY += 6;

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  const emitterLines: string[] = [];
  if (s.address) emitterLines.push(s.address);
  if (s.postal_code || s.city) emitterLines.push(`${s.postal_code || ""} ${s.city || ""}`.trim());
  if (s.vat_number) emitterLines.push(`TVA : ${s.vat_number}`);
  if (s.phone) emitterLines.push(s.phone);
  if (s.email) emitterLines.push(s.email);
  emitterLines.forEach((line) => {
    doc.text(line, rightCol, sellerY, { align: "right" });
    sellerY += 4.5;
  });

  y = Math.max(logoBottomY + 6, sellerY + 2);

  // Divider
  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(0.6);
  doc.line(margin, y, rightCol, y);

  // Title
  y += 12;
  doc.setFontSize(26);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text("BON DE COMMANDE", margin, y);

  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.text(`N° ${po.po_number}`, rightCol, y, { align: "right" });

  // Supplier & metadata boxes
  y += 12;
  const gap = 10;
  const boxW = (contentW - gap) / 2;
  const boxPad = 7;

  const supplierLines: { text: string; bold: boolean; size: number }[] = [];
  if (po.supplier) {
    supplierLines.push({ text: po.supplier.company_name, bold: true, size: 10.5 });
    if (po.supplier.address) supplierLines.push({ text: po.supplier.address, bold: false, size: 8.5 });
    if (po.supplier.postal_code || po.supplier.city) supplierLines.push({ text: `${po.supplier.postal_code ?? ""} ${po.supplier.city ?? ""}`.trim(), bold: false, size: 8.5 });
    if (po.supplier.vat_number) supplierLines.push({ text: `TVA : ${po.supplier.vat_number}`, bold: true, size: 8.5 });
  }
  const supplierBoxH = Math.max(36, boxPad + 5 + supplierLines.length * 5.5 + boxPad);

  const metaItems: [string, string][] = [
    ["DATE D'ÉMISSION", fmtDate(po.issue_date)],
    ["LIVRAISON SOUHAITÉE", fmtDate(po.validity_date)],
  ];
  const metaBoxH = Math.max(supplierBoxH, boxPad + metaItems.length * 12 + boxPad);
  const finalBoxH = Math.max(supplierBoxH, metaBoxH);

  // Supplier box
  drawRoundedRect(doc, margin, y, boxW, finalBoxH, 2.5, LIGHT_BG, [226, 232, 240] as unknown as RGB);
  let cy = y + boxPad;
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("FOURNISSEUR", margin + boxPad, cy);
  cy += 6;

  supplierLines.forEach((cl) => {
    doc.setFontSize(cl.size);
    doc.setFont("helvetica", cl.bold ? "bold" : "normal");
    doc.setTextColor(cl.bold ? PRIMARY[0] : SLATE[0], cl.bold ? PRIMARY[1] : SLATE[1], cl.bold ? PRIMARY[2] : SLATE[2]);
    doc.text(cl.text, margin + boxPad, cy);
    cy += cl.size === 10.5 ? 6 : 5;
  });

  // Metadata box
  const metaX = margin + boxW + gap;
  drawRoundedRect(doc, metaX, y, boxW, finalBoxH, 2.5, LIGHT_BG, [226, 232, 240] as unknown as RGB);
  let my = y + boxPad;

  metaItems.forEach(([label, value]) => {
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text(label, metaX + boxPad, my);
    my += 5;
    doc.setFontSize(10.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
    doc.text(value, metaX + boxPad, my);
    my += 7;
  });

  // Lines table
  y += finalBoxH + 12;
  const tableBody = po.purchase_order_lines.map((l) => [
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
    styles: { fontSize: 9, cellPadding: { top: 4, bottom: 4, left: 5, right: 5 }, lineColor: [230, 235, 241], lineWidth: 0.15 },
    headStyles: { fillColor: [PRIMARY[0], PRIMARY[1], PRIMARY[2]], textColor: 255, fontStyle: "bold", fontSize: 8.5, cellPadding: { top: 5, bottom: 5, left: 5, right: 5 } },
    columnStyles: { 0: { cellWidth: "auto" }, 1: { halign: "right", cellWidth: 22 }, 2: { halign: "right", cellWidth: 30 }, 3: { halign: "center", cellWidth: 18 }, 4: { halign: "right", cellWidth: 32 } },
    alternateRowStyles: { fillColor: [ACCENT_LIGHT[0], ACCENT_LIGHT[1], ACCENT_LIGHT[2]] },
    bodyStyles: { textColor: [PRIMARY[0], PRIMARY[1], PRIMARY[2]] },
  });

  // Totals
  const finalY = (doc as any).lastAutoTable?.finalY ?? y + 20;
  let totY = finalY + 8;
  const totBoxW = 80;
  const totBoxX = rightCol - totBoxW;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("Sous-total HTVA", totBoxX, totY);
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(fmtCurrency(po.subtotal), rightCol, totY, { align: "right" });
  totY += 6;

  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("TVA", totBoxX, totY);
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(fmtCurrency(po.vat_amount), rightCol, totY, { align: "right" });
  totY += 5;

  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(0.5);
  doc.line(totBoxX, totY, rightCol, totY);
  totY += 7;

  drawRoundedRect(doc, totBoxX - 4, totY - 5.5, totBoxW + 4, 10, 2, ACCENT_LIGHT);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text("Total TTC", totBoxX, totY);
  doc.text(fmtCurrency(po.total), rightCol, totY, { align: "right" });

  // Notes
  totY += 16;
  if (po.notes) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    const noteLines = doc.splitTextToSize(`Remarques : ${po.notes}`, contentW);
    doc.text(noteLines, margin, totY);
    totY += noteLines.length * 4 + 4;
  }

  // Footer
  doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.rect(0, pageH - 8, pageW, 8, "F");

  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(255, 255, 255);
  doc.text("Bon de commande — Ce document ne constitue pas une facture", pageW / 2, pageH - 3, { align: "center" });

  doc.save(`${po.po_number}.pdf`);
}
