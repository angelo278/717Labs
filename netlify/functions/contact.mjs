// The website's "Send us a message" box: emails the message to info@ (reply goes straight to the sender)
// and sends the sender a short confirmation. Does not depend on Netlify Forms.
import { getStore } from "@netlify/blobs";

const INFO = "info@717labs.co.uk";
const FROM = process.env.CONTACT_FROM || "717Labs <hello@717labs.co.uk>";
const DAILY_CAP = 60;                       // stops floods of spam messages
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const json = (o, status = 200) => Response.json(o, { status });

async function send(body) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, ...body }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}
const wrap = (inner) => `<div style="font-family:Arial,Helvetica,sans-serif;color:#172B4D;font-size:15px;line-height:1.6;max-width:560px">${inner}</div>`;

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Please use the form on 717labs.co.uk." }, 405);
  let d = {};
  try {
    d = (req.headers.get("content-type") || "").includes("json") ? await req.json() : Object.fromEntries(await req.formData());
  } catch { return json({ error: "Sorry, we couldn't read that message." }, 400); }
  if (d["company-url"]) return json({ ok: true });            // bots fill the hidden field
  const name = String(d.name || "").trim().slice(0, 120);
  const email = String(d.email || "").trim().slice(0, 200);
  const website = String(d.website || "").trim().slice(0, 300);
  const message = String(d.message || "").trim().slice(0, 3000);
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || message.length < 2)
    return json({ error: "Please add your name, a valid email address and a message." }, 400);

  const store = getStore("contact-limits");
  const day = `day:${new Date().toISOString().slice(0, 10)}`;
  const count = Number((await store.get(day)) || 0);
  if (count >= DAILY_CAP) return json({ error: "We're receiving a lot of messages today. Please email info@717labs.co.uk." }, 429);
  await store.set(day, String(count + 1));

  try {
    await send({
      to: [INFO], reply_to: email, subject: `New message from ${name}${website ? ` (${website})` : ""}`,
      html: wrap(`<p><strong>New message from the website.</strong> Just reply to this email to answer ${esc(name.split(/\s+/)[0])}.</p>
<p>Name: ${esc(name)}<br>Email: <a href="mailto:${esc(email)}">${esc(email)}</a><br>Website: ${esc(website || "not given")}</p>
<p style="white-space:pre-wrap;background:#F3F6FB;border-radius:10px;padding:14px 16px">${esc(message)}</p>`),
    });
  } catch (e) {
    console.error(e);
    return json({ error: "Sorry, something went wrong. Please email info@717labs.co.uk instead." }, 502);
  }
  try {
    await send({
      to: [email], reply_to: INFO, subject: "We've received your message",
      html: wrap(`<p>Hi ${esc(name.split(/\s+/)[0])},</p><p>Thank you for getting in touch. We've received your message and will reply by email, usually within one working day.</p>
<p>In the meantime, you can <a href="https://717labs.co.uk/#report" style="color:#2F6FEB">get your free AI visibility report</a>, which shows how ChatGPT, Gemini and Google's AI describe your business.</p>
<p>Kind regards,<br><strong>717Labs</strong><br><a href="https://717labs.co.uk" style="color:#2F6FEB">717labs.co.uk</a></p>`),
    });
  } catch (e) { console.error("confirmation failed", e); }  // the message itself reached us, so still report success
  return json({ ok: true });
};

export const config = { path: "/api/contact" };
