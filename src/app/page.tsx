"use client";
import { useEffect, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { api, upload, download } from "@/lib/transfer";

const authClient = createAuthClient();

const paths = {
  swap: "M4 8h15l-4-4M20 16H5l4 4", up: "M12 16V4M7 9l5-5 5 5M4 17v3h16v-3", down: "M12 4v12M7 11l5 5 5-5M4 17v3h16v-3",
  key: "M4 20l1-5L15 5a3 3 0 014 4L9 19zM15 9h.01", file: "M6 3h8l4 4v14H6zM9 12h6M9 16h6", clock: "M12 3a9 9 0 100 18 9 9 0 000-18M12 7v5l3 2",
  cloud: "M7 18a4 4 0 010-8 5 5 0 019.6-1A4.5 4.5 0 0117 18z", moon: "M20 14A8 8 0 0110 4a8 8 0 1010 10", sun: "M12 8a4 4 0 100 8 4 4 0 000-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
};
const Icon = ({ n }: { n: keyof typeof paths }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[n]} /></svg>
);

export default function Home() {
  const { data: session, isPending } = authClient.useSession();
  const [msg, setMsg] = useState("");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState("");
  const [code, setCode] = useState("");
  const [files, setFiles] = useState<any[]>([]);
  const [view, setView] = useState<"home" | "history">("home");
  const [shared, setShared] = useState("");
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const toggle = () => {
    const t = dark ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try { localStorage.theme = t; } catch {}
    setDark(!dark);
  };
  const refresh = () => api("/api/files").then(setFiles).catch((e) => setMsg(e.message));
  useEffect(() => { if (session) refresh(); }, [session?.user.id]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setMsg(""); setProgress(0); setAction(""); setShared("");
    try { await fn(); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }
  const share = async (id: string) => { setShared((await api(`/api/files/${id}/code`, "POST")).code); await refresh(); };

  if (isPending) return <p className="wrap">Loading…</p>;

  const frame = (body: React.ReactNode) => (
    <div className="shell">
      <header>
        <div className="wrap">
          <div className="row logo"><span><Icon n="swap" /></span>TransferCSI</div>
          <nav className="row">
            {session && (["home", "history"] as const).map((v) => (
              <button key={v} className={`ghost ${view === v ? "on" : ""}`} aria-current={view === v ? "page" : undefined} onClick={() => setView(v)}>{v === "home" ? "Home" : "History"}</button>
            ))}
          </nav>
          <div className="row end">
            <button onClick={toggle} aria-label="Toggle theme"><Icon n={dark ? "sun" : "moon"} /></button>
            {session && <button className="ghost" onClick={() => { setShared(""); setMsg(""); setView("home"); authClient.signOut(); }}>Sign out</button>}
          </div>
        </div>
      </header>
      <main className="wrap">{body}</main>
      <footer><div className="wrap row"><Icon n="cloud" />Powered by Cloudflare R2</div></footer>
    </div>
  );

  if (!session) return frame(
    <form className="card auth" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const signup = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "up";
      const email = String(f.get("email")), password = String(f.get("password"));
      const { error } = signup ? await authClient.signUp.email({ email, password, name: email }) : await authClient.signIn.email({ email, password });
      setMsg(error ? error.message || `Sign-in failed (${error.status}). Check the terminal.` : "");
    }}>
      <div className="icon"><Icon n="key" /></div>
      <h1>Sign in</h1>
      <p className="sub">Sign in to send and receive files.</p>
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" placeholder="you@example.com" required />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" placeholder="At least 8 characters" minLength={8} required />
      <button className="primary" value="in">Sign in</button>
      <button value="up">Create account</button>
      <p role="alert">{msg}</p>
    </form>
  );

  const status = (
    <>
      {busy && action && (
        <div className="card panel">
          <strong>{progress === 0 ? "Please wait while we prepare your file…" : `${action} ${Math.round(progress * 100)}%`}</strong>
          <div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
            {progress === 0 ? <div className="wait" /> : <div style={{ width: `${progress * 100}%` }} />}
          </div>
        </div>
      )}
      {shared && (
        <div className="card panel row" style={{ justifyContent: "space-between" }}>
          <div><p className="muted">Your sharing code</p><p className="big">{shared}</p></div>
          <button onClick={() => navigator.clipboard.writeText(shared).then(() => setMsg("Code copied"))}>Copy code</button>
        </div>
      )}
      {msg && <div className="card panel" role="status">{msg}</div>}
    </>
  );

  if (view === "history") return frame(
    <>
      <h1>Transfer history</h1>
      <p className="sub">Manage the files you’ve uploaded and their sharing codes.</p>
      <div className="card table">
        <table>
          <thead><tr><th>File</th><th>Status</th><th>Downloads</th><th>Actions</th></tr></thead>
          <tbody>
            {!files.length && <tr><td colSpan={4}>Files you upload appear here.</td></tr>}
            {files.map((f) => (
              <tr key={f.id}>
                <td><div className="row" style={{ gap: 10 }}>
                  <span className="icon" style={{ width: 36, height: 36 }}><Icon n="file" /></span>
                  <div><strong>{f.name}</strong><p className="muted">{(f.size / 1048576).toFixed(1)} MB</p></div>
                </div></td>
                <td><span className={`badge ${f.status === "ready" ? "ready" : ""}`}>{f.status === "ready" ? "✓ Ready" : "Uploading"}</span></td>
                <td>{f.downloads}</td>
                <td><div className="row">
                  {f.status === "ready" && <button className="small" disabled={busy} onClick={() => run(() => share(f.id))}>New code</button>}
                  {f.expires && <button className="small" disabled={busy} onClick={() => run(async () => { await api(`/api/files/${f.id}/code`, "DELETE"); await refresh(); })}>Revoke code</button>}
                  <button className="small danger" disabled={busy} onClick={() => {
                    if (confirm(`Delete ${f.name}? This can't be undone.`)) run(async () => { await api(`/api/files/${f.id}`, "DELETE"); await refresh(); });
                  }}>Delete</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {status}
    </>
  );

  return frame(
    <>
      <h1>Send and receive files</h1>
      <p className="sub">Upload a file to get a sharing code, or enter a code to download.</p>
      <div className="grid">
        <section className="card">
          <div className="head"><div className="icon"><Icon n="up" /></div><div><h2>Send a file</h2><p>Get a sharing code when your upload finishes.</p></div></div>
          <div className="inset">
            <strong>Upload one file</strong>
            <p className="muted">Maximum file size: 5 GiB.</p>
            <label className={`btn ${busy ? "off" : ""}`} style={{ display: "inline-flex" }}>
              <Icon n="up" />Choose file
              <input className="sr" type="file" disabled={busy} onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) run(async () => { setAction("Uploading…"); const id = await upload(file, setProgress); await share(id); });
              }} />
            </label>
          </div>
        </section>
        <section className="card">
          <div className="head"><div className="icon"><Icon n="down" /></div><div><h2>Receive a file</h2><p>Download a file using the sender’s code.</p></div></div>
          <form className="inset" onSubmit={(e) => {
            e.preventDefault();
            if (!busy && code) run(async () => { setAction("Downloading…"); await download(code, setProgress); setMsg("File verified and saved"); });
          }}>
            <label htmlFor="code">Sharing code</label>
            <input id="code" className="code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="Enter 10-character code" />
            <button disabled={busy || !code}><Icon n="down" />Download</button>
          </form>
        </section>
      </div>
      {status}
      <div className="card panel note"><Icon n="clock" /><div><strong>Sharing codes are valid for 24 hours</strong><p className="muted">You can generate a new code or revoke an existing one in History.</p></div></div>
    </>
  );
}