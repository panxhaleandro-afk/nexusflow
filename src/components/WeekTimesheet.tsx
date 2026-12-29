import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useFirmScope } from "@/hooks/useFirm";
import { useTimeEntries } from "@/hooks/useTimeEntries";
import { useUserRole } from "@/hooks/useUserRole";
import { formatMinutes, weekDays, weekGrid } from "@/lib/myWork";
import { canApproveTime } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { addDays } from "../../supabase/functions/_shared/recurrence";

/** Clients by day. A click on a cell adds time for that client and day. */
export default function WeekTimesheet({ onAdd }: { onAdd: (date: string, clientId: string) => void }) {
  const { user } = useAuth();
  const { peers } = useFirmScope();
  const { data: role } = useUserRole();
  const today = format(new Date(), "yyyy-MM-dd");
  const [date, setDate] = useState(today);
  const [person, setPerson] = useState("me");
  const days = useMemo(() => weekDays(date), [date]);
  const { data = [], isLoading, error } = useTimeEntries({ from: days[0], to: days[6] });
  const grid = weekGrid(data.filter((e) => person === "all" || e.created_by === (person === "me" ? user?.id : person)), days);
  // Time is always logged for the signed-in user, so another person's week is read-only.
  const canAdd = person === "me";
  const label = (day: string, pattern: string) => format(parseISO(day), pattern, { locale: fr });

  const cell = (day: string, clientId: string, name: string, minutes: number) => canAdd ? (
    <button
      type="button" onClick={() => onAdd(day, clientId)} aria-label={`Ajouter du temps : ${name}, ${label(day, "EEEE d MMMM")}${minutes ? `, déjà ${formatMinutes(minutes)}` : ""}`}
      className="group flex h-10 w-full items-center justify-center rounded font-mono text-sm hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {minutes ? formatMinutes(minutes) : <Plus className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-primary" />}
    </button>
  ) : <span className="font-mono text-sm">{minutes ? formatMinutes(minutes) : "—"}</span>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Semaine précédente" onClick={() => setDate(addDays(date, -7))}><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" onClick={() => setDate(today)} disabled={days.includes(today)}>Cette semaine</Button>
        <Button variant="outline" size="icon" aria-label="Semaine suivante" onClick={() => setDate(addDays(date, 7))}><ChevronRight className="h-4 w-4" /></Button>
        <h2 className="text-sm font-medium">{label(days[0], "d MMMM")} – {label(days[6], "d MMMM yyyy")}</h2>
        {canApproveTime(role) && peers.length > 1 && (
          <Select value={person} onValueChange={setPerson}>
            <SelectTrigger className="ml-auto w-48" aria-label="Personne"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="me">Moi</SelectItem>
              {peers.filter((p) => p.id !== user?.id).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              <SelectItem value="all">Tout le cabinet</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>
      {error ? <p className="py-8 text-center text-sm text-destructive">Les heures de cette semaine n'ont pas pu être chargées.</p> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className={cn("w-full min-w-[760px] text-sm", isLoading && "opacity-50")} aria-busy={isLoading}>
            <thead><tr className="border-b text-muted-foreground">
              <th scope="col" className="p-2 text-left font-medium">Client</th>
              {days.map((day) => <th key={day} scope="col" className={cn("w-20 p-2 text-center font-medium", day === today && "bg-primary/5 text-primary")}>{label(day, "EEE d")}</th>)}
              <th scope="col" className="w-24 p-2 text-right font-medium">Total</th>
            </tr></thead>
            <tbody>
              {grid.rows.map((row) => (
                <tr key={row.clientId ?? "none"} className="border-b">
                  <th scope="row" className="max-w-52 truncate p-2 text-left font-normal">{row.name}</th>
                  {days.map((day, i) => <td key={day} className={cn("p-0.5 text-center", day === today && "bg-primary/5")}>{cell(day, row.clientId ?? "", row.name, row.minutes[i])}</td>)}
                  <td className="p-2 text-right font-mono font-medium">{formatMinutes(row.total)}</td>
                </tr>
              ))}
              {canAdd && (
                <tr className="border-b">
                  <th scope="row" className="p-2 text-left font-normal text-muted-foreground">Autre client…</th>
                  {days.map((day) => <td key={day} className={cn("p-0.5 text-center", day === today && "bg-primary/5")}>{cell(day, "", "autre client", 0)}</td>)}
                  <td />
                </tr>
              )}
            </tbody>
            <tfoot><tr>
              <th scope="row" className="p-2 text-left font-medium">Total</th>
              {grid.totals.map((minutes, i) => <td key={days[i]} className={cn("p-2 text-center font-mono font-medium", days[i] === today && "bg-primary/5")}>{minutes ? formatMinutes(minutes) : "—"}</td>)}
              <td className="p-2 text-right font-mono font-bold">{formatMinutes(grid.total)}</td>
            </tr></tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
