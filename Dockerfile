FROM node:20-alpine

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy source code
COPY src ./src
COPY public ./public
COPY .env ./

# Expose port
EXPOSE 5000

# Set environment
ENV NODE_ENV=production
ENV PORT=5000

# Create data directory for SQLite
RUN mkdir -p data

# Start the server
CMD ["node", "src/server-lite.js"]
