FROM node:26-alpine AS deps
WORKDIR /ui
COPY package.json package-lock.json ./
RUN npm ci

# Development target (used by docker-compose.override.yml): Vite dev server with
# hot module reload. The source is bind-mounted over /ui at runtime.
FROM deps AS dev
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM deps AS build
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /ui/dist /usr/share/nginx/html
EXPOSE 80
