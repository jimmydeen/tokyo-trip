# Tokyo trip planner (28–30 Dec 2026)

Runs as a plain web page with no build step.

## Start it
Double-click `start.command`, or run `python3 -m http.server 8800` in this folder and open http://localhost:8800.
Phones on the same Wi-Fi can open the second address the launcher prints.

## No Claude, no API key
On its own (the GitHub Pages site or a local copy) the planner uses no API key and no Claude credit.
Finding places matches against the planner's own list and offers Google Maps searches. The Claude buttons
only appear in the claude.ai version.

## Files
- `index.html`: page and styles
- `app.js`: the React app (htm, no build)
- `planner.js`: the scheduling engine (also runs in node)
- `data.js`: places, areas, weather, buzz scores
- `coords.js`: map coordinates per place (OpenStreetMap)
- `claude-shim.js`: switches the Claude features off when not inside claude.ai
