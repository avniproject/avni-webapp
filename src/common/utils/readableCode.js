// A code or key name in plain words: "RISK_ASSESSMENT" and "riskAssessment" both read "Risk assessment".
export const readableCode = (code) => {
  const words = String(code)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_.]+/g, " ")
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
