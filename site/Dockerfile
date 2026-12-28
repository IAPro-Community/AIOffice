# Página do AIOffice (aioffice.iapro.club): arquivos estáticos servidos por nginx.
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html estilo.css app.js robots.txt favicon.png apple-touch-icon.png /usr/share/nginx/html/
COPY img/ /usr/share/nginx/html/img/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/saude || exit 1
