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

/**
 * Generate a structured communication (+++RRR/RRRR/RRRCC+++)
 * based on invoice number digits, with mod-97 check.
 */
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

export function generateInvoicePdf(invoice: InvoiceData, seller?: SellerInfo | null) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 20;
  const rightCol = pageW - margin;
  const s = seller || {};

  // --- Logo ---
  let headerY = 18;
  if (s.logoBase64) {
    try {
      doc.addImage(s.logoBase64, "PNG", margin, 10, 30, 15);
      headerY = 30;
    } catch { /* skip if image fails */ }
  }

  // --- Header ---
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("FACTURE", margin, headerY + 7);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 100, 100);
  doc.text(`N° ${invoice.invoice_number}`, margin, headerY + 14);
  doc.setTextColor(0, 0, 0);

  // --- Seller info (top-right) ---
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Émetteur", rightCol, 18, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setTextColor(80, 80, 80);
  let sellerY = 23;
  doc.text(s.company_name || "[Votre société]", rightCol, sellerY, { align: "right" });
  sellerY += 4;
  if (s.address) { doc.text(s.address, rightCol, sellerY, { align: "right" }); sellerY += 4; }
  if (s.postal_code || s.city) {
    doc.text(`${s.postal_code || ""} ${s.city || ""}`.trim(), rightCol, sellerY, { align: "right" });
    sellerY += 4;
  }
  if (s.vat_number) { doc.text(`TVA : ${s.vat_number}`, rightCol, sellerY, { align: "right" }); sellerY += 4; }
  if (s.phone) { doc.text(s.phone, rightCol, sellerY, { align: "right" }); sellerY += 4; }
  if (s.email) { doc.text(s.email, rightCol, sellerY, { align: "right" }); sellerY += 4; }
  doc.setTextColor(0, 0, 0);

  // --- Divider ---
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, 38, rightCol, 38);

  // --- Client block ---
  let y = 45;
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Client", margin, y);
  doc.setFont("helvetica", "normal");
  y += 5;

  const client = invoice.clients;
  if (client) {
    doc.setFontSize(10);
    doc.text(client.company_name, margin, y);
    y += 4.5;
    if (client.address) { doc.text(client.address, margin, y); y += 4.5; }
    if (client.postal_code || client.city) {
      doc.text(`${client.postal_code ?? ""} ${client.city ?? ""}`.trim(), margin, y);
      y += 4.5;
    }
    if (client.vat_number) {
      doc.setFont("helvetica", "bold");
      doc.text(`N° TVA : ${client.vat_number}`, margin, y);
      doc.setFont("helvetica", "normal");
      y += 4.5;
    }
  }

  // --- Invoice metadata (right side) ---
  const metaY = 45;
  doc.setFontSize(9);
  const metaLines = [
    ["Date d'émission", fmtDate(invoice.issue_date)],
    ["Date d'échéance", fmtDate(invoice.due_date)],
  ];
  if (invoice.peppol_id) {
    metaLines.push(["Peppol ID", invoice.peppol_id]);
  }
  metaLines.forEach(([label, value], i) => {
    const ly = metaY + i * 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text(label, rightCol - 40, ly);
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.text(value, rightCol, ly, { align: "right" });
  });

  // --- Lines table ---
  y = Math.max(y, metaY + metaLines.length * 5) + 10;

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
    head: [["Description", "Qté", "Prix unit.", "TVA", "Total HTVA"]],
    body: tableBody,
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: {
      fillColor: [45, 55, 72],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "right", cellWidth: 18 },
      2: { halign: "right", cellWidth: 25 },
      3: { halign: "right", cellWidth: 18 },
      4: { halign: "right", cellWidth: 28 },
    },
    alternateRowStyles: { fillColor: [248, 249, 250] },
  });

  // --- Totals ---
  const finalY = (doc as any).lastAutoTable?.finalY ?? y + 20;
  let totY = finalY + 8;
  const totX = rightCol - 55;

  const totals = [
    ["Sous-total HTVA", fmtCurrency(invoice.subtotal)],
    ["TVA (21%)", fmtCurrency(invoice.vat_amount)],
  ];
  doc.setFontSize(9);
  totals.forEach(([label, val]) => {
    doc.setFont("helvetica", "normal");
    doc.text(label, totX, totY);
    doc.text(val, rightCol, totY, { align: "right" });
    totY += 5;
  });

  // Total TTC
  doc.setDrawColor(45, 55, 72);
  doc.setLineWidth(0.5);
  doc.line(totX, totY - 1, rightCol, totY - 1);
  totY += 3;
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Total TTC", totX, totY);
  doc.text(fmtCurrency(invoice.total), rightCol, totY, { align: "right" });

  // --- Payment info & Structured communication ---
  totY += 12;
  const structComm = generateStructuredCommunication(invoice.invoice_number);
  const boxH = (s.iban ? 22 : 16);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(margin, totY - 5, rightCol - margin * 2 + 20, boxH, 2, 2, "F");

  doc.setFont("helvetica", "bold");
  doc.text("Communication structurée :", margin + 4, totY + 1);
  doc.setFontSize(11);
  doc.text(structComm, margin + 4, totY + 7);

  if (s.iban) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("IBAN :", margin + 100, totY + 1);
    doc.setFont("helvetica", "normal");
    doc.text(`${s.iban}${s.bic ? `  (BIC: ${s.bic})` : ""}`, margin + 112, totY + 1);
  }

  // --- EN 16931 reference & notes ---
  totY += 22;
  if (invoice.notes) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(100, 100, 100);
    doc.text(`Remarques : ${invoice.notes}`, margin, totY);
    totY += 6;
  }

  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(150, 150, 150);
  doc.text("Facture conforme EN 16931 — TVA belge applicable", margin, totY);

  // --- Save ---
  doc.save(`${invoice.invoice_number}.pdf`);
}
