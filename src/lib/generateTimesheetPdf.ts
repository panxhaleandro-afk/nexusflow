import { billingClientId, sourceDescription, type BillingClient } from "../../supabase/functions/_shared/billingClient";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface TimesheetEntry {
  date: string;
  description: string | null;
  duration_minutes: number;
  hourly_rate: number | null;
  billable: boolean;
  invoiced?: boolean | null;
  clients?: { company_name: string } | null;
  client_id?: string | null;
  client_mandates?: { mandate_type: string } | null;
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
  logoBase64?: string | null;
  accent_color?: string | null;
  secondary_color?: string | null;
  footer_text?: string | null;
}

interface Options {
  periodLabel: string;
  billingClients?: BillingClient[];
  /** When all entries belong to a single client, pass its name to title the document. */
  clientFilterName?: string | null;
  /** Optional human-readable summary of active filters (mandate, status...). */
  filtersLabel?: string | null;
}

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

const MANDATE_LABELS: Record<string, string> = {
  vat_returns: "TVA",
  income_tax: "IPP",
  corporate_tax: "ISoc",
  annual_accounts: "Comptes annuels",
  payroll: "Paie",
  bookkeeping: "Comptabilité",
  advisory: "Conseil",
  other: "Autre",
};

function fmtDate(d: string): string {
  const dt = new Date(d);
  return `${dt.getDate().toString().padStart(2, "0")}/${(dt.getMonth() + 1).toString().padStart(2, "0")}/${dt.getFullYear()}`;
}

function fmtCurrency(n: number): string {
  return `€ ${n.toFixed(2).replace(".", ",")}`;
}

function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h${m.toString().padStart(2, "0")}`;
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

export async function generateTimesheetPdf(
  entries: TimesheetEntry[],
  seller: SellerInfo | null | undefined,
  options: Options
): Promise<void> {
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
      const w = natW * ratio;
      const h = natH * ratio;
      doc.addImage(s.logoBase64, "PNG", margin, y, w, h);
      logoBottomY = y + h;
    } catch { /* skip */ }
  }

  // Seller info — right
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

  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(0.6);
  doc.line(margin, y, rightCol, y);

  // Title
  y += 12;
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text("RELEVÉ DE PRESTATIONS", margin, y);

  // Metadata box
  y += 8;
  const metaH = 18 + (options.filtersLabel ? 6 : 0) + (options.clientFilterName ? 6 : 0);
  drawRoundedRect(doc, margin, y, contentW, metaH, 2.5, LIGHT_BG, [226, 232, 240] as unknown as RGB);
  let my = y + 6;
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("PÉRIODE", margin + 6, my);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(options.periodLabel, margin + 35, my);
  my += 6;

  if (options.clientFilterName) {
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text("CLIENT", margin + 6, my);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
    doc.text(options.clientFilterName, margin + 35, my);
    my += 6;
  }

  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
  doc.text("ÉMIS LE", margin + 6, my);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text(fmtDate(new Date().toISOString()), margin + 35, my);

  if (options.filtersLabel) {
    my += 6;
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text("FILTRES", margin + 6, my);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
    doc.text(options.filtersLabel, margin + 35, my);
  }

  y += metaH + 8;

  // Group entries by client
  type Group = { name: string; rows: TimesheetEntry[]; totalMin: number; totalAmount: number };
  const groups: Record<string, Group> = {};
  for (const e of entries) {
    const key = e.client_id ? billingClientId(e.client_id, options.billingClients ?? []) : "__none";
    const name = options.billingClients?.find((c) => c.id === key)?.company_name || e.clients?.company_name || "Sans client";
    if (!groups[key]) groups[key] = { name, rows: [], totalMin: 0, totalAmount: 0 };
    groups[key].rows.push(e);
    groups[key].totalMin += e.duration_minutes || 0;
    if (e.billable && e.hourly_rate) {
      groups[key].totalAmount += (e.duration_minutes / 60) * e.hourly_rate;
    }
  }
  const groupList = Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));

  let grandMin = 0;
  let grandAmount = 0;

  for (const g of groupList) {
    // Group header
    if (y > pageH - 50) {
      doc.addPage();
      y = 20;
    }
    drawRoundedRect(doc, margin, y, contentW, 8, 1.5, [PRIMARY[0], PRIMARY[1], PRIMARY[2]] as unknown as RGB);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(255, 255, 255);
    doc.text(g.name, margin + 4, y + 5.5);
    doc.text(
      `${fmtDuration(g.totalMin)}  ·  ${fmtCurrency(g.totalAmount)}`,
      rightCol - 4,
      y + 5.5,
      { align: "right" }
    );
    y += 10;

    const sortedRows = [...g.rows].sort((a, b) => a.date.localeCompare(b.date));
    const body = sortedRows.map((e) => [
      fmtDate(e.date),
      e.client_id ? sourceDescription(e.description || "—", e.client_id, billingClientId(e.client_id, options.billingClients ?? []), options.billingClients ?? []) : e.description || "—",
      e.client_mandates ? MANDATE_LABELS[e.client_mandates.mandate_type] || e.client_mandates.mandate_type : "—",
      fmtDuration(e.duration_minutes),
      e.hourly_rate ? fmtCurrency(e.hourly_rate) : "—",
      e.billable && e.hourly_rate ? fmtCurrency((e.duration_minutes / 60) * e.hourly_rate) : "—",
      e.invoiced ? "Facturé" : e.billable ? "À facturer" : "Non fact.",
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Date", "Description", "Mandat", "Durée", "Taux", "Montant", "Statut"]],
      body,
      styles: {
        fontSize: 8.5,
        cellPadding: { top: 3, bottom: 3, left: 4, right: 4 },
        lineColor: [230, 235, 241],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: [LIGHT_BG[0], LIGHT_BG[1], LIGHT_BG[2]],
        textColor: [SLATE[0], SLATE[1], SLATE[2]],
        fontStyle: "bold",
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: "auto" },
        2: { cellWidth: 24 },
        3: { halign: "right", cellWidth: 18 },
        4: { halign: "right", cellWidth: 22 },
        5: { halign: "right", cellWidth: 24 },
        6: { halign: "center", cellWidth: 20 },
      },
      alternateRowStyles: { fillColor: [ACCENT_LIGHT[0], ACCENT_LIGHT[1], ACCENT_LIGHT[2]] },
      bodyStyles: { textColor: [PRIMARY[0], PRIMARY[1], PRIMARY[2]] },
    });

    y = ((doc as any).lastAutoTable?.finalY ?? y) + 8;
    grandMin += g.totalMin;
    grandAmount += g.totalAmount;
  }

  // Grand total
  if (y > pageH - 30) {
    doc.addPage();
    y = 20;
  }
  drawRoundedRect(doc, margin, y, contentW, 12, 2, ACCENT_LIGHT);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.text("TOTAL GÉNÉRAL", margin + 6, y + 7.5);
  doc.text(
    `${fmtDuration(grandMin)}     ${fmtCurrency(grandAmount)}`,
    rightCol - 6,
    y + 7.5,
    { align: "right" }
  );

  // Footer
  const footerLabel = s.footer_text || "Relevé de prestations généré automatiquement";
  doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.rect(0, pageH - 8, pageW, 8, "F");
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(255, 255, 255);
  doc.text(footerLabel, pageW / 2, pageH - 3, { align: "center" });

  const safeName = (options.clientFilterName || "prestations").replace(/[^a-z0-9-_]+/gi, "_");
  const today = new Date().toISOString().slice(0, 10);
  doc.save(`Releve_${safeName}_${today}.pdf`);
}
