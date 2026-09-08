# Erin web app — LOCAL DEVELOPMENT image.
#
# This intentionally is not a production build. It installs dependencies once
# at image-build time, then relies on a bind mount (see docker-compose.yml)
# to bring in live source so `next dev` hot-reloads on host edits. The image
# only needs to survive up to the point npm install finishes; everything
# after that comes from the mount.

FROM node:22-bookworm-slim

WORKDIR /app

# Install dependencies first so this layer is cached across source edits.
# package-lock.json is tracked (see .gitignore's note), so `npm ci` gives a
# reproducible install matching it.
COPY package.json package-lock.json ./
RUN npm ci

# Copy the rest of the source for the initial image (overwritten by the bind
# mount at runtime, but this keeps `docker build` alone a usable image too,
# e.g. for `docker compose run --rm web npm run lint`).
COPY . .

EXPOSE 3000

# -H 0.0.0.0: `next dev` binds to localhost by default, which is unreachable
# from outside the container (i.e. from the host) without this.
CMD ["npm", "run", "dev", "--", "-H", "0.0.0.0"]
