// Vercel Function: hoodie order -> Telegram group
// Environment Variables (Vercel > Settings): BOT_TOKEN, CHAT_ID

const COLORS = ["কালো", "অফ-হোয়াইট", "গ্রে", "মেরুন", "নেভি", "অলিভ"]; // page এর সাথে একই ক্রম
const SIZES = ["S", "M", "L", "XL", "XXL"];
const POS = ["বুকের ডান পাশে", "নিচে ডান পাশে", "পিঠের মাঝখানে"];
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const api = (m) => `https://api.telegram.org/bot${process.env.BOT_TOKEN}/${m}`;
const json = (d, st = 200) => Response.json(d, { status: st });

export async function POST(request) {
  try {
    const fd = await request.formData();

    // ধাপ ১: অর্ডারের লেখা
    if (fd.get("order")) {
      const o = JSON.parse(fd.get("order"));
      const items = Array.isArray(o.items) ? o.items.slice(0, 20) : [];
      const name = String(o.name || "").slice(0, 80);
      const phone = String(o.phone || "").slice(0, 20);
      const address = String(o.address || "").slice(0, 300);
      if (!items.length || !name || !phone || !address) return json({ ok: false }, 400);

      // দাম সার্ভারে আবার হিসাব হয়
      const prints = items.filter((t) => t.print).length;
      const ship = o.zone === "outside" ? 150 : 80;
      const total = 699 + 700 * (items.length - 1) + prints * 200 + ship;
      const id = "H" + Date.now().toString(36).toUpperCase().slice(-6).padStart(6, "0");

      const lines = items.map((t, i) =>
        `${i + 1}. ${esc(COLORS[t.c] ?? "?")} | ${SIZES.includes(t.size) ? t.size : "?"}` +
        (t.print ? ` | DTF: ${esc(POS[t.pos] ?? "?")}` : "")
      );
      const text =
        `🧥 <b>নতুন অর্ডার #${id}</b>\n\n${lines.join("\n")}\n\n` +
        `👤 ${esc(name)}\n📞 ${esc(phone)}\n📍 ${esc(address)}\n` +
        `🚚 ${o.zone === "outside" ? "ঢাকার বাইরে" : "ঢাকার ভেতরে"}: ৳${ship}\n` +
        `🖨 প্রিন্ট: ${prints}টি (৳${prints * 200})\n💰 <b>মোট: ৳${total}</b> (COD)`;

      const r = await fetch(api("sendMessage"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: process.env.CHAT_ID, text, parse_mode: "HTML" }),
      });
      if (!r.ok) return json({ ok: false }, 502);
      return json({ ok: true, id });
    }

    // ধাপ ২: প্রতিটা প্রিন্ট ফাইল আলাদা রিকোয়েস্টে (PNG, ট্রান্সপারেন্ট)
    const file = fd.get("file");
    const id = String(fd.get("id") || "");
    if (file && typeof file !== "string" && /^H[0-9A-Z]{6}$/.test(id) && file.size < 4_000_000) {
      const m = JSON.parse(fd.get("meta") || "{}");
      const form = new FormData();
      form.append("chat_id", process.env.CHAT_ID);
      form.append("caption", `#${id} আইটেম ${(+m.i || 0) + 1}: ${COLORS[m.c] ?? ""} ${SIZES.includes(m.size) ? m.size : ""} | ${POS[m.pos] ?? ""}`);
      form.append("document", file, `${id}-print-${(+m.i || 0) + 1}.png`);
      const r = await fetch(api("sendDocument"), { method: "POST", body: form });
      return json({ ok: r.ok }, r.ok ? 200 : 502);
    }
    return json({ ok: false }, 400);
  } catch (e) {
    return json({ ok: false }, 500);
  }
}
