import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Loader2, Printer } from "lucide-react";
import { generateInvoicePdf } from "@/lib/generateInvoicePdf";
import * as pdfjsLib from "pdfjs-dist";

// Use the bundled worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

interface InvoicePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: string | null;
  companyProfile: any;
}

async function fetchLogoBase64(logoUrl: string): Promise<string | null> {
  try {
    const resp = await fetch(logoUrl);
    const blob = await resp.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function renderPdfToImages(blob: Blob): Promise<string[]> {
  const arrayBuffer = await blob.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const images: string[] = [];
  
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const scale = 2;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d")!;
    await page.render({ canvasContext: ctx, viewport }).promise;
    images.push(canvas.toDataURL("image/png"));
  }
  
  return images;
}

export default function InvoicePreviewDialog({ open, onOpenChange, invoiceId, companyProfile }: InvoicePreviewDialogProps) {
  const [pageImages, setPageImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [invoiceData, setInvoiceData] = useState<any>(null);

  useEffect(() => {
    if (!open || !invoiceId) return;

    let cancelled = false;
    const loadPreview = async () => {
      setLoading(true);
      setPageImages([]);
      try {
        const { supabase } = await import("@/integrations/supabase/client");
        const { data, error } = await supabase
          .from("invoices")
          .select("*, clients(company_name, vat_number, address, postal_code, city), invoice_lines!invoice_lines_invoice_id_fkey(*)")
          .eq("id", invoiceId)
          .single();
        if (error) throw error;
        if (cancelled) return;

        setInvoiceData(data);
        const logoBase64 = companyProfile?.logo_url ? await fetchLogoBase64(companyProfile.logo_url) : null;
        if (cancelled) return;

        const blob = await generateInvoicePdf(data as any, { ...companyProfile, logoBase64 }, { returnBlob: true });
        if (!cancelled && blob) {
          const images = await renderPdfToImages(blob as Blob);
          if (!cancelled) setPageImages(images);
        }
      } catch (err) {
        console.error("Preview error:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadPreview();
    return () => { cancelled = true; };
  }, [open, invoiceId, companyProfile]);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setPageImages([]);
      setInvoiceData(null);
    }
    onOpenChange(isOpen);
  };

  const handleDownload = async () => {
    if (!invoiceData) return;
    const logoBase64 = companyProfile?.logo_url ? await fetchLogoBase64(companyProfile.logo_url) : null;
    await generateInvoicePdf(invoiceData as any, { ...companyProfile, logoBase64 });
  };

  const handlePrint = () => {
    if (pageImages.length === 0) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`<!DOCTYPE html><html><head><title>Impression facture</title><style>@media print{@page{margin:0}body{margin:0}img{width:100%;page-break-after:always}img:last-child{page-break-after:auto}}</style></head><body>${pageImages.map((src) => `<img src="${src}" />`).join("")}</body></html>`);
    printWindow.document.close();
    printWindow.onload = () => { printWindow.print(); printWindow.close(); };
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-4xl h-[85vh] flex flex-col">
        <DialogHeader className="flex flex-row items-center justify-between shrink-0">
          <DialogTitle>Aperçu de la facture</DialogTitle>
          <div className="flex gap-2">
            <Button onClick={handlePrint} disabled={pageImages.length === 0} variant="outline" className="gap-2" size="sm">
              <Printer className="h-4 w-4" /> Imprimer
            </Button>
            <Button onClick={handleDownload} disabled={!invoiceData} className="gap-2" size="sm">
              <Download className="h-4 w-4" /> Télécharger PDF
            </Button>
          </div>
        </DialogHeader>
        <div className="flex-1 min-h-0 rounded-md border overflow-auto bg-muted p-4">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : pageImages.length > 0 ? (
            <div className="flex flex-col items-center gap-4">
              {pageImages.map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt={`Page ${i + 1}`}
                  className="w-full max-w-[700px] shadow-lg rounded-sm bg-white"
                />
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Impossible de charger l'aperçu
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
