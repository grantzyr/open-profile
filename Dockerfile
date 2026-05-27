FROM node:22

# Install bun as the package manager. Node stays as the runtime for Next.js
# (the `next` binary uses a node shebang), which is the most reliable combo on
# arm64.
RUN npm install -g bun

WORKDIR /app

# Install dependencies first for better layer caching
COPY package.json bun.lock* ./
RUN bun install

# Copy the rest of the application
COPY . .

EXPOSE 3000

# Bind to 0.0.0.0 so the dev server is reachable from the host
CMD ["bunx", "next", "dev", "-H", "0.0.0.0"]
