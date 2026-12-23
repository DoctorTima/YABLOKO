#!/bin/sh
# Сборка интерактива: src/main.js → app.js (один файл, без import map — для старых iPhone и встроенных браузеров)
# Нужен Node.js. Один раз: npm i three@0.160.0 esbuild@0.24.0
npx esbuild src/main.js --bundle --minify --format=iife --target=es2019,safari13,chrome70,firefox68 --legal-comments=none --outfile=app.js
# Модели: после пересборки сжать — gzip -9 -k models/*.glb models/lite/*.glb (в репозитории только .glb.gz)
