import { buildUblInvoice } from "../../../supabase/functions/_shared/ublInvoice";
import type { UblInvoiceData } from "./types";

/** Download the UBL XML as a file */
export function downloadUblXml(data: UblInvoiceData): void {
  const xml = buildUblInvoice(data);
  const blob = new Blob([xml], { type: "application/xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${data.invoiceNumber}_UBL.xml`;
  a.click();
  URL.revokeObjectURL(url);
}
