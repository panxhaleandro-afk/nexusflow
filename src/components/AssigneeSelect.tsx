import { UserRound } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFirmScope } from "@/hooks/useFirm";
import { cn } from "@/lib/utils";

/** Who does the work. Nothing to choose, so nothing shown, for someone who works alone. */
export default function AssigneeSelect({ value, createdBy, onChange, className }: {
  value: string;
  /** Author of an existing item: only the author or a firm manager can hand it over. */
  createdBy?: string;
  onChange: (userId: string) => void;
  className?: string;
}) {
  const { peers, nameOf, manages } = useFirmScope();
  if (peers.length < 2) return null;
  const options = peers.some((p) => p.id === value) || !value ? peers : [...peers, { id: value, name: nameOf(value) }];
  return (
    <Select value={value} onValueChange={onChange} disabled={!!createdBy && !manages(createdBy)}>
      <SelectTrigger className={cn("h-8 w-36 text-xs", className)} aria-label="Responsable">
        <UserRound className="mr-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="flex-1 truncate text-left"><SelectValue placeholder="Responsable" /></span>
      </SelectTrigger>
      <SelectContent>{options.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
    </Select>
  );
}
