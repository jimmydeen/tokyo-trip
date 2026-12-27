# Tokyo trip planner (28–30 Dec 2026)

Runs as a plain web page with no build step.

## Start it
Double-click `start.command`, or run `python3 -m http.server 8800` in this folder and open http://localhost:8800.
Phones on the same Wi-Fi can open the second address the launcher prints.

## Claude buttons
Outside claude.ai, the Claude buttons (Find places, top ideas, best spots nearby, weather refresh) ask once for an Anthropic API key.
The key is kept in that browser's local storage and sent only to api.anthropic.com. Change or remove it with the
"Claude API key" button at the bottom of the page. Calls use Claude Opus 5.5, with server-side refusal fallback on.

## Files
- `index.html`: page and styles
- `app.js`: the React app (htm, no build)
- `planner.js`: the scheduling engine (also runs in node)
- `data.js`: places, areas, weather, buzz scores
- `coords.js`: map coordinates per place (OpenStreetMap)
- `claude-shim.js`: connects the Claude buttons to the API when not inside claude.ai
