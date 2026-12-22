FROM node:20-alpine
WORKDIR /workspace
COPY package.json ./
COPY apps/web/package.json apps/web/package.json
RUN npm install --ignore-scripts
COPY . .
WORKDIR /workspace/apps/web
RUN npx prisma generate
EXPOSE 3000
CMD ["npm","run","dev","-w","apps/web"]
