import { getStore } from "@netlify/blobs";

const PER_EMAIL_DAYS = 30;                                  // one report per email address per 30 days
const DAILY_CAP = Number(process.env.REPORT_DAILY_CAP || 40); // protects against floods and runaway costs

const domainOf = (url) => {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch { return ""; }
};

// Checks one report request against the limits and asks GitHub to build and email the report.
// Returns "ok", "honeypot", "invalid" or throws if GitHub could not be reached.
export async function requestReport(d, id) {
  if (d["company-url"]) return "honeypot";                     // bots fill the hidden field
  const email = String(d.email || "").trim();
  const domain = domainOf(String(d.website || "").trim());
  if (!email.includes("@") || !domain.includes(".")) return "invalid";

  const store = getStore("report-limits");
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);

  const emailKey = email.toLowerCase();
  const last = await store.get(`email:${emailKey}`);
  const tooSoon = last && now - Number(last) < PER_EMAIL_DAYS * 864e5;
  const count = Number((await store.get(`day:${today}`)) || 0);
  const overCap = count >= DAILY_CAP;

  const res = await fetch(`https://api.github.com/repos/${process.env.GH_REPO}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GH_DISPATCH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "717labs-report",
    },
    body: JSON.stringify({
      event_type: "report-request",
      client_payload: {
        id: id || String(now),
        name: String(d.name || "").slice(0, 120),
        email: email.slice(0, 200),
        website: String(d.website || "").slice(0, 300),
        searches: String(d.searches || "").slice(0, 600),
        // When a limit is hit the robot sends you an alert instead of running a full report.
        mode: tooSoon ? "repeat" : overCap ? "over-cap" : "report",
      },
    }),
  });

  if (!res.ok) throw new Error(`GitHub dispatch failed: ${res.status} ${await res.text()}`);
  if (!tooSoon && !overCap) {
    await store.set(`email:${emailKey}`, String(now));
    await store.set(`day:${today}`, String(count + 1));
  }
  return "ok";
}
