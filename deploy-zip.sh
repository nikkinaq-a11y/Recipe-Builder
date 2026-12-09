#!/bin/zsh
# Builds deploy/recipe-builder.zip for Dokploy (General -> Drop, Build Type: Dockerfile).
set -euo pipefail
cd "${0:A:h}"
rm -rf deploy && mkdir -p deploy/stage/{server,importer,data}
cp Dockerfile .dockerignore deploy/stage/
cp -R app deploy/stage/app
cp importer/fetch.sh deploy/stage/importer/
cp -R data/photos deploy/stage/data/photos
cp server/{package.json,package-lock.json,server.mjs,ai.mjs,importer.mjs,runtime.js,seed.json} deploy/stage/server/
find deploy/stage -name .DS_Store -delete
chmod -R a+r deploy/stage
(cd deploy/stage && zip -qr ../recipe-builder.zip .)
rm -rf deploy/stage
ls -lh deploy/recipe-builder.zip
