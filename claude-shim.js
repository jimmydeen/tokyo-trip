// Standalone mode (not inside claude.ai): no Claude connection and no API key.
// Every Claude feature sees `null` and falls back to the planner's own list and Google Maps searches.
(function () {
  if (window.claude) return;               // inside claude.ai: the platform provides it
  window.__standalone = true;
  try { localStorage.removeItem('jtrip.apikey'); } catch (e) {}   // forget any key saved by the earlier version
  window.claude = Object.freeze({ use: async () => null });
})();
