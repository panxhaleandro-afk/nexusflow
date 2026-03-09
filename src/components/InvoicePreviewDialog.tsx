import { useState } from "react";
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

export default function InvoicePreviewDialog({ open, onOpenChange, invoiceId, companyProfile }: InvoicePreviewDialogProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [invoiceData, setInvoiceData] = useState<any>(null);

  const loadPreview = async () => {
    if (!invoiceId) return;
    setLoading(true);
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data, error } = await supabase
        .from("invoices")
        .select("*, clients(company_name, vat_number, address, postal_code, city), invoice_lines(*)")
        .eq("id", invoiceId)
        .single();
      if (error) throw error;
      setInvoiceData(data);

      let logoBase64: string | null = null;
      if (companyProfile?.logo_url) {
        try {
          const resp = await fetch(companyProfile.logo_url);
          const blob = await resp.blob();
          logoBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
        } catch { /* skip */ }
      }

      const url = await generateInvoicePdf(data as any, { ...companyProfile, logoBase64 }, { returnBlobUrl: true });
      if (url) setPdfUrl(url as string);
    } catch (err) {
      console.error("Preview error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      loadPreview();
    } else {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
      setInvoiceData(null);
    }
    onOpenChange(isOpen);
  };

  const handleDownload = async () => {
    if (!invoiceData) return;
    let logoBase64: string | null = null;
    if (companyProfile?.logo_url) {
      try {
        const resp = await fetch(companyProfile.logo_url);
        const blob = await resp.blob();
        logoBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      } catch { /* skip */ }
    }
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
        <div className="flex-1 min-h-0 rounded-md border overflow-hidden bg-muted">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : pdfUrl ? (
            <iframe src={pdfUrl} className="w-full h-full" title="Aperçu facture" />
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
