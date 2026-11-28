import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { AML_QUESTIONS } from "./riskScore";

export type RegisterRow = {
  client: string;
  date: string;
  assessor: string;
  risk: string;
  score: number | null;
  nextReview: string | null;
  approved: string;
  answers: Record<string, boolean>;
  notes: string | null;
};

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-BE") : "—");
const yesKeys = (a: Record<string, boolean>) =>
  AML_QUESTIONS.filter((q) => (q.inverse ? a[q.key] === false : a[q.key] === true)).map((q) => q.key).join(", ");

export function exportRegisterCsv(rows: RegisterRow[]) {
  const head = ["Client", "Date", "Évaluateur", "Risque", "Score", "Prochaine revue", "Validation", "Facteurs de risque", "Notes"];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [head, ...rows.map((r) => [r.client, r.date, r.assessor, r.risk, r.score ?? "", r.nextReview ?? "", r.approved, yesKeys(r.answers), r.notes ?? ""])]
    .map((l) => l.map(esc).join(";")).join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  download(blob, `registre-aml-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportRegisterPdf(rows: RegisterRow[], firmName?: string | null) {
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(16);
  doc.text("Registre des évaluations AML", 14, 16);
  doc.setFontSize(9);
  doc.text(`${firmName ? firmName + " — " : ""}Édité le ${new Date().toLocaleDateString("fr-BE")} — Loi du 18/09/2017`, 14, 22);
  autoTable(doc, {
    startY: 28,
    head: [["Client", "Date", "Évaluateur", "Risque", "Score", "Prochaine revue", "Validation", "Facteurs de risque", "Notes"]],
    body: rows.map((r) => [r.client, fmt(r.date), r.assessor, r.risk, r.score ?? "", fmt(r.nextReview), r.approved, yesKeys(r.answers), r.notes ?? ""]),
    styles: { fontSize: 7 },
    headStyles: { fillColor: [40, 40, 40] },
  });
  download(doc.output("blob"), `registre-aml-${new Date().toISOString().slice(0, 10)}.pdf`);
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
