# Construir a partir da raiz do repositório: docker build -f app/Dockerfile -t escalacao .
FROM node:22-alpine
WORKDIR /srv
COPY identidade-visual ./identidade-visual
COPY app ./app
RUN mkdir -p /dados && chown node /dados
USER node
ENV PORT=3000 BANCO=/dados/equipes.db
VOLUME /dados
EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "app/servidor.js"]
