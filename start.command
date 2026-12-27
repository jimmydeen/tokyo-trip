#!/bin/bash
# Double-click to run the Tokyo planner on this Mac. Close this window to stop it.
cd "$(dirname "$0")"
PORT=8800
IP=$(ipconfig getifaddr en0 2>/dev/null)
echo "Tokyo planner running:"
echo "  On this Mac:            http://localhost:$PORT"
[ -n "$IP" ] && echo "  On a phone (same Wi-Fi): http://$IP:$PORT"
echo "Close this window to stop."
(sleep 1; open "http://localhost:$PORT") &
python3 -m http.server $PORT
