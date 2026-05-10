import { useEffect, useMemo, useState } from "react";

const API = "http://localhost:5000/api";

export default function App() {
  const [mode, setMode] = useState("login");
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [user, setUser] = useState(JSON.parse(localStorage.getItem("user") || "null"));
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState({ users: 0, events: 0 });
  const [form, setForm] = useState({ title: "", date: "", location: "", description: "" });
  const [auth, setAuth] = useState({ name: "", email: "", password: "" });
  const [msg, setMsg] = useState("");

  const isAdmin = useMemo(() => user?.role === "admin", [user]);

  const request = async (path, options = {}) => {
    const res = await fetch(`${API}${path}`, {
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...options
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Request failed");
    return data;
  };

  const load = async () => {
    if (!token) return;
    try {
      const list = await request("/events");
      setEvents(list);
      if (isAdmin) {
        const st = await request("/admin/stats");
        setStats(st);
      }
    } catch (error) {
      setMsg(error.message);
    }
  };

  useEffect(() => {
    load();
  }, [token, isAdmin]);

  const submitAuth = async (e) => {
    e.preventDefault();
    setMsg("");
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const body = mode === "login" ? { email: auth.email, password: auth.password } : auth;
      const data = await request(endpoint, { method: "POST", body: JSON.stringify(body) });
      if (mode === "login") {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        setToken(data.token);
        setUser(data.user);
      } else {
        setMode("login");
        setMsg("Registration successful. Please login.");
      }
    } catch (error) {
      setMsg(error.message);
    }
  };

  const createEvent = async (e) => {
    e.preventDefault();
    try {
      await request("/events", { method: "POST", body: JSON.stringify(form) });
      setForm({ title: "", date: "", location: "", description: "" });
      setMsg("Event created");
      load();
    } catch (error) {
      setMsg(error.message);
    }
  };

  const logout = () => {
    localStorage.clear();
    setToken("");
    setUser(null);
    setEvents([]);
    setMsg("Logged out");
  };

  const deleteEvent = async (id) => {
    await request(`/events/${id}`, { method: "DELETE" });
    load();
  };

  return (
    <div className="app">
      <header className="nav">
        <h2>Safe Event</h2>
        <div>
          {!token ? (
            <button onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Sign up" : "Login"}</button>
          ) : (
            <button onClick={logout}>Logout</button>
          )}
        </div>
      </header>

      <section className="hero">
        <div>
          <h1>Manage Events Instantly</h1>
          <p>AI-inspired modern dashboard style for organizing, tracking, and publishing events securely.</p>
        </div>
      </section>

      {!token ? (
        <section className="card auth">
          <h3>{mode === "login" ? "Welcome Back" : "Create Account"}</h3>
          <form onSubmit={submitAuth}>
            {mode === "register" && (
              <input placeholder="Full Name" value={auth.name} onChange={(e) => setAuth({ ...auth, name: e.target.value })} required />
            )}
            <input type="email" placeholder="Email" value={auth.email} onChange={(e) => setAuth({ ...auth, email: e.target.value })} required />
            <input type="password" placeholder="Password" value={auth.password} onChange={(e) => setAuth({ ...auth, password: e.target.value })} required />
            <button type="submit">{mode === "login" ? "Login" : "Register"}</button>
          </form>
        </section>
      ) : (
        <>
          <section className="grid">
            <div className="card">
              <h3>Account</h3>
              <p>{user?.name}</p><p>{user?.email}</p><p>Role: {user?.role}</p>
            </div>
            {isAdmin && (
              <div className="card">
                <h3>Admin Dashboard</h3>
                <p>Total Users: {stats.users}</p>
                <p>Total Events: {stats.events}</p>
              </div>
            )}
          </section>

          {isAdmin && (
            <section className="card">
              <h3>Create New Event</h3>
              <form className="event-form" onSubmit={createEvent}>
                <input placeholder="Event Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
                <input placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required />
                <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                <button type="submit">Add Event</button>
              </form>
            </section>
          )}

          <section className="card">
            <h3>Upcoming Events</h3>
            <div className="events">
              {events.map((event) => (
                <article key={event.id} className="event">
                  <h4>{event.title}</h4>
                  <p>{event.date} • {event.location}</p>
                  <p>{event.description || "No description"}</p>
                  {isAdmin && <button onClick={() => deleteEvent(event.id)}>Delete</button>}
                </article>
              ))}
              {events.length === 0 && <p>No events yet.</p>}
            </div>
          </section>
        </>
      )}

      {msg && <p className="message">{msg}</p>}
    </div>
  );
}
