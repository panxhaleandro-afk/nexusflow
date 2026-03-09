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

const SLATE: RGB = [71, 85, 105];
const LIGHT_BG: RGB = [248, 250, 252];
const WARM_BG: RGB = [253, 246, 227];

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

function drawRoundedRect(doc: jsPDF, x: number, y: number, w: number, h: number, r: number, fill: RGB) {
  doc.setFillColor(fill[0], fill[1], fill[2]);
  doc.roundedRect(x, y, w, h, r, r, "F");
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

export async function generateInvoicePdf(invoice: InvoiceData, seller?: SellerInfo | null, options?: { returnImageData?: boolean }): Promise<string[] | void> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 18;
  const rightCol = pageW - margin;
  const contentW = rightCol - margin;
  const s = seller || {};

  // Dynamic colors from company profile
  const ACCENT: RGB = hexToRgb(s.accent_color || "#B8860B");
  const PRIMARY: RGB = hexToRgb(s.secondary_color || "#1E293B");

  // ━━━ HEADER SECTION ━━━
  let y = 14;

  if (s.logoBase64) {
    try {
      const img = new Image();
      img.src = s.logoBase64;
      const maxW = 50, maxH = 30;
      const ratio = Math.min(maxW / (img.naturalWidth || 200), maxH / (img.naturalHeight || 100));
      const w = (img.naturalWidth || 200) * ratio;
      const h = (img.naturalHeight || 100) * ratio;
      doc.addImage(s.logoBase64, "PNG", margin, y - 2, w, h);
    } catch { /* skip */ }
  }

  let sellerY = y + 2;
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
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

  y = Math.max(y + 26, sellerY + 4);
  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(0.8);
  doc.line(margin, y, rightCol, y);

  // ━━━ TITLE ━━━
  y += 10;
  doc.setFontSize(28);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text("FACTURE", margin, y);

  y += 6;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.text(`N° ${invoice.invoice_number}`, margin, y);

  // ━━━ CLIENT & METADATA BOXES ━━━
  y += 10;
  const boxH = 32;
  const boxW = (contentW - 8) / 2;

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
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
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
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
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
      fillColor: [PRIMARY[0], PRIMARY[1], PRIMARY[2]],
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
    bodyStyles: { textColor: [PRIMARY[0], PRIMARY[1], PRIMARY[2]] },
  });

  // ━━━ TOTALS ━━━
  const finalY = (doc as any).lastAutoTable?.finalY ?? y + 20;
  let totY = finalY + 10;
  const totLabelX = rightCol - 60;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("Sous-total HTVA", totLabelX, totY);
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(fmtCurrency(invoice.subtotal), rightCol, totY, { align: "right" });
  totY += 6;

  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("TVA (21%)", totLabelX, totY);
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(fmtCurrency(invoice.vat_amount), rightCol, totY, { align: "right" });
  totY += 4;

  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(0.6);
  doc.line(totLabelX, totY, rightCol, totY);
  totY += 6;

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.text("Total TTC", totLabelX, totY);
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(fmtCurrency(invoice.total), rightCol, totY, { align: "right" });

  // ━━━ PAYMENT BOX + QR CODE ━━━
  totY += 14;
  const structComm = generateStructuredCommunication(invoice.invoice_number);
  const hasQr = !!s.iban;
  const payBoxH = hasQr ? 32 : (s.iban ? 20 : 16);

  drawRoundedRect(doc, margin, totY - 5, contentW, payBoxH, 3, WARM_BG);

  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("COMMUNICATION STRUCTURÉE", margin + 6, totY);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(structComm, margin + 6, totY + 7);

  if (s.iban) {
    const ibanX = margin + 90;
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text("IBAN", ibanX, totY);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
    doc.text(`${s.iban}${s.bic ? `  ·  BIC: ${s.bic}` : ""}`, ibanX, totY + 7);
  }

  // EPC QR Code
  if (hasQr) {
    const epcPayload = buildEpcPayload(s, invoice.total, structComm);
    if (epcPayload) {
      try {
        const qrDataUrl = await generateQrDataUrl(epcPayload);
        const qrSize = 25;
        doc.addImage(qrDataUrl, "PNG", rightCol - qrSize, totY - 4, qrSize, qrSize);
        doc.setFontSize(6);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
        doc.text("Scannez pour payer", rightCol - qrSize + qrSize / 2, totY + qrSize - 2, { align: "center" });
      } catch { /* skip QR on error */ }
    }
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

  const pageH = doc.internal.pageSize.getHeight();
  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(0.8);
  doc.line(margin, pageH - 10, rightCol, pageH - 10);

  if (options?.returnImageData) {
    const totalPages = doc.getNumberOfPages();
    const images: string[] = [];
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      const canvas = document.createElement("canvas");
      const scale = 2;
      const pw = doc.internal.pageSize.getWidth();
      const ph = doc.internal.pageSize.getHeight();
      canvas.width = pw * scale * 3.78;
      canvas.height = ph * scale * 3.78;
      // Use jsPDF's internal renderer
      const imgData = doc.output("datauristring");
      images.push(imgData);
    }
    return images;
  }
  doc.save(`${invoice.invoice_number}.pdf`);
}
