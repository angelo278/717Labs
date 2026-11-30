// Runs automatically every time Netlify accepts a form submission (spam is already filtered out).
// Kept as a backup route: the website normally sends report requests straight to /api/report.
import { handleBooking } from "../lib/booking.mjs";
import { requestReport } from "../lib/report-request.mjs";

export default async (req) => {
  const { payload } = await req.json();
  if (payload && payload.form_name === "consultation") return new Response(await handleBooking(payload));
  if (!payload || payload.form_name !== "free-report") return new Response("ignored");
  try {
    return new Response(await requestReport(payload.data || {}, payload.id));
  } catch (e) {
    console.error(e);
    return new Response("dispatch failed", { status: 500 });
  }
};
