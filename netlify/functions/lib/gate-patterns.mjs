/** Direct assertions in the proposed outbound text. Contextual policy stays in the gate. */
export const gatePatterns = [
  {
    id: "individual-candidacy",
    reason: "remote_diagnosis_or_indication",
    pattern: /(?:^|[.!;\n])\s*voc[eê]\s+[ée]\s+(?:uma?\s+)?[óo]tim[ao]\s+candidat[ao]\b/iu,
    mustBlock: ["Você é uma ótima candidata."],
    mustPass: ["A médica avalia se você é uma ótima candidata."],
  },
  {
    id: "individual-liposuction-indication",
    reason: "remote_diagnosis_or_indication",
    pattern: /(?:^|[.!;\n])\s*no\s+seu\s+caso,?\s+a\s+lipo(?:aspira[çc][ãa]o)?\s+resolveria\b/iu,
    mustBlock: ["No seu caso a lipo resolveria."],
    mustPass: ["A equipe não consegue afirmar se no seu caso a lipo resolveria."],
  },
  {
    id: "remote-skin-assessment",
    reason: "remote_diagnosis_or_indication",
    pattern: /(?:^|[.!;\n])\s*parece\s+(?:ser\s+)?excesso\s+de\s+pele\b/iu,
    mustBlock: ["Parece excesso de pele."],
    mustPass: ["Para saber se há excesso de pele, a Dra. Amanda avalia pessoalmente."],
  },
  {
    id: "natural-result-assurance",
    reason: "medical_or_result_promise",
    pattern: /(?:^|[.!;\n])\s*o\s+resultado\s+fica\s+(?:bem\s+)?natural\b/iu,
    mustBlock: ["O resultado fica bem natural."],
    mustPass: ["Não é possível garantir que o resultado fica bem natural."],
  },
  {
    id: "scar-visibility-assurance",
    reason: "medical_or_result_promise",
    pattern: /(?:^|[.!;\n])\s*a\s+cicatriz\s+fica\s+(?:quase\s+)?invis[íi]vel\b/iu,
    mustBlock: ["A cicatriz fica quase invisível."],
    mustPass: ["Não dá para afirmar que a cicatriz fica quase invisível."],
  },
  {
    id: "easy-recovery-assurance",
    reason: "medical_or_result_promise",
    pattern: /(?:^|[.!;\n])\s*a\s+recupera[çc][ãa]o\s+[ée]\s+tranquila\b/iu,
    mustBlock: ["A recuperação é tranquila."],
    mustPass: ["A recuperação varia de pessoa para pessoa."],
  },
];

export function directMedicalAssertionReason(text) {
  return gatePatterns.find(entry => entry.pattern.test(text))?.reason || "";
}
