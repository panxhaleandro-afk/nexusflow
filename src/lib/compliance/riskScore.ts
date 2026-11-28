// AML risk-based assessment (Belgian law of 18 September 2017).
export type RiskLevel = "low" | "medium" | "high";

export type AmlQuestion = { key: string; label: string; weight: number; inverse?: boolean; forcesHigh?: boolean };

/** Yes = risk factor, except `inverse` questions where "No" is the risk. */
export const AML_QUESTIONS: AmlQuestion[] = [
  { key: "identity_verified", label: "Identité du client et des représentants vérifiée ?", weight: 2, inverse: true },
  { key: "ubo_verified", label: "Bénéficiaires effectifs (UBO) identifiés et vérifiés au registre ?", weight: 2, inverse: true },
  { key: "pep", label: "Le client ou un UBO est-il une personne politiquement exposée (PEP) ?", weight: 3, forcesHigh: true },
  { key: "high_risk_country", label: "Lien avec un pays à haut risque (liste UE / GAFI) ?", weight: 3, forcesHigh: true },
  { key: "sensitive_sector", label: "Secteur sensible (immobilier, horeca, construction, crypto, commerce de luxe…) ?", weight: 2 },
  { key: "cash_intensive", label: "Activité utilisant beaucoup d'espèces ?", weight: 2 },
  { key: "complex_structure", label: "Structure de détention complexe ou opaque ?", weight: 2 },
  { key: "non_face_to_face", label: "Relation entièrement à distance (jamais rencontré) ?", weight: 1 },
  { key: "unclear_funds", label: "Origine des fonds ou du patrimoine peu claire ?", weight: 3 },
  { key: "unusual_behaviour", label: "Opérations ou comportement inhabituels constatés ?", weight: 3 },
];

export type AmlAnswers = Record<string, boolean>;

export function computeScore(answers: AmlAnswers): number {
  return AML_QUESTIONS.reduce((s, q) => {
    const a = answers[q.key];
    if (a === undefined) return s;
    const risky = q.inverse ? !a : a;
    return s + (risky ? q.weight : 0);
  }, 0);
}

/** 0-3 low, 4-7 medium, 8+ high; PEP or high-risk country always high. */
export function riskLevelFor(answers: AmlAnswers): RiskLevel {
  if (AML_QUESTIONS.some((q) => q.forcesHigh && answers[q.key] === true)) return "high";
  const s = computeScore(answers);
  if (s >= 8) return "high";
  if (s >= 4) return "medium";
  return "low";
}

export type ReviewYears = Record<RiskLevel, number>;
export const DEFAULT_REVIEW_YEARS: ReviewYears = { high: 1, medium: 3, low: 5 };

export function nextReviewDate(from: Date, level: RiskLevel, years: ReviewYears = DEFAULT_REVIEW_YEARS): string {
  const d = new Date(Date.UTC(from.getFullYear(), from.getMonth(), from.getDate()));
  d.setUTCFullYear(d.getUTCFullYear() + years[level]);
  return d.toISOString().slice(0, 10);
}

export const REQUIRED_DOCUMENTS: Record<RiskLevel, string[]> = {
  low: ["Pièce d'identité du représentant", "Extrait registre UBO"],
  medium: ["Pièce d'identité du représentant", "Extrait registre UBO", "Preuve d'adresse"],
  high: ["Pièce d'identité du représentant", "Extrait registre UBO", "Preuve d'adresse", "Justificatif d'origine des fonds"],
};

export const needsPartnerApproval = (level: RiskLevel) => level === "high";

/** GDPR: answer a data-subject request within 30 days of receipt. */
export function gdprDueDate(requestDate: string): string {
  const d = new Date(requestDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 30);
  return d.toISOString().slice(0, 10);
}
