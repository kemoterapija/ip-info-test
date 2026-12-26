
const express = require("express");
const net = require("net");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY;

app.use(express.json({ limit: "2kb" }));

const visits = [];

app.get("/", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="bs">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>IP Test</title>
<style>
body {
  background:#10131a;
  color:white;
  font-family:Arial;
  text-align:center;
  padding:50px 15px;
}
.card {
  background:#202633;
  max-width:420px;
  margin:auto;
  padding:30px;
  border-radius:15px;
}
button {
  background:#3987ff;
  color:white;
  padding:14px 22px;
  border:0;
  border-radius:8px;
  cursor:pointer;
  font-weight:bold;
}
#status {
  overflow-wrap:anywhere;
}
</style>
</head>
<body>
<div class="card">
<h1>IP Info Test</h1>
<p>Ova stranica će nakon tvoje potvrde poslati tvoju javnu IP adresu administratoru radi testa.</p>
<p>IP adresa može otkriti približnu lokaciju i internet provajdera.</p>
<button id="share">Dozvoljavam dijeljenje IP adrese</button>
<p id="status"></p>
</div>

<script>
document.getElementById("share").addEventListener("click", async () => {
  const button = document.getElementById("share");
  const status = document.getElementById("status");

  button.disabled = true;
  status.textContent = "Dohvatam javnu IP adresu...";

  try {
    const lookup = await fetch("https://api.ipify.org?format=json");
    if (!lookup.ok) throw new Error();

    const data = await lookup.json();

    const response = await fetch("/record", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        ip: data.ip,
        consent: true
      })
    });

    if (!response.ok) throw new Error();

    status.textContent = "IP adresa je uspješno podijeljena.";
  } catch {
    status.textContent = "Greška. Pokušaj ponovo.";
    button.disabled = false;
  }
});
</script>
</body>
</html>
  `);
});

// Evidentiranje nakon izričite potvrde
app.post("/record", (req, res) => {
  const { ip, consent } = req.body || {};

  if (consent !== true || typeof ip !== "string" || !net.isIP(ip)) {
    return res.status(400).json({ error: "Neispravan zahtjev." });
  }

  visits.push({
    ip,
    time: new Date().toISOString()
  });

  res.json({ success: true });
});

// Administratorski dashboard
app.get("/admin", (req, res) => {
  if (!ADMIN_KEY || req.query.key !== ADMIN_KEY) {
    return res.status(403).send("Pristup odbijen.");
  }

  res.json({
    total: visits.length,
    visits
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Server running on port " + PORT);
});
