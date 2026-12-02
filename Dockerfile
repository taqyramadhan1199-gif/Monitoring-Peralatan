# Untuk hosting yang mengambil kode dari GitHub (Railway, Render, Koyeb, dll.)
FROM node:20-alpine
WORKDIR /app
COPY . .
ENV PORT=3000
EXPOSE 3000
# Simpan folder data di volume/disk hosting agar data tidak hilang saat deploy ulang
CMD ["node", "server.js"]
