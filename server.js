
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

app.get("/", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="bs">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>IP Info Test</title>
      <style>
        body {
          background: #10131a;
          color: white;
          font-family: Arial;
          text-align: center;
          padding: 60px 15px;
        }
        .card {
          background: #202633;
          padding: 30px;
          border-radius: 15px;
          max-width: 400px;
          margin: auto;
        }
        .ip {
          color: #63a8ff;
          font-size: 25px;
          font-weight: bold;
        }
      </style>
    </head>
    <body>
      <div class="card">
        <h1>IP Info Test</h1>
        <p>Ova stranica prikazuje tvoju javnu IP adresu.</p>
        <p class="ip">${escapeHtml(req.ip || "Nije dostupna")}</p>
        <p>IP se ne pohranjuje.</p>
      </div>
    </body>
    </html>
  `);
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

app.listen(PORT, "0.0.0.0", () => {
  console.log("Server pokrenut na portu " + PORT);
});
