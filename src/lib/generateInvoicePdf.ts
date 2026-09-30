import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";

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
  country?: string | null;
  default_vat_rate?: number | null;
  vat_registration_date?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  iban?: string | null;
  bic?: string | null;
  logoBase64?: string | null;
  accent_color?: string | null;
  secondary_color?: string | null;
  payment_terms?: string | null;
  late_penalty_text?: string | null;
  legal_mentions?: string | null;
  footer_text?: string | null;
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
  /** Custom document title, defaults to "FACTURE" */
  document_title?: string;
}

// --- Color helpers ---
type RGB = readonly [number, number, number];

function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ] as const;
}

const SLATE: RGB = [100, 116, 139];
const LIGHT_BG: RGB = [248, 250, 252];
const WARM_BG: RGB = [255, 251, 235];
const WHITE: RGB = [255, 255, 255];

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

function buildEpcPayload(seller: SellerInfo, amount: number, structComm: string): string | null {
  if (!seller.iban) return null;
  const iban = seller.iban.replace(/\s/g, "");
  const bic = seller.bic?.replace(/\s/g, "") || "";
  const name = (seller.company_name || "").slice(0, 70);
  const ref = structComm.replace(/\+/g, "").replace(/\//g, "");
  return [
    "BCD", "002", "1", "SCT",
    bic, name, iban,
    `EUR${amount.toFixed(2)}`, "", ref, "",
  ].join("\n");
}

async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, { width: 200, margin: 1, errorCorrectionLevel: "M" });
}

