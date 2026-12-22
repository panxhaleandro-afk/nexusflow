import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { CheckCircle2, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import type { ClientView } from "../../supabase/functions/_shared/clientUpload";
import { asLang, formatDay, type Lang } from "../../supabase/functions/_shared/documentRequests";
import { MAX_UPLOAD, UPLOAD_ACCEPT } from "../../supabase/functions/_shared/uploadType";

const TEXTS = {
  fr: {
    title: "Documents à transmettre", intro: (firm: string, day: string) => `${firm} vous demande les documents ci-dessous, au plus tard le ${day}.`, formats: "PDF, photo, Word, Excel, CSV ou XML, 20 Mo maximum par fichier.",
    add: "Ajouter un fichier", more: "Ajouter un autre fichier", none: "Je n'ai pas ce document", why: "Une précision ? (facultatif)", confirm: "Confirmer", back: "Retour", busy: "Envoi en cours…",
    received: (n: number) => `${n} fichier${n > 1 ? "s" : ""} reçu${n > 1 ? "s" : ""}`, not_available: "Vous avez indiqué ne pas avoir ce document.", accepted: "Vérifié, merci.", again: "À nous renvoyer :",
    all: "Merci, nous avons une réponse pour chaque document. Vous pouvez fermer cette page.", complete: "Merci, nous avons tout reçu.", closed: "Ce lien n'est plus valable.", ask: "Contactez votre comptable pour recevoir un nouveau lien.", retry: "Réessayer", privacy: "Confidentialité",
    errors: { type: "Ce type de fichier n'est pas accepté. Envoyez un PDF, une photo ou un fichier Word (.docx) ou Excel (.xlsx) sans macros.", size: "Ce fichier dépasse 20 Mo.", full: "Le nombre maximum de fichiers est atteint. Contactez votre comptable.", accepted: "Ce document a déjà été vérifié.", server: "L'envoi n'a pas abouti. Vérifiez votre connexion et réessayez." },
  },
  nl: {
    title: "Documenten doorsturen", intro: (firm: string, day: string) => `${firm} vraagt u de onderstaande documenten, uiterlijk op ${day}.`, formats: "PDF, foto, Word, Excel, CSV of XML, maximaal 20 MB per bestand.",
    add: "Bestand toevoegen", more: "Nog een bestand toevoegen", none: "Ik heb dit document niet", why: "Wilt u iets toelichten? (optioneel)", confirm: "Bevestigen", back: "Terug", busy: "Bezig met verzenden…",
    received: (n: number) => `${n} bestand${n > 1 ? "en" : ""} ontvangen`, not_available: "U hebt aangegeven dat u dit document niet hebt.", accepted: "Nagekeken, bedankt.", again: "Graag opnieuw bezorgen:",
    all: "Bedankt, we hebben een antwoord voor elk document. U kunt deze pagina sluiten.", complete: "Bedankt, we hebben alles ontvangen.", closed: "Deze link is niet meer geldig.", ask: "Vraag uw accountant om een nieuwe link.", retry: "Opnieuw proberen", privacy: "Privacy",
    errors: { type: "Dit bestandstype wordt niet aanvaard. Stuur een PDF, een foto of een Word- (.docx) of Excel-bestand (.xlsx) zonder macro's.", size: "Dit bestand is groter dan 20 MB.", full: "Het maximale aantal bestanden is bereikt. Neem contact op met uw accountant.", accepted: "Dit document is al nagekeken.", server: "Het verzenden is niet gelukt. Controleer uw verbinding en probeer opnieuw." },
  },
  en: {
    title: "Send documents", intro: (firm: string, day: string) => `${firm} asks you for the documents below, by ${day}.`, formats: "PDF, photo, Word, Excel, CSV or XML, up to 20 MB per file.",
    add: "Add a file", more: "Add another file", none: "I do not have this document", why: "Anything to add? (optional)", confirm: "Confirm", back: "Back", busy: "Sending…",
    received: (n: number) => `${n} file${n > 1 ? "s" : ""} received`, not_available: "You told us you do not have this document.", accepted: "Checked, thank you.", again: "Please send again:",
    all: "Thank you, we have an answer for every document. You can close this page.", complete: "Thank you, we have received everything.", closed: "This link no longer works.", ask: "Ask your accountant for a new link.", retry: "Try again", privacy: "Privacy",
    errors: { type: "This type of file is not accepted. Send a PDF, a photo, or a Word (.docx) or Excel (.xlsx) file without macros.", size: "This file is larger than 20 MB.", full: "The maximum number of files has been reached. Contact your accountant.", accepted: "This document has already been checked.", server: "Sending failed. Check your connection and try again." },
  },
};
type Words = (typeof TEXTS)[Lang];
type OpenView = Extract<ClientView, { state: "open" }>;

/** The code the server answered with, or "server" when it could not be reached. */
async function call<T>(body: FormData | Record<string, unknown>): Promise<{ data: T } | { code: string }> {
  const { data, error } = await supabase.functions.invoke("client-upload", { body });
  return error ? { code: await functionErrorMessage(error) } : { data };
}

/** Opened by a client from an e-mail, without an account. It can only add files; nothing already sent can be read here.
 *  The address holds the key: never add usePageMeta or other tracking to this page. */
export default function ClientUpload() {
  const token = useLocation().hash.slice(1);
  const [view, setView] = useState<ClientView | "loading" | "unknown" | "offline">("loading");
  const lang = typeof view === "object" ? view.language : asLang(navigator.language.slice(0, 2)), w = TEXTS[lang];

  const load = useCallback(async () => {
    const r = await call<ClientView>({ action: "view", token });
    setView((old) => "data" in r ? r.data : r.code === "unknown" ? "unknown" : typeof old === "object" ? old : "offline");
  }, [token]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const robots = document.head.appendChild(Object.assign(document.createElement("meta"), { name: "robots", content: "noindex, nofollow" }));
    return () => robots.remove();
  }, []);
  useEffect(() => { document.title = w.title; document.documentElement.lang = lang; }, [w, lang]);

  if (view === "loading") return <Page><div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="…" /></div></Page>;
  if (view === "offline") return <Page><Message text={w.errors.server}><Button onClick={load}>{w.retry}</Button></Message></Page>;
  if (view === "unknown") return <Page><Message text={w.closed}><p className="text-muted-foreground">{w.ask}</p></Message></Page>;
  if (view.state !== "open") return <Page>{view.state === "complete" ? <Message done text={w.complete} /> : <Message text={w.closed}><p className="text-muted-foreground">{w.ask}</p></Message>}</Page>;

  return (
    <Page>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{w.title}</h1>
        <p>{w.intro(view.firm, formatDay(view.dueDate, lang))}</p>
        <p className="text-sm text-muted-foreground">{w.formats}</p>
      </header>
      <ul className="space-y-3">{view.items.map((item) => <Item key={item.id} item={item} token={token} w={w} reload={load} />)}</ul>
      {view.items.every((i) => i.status !== "missing") && <p role="status" className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" /> {w.all}</p>}
      <footer><a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground underline underline-offset-2">{w.privacy}</a></footer>
    </Page>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => <main className="min-h-screen bg-muted/30 px-4 py-8"><div className="mx-auto max-w-2xl space-y-6">{children}</div></main>;
const Message = ({ text, done, children }: { text: string; done?: boolean; children?: React.ReactNode }) => (
  <Card><CardContent className="flex flex-col items-center gap-3 p-8 text-center">
    {done && <CheckCircle2 className="h-8 w-8 text-emerald-700" />}<h1 className="text-lg font-medium">{text}</h1>{children}
  </CardContent></Card>
);

function Item({ item, token, w, reload }: { item: OpenView["items"][number]; token: string; w: Words; reload: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const explain = (code: string) => code in w.errors ? w.errors[code as keyof Words["errors"]] : w.errors.server;

  /** One after the other, so a file that fails does not stop the rest. */
  const run = async (jobs: { name?: string; go: () => ReturnType<typeof call> }[]) => {
    setBusy(true);
    setErrors([]);
    for (const job of jobs) {
      const r = await job.go();
      if ("code" in r) setErrors((e) => [...e, job.name ? `${job.name} : ${explain(r.code)}` : explain(r.code)]);
    }
    await reload();
    setBusy(false);
  };
  const upload = (files: File[]) => run(files.map((file) => ({
    name: file.name,
    go: async () => {
      if (file.size > MAX_UPLOAD) return { code: "size" };
      const form = new FormData();
      form.append("token", token); form.append("itemId", item.id); form.append("file", file);
      return call(form);
    },
  })));

  return (
    <li><Card><CardContent className="space-y-3 p-4">
      <div>
        <p className="break-words font-medium">{item.label}</p>
        {item.status === "missing" && item.note && <p className="break-words text-sm">{w.again} {item.note}</p>}
        {item.status === "accepted" ? <p className="text-sm text-emerald-700">{w.accepted}</p>
          : item.status === "not_available" ? <p className="text-sm text-muted-foreground">{w.not_available}</p>
          : item.status === "received" && <p className="text-sm text-emerald-700">{w.received(item.files)}</p>}
      </div>
      {item.status !== "accepted" && (asking ? (
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault();
          const note = String(new FormData(e.currentTarget).get("note"));
          await run([{ go: () => call({ action: "none", token, itemId: item.id, note }) }]);
          setAsking(false);
        }}>
          <Input name="note" autoFocus maxLength={500} aria-label={w.why} placeholder={w.why} />
          <div className="flex gap-2"><Button type="submit" disabled={busy}>{w.confirm}</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => setAsking(false)}>{w.back}</Button></div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant={item.status === "missing" ? "default" : "outline"} className="gap-2" disabled={busy} aria-label={`${item.status === "received" ? w.more : w.add} : ${item.label}`} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {busy ? w.busy : item.status === "received" ? w.more : w.add}
          </Button>
          <input ref={input} type="file" multiple accept={UPLOAD_ACCEPT} className="hidden" aria-label={item.label} onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; if (files.length) upload(files); }} />
          {item.status === "missing" && <Button variant="ghost" disabled={busy} aria-label={`${w.none} : ${item.label}`} onClick={() => setAsking(true)}>{w.none}</Button>}
        </div>
      ))}
      {errors.length > 0 && <ul role="alert" className="space-y-1 text-sm text-destructive">{errors.map((e) => <li key={e} className="break-words">{e}</li>)}</ul>}
    </CardContent></Card></li>
  );
}
