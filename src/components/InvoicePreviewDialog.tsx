import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import { generateInvoicePdf } from "@/lib/generateInvoicePdf";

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

export default function InvoicePreviewDialog({ open, onOpenChange, invoiceId, companyProfile }: InvoicePreviewDialogProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !invoiceId) return;

    let cancelled = false;
    const loadPreview = async () => {
      setLoading(true);
      setPdfUrl(null);
      try {
        const { supabase } = await import("@/integrations/supabase/client");
        const { data, error } = await supabase
          .from("invoices")
          .select("*, clients(company_name, vat_number, address, postal_code, city), invoice_lines(*)")
          .eq("id", invoiceId)
          .single();
        if (error) throw error;
        if (cancelled) return;

        setInvoiceData(data);
        const logoBase64 = companyProfile?.logo_url ? await fetchLogoBase64(companyProfile.logo_url) : null;
        if (cancelled) return;

        const blob = await generateInvoicePdf(data as any, { ...companyProfile, logoBase64 }, { returnBlob: true });
        if (!cancelled && blob) {
          const url = URL.createObjectURL(blob as Blob);
          setPdfUrl(url);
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
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
      setInvoiceData(null);
    }
    onOpenChange(isOpen);
  };

  const handleDownload = async () => {
    if (!invoiceData) return;
    const logoBase64 = companyProfile?.logo_url ? await fetchLogoBase64(companyProfile.logo_url) : null;
    await generateInvoicePdf(invoiceData as any, { ...companyProfile, logoBase64 });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-4xl h-[85vh] flex flex-col">
        <DialogHeader className="flex flex-row items-center justify-between shrink-0">
          <DialogTitle>Aperçu de la facture</DialogTitle>
          <Button onClick={handleDownload} disabled={!invoiceData} className="gap-2" size="sm">
            <Download className="h-4 w-4" /> Télécharger PDF
          </Button>
        </DialogHeader>
        <div ref={containerRef} className="flex-1 min-h-0 rounded-md border overflow-hidden bg-muted">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : pdfUrl ? (
            <embed src={pdfUrl} type="application/pdf" className="w-full h-full" />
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