export async function generateInvoicePdf(invoice: InvoiceData, seller?: SellerInfo | null, options?: { returnBlob?: boolean }): Promise<Blob | void> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 20;
  const rightCol = pageW - margin;
  const contentW = rightCol - margin;
  const s = seller || {};

  // Dynamic colors from company profile
  const ACCENT: RGB = hexToRgb(s.accent_color || "#B8860B");
  const PRIMARY: RGB = hexToRgb(s.secondary_color || "#1E293B");
  const ACCENT_LIGHT: RGB = [
    Math.min(255, ACCENT[0] + Math.round((255 - ACCENT[0]) * 0.92)),
    Math.min(255, ACCENT[1] + Math.round((255 - ACCENT[1]) * 0.92)),
    Math.min(255, ACCENT[2] + Math.round((255 - ACCENT[2]) * 0.92)),
  ] as const;

  // ━━━ HEADER BAR ━━━
  // Subtle accent strip at very top
  doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.rect(0, 0, pageW, 3, "F");

  let y = 16;

  // ━━━ LOGO (left) + SELLER INFO (right) ━━━
  let logoBottomY = y;
  if (s.logoBase64) {
    try {
      const img = new Image();
      img.src = s.logoBase64;
      const natW = img.naturalWidth || 200;
      const natH = img.naturalHeight || 200;
      const maxW = 60, maxH = 40;
      const ratio = Math.min(maxW / natW, maxH / natH);
      const w = natW * ratio;
      const h = natH * ratio;
      doc.addImage(s.logoBase64, "PNG", margin, y, w, h);
      logoBottomY = y + h;
    } catch { /* skip */ }
  }

  // Seller details — right aligned
  let sellerY = y + 2;
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(s.company_name || "[Votre société]", rightCol, sellerY, { align: "right" });
  sellerY += 6;
  
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  const sellerLines: string[] = [];
  if (s.address) sellerLines.push(s.address);
  if (s.postal_code || s.city) sellerLines.push(`${s.postal_code || ""} ${s.city || ""}`.trim());
  const isAL = /alban/i.test(s.country || "");
  if (s.vat_number) sellerLines.push(`${isAL ? "NIPT" : "TVA"} : ${s.vat_number}`);
  if (s.default_vat_rate != null) sellerLines.push(`Taux TVA : ${s.default_vat_rate} %`);
  if (s.vat_registration_date) sellerLines.push(`Assujetti TVA depuis : ${new Date(s.vat_registration_date).toLocaleDateString("fr-BE")}`);
  if (s.phone) sellerLines.push(s.phone);
  if (s.email) sellerLines.push(s.email);
  
  sellerLines.forEach((line) => {
    doc.text(line, rightCol, sellerY, { align: "right" });
    sellerY += 4.5;
  });

  y = Math.max(logoBottomY + 6, sellerY + 2);

  // ━━━ DIVIDER ━━━
  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(0.6);
  doc.line(margin, y, rightCol, y);

  // ━━━ TITLE + INVOICE NUMBER ━━━
  y += 12;
  doc.setFontSize(26);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(invoice.document_title || "FACTURE", margin, y);

  // Invoice number — right aligned at same level
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.text(`N° ${invoice.invoice_number}`, rightCol, y, { align: "right" });

  // ━━━ CLIENT & METADATA — side by side ━━━
  y += 12;
  const gap = 10;
  const boxW = (contentW - gap) / 2;
  const boxPad = 7;

  // Measure client box height dynamically
  const clientLines: { text: string; bold: boolean; size: number }[] = [];
  const client = invoice.clients;
  if (client) {
    clientLines.push({ text: client.company_name, bold: true, size: 10.5 });
    if (client.address) clientLines.push({ text: client.address, bold: false, size: 8.5 });
    if (client.postal_code || client.city) clientLines.push({ text: `${client.postal_code ?? ""} ${client.city ?? ""}`.trim(), bold: false, size: 8.5 });
    if (client.vat_number) clientLines.push({ text: `TVA : ${client.vat_number}`, bold: true, size: 8.5 });
  }
  const clientBoxH = Math.max(36, boxPad + 5 + clientLines.length * 5.5 + boxPad);

  // Metadata items
  const metaItems: [string, string][] = [
    ["DATE D'ÉMISSION", fmtDate(invoice.issue_date)],
    ["DATE D'ÉCHÉANCE", fmtDate(invoice.due_date)],
  ];
  if (invoice.peppol_id) metaItems.push(["PEPPOL ID", invoice.peppol_id]);
  const metaBoxH = Math.max(clientBoxH, boxPad + metaItems.length * 12 + boxPad);
  const finalBoxH = Math.max(clientBoxH, metaBoxH);

  // Client box
  drawRoundedRect(doc, margin, y, boxW, finalBoxH, 2.5, LIGHT_BG, [226, 232, 240] as unknown as RGB);
  let cy = y + boxPad;
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("FACTURER À", margin + boxPad, cy);
  cy += 6;

  clientLines.forEach((cl) => {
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

  // ━━━ LINES TABLE ━━━
  y += finalBoxH + 12;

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
    styles: {
      fontSize: 9,
      cellPadding: { top: 4, bottom: 4, left: 5, right: 5 },
      lineColor: [230, 235, 241],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [PRIMARY[0], PRIMARY[1], PRIMARY[2]],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 8.5,
      cellPadding: { top: 5, bottom: 5, left: 5, right: 5 },
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "right", cellWidth: 22 },
      2: { halign: "right", cellWidth: 30 },
      3: { halign: "center", cellWidth: 18 },
      4: { halign: "right", cellWidth: 32 },
    },
    alternateRowStyles: { fillColor: [ACCENT_LIGHT[0], ACCENT_LIGHT[1], ACCENT_LIGHT[2]] },
    bodyStyles: { textColor: [PRIMARY[0], PRIMARY[1], PRIMARY[2]] },
  });

  // ━━━ TOTALS — right-aligned block ━━━
  const finalY = (doc as any).lastAutoTable?.finalY ?? y + 20;
  let totY = finalY + 8;
  const totBoxW = 80;
  const totBoxX = rightCol - totBoxW;

  // Subtotal
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("Sous-total HTVA", totBoxX, totY);
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(fmtCurrency(invoice.subtotal), rightCol, totY, { align: "right" });
  totY += 6;

  // VAT
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("TVA", totBoxX, totY);
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(fmtCurrency(invoice.vat_amount), rightCol, totY, { align: "right" });
  totY += 5;

  // Separator
  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(0.5);
  doc.line(totBoxX, totY, rightCol, totY);
  totY += 7;

  // Total TTC — highlighted
  drawRoundedRect(doc, totBoxX - 4, totY - 5.5, totBoxW + 4, 10, 2, ACCENT_LIGHT);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text("Total TTC", totBoxX, totY);
  doc.text(fmtCurrency(invoice.total), rightCol, totY, { align: "right" });

  // ━━━ PAYMENT BOX + QR CODE ━━━
  totY += 16;
  const structComm = generateStructuredCommunication(invoice.invoice_number);
  const hasQr = !!s.iban;
  const payBoxH = hasQr ? 34 : (s.iban ? 22 : 18);

  drawRoundedRect(doc, margin, totY - 6, contentW, payBoxH, 3, WARM_BG, [245, 228, 180] as unknown as RGB);

  // Structured communication
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("COMMUNICATION STRUCTURÉE", margin + boxPad, totY);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(structComm, margin + boxPad, totY + 8);

  // IBAN
  if (s.iban) {
    const ibanX = margin + 95;
    // Format IBAN with spaces every 4 characters for readability
    const formatIban = (raw: string) => raw.replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim();
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text("IBAN", ibanX, totY);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
    doc.text(formatIban(s.iban), ibanX, totY + 8);
    // BIC on a separate line below IBAN
    if (s.bic) {
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
      doc.text(`BIC: ${s.bic}`, ibanX, totY + 15);
    }
  }

  // EPC QR Code
  if (hasQr) {
    const epcPayload = buildEpcPayload(s, invoice.total, structComm);
    if (epcPayload) {
      try {
        const qrDataUrl = await generateQrDataUrl(epcPayload);
        const qrSize = 24;
        doc.addImage(qrDataUrl, "PNG", rightCol - qrSize - 2, totY - 4, qrSize, qrSize);
        doc.setFontSize(6);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
        doc.text("Scannez pour payer", rightCol - qrSize / 2 - 2, totY + qrSize - 1, { align: "center" });
      } catch { /* skip QR on error */ }
    }
  }

  // ━━━ NOTES ━━━
  totY += payBoxH + 8;
  if (invoice.notes) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    const noteLines = doc.splitTextToSize(`Remarques : ${invoice.notes}`, contentW);
    doc.text(noteLines, margin, totY);
    totY += noteLines.length * 4 + 4;
  }

  // ━━━ CONDITIONS & MENTIONS LÉGALES ━━━
  const paymentTerms = s.payment_terms || "Paiement à 30 jours à compter de la date de facture, sauf mention contraire.";
  const latePenalty = s.late_penalty_text || "En cas de retard de paiement, un intérêt de retard de 10% par an sera appliqué de plein droit et sans mise en demeure préalable, conformément à la loi du 2 août 2002 concernant la lutte contre le retard de paiement dans les transactions commerciales. Toute somme impayée à l'échéance sera en outre majorée d'une indemnité forfaitaire de 10% du montant dû, avec un minimum de 40,00 €, à titre de dommages et intérêts conventionnels.";
  const legalText = s.legal_mentions || "TVA belge — Assujetti soumis au régime normal de la TVA. Membre de l'ITAA — Institut des conseillers fiscaux et des experts-comptables. Facture conforme à la norme européenne EN 16931.";
  const footerLabel = s.footer_text || "Facture conforme EN 16931 — TVA belge applicable";

  // Build legal lines from configurable text
  const legalLines: string[] = [];
  if (paymentTerms.trim()) {
    legalLines.push("CONDITIONS DE PAIEMENT");
    doc.setFontSize(6.5);
    const ptWrapped = doc.splitTextToSize(paymentTerms, contentW) as string[];
    legalLines.push(...ptWrapped, "");
  }
  if (latePenalty.trim()) {
    legalLines.push("PÉNALITÉS DE RETARD");
    doc.setFontSize(6.5);
    const lpWrapped = doc.splitTextToSize(latePenalty, contentW) as string[];
    legalLines.push(...lpWrapped, "");
  }
  if (legalText.trim()) {
    legalLines.push("MENTIONS LÉGALES");
    doc.setFontSize(6.5);
    const lmWrapped = doc.splitTextToSize(legalText, contentW) as string[];
    legalLines.push(...lmWrapped);
  }

  // Check if we need a new page
  const legalBlockH = legalLines.length * 3.5 + 12;
  const footerH = 8;
  if (totY + legalBlockH + footerH > pageH - 4) {
    doc.addPage();
    totY = 20;
  }

  // Thin divider line
  doc.setDrawColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.setLineWidth(0.2);
  doc.line(margin, totY, rightCol, totY);
  totY += 6;

  legalLines.forEach((line) => {
    if (line === "") {
      totY += 2;
      return;
    }
    const isHeader = line === line.toUpperCase() && line.length > 3;
    doc.setFontSize(6.5);
    doc.setFont("helvetica", isHeader ? "bold" : "normal");
    doc.setTextColor(isHeader ? PRIMARY[0] : SLATE[0], isHeader ? PRIMARY[1] : SLATE[1], isHeader ? PRIMARY[2] : SLATE[2]);
    doc.text(line, margin, totY);
    totY += 3.5;
  });

  // ━━━ FOOTER ━━━
  doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.rect(0, pageH - 8, pageW, 8, "F");

  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(255, 255, 255);
  doc.text(footerLabel, pageW / 2, pageH - 3, { align: "center" });

  if (options?.returnBlob) {
    return doc.output("blob");
  }
  doc.save(`${invoice.invoice_number}.pdf`);
}
