#!/bin/sh
# Сборка игры: исходник src/main.js → app.js (одним файлом, без внешних библиотек и import map — для iOS 16 и старых Android)
# Нужен Node.js. Один раз: npm i three@0.160.0 esbuild@0.24.0
npx esbuild src/main.js --bundle --minify --format=iife --target=es2019,safari13,chrome70,firefox68 --legal-comments=none --outfile=app.js
