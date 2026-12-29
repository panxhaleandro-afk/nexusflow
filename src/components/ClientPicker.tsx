import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Client choice with search. An empty value means no client. */
export default function ClientPicker({ value, onChange, clients, className }: {
  value: string;
  onChange: (clientId: string) => void;
  clients: { id: string; company_name: string }[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = clients.find((c) => c.id === value);
  const choose = (id: string) => { onChange(id); setOpen(false); };
  return (
    // `modal` keeps the list scrollable inside a dialog.
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={open} aria-label={`Client : ${selected?.company_name ?? "aucun"}`} className={cn("w-full justify-between font-normal", !selected && "text-muted-foreground", className)}>
          <span className="truncate">{selected?.company_name ?? "Choisir un client"}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Rechercher un client…" />
          <CommandList>
            <CommandEmpty>Aucun client trouvé.</CommandEmpty>
            <CommandItem value="Sans client" onSelect={() => choose("")}>Sans client</CommandItem>
            {clients.map((c) => (
              <CommandItem key={c.id} value={`${c.company_name} ${c.id}`} onSelect={() => choose(c.id)}>
                <Check className={cn("mr-2 h-4 w-4 shrink-0", c.id === value ? "opacity-100" : "opacity-0")} />
                {c.company_name}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
