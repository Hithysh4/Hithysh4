import express from "express";
import cors from "cors";
import sqlite3 from "sqlite3";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const app = express();
const PORT = 5000;
const JWT_SECRET = "replace-with-secure-secret";

app.use(cors());
app.use(express.json());

const db = new sqlite3.Database("./events.db");

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user'
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    location TEXT NOT NULL,
    description TEXT,
    createdBy INTEGER,
    FOREIGN KEY(createdBy) REFERENCES users(id)
  )`);

  db.get("SELECT * FROM users WHERE email = ?", ["admin@safeevent.com"], async (err, row) => {
    if (err) return;
    if (!row) {
      const hash = await bcrypt.hash("Admin@123", 10);
      db.run(
        "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
        ["Admin", "admin@safeevent.com", hash, "admin"]
      );
    }
  });
});

const authenticate = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Unauthorized" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};

const adminOnly = (req, res, next) => {
  if (req.user.role !== "admin") return res.status(403).json({ message: "Admin only" });
  next();
};

app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }
  const hash = await bcrypt.hash(password, 10);
  db.run(
    "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'user')",
    [name, email, hash],
    function (err) {
      if (err) return res.status(400).json({ message: "Email already exists" });
      res.status(201).json({ id: this.lastID, message: "User created" });
    }
  );
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  db.get("SELECT * FROM users WHERE email = ?", [email], async (err, user) => {
    if (err || !user) return res.status(401).json({ message: "Invalid credentials" });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ message: "Invalid credentials" });

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role, name: user.name }, JWT_SECRET, {
      expiresIn: "1d"
    });

    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  });
});

app.get("/api/events", authenticate, (req, res) => {
  db.all("SELECT * FROM events ORDER BY date ASC", [], (err, rows) => {
    if (err) return res.status(500).json({ message: "Failed to load events" });
    res.json(rows);
  });
});

app.post("/api/events", authenticate, adminOnly, (req, res) => {
  const { title, date, location, description } = req.body;
  if (!title || !date || !location) {
    return res.status(400).json({ message: "Title, date and location are required" });
  }
  db.run(
    "INSERT INTO events (title, date, location, description, createdBy) VALUES (?, ?, ?, ?, ?)",
    [title, date, location, description || "", req.user.id],
    function (err) {
      if (err) return res.status(500).json({ message: "Could not create event" });
      res.status(201).json({ id: this.lastID, message: "Event created" });
    }
  );
});

app.delete("/api/events/:id", authenticate, adminOnly, (req, res) => {
  db.run("DELETE FROM events WHERE id = ?", [req.params.id], function (err) {
    if (err) return res.status(500).json({ message: "Delete failed" });
    if (this.changes === 0) return res.status(404).json({ message: "Event not found" });
    res.json({ message: "Event deleted" });
  });
});

app.get("/api/admin/stats", authenticate, adminOnly, (req, res) => {
  db.get("SELECT COUNT(*) AS users FROM users", [], (uErr, uRow) => {
    if (uErr) return res.status(500).json({ message: "Stats error" });
    db.get("SELECT COUNT(*) AS events FROM events", [], (eErr, eRow) => {
      if (eErr) return res.status(500).json({ message: "Stats error" });
      res.json({ users: uRow.users, events: eRow.events });
    });
  });
});

app.listen(PORT, () => {
  console.log(`API server running at http://localhost:${PORT}`);
  console.log("Default admin login: admin@safeevent.com / Admin@123");
});
