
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
  padding:14px 22px;
  border:0;
  border-radius:8px;
  cursor:pointer;
  font-weight:bold;
  margin:6px;
}
#accept { background:#3987ff; color:white; }
#decline { background:#414957; color:white; }
</style>
</head>
<body>
<div class="card">
  <h1>IP Info Test</h1>
  <p>Ova stranica može podijeliti vašu javnu IP adresu s administratorom.</p>
  <p>IP adresa može otkriti približnu lokaciju i internet provajdera.</p>
  <p>Podaci će biti sačuvani u bazi radi ovog testa.</p>

  <button id="accept">Nastavi uz saglasnost</button>
  <button id="decline">Napusti stranicu</button>

  <p id="status"></p>
</div>

<script>
document.getElementById("accept").onclick = async () => {
  const status = document.getElementById("status");
  const buttons = document.querySelectorAll("button");

  buttons.forEach(button => button.disabled = true);
  status.textContent = "Obrada zahtjeva...";

  try {
    const response = await fetch("/record", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ consent: true })
    });

    if (!response.ok) throw new Error();

    status.textContent = "Saglasnost evidentirana.";
  } catch {
    status.textContent = "Greška. Pokušajte ponovo.";
    buttons.forEach(button => button.disabled = false);
  }
};

document.getElementById("decline").onclick = () => {
  window.location.href = "about:blank";
};
</script>
</body>
</html>
  `);
});

// Evidentiranje uz saglasnost
app.post("/record", async (req, res) => {
  if (req.body?.consent !== true) {
    return res.status(400).json({
      error: "Saglasnost nije data."
    });
  }

  // Ne vjerovati X-Forwarded-For zaglavlju
  // bez pravilno konfigurisanog proxy sistema.
  const rawIP = req.socket.remoteAddress;

  if (!rawIP || !net.isIP(rawIP)) {
    return res.status(400).json({
      error: "IP adresa nije dostupna."
    });
  }

  // Ovaj demo bilježi samo činjenicu saglasnosti,
  // bez čuvanja IP adrese.
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS consent_events (
        id BIGSERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        consent BOOLEAN NOT NULL DEFAULT TRUE
      )
    `);

    await db.query(
      "INSERT INTO consent_events (consent) VALUES ($1)",
      [true]
    );

    res.json({ success: true });
  } catch (error) {
    console.error("Database error:", error.message);
    res.status(500).json({ error: "Greška baze." });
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

// Admin stranica
app.get("/admin", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="bs">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Admin Dashboard</title>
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
<h1>Admin Dashboard</h1>
<button onclick="loadData()">Učitaj podatke</button>
<button onclick="logout()">Odjava</button>
<pre id="result">Prijavite se za pregled podataka.</pre>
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
      throw new Error("Pogrešna lozinka.");
    }

    if (!response.ok) throw new Error("Greška servera.");

    const data = await response.json();

    result.textContent =
      "Ukupno saglasnosti: " + data.total + "\\n\\n" +
      data.events.map((v, i) =>
        (i + 1) + ". Saglasnost: DA" +
        "\\n   Vrijeme: " +
        new Date(v.created_at).toLocaleString()
      ).join("\\n\\n");

  } catch (error) {
    result.textContent = error.message;
  }
}

function logout() {
  adminKey = "";
  document.getElementById("result").textContent = "Odjavljen.";
}
</script>
</body>
</html>
  `);
});

// Admin podaci
app.get("/admin/data", async (req, res) => {
  if (!authorized(req)) {
    return res.status(403).json({
      error: "Pristup odbijen."
    });
  }

  try {
    const result = await db.query(`
      SELECT id, created_at, consent
      FROM consent_events
      ORDER BY created_at DESC
    `);

    res.json({
      total: result.rowCount,
      events: result.rows
    });
  } catch (error) {
    console.error("Database error:", error.message);
    res.status(500).json({ error: "Greška baze." });
  }
});

// Pokretanje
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
