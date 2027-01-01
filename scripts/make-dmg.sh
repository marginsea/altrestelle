#!/bin/bash
# 两种芯片的 Mac 安装包：bash scripts/make-dmg.sh → dist/Reader-Mac-M.dmg、dist/Reader-Mac-Intel.dmg
set -euo pipefail; cd "$(dirname "$0")/.."; npx electron --version; v=$(node -p "require('electron/package.json').version"); mkdir -p dist
for a in arm64:M x64:Intel; do
  t=$(mktemp -d); node -e "require('@electron/get').downloadArtifact({version:'$v',platform:'darwin',arch:'${a%:*}',artifactName:'electron',checksums:require('electron/checksums.json')}).then((f)=>require('child_process').execFileSync('ditto',['-xk',f,'$t/e']))"
  READER_ELECTRON="$t/e/Electron.app" READER_OUT="$t/阅读器.app" npx electron scripts/make-app.js
  node -e "require('fs').writeFileSync('$t/d.json',JSON.stringify({title:'阅读器',background:'$PWD/docs/dmg.png','icon-size':96,window:{size:{width:640,height:520}},contents:[{x:170,y:170,type:'file',path:'$t/阅读器.app'},{x:470,y:170,type:'link',path:'/Applications'}]}))"
  rm -f "dist/Reader-Mac-${a#*:}.dmg"; npx --yes appdmg@0.6.6 "$t/d.json" "dist/Reader-Mac-${a#*:}.dmg"
done; ls -la dist
