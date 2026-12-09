# Recipe Builder for Dokploy (Build Type: Dockerfile). Serves the app on port 8787.
# Set ANTHROPIC_API_KEY and SITE_PASSWORD in Dokploy's Environment tab.
FROM node:22-slim
# Reel imports: zsh runs importer/fetch.sh, ffmpeg makes frames, yt-dlp downloads.
# whisper isn't included, so imports read the caption and video frames but not the spoken audio.
RUN apt-get update && apt-get install -y --no-install-recommends zsh ffmpeg python3 curl ca-certificates \
 && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
 && chmod a+rx /usr/local/bin/yt-dlp && apt-get purge -y curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server/package.json server/package-lock.json server/
RUN cd server && npm ci --omit=dev
COPY app app
COPY importer/fetch.sh importer/
COPY data/photos data/photos
COPY server server
ENV HOST=0.0.0.0 PORT=8787 NODE_ENV=production
EXPOSE 8787
# Saved data and new photos live in /app/server/state: mount a volume there so redeploys keep them
CMD ["node", "server/server.mjs"]
