#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"; then
  echo "Install Node.js 24 or newer, then reopen this launcher."
  read -r "?Press Return to close."
  exit 1
fi
url="http://127.0.0.1:4180"
if curl --silent --fail "$url/" | grep -q "Krishna Alang Project"; then
  open "$url/"
  echo "The website is already running."
  exit 0
fi
echo "Admin access is at $url/#admin"
echo "Find the private password in data/local-password.txt inside this folder."
echo "Keep this window open while using the site. Press Control-C to stop it."
(sleep 2 && open "$url/") &
exec node server.js
