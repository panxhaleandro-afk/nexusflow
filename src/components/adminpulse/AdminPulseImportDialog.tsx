import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Upload, Loader2, Download, CheckCircle2 } from "lucide-react";
import Papa from "papaparse";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { FIELDS, autoMapping, previewRows, readSource, text, type ImportKind, type Source, type MatchClient } from "@/lib/adminpulse/import";
import type { Json } from "@/integrations/supabase/types";

type Result = { record: number; status: "created" | "updated" | "skipped" | "error"; message?: string; target_id?: string };
const TITLES: Record<ImportKind, string> = { clients: "Clients", time: "Prestations", history: "Notes historiques" };
function downloadReport(rows: Result[]) {
  const csv = Papa.unparse(rows.map(r => ({ Ligne: r.record, Résultat: r.status === "created" ? "Importée" : r.status === "updated" ? "Mise à jour" : r.status === "skipped" ? "Conservée / déjà importée" : "Rejetée", Détail: r.message ?? "" })), { delimiter: ";", escapeFormulae: true });
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = "rapport-import-adminpulse.csv"; a.click(); URL.revokeObjectURL(url);
}
export default function AdminPulseImportDialog() {
  const { user } = useAuth();
  const { isFreemium } = useSubscription();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<Source | null>(null);
  const [sheet, setSheet] = useState("");
  const [headerRow, setHeaderRow] = useState(1);
  const [kind, setKind] = useState<ImportKind>("clients");
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [unit, setUnit] = useState<"hours" | "minutes" | "excel">("hours");
  const [update, setUpdate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState<"mapping" | "review" | "result">("mapping");
  const [results, setResults] = useState<Result[]>([]);
  const [progress, setProgress] = useState(0);
  const { data: context, isFetching: loadingContext, error: contextError } = useQuery({
    queryKey: ["adminpulse-context", user?.id], enabled: open && !!user,
    queryFn: async () => {
      const clients: MatchClient[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("clients").select("id, company_name, vat_number, company_number").order("id").range(from, from + 999);
        if (error) throw error;
        clients.push(...data); if (data.length < 1000) break;
      }
      const sourceClients: Record<string, string> = {};
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("adminpulse_import_records").select("source_id, client_id").eq("kind", "clients").order("id").range(from, from + 999);
        if (error) throw error;
        for (const row of data) if (row.source_id) sourceClients[row.source_id] = row.client_id;
        if (data.length < 1000) break;
      }
      return { clients, sourceClients };
    },
  });
  const { data: runs = [], refetch: refetchRuns } = useQuery({
    queryKey: ["adminpulse-runs", user?.id], enabled: open && !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("adminpulse_import_runs").select("id, file_name, kind, report, created_at").order("created_at", { ascending: false }).limit(10);
      if (error) throw error; return data;
    },
  });
  const grid = source?.sheets[sheet] ?? [];
  const header = grid[headerRow - 1] ?? [];
  const preview = useMemo(() => {
    if (!source) return { rows: [], error: "" };
    try {
      return { rows: previewRows(grid, mapping, kind, { headerRow, unit, hash: source.hash, sheet, clients: context?.clients ?? [], sourceClients: context?.sourceClients ?? {}, update }), error: "" };
    } catch (e) { return { rows: [], error: e instanceof Error ? e.message : "Fichier invalide" }; }
  }, [source, grid, mapping, kind, headerRow, unit, context, sheet, update]);
  const valid = preview.rows.filter(r => !r.errors.length);
  const invalid = preview.rows.length - valid.length;
  const newClients = new Set(valid.filter(r => r.action === "Créer").map(r => String(r.values.vat_number || r.values.company_number || r.values.company_name).toLowerCase())).size;
  const limitReached = kind === "clients" && isFreemium && (context?.clients.length ?? 0) + newClients > 2;
  const counts = { created: results.filter(r => r.status === "created").length, updated: results.filter(r => r.status === "updated").length, skipped: results.filter(r => r.status === "skipped").length, error: results.filter(r => r.status === "error").length };
  const configure = (nextKind: ImportKind, nextSheet: string, nextHeader: number, nextSource = source) => {
    setKind(nextKind); setSheet(nextSheet); setHeaderRow(nextHeader);
    setMapping(autoMapping(nextSource?.sheets[nextSheet]?.[nextHeader - 1] ?? [], nextKind));
    setStage("mapping"); setResults([]); setError("");
  };
  const load = async (file: File) => {
    setReading(true); setError("");
    try {
      const data = await readSource(file);
      const name = Object.keys(data.sheets)[0];
      if (!name) throw new Error("Le fichier ne contient aucune feuille.");
      const row = data.sheets[name].findIndex(r => r.some(c => text(c)));
      if (row < 0) throw new Error("Le fichier est vide.");
      setSource(data); configure(kind, name, row + 1, data);
    } catch (e) { setSource(null); setError(e instanceof Error ? e.message : "Lecture impossible"); }
    finally { setReading(false); }
  };
  const confirm = async () => {
    if (!source || busy || !valid.length || loadingContext || limitReached) return;
    setBusy(true); setProgress(0); setError("");
    const all: Result[] = preview.rows.filter(r => r.errors.length).map(r => ({ record: r.record, status: "error", message: r.errors.join(" ; ") }));
    let attempted = 0;
    try {
      for (let i = 0; i < valid.length; i += 200) {
        const batch = valid.slice(i, i + 200);
        const { data, error } = await supabase.rpc("import_adminpulse", { _kind: kind, _file_name: source.fileName, _update_existing: update, _rows: batch.map(r => ({ record: r.record, values: r.values, source_key: r.source_key })) as Json });
        if (error) throw new Error(error.message);
        all.push(...(data as unknown as Result[]));
        attempted += batch.length;
        setProgress(Math.round(attempted / valid.length * 100));
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Import interrompu";
      setError(`Import interrompu : ${message}. Les lots déjà enregistrés sont conservés ; vous pouvez réessayer sans les dupliquer.`);
      for (const r of valid.slice(attempted)) all.push({ record: r.record, status: "error", message: "Non importée : " + message });
    } finally {
      setResults(all.sort((a, b) => a.record - b.record)); setStage("result"); setBusy(false);
      for (const key of ["clients", "time_entries", "client_notes", "adminpulse-context", "adminpulse-runs"]) await queryClient.invalidateQueries({ queryKey: [key] });
      await refetchRuns();
    }
  };
  return <Dialog open={open} onOpenChange={value => { if (!busy && !reading) setOpen(value); }}>
    <DialogTrigger asChild><Button variant="outline" className="gap-2"><FileSpreadsheet className="h-4 w-4" />Importer AdminPulse</Button></DialogTrigger>
    <DialogContent className="max-w-5xl max-h-[92dvh] w-[calc(100%-2rem)] overflow-y-auto" onInteractOutside={e => { if (busy) e.preventDefault(); }} onEscapeKeyDown={e => { if (busy) e.preventDefault(); }}>
      <DialogHeader><DialogTitle>Importer depuis AdminPulse</DialogTitle><DialogDescription>Clients · Prestations · Notes historiques</DialogDescription></DialogHeader>
      {stage !== "result" && <>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="import-kind">Données à importer</Label><Select value={kind} onValueChange={v => configure(v as ImportKind, sheet, headerRow)} disabled={busy || reading}><SelectTrigger id="import-kind"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(TITLES).map(([k, title]) => <SelectItem key={k} value={k}>{title}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label htmlFor="adminpulse-file">Fichier Excel ou CSV (10 Mo max.)</Label><Input id="adminpulse-file" type="file" accept=".xlsx,.csv" disabled={busy || reading} onChange={e => { const file = e.target.files?.[0]; if (file) void load(file); e.target.value = ""; }} /></div>
        </div>
        {reading && <p role="status" className="flex gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Lecture du fichier…</p>}
        {source && <>
          <p className="text-sm font-medium break-words">{source.fileName}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="import-sheet">Feuille</Label><Select value={sheet} onValueChange={v => configure(kind, v, headerRow)} disabled={busy}><SelectTrigger id="import-sheet"><SelectValue /></SelectTrigger><SelectContent>{Object.keys(source.sheets).map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="header-row">Ligne d’en-tête</Label><Input id="header-row" type="number" min={1} max={Math.min(grid.length, 50)} value={headerRow} disabled={busy} onChange={e => configure(kind, sheet, Math.max(1, Number(e.target.value)))} /></div>
            {kind === "time" && <div className="space-y-2"><Label htmlFor="duration-unit">Unité de la durée</Label><Select value={unit} onValueChange={v => { setUnit(v as typeof unit); setStage("mapping"); }} disabled={busy}><SelectTrigger id="duration-unit"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="hours">Heures décimales / HH:MM</SelectItem><SelectItem value="minutes">Minutes / HH:MM</SelectItem><SelectItem value="excel">Fraction de jour Excel</SelectItem></SelectContent></Select></div>}
          </div>
          {kind === "clients" && <div className="flex items-center gap-2"><Checkbox id="update-existing" checked={update} onCheckedChange={v => { setUpdate(v === true); setStage("mapping"); }} disabled={busy} /><Label htmlFor="update-existing">Mettre à jour les clients existants (champs non vides uniquement)</Label></div>}
          {stage === "mapping" && <div className="grid gap-x-5 gap-y-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-3">
            {FIELDS[kind].map(f => <div key={f.key} className="space-y-1"><Label htmlFor={`map-${f.key}`}>{f.label}{f.required ? " *" : ""}</Label><Select value={mapping[f.key] === undefined ? "none" : String(mapping[f.key])} onValueChange={v => setMapping(old => { const next = { ...old }; if (v === "none") delete next[f.key]; else next[f.key] = Number(v); return next; })}><SelectTrigger id={`map-${f.key}`} className="min-w-0"><SelectValue placeholder="Ne pas importer" /></SelectTrigger><SelectContent><SelectItem value="none">Ne pas importer</SelectItem>{header.map((h, index) => <SelectItem key={index} value={String(index)}>{index + 1}. {text(h) || "Sans titre"}</SelectItem>)}</SelectContent></Select></div>)}
          </div>}
          {kind === "time" && <p className="text-sm text-muted-foreground">Les prestations importées restent à valider. Les heures déjà facturées sont conservées comme historique ; aucune facture n’est créée. Le collaborateur d’origine figure dans la description.</p>}
          {preview.error ? <p role="alert" className="text-sm text-destructive">{preview.error}</p> : <>
            <div className="flex flex-wrap gap-4 text-sm border-t pt-4"><span><strong>{preview.rows.length}</strong> lignes détectées</span><span><strong>{valid.length}</strong> valides</span><span className={invalid ? "text-destructive" : "text-muted-foreground"}><strong>{invalid}</strong> rejetées</span>{kind === "clients" && <span><strong>{newClients}</strong> nouveaux clients</span>}</div>
            <div className="max-h-64 overflow-auto border rounded-md"><Table><TableHeader><TableRow><TableHead>Ligne</TableHead><TableHead>Client</TableHead><TableHead>{kind === "clients" ? "TVA / BCE" : "Données"}</TableHead><TableHead>Résultat prévu</TableHead></TableRow></TableHeader><TableBody>{preview.rows.slice(0, 50).map(r => <TableRow key={r.record}><TableCell>{r.record}</TableCell><TableCell className="max-w-48 break-words">{String(r.values.company_name || r.values.client_ref || "—")}</TableCell><TableCell className="max-w-64 whitespace-normal break-words">{kind === "clients" ? String(r.values.vat_number || r.values.company_number || "—") : kind === "time" ? `${r.values.date ?? "—"} · ${r.values.duration_minutes ?? "—"} min · ${r.values.invoiced ? "Déjà facturée" : "Non facturée"}` : String(r.values.content ?? "")}</TableCell><TableCell className="max-w-64 whitespace-normal break-words"><span className={r.errors.length ? "text-destructive" : "text-foreground"}>{r.errors.join(" ; ") || r.action}</span>{r.warnings.length > 0 && <p className="text-xs text-muted-foreground">{r.warnings.join(" ; ")}</p>}</TableCell></TableRow>)}</TableBody></Table></div>
            {preview.rows.length > 50 && <p className="text-xs text-muted-foreground">Aperçu : 50 lignes sur {preview.rows.length}. Le rapport inclura toutes les lignes.</p>}
          </>}
          {limitReached && <p role="alert" className="text-destructive text-sm">L’import dépasse la limite de 2 clients de l’offre gratuite.</p>}
          {stage === "review" && <div className="border-t pt-4 space-y-2"><h3 className="font-semibold">Confirmer l’import</h3><p className="text-sm">{valid.length} lignes valides seront traitées ; {invalid} lignes invalides seront ignorées.{update && kind === "clients" ? " Les champs non vides remplaceront ceux des fiches existantes." : " Les fiches clients existantes seront conservées."}</p></div>}
          {busy && <div role="status" className="space-y-2"><Progress value={progress} /><p className="text-sm">Import en cours… {progress} %</p></div>}
          <div className="flex flex-wrap justify-end gap-2">{stage === "review" && <Button variant="outline" disabled={busy} onClick={() => setStage("mapping")}>Modifier les colonnes</Button>}<Button disabled={!valid.length || !!preview.error || busy || loadingContext || !!contextError || limitReached} onClick={() => stage === "review" ? void confirm() : setStage("review")} className="gap-2">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{busy ? "Import en cours" : stage === "review" ? `Confirmer ${valid.length} lignes` : "Vérifier avant import"}</Button></div>
        </>}
      </>}
      {(error || contextError) && <p role="alert" className="text-sm text-destructive break-words">{error || "Impossible de charger les clients et l’historique des imports."}</p>}
      {stage === "result" && <section className="space-y-4" aria-label="Bilan de l’import"><h3 className="font-semibold flex items-center gap-2"><CheckCircle2 className="h-5 w-5" />Import terminé</h3><div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm"><p><strong className="block text-2xl">{counts.created}</strong>Importées</p><p><strong className="block text-2xl">{counts.updated}</strong>Mises à jour</p><p><strong className="block text-2xl">{counts.skipped}</strong>Conservées / déjà importées</p><p><strong className="block text-2xl">{counts.error}</strong>Rejetées</p></div>
        {counts.error > 0 && <div className="max-h-48 overflow-y-auto text-sm space-y-2">{results.filter(r => r.status === "error").map(r => <p key={r.record} className="text-destructive">Ligne {r.record} : {r.message}</p>)}</div>}
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => downloadReport(results)} className="gap-2"><Download className="h-4 w-4" />Télécharger le rapport</Button><Button onClick={() => { setSource(null); setResults([]); setError(""); setStage("mapping"); }}>Importer un autre fichier</Button></div>
      </section>}
      {!source && runs.length > 0 && <section className="border-t pt-4"><h3 className="text-sm font-semibold mb-2">Derniers imports</h3><div className="space-y-3">{runs.map(run => { const report = run.report as unknown as Result[]; const saved = report.filter(r => r.status === "created" || r.status === "updated").length; return <div key={run.id} className="flex items-center justify-between gap-3 text-sm"><div className="min-w-0"><p className="font-medium break-words">{run.file_name}</p><p className="text-muted-foreground">{TITLES[run.kind as ImportKind]} · {new Date(run.created_at).toLocaleString("fr-BE")} · {saved}/{report.length} enregistrées</p></div><Button size="icon" variant="ghost" aria-label={`Télécharger le rapport ${run.file_name}`} title="Télécharger le rapport" onClick={() => downloadReport(report)}><Download className="h-4 w-4" /></Button></div>; })}</div></section>}
    </DialogContent>
  </Dialog>;
}
