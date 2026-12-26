
const express = require("express");
const { Pool } = require("pg");
const net = require("net");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY;

if (!process.env.DATABASE_URL || !ADMIN_KEY) {
  throw new Error("DATABASE_URL i ADMIN_KEY moraju biti podešeni.");
}

const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

app.use(express.json({ limit: "2kb" }));

// Kreiranje tabele
async function initializeDatabase() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS visits (
      id BIGSERIAL PRIMARY KEY,
      ip INET NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

// Javna stranica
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
  background:#10131a;
  color:white;
  font-family:Arial,sans-serif;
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
button:disabled {
  opacity:.5;
}
</style>
</head>
<body>
<div class="card">
  <h1>IP Info Test</h1>
  <p>Ovaj test može podijeliti tvoju javnu IP adresu s administratorom.</p>
  <p>IP adresa može otkriti približnu lokaciju i internet provajdera.</p>
  <p>Podaci će biti sačuvani u bazi radi ovog testa.</p>
  <button id="share">Dozvoljavam dijeljenje IP adrese</button>
  <p id="status"></p>
</div>

<script>
document.getElementById("share").addEventListener("click", async () => {
  const button = document.getElementById("share");
  const status = document.getElementById("status");

  button.disabled = true;
  status.textContent = "Testiranje...";

  try {
    const lookup = await fetch(
      "https://api.ipify.org?format=json"
    );

    if (!lookup.ok) throw new Error();

    const data = await lookup.json();

    const response = await fetch("/record", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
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

// Spremanje IP adrese u Supabase
app.post("/record", async (req, res) => {
  const { ip, consent } = req.body || {};

  if (consent !== true || typeof ip !== "string" || !net.isIP(ip)) {
    return res.status(400).json({
      error: "Neispravan zahtjev."
    });
  }

  try {
    await db.query(
      "INSERT INTO visits (ip) VALUES ($1)",
      [ip]
    );

    res.json({ success: true });
  } catch (error) {
    console.error("Database error:", error.message);

    res.status(500).json({
      error: "Greška pri čuvanju podataka."
    });
  }
});

// Provjera administratorske lozinke
function authorized(req) {
  const supplied = req.headers.authorization || "";
  const expected = "Bearer " + ADMIN_KEY;

  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);

  return a.length === b.length &&
    crypto.timingSafeEqual(a, b);
}

// Dashboard
app.get("/admin", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="bs">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>IP Admin</title>
<style>
body {
  background:#10131a;
  color:white;
  font-family:Arial;
  padding:30px 15px;
  text-align:center;
}
.card {
  background:#202633;
  max-width:650px;
  margin:auto;
  padding:25px;
  border-radius:15px;
}
button {
  padding:11px 18px;
  border:0;
  border-radius:7px;
  cursor:pointer;
  margin:5px;
}
pre {
  white-space:pre-wrap;
  overflow-wrap:anywhere;
  text-align:left;
}
</style>
</head>
<body>
<div class="card">
  <h1>IP Admin Dashboard</h1>
  <button onclick="loadData()">Učitaj podatke</button>
  <button onclick="logout()">Odjava</button>
  <pre id="result">Unesi administratorsku lozinku.</pre>
</div>

<script>
let adminKey = "";

async function loadData() {
  if (!adminKey) {
    adminKey = prompt("Administratorska lozinka:");

    if (!adminKey) return;
  }

  const result = document.getElementById("result");
  result.textContent = "Učitavanje...";

  try {
    const response = await fetch("/admin/data", {
      headers: {
        Authorization: "Bearer " + adminKey
      }
    });

    if (response.status === 403) {
      adminKey = "";
      throw new Error("Pogrešna administratorska lozinka.");
    }

    if (!response.ok) throw new Error("Greška servera.");

    const data = await response.json();

    result.textContent =
      "Ukupno zapisa: " + data.total + "\\n\\n" +
      data.visits.map((v, i) =>
        (i + 1) + ". IP: " + v.ip +
        "\\n   Vrijeme: " +
        new Date(v.created_at).toLocaleString()
      ).join("\\n\\n");

  } catch (error) {
    result.textContent = error.message;
  }
}

function logout() {
  adminKey = "";
  document.getElementById("result").textContent =
    "Odjavljen.";
}
</script>
</body>
</html>
  `);
});

// Podaci dostupni samo administratoru
app.get("/admin/data", async (req, res) => {
  if (!authorized(req)) {
    return res.status(403).json({
      error: "Pristup odbijen."
    });
  }

  try {
    const result = await db.query(`
      SELECT
        id,
        host(ip) AS ip,
        created_at
      FROM visits
      ORDER BY created_at DESC
    `);

    res.json({
      total: result.rowCount,
      visits: result.rows
    });
  } catch (error) {
    console.error("Database error:", error.message);

    res.status(500).json({
      error: "Greška pri učitavanju podataka."
    });
  }
});

// Pokretanje servera
initializeDatabase()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log("Server running on port " + PORT);
      console.log("Database connected.");
    });
  })
  .catch(error => {
    console.error("Database initialization failed:", error);
    process.exit(1);
  });
