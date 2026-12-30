#!/bin/bash
# Makes Boo.app in ~/Applications, with its own copy of the files it needs.
# Run it again after changing the code.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$HOME/Applications/Boo.app"
node="$(command -v node)"
"$node" -e 'if (Number(process.versions.node.split(".")[0]) < 24) { console.error("Boo needs Node 24 or newer."); process.exit(1); }'
"$node" "$here/../scripts/assemble.mjs"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$here/Boo.icns" "$app/Contents/Resources/Boo.icns"
files="$app/Contents/Resources/app"
mkdir -p "$files/worker"
ditto "$here" "$files/desk"
ditto "$here/../assets" "$files/assets"
cp "$here/../worker/index.js" "$files/worker/"
echo '{"type":"module"}' > "$files/package.json"
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Boo</string>
<key>CFBundleIdentifier</key><string>app.will-they-ghost-you.boo</string>
<key>CFBundleExecutable</key><string>Boo</string>
<key>CFBundleIconFile</key><string>Boo</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSUIElement</key><true/>
</dict></plist>
PLIST
cat > "$app/Contents/MacOS/Boo" <<RUN
#!/bin/bash
url="http://127.0.0.1:4280/"
log="\$HOME/Library/Application Support/Boo/boo.log"
mkdir -p "\$(dirname "\$log")"
if ! curl -s -o /dev/null "\$url"; then
  nohup "$node" "$files/desk/server.mjs" > "\$log" 2>&1 &
  for _ in \$(seq 50); do curl -s -o /dev/null "\$url" && break; sleep 0.1; done
fi
if ! curl -s -o /dev/null "\$url"; then
  osascript -e 'display alert "Boo did not start" message "Run npm run boo in the project folder again."'
  exit 1
fi
open -na "Google Chrome" --args --app="\$url" --window-size=1240,840 2>/dev/null || open "\$url"
RUN
chmod +x "$app/Contents/MacOS/Boo"
touch "$app"
echo "Made $app"
