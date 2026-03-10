import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Users, FileText, CalendarClock } from "lucide-react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { useClients } from "@/hooks/useClients";
import { useInvoices } from "@/hooks/useInvoices";
import { useDeadlines } from "@/hooks/useDeadlines";

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { data: clients } = useClients();
  const { data: invoices } = useInvoices();
  const { data: deadlines } = useDeadlines();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <>
      <Button
        variant="outline"
        className="relative h-9 w-full max-w-sm justify-start gap-2 text-muted-foreground text-sm"
        onClick={() => setOpen(true)}
      >
        <Search className="h-4 w-4" />
        <span className="hidden sm:inline">Rechercher…</span>
        <kbd className="pointer-events-none ml-auto hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
          <span className="text-xs">⌘</span>K
        </kbd>
      </Button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Rechercher clients, factures, deadlines…" />
        <CommandList>
          <CommandEmpty>Aucun résultat.</CommandEmpty>

          {clients && clients.length > 0 && (
            <CommandGroup heading="Clients">
              {clients.slice(0, 8).map((c) => (
                <CommandItem key={c.id} onSelect={() => go(`/clients/${c.id}`)}>
                  <Users className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>{c.company_name}</span>
                  {c.vat_number && (
                    <span className="ml-2 text-xs text-muted-foreground">{c.vat_number}</span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {invoices && invoices.length > 0 && (
            <CommandGroup heading="Factures">
              {invoices.slice(0, 8).map((inv: any) => (
                <CommandItem key={inv.id} onSelect={() => go("/invoices")}>
                  <FileText className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>{inv.invoice_number}</span>
                  {inv.clients?.company_name && (
                    <span className="ml-2 text-xs text-muted-foreground">{inv.clients.company_name}</span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {deadlines && deadlines.length > 0 && (
            <CommandGroup heading="Deadlines">
              {deadlines.slice(0, 8).map((d: any) => (
                <CommandItem key={d.id} onSelect={() => go("/deadlines")}>
                  <CalendarClock className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>{d.title}</span>
                  {d.clients?.company_name && (
                    <span className="ml-2 text-xs text-muted-foreground">{d.clients.company_name}</span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}
