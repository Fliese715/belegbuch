// Für die Tests: „Weitere Einstellungen“ in der Datensicherung immer aufgeklappt,
// damit ältere Tests die Knöpfe darin (Passwort, Abgleich-Datei, GitHub …) direkt erreichen.
const pw = require('playwright');
const open = () => document.addEventListener('DOMContentLoaded', () => { const d = document.getElementById('backupMore'); if (d) d.open = true; });
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const b = await launch(...a), nc = b.newContext.bind(b);
  b.newContext = async (...c) => { const ctx = await nc(...c); await ctx.addInitScript(open); return ctx; };
  b.newPage = async (...c) => (await b.newContext(...c)).newPage();
  return b;
};
