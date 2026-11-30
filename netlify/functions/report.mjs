// The website's free report form posts here directly, so it does not depend on Netlify Forms.
import { requestReport } from "../lib/report-request.mjs";

export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Please use the form on 717labs.co.uk." }, { status: 405 });
  let d = {};
  try {
    d = (req.headers.get("content-type") || "").includes("json") ? await req.json() : Object.fromEntries(await req.formData());
  } catch { return Response.json({ error: "Sorry, we couldn't read that request." }, { status: 400 }); }
  try {
    const r = await requestReport(d, `web-${Date.now()}`);
    if (r === "invalid") return Response.json({ error: "Please check your email address and website." }, { status: 400 });
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Sorry, something went wrong. Please try again in a minute." }, { status: 502 });
  }
};

export const config = { path: "/api/report" };
