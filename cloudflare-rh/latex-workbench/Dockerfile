# Independent build; never deploy this image or its large assets through RHMath Pages.
FROM node:24.13.1-bookworm AS build
WORKDIR /src
RUN git init && git remote add origin https://github.com/TeXlyre/texlyre.git && git fetch --depth=1 origin 697759981a2a7291fdd3855ea6e09cc6ca5c7723 && git checkout --detach FETCH_HEAD && test "$(git rev-parse HEAD)" = "697759981a2a7291fdd3855ea6e09cc6ca5c7723"
# Archive verified against the SHA-256 supplied by the pinned upstream GitHub release.
RUN mkdir -p public/core && curl --fail --location --retry 3 --output /tmp/busytex.tar.gz https://github.com/TeXlyre/texlyre-busytex/releases/download/assets-v1.4.1/busytex-assets.tar.gz && echo '4f63731fe4ec9238d877846074ab424350add6f6e956944def389e6752d2c78b  /tmp/busytex.tar.gz' | sha256sum -c - && tar -xzf /tmp/busytex.tar.gz -C public/core && rm /tmp/busytex.tar.gz && test -d public/core/busytex && test -n "$(find public/core/busytex -type f -name '*.wasm' -print -quit)"
RUN npm ci && TEXLYRE_INCLUDE_OPTIONAL=1 npm run build:prod
# Verify each served file against the hash-verified upstream extraction.
# One pinned inventory drives byte identity, WASM headers and HTTP acceptance.
RUN test -f dist/index.html && test -f dist/sw.js
COPY versions.json runtime-provenance.mjs package-inventory.mjs /tmp/rhmath-runtime-provenance/
COPY quick/publication-coverage.mjs /tmp/rhmath-runtime-provenance/quick/publication-coverage.mjs
RUN node /tmp/rhmath-runtime-provenance/runtime-provenance.mjs public/core/busytex dist/core/busytex /tmp/rhmath-runtime-provenance/versions.json
COPY quick/ /src/rhmath-quick/
ARG RHMATH_LONG_COMPILE=0
ARG RHMATH_CHINESE_OVERLAY=0
RUN node /src/rhmath-quick/test-publication-coverage.mjs && node /src/rhmath-quick/test-policy.mjs && node /src/rhmath-quick/test-zip.mjs && node /src/rhmath-quick/test-project-import.mjs && node /src/rhmath-quick/test-persistence.mjs && node /src/rhmath-quick/test-synctex.mjs && node /src/rhmath-quick/test-busytex-contract.mjs && node /src/rhmath-quick/test-compile-cache.mjs && node /src/rhmath-quick/test-pdf-navigation.mjs && node /src/rhmath-quick/test-project-profile.mjs && node /src/rhmath-quick/test-project-search.mjs && VITE_RHMATH_CHINESE_OVERLAY="$RHMATH_CHINESE_OVERLAY" RHMATH_LONG_COMPILE="$RHMATH_LONG_COMPILE" npx --no-install vite build rhmath-quick --config /src/rhmath-quick/vite.config.mjs --base=/texlyre/rhmath-quick/ --outDir=/src/dist/rhmath-quick && test -f /src/dist/rhmath-quick/index.html
RUN npx --no-install vite build rhmath-quick --config /src/rhmath-quick/bridge-vite.config.mjs --base=/texlyre/rhmath-bridge/ --outDir=/src/dist/rhmath-bridge && test -f /src/dist/rhmath-bridge/bridge.html
RUN mkdir -p /src/dist/rhmath-quick/pdf-assets && cp -r node_modules/pdfjs-dist/cmaps node_modules/pdfjs-dist/iccs node_modules/pdfjs-dist/standard_fonts node_modules/pdfjs-dist/wasm /src/dist/rhmath-quick/pdf-assets/ && cp node_modules/pdfjs-dist/LICENSE /src/dist/rhmath-quick/pdf-assets/LICENSE
RUN node /src/rhmath-quick/test-preview-assets.mjs && node /src/rhmath-quick/preview-assets.mjs /src/dist/rhmath-quick
RUN tar -czf /tmp/rhmath-quick-source.tar.gz -C /src rhmath-quick
# Preserve upstream corresponding source and license rather than copying AGPL code into RHMath.
RUN git archive --format=tar.gz --prefix=texlyre-0.14.1/ HEAD > /tmp/texlyre-source.tar.gz && cp LICENSE /tmp/texlyre-LICENSE
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist/ /usr/share/nginx/html/texlyre/
COPY --from=build /tmp/texlyre-source.tar.gz /usr/share/nginx/html/texlyre-source.tar.gz
COPY --from=build /tmp/texlyre-LICENSE /usr/share/nginx/html/texlyre-LICENSE.txt
COPY SOURCE.txt /usr/share/nginx/html/texlyre-source.txt
COPY --from=build /tmp/rhmath-quick-source.tar.gz /usr/share/nginx/html/rhmath-quick-source.tar.gz
