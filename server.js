
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY;

app.set("trust proxy", 1);

const visits = [];

app.get("/", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="bs">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>IP Info Test</title>
    </head>
    <body style="background:#10131a;color:white;font-family:Arial;text-align:center;padding:50px">
      <h1>IP Info Test</h1>
      <p>Ova stranica evidentira javnu IP adresu radi testa.</p>
      <p>IP adresa se bilježi automatski prilikom otvaranja.</p>
      <p>Rezultat je dostupan administratoru testa.</p>
      <p id="status">Evidentiranje u toku...</p>

      <script>
        fetch("/record", { method: "POST" })
          .then(response => {
            document.getElementById("status").textContent =
              response.ok ? "Test završen." : "Greška pri testiranju.";
          })
          .catch(() => {
            document.getElementById("status").textContent =
              "Greška pri povezivanju.";
          });
      </script>
    </body>
    </html>
  `);
});

app.post("/record", (req, res) => {
  const ip = req.ip;

  visits.push({
    ip,
    time: new Date().toISOString()
  });

  res.sendStatus(204);
});

app.get("/admin", (req, res) => {
  if (!ADMIN_KEY || req.query.key !== ADMIN_KEY) {
    return res.status(403).send("Pristup odbijen");
  }

  res.json({
    total: visits.length,
    visits
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Server running on port " + PORT);
});
