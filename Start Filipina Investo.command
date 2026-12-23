#!/bin/zsh -l
# Double-click to start the app. Close this window to stop it.
cd "${0:A:h}" || exit 1
URL="http://localhost:3210"
if curl -s -o /dev/null "$URL"; then open "$URL"; exit 0; fi
[[ -d node_modules ]] || npm install || { echo "Installing failed. See the message above."; read -k1; exit 1; }
npm run build || { echo "Building failed. See the message above."; read -k1; exit 1; }
(until curl -s -o /dev/null "$URL"; do sleep 1; done; open "$URL") &
npm start
