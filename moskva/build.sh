#!/bin/sh
# Сборка объёмного двора на обложке: src/hero.js → hero.js (одним файлом, без внешних библиотек и import map — для iOS 16 и старых Android)
# Нужен Node.js. Один раз: npm i three@0.160.0 esbuild@0.24.0
npx esbuild src/hero.js --bundle --minify --format=iife --target=es2019,safari13 --legal-comments=none --outfile=hero.js
