/**
 * One look for every printed document (receipts, reports, slips), like the hotcol-user receipts:
 *  - header: the clinic's own logo and name on the left, the MediFlow mark and document type on the right;
 *  - body: clear cards, tables and a highlighted total;
 *  - footer: a dark Apex Solution strip with "Powered by MediFlow" and the print time.
 */
import { APEX_SOLUTION, MEDIFLOW_SYSTEM } from "@/constants/branding";

export type PrintClinic = {
  clinicName: string;
  clinicTin?: string;
  branchName?: string;
  logoUrl?: string;
  opsMode?: string;
};

export type HeaderMeta = {
  /** The small pill above the title, e.g. "Payment receipt". */
  kind: string;
  title: string;
  subtitle?: string;
  /** Short chips shown under the clinic name (reference numbers and the like). */
  chips?: string[];
};

export type Cell = string | { html: string };

export function absoluteUrl(path?: string | null) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path) || path.startsWith("data:")) return path;
  if (typeof window === "undefined") return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${window.location.origin}${normalized}`;
}

export function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function nl(value: unknown) {
  return escapeHtml(value).replaceAll("\n", "<br/>");
}

export function formatWhen(iso?: string | Date | null) {
  if (!iso) return "—";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function formatDay(iso?: string | Date | null) {
  if (!iso) return "—";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { dateStyle: "long" });
}

export function money(value: unknown) {
  const n = Number(value || 0);
  if (Number.isNaN(n)) return "0.00";
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const html = (value: string): Cell => ({ html: value });
export const raw = html;
const cellHtml = (c: Cell) => (typeof c === "string" ? escapeHtml(c) : c.html);

export function printStyles() {
  return `<style>
    @page { size: A4 portrait; margin: 0; }
    html, body { margin: 0; padding: 0; min-width: 210mm; }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif; color: #172033; background: #fff;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 13px; line-height: 1.5; }
    p { margin: 0; }
    .sheet { position: relative; min-height: 296mm; display: flex; flex-direction: column; page-break-after: always; background: #fff; overflow: hidden; }
    .sheet:last-child { page-break-after: auto; }
    /* a faint brand glow behind the body, so a copy is recognisable at a glance */
    .sheet::before { content: ""; position: absolute; right: -60px; top: 42%; width: 380px; height: 380px; border-radius: 50%;
      background: radial-gradient(circle at 35% 35%, rgba(13,148,136,.07), rgba(18,72,154,.05) 60%, transparent 70%); pointer-events: none; }
    .sheet-body { flex: 1; padding: 22px 28px 20px; position: relative; display: flex; flex-direction: column; }
    .fit { flex: 1; display: flex; flex-direction: column; }
    .fit > * { flex: none; }

    /* ---------- header ---------- */
    .head { position: relative; color: #fff; padding: 22px 28px 20px; overflow: hidden;
      background: radial-gradient(520px 220px at 88% -30%, rgba(45,212,191,.55), transparent 62%), linear-gradient(112deg, #0a2557 0%, #12489a 58%, #0d7f86 100%); }
    .head::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: linear-gradient(90deg, #e8951e, #f4c04e 40%, #2dd4bf 100%); }
    .head-row { display: flex; justify-content: space-between; align-items: center; gap: 20px; }
    .clinic-mark { display: flex; gap: 16px; align-items: center; min-width: 0; }
    .logo-box { flex: none; width: 68px; height: 68px; border-radius: 18px; background: #fff; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 6px 18px rgba(0,0,0,.25), 0 0 0 3px rgba(255,255,255,.28); overflow: hidden; }
    .logo-box img { max-width: 58px; max-height: 58px; object-fit: contain; }
    .logo-box span { font-weight: 800; font-size: 24px; color: #0a2557; letter-spacing: .02em; }
    .clinic-name { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -.005em; line-height: 1.12; }
    .clinic-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .chip { display: inline-block; padding: 2px 10px; border-radius: 999px; background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.3);
      font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .doc-block { text-align: right; min-width: 0; }
    .brand-line { display: flex; justify-content: flex-end; align-items: center; gap: 7px; font-size: 11px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; opacity: .95; }
    .brand-line img { height: 24px; width: 24px; border-radius: 7px; object-fit: cover; background: #fff; }
    .kind { display: inline-block; margin-top: 9px; padding: 3px 12px; border-radius: 999px; background: #fff; color: #0a2557; font-size: 10.5px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; }
    .doc-title { margin: 7px 0 0; font-size: 19px; font-weight: 800; letter-spacing: -.005em; }
    .doc-sub { margin: 3px 0 0; font-size: 12px; opacity: .9; }

    /* ---------- sections: open, no boxes ---------- */
    .kicker { font-size: 10px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: #e8951e; margin: 0 0 4px; }
    .sec { margin: 0 0 16px; break-inside: avoid; page-break-inside: avoid; }
    .sec h2 { margin: 0 0 9px; font-size: 10.5px; letter-spacing: .17em; text-transform: uppercase; color: #12489a; display: flex; align-items: center; gap: 10px; font-weight: 800; }
    .sec h2::before { content: ""; width: 7px; height: 7px; border-radius: 2px; background: #0d9488; transform: rotate(45deg); flex: none; }
    .sec h2::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, #d5deec, transparent); }
    .sec.band { padding: 14px 16px; border-radius: 14px; background: linear-gradient(135deg, #f1f6fd, #f7fbfa); border: 1px solid #dde7f3; }
    .dx { margin: 0 0 9px; padding: 8px 12px; border-radius: 8px; border-left: 4px solid #0d9488; background: #ecf9f6; }
    .dx .label { color: #0d7f74; }
    .dx-text { font-size: 14px; font-weight: 800; color: #0a2557; line-height: 1.35; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 22px; }
    .grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px 18px; }
    .label { font-size: 9.5px; text-transform: uppercase; letter-spacing: .1em; color: #66758c; margin: 0 0 2px; font-weight: 700; }
    .value { margin: 0; font-size: 13.5px; line-height: 1.4; color: #0f1c2e; font-weight: 600; word-break: break-word; }
    .row { display: grid; grid-template-columns: 140px 1fr; gap: 8px; font-size: 13px; margin: 0 0 6px; }
    .row .label { font-size: 12px; text-transform: none; letter-spacing: 0; }
    .muted { margin: 0; font-size: 12px; color: #66758c; }
    ul { margin: 0; padding-left: 18px; }
    li { margin: 4px 0; font-size: 13px; line-height: 1.45; }
    .rx-card { position: relative; border: 1px solid #dfe8f3; border-left: 4px solid #0d9488; border-radius: 10px; padding: 10px 14px; margin: 8px 0; background: #fff; }
    .rx-name { margin: 0; font-weight: 800; font-size: 14.5px; color: #0f2a55; }
    .rx-meta { margin: 4px 0 0; font-size: 12px; color: #475569; white-space: pre-wrap; }
    .box { border: 1px solid #dfe8f3; border-radius: 12px; padding: 10px 14px; margin: 8px 0; background: #fff; }
    .box p { margin: 4px 0 0; font-size: 13px; line-height: 1.5; }
    .note { margin: 10px 0 0; padding: 9px 13px; border-radius: 10px; border: 0; border-left: 4px solid #e8951e; background: #fff7e8; font-size: 12px; color: #6b4300; }
    .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #e8f8f1; color: #047857; border: 1px solid #a7f3d0; }
    .badge.warn { background: #fff4e5; color: #b45309; border-color: #fed7aa; }
    .badge.bad { background: #fdecec; color: #b91c1c; border-color: #fecaca; }

    /* ---------- tables ---------- */
    table.lines { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    table.lines th { color: #12489a; text-align: left; font-size: 9.5px; letter-spacing: .12em; text-transform: uppercase; padding: 7px 8px; border-bottom: 2px solid #0a2557; font-weight: 800; }
    table.lines td { padding: 8px 8px; border-bottom: 1px solid #e6edf6; vertical-align: top; }
    table.lines tbody tr:nth-child(even) td { background: #f7fafd; }
    table.lines .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    table.lines .sub { display: block; color: #66758c; font-size: 11px; margin-top: 1px; }

    /* ---------- money ---------- */
    .totals { margin: 12px 0 0 auto; width: 62%; padding: 2px 0; }
    .totals .tr { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; padding: 5px 2px; border-bottom: 1px dashed #d5deec; font-variant-numeric: tabular-nums; }
    .totals .tr span:first-child { color: #66758c; }
    .totals .tr span:last-child { font-weight: 700; }
    .grand { margin: 14px 0 18px; padding: 14px 20px; border-radius: 14px; color: #fff; display: flex; justify-content: space-between; align-items: center; gap: 14px;
      background: radial-gradient(280px 120px at 100% 0%, rgba(45,212,191,.45), transparent 70%), linear-gradient(110deg, #0a2557, #12489a 70%, #0d7f86); }
    .grand .g-label { font-size: 10px; font-weight: 800; letter-spacing: .18em; text-transform: uppercase; color: #9fe9de; margin: 0; }
    .grand .g-value { margin: 3px 0 0; font-size: 28px; font-weight: 800; color: #fff; font-variant-numeric: tabular-nums; letter-spacing: -.01em; }
    .grand .g-side { font-size: 12px; color: #dbe9ff; line-height: 1.55; text-align: right; }
    .fit > .stamp { margin-top: auto; padding-top: 26px; }
    .stamp { margin: 22px 0 0; display: flex; justify-content: space-between; gap: 36px; font-size: 11px; color: #66758c; }
    .stamp .sign { flex: 1; border-top: 1.5px solid #9aa7ba; padding-top: 5px; text-align: center; letter-spacing: .06em; text-transform: uppercase; font-weight: 700; font-size: 10px; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0 22px; align-items: start; }
    .pair > .sec { min-width: 0; }
    .pair table.lines { font-size: 11px; }
    .pair .grid2 { grid-template-columns: 1fr; gap: 6px; }

    /* ---------- the prescription page ---------- */
    .rx-title { display: flex; align-items: center; gap: 14px; margin: 2px 0 14px; }
    .rx-glyph { width: 54px; height: 54px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 34px; font-weight: 800; color: #fff;
      font-family: "Segoe UI Symbol", "Cambria Math", serif; background: linear-gradient(135deg, #0d9488, #12489a); box-shadow: 0 6px 14px rgba(13,148,136,.3); }
    .rx-title h3 { margin: 0; font-size: 18px; color: #0a2557; font-weight: 800; }
    .rx-title p { font-size: 12px; color: #66758c; margin-top: 2px; }
    .rx-list { counter-reset: rx; display: grid; gap: 9px; }
    .rx-list .rx-card { counter-increment: rx; margin: 0; padding-left: 52px; border-left-width: 1px; }
    .rx-list .rx-card::before { content: counter(rx); position: absolute; left: 12px; top: 10px; width: 28px; height: 28px; border-radius: 50%; background: #0a2557; color: #fff;
      font-weight: 800; font-size: 13px; display: flex; align-items: center; justify-content: center; }
    .rx-foot { margin-top: 22px; display: grid; grid-template-columns: 1.2fr 1fr; gap: 18px; align-items: end; }
    .rx-valid { font-size: 11.5px; color: #475569; line-height: 1.55; }
    .rx-stamp { height: 74px; border: 1.5px dashed #b4c2d6; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #94a3b8; font-size: 10px; letter-spacing: .16em; text-transform: uppercase; font-weight: 700; }

    /* ---------- footer ---------- */
    .apex-footer { margin-top: auto; position: relative; display: flex; justify-content: space-between; gap: 16px; align-items: center;
      background: #09090b; color: #fff; padding: 13px 28px; break-inside: avoid; page-break-inside: avoid; }
    .apex-footer::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 3px; background: linear-gradient(90deg, #0a2557, #12489a 45%, #0d9488 80%, #e8951e); }
    .apex-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .apex-logo { height: 36px; width: auto; max-width: 140px; object-fit: contain; }
    .apex-name { margin: 0; font-size: 13px; font-weight: 700; }
    .apex-site { margin: 2px 0 0; font-size: 11px; color: #a1a1aa; }
    .apex-right { display: flex; align-items: center; gap: 10px; text-align: right; font-size: 11px; color: #d4d4d8; line-height: 1.45; }
    .apex-right img { height: 30px; width: 30px; border-radius: 8px; object-fit: cover; flex: none; }
    .apex-right strong { color: #fff; }
    .apex-time { margin: 2px 0 0; font-variant-numeric: tabular-nums; color: #a1a1aa; }

    /* ---------- cut line between two documents shown one after the other (screen only, never printed) ---------- */
    .cut { display: flex; align-items: center; gap: 14px; padding: 26px 28px; margin: 22px 0; background: #eef2f8; color: #475569; font-size: 11px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
    .cut::before, .cut::after { content: ""; flex: 1; border-top: 2px dashed #7b8aa3; }
    .cut span { white-space: nowrap; }
    .cut .scissors { font-size: 18px; letter-spacing: 0; }
    @media print { .cut { display: none; } }

    /* ---------- one page per document: tighter spacing ---------- */
    .sheet.compact .head { padding: 16px 26px 15px; }
    .sheet.compact .logo-box { width: 56px; height: 56px; border-radius: 15px; }
    .sheet.compact .logo-box img { max-width: 47px; max-height: 47px; }
    .sheet.compact .clinic-name { font-size: 21px; }
    .sheet.compact .doc-title { font-size: 17px; margin-top: 5px; }
    .sheet.compact .kind { margin-top: 6px; }
    .sheet.compact .sheet-body { padding: 14px 26px 12px; }
    .sheet.compact .sec { margin: 0 0 10px; }
    .sheet.compact .sec h2 { margin-bottom: 6px; }
    .sheet.compact .sec.band { padding: 10px 14px; }
    .sheet.compact .grid2, .sheet.compact .grid3 { gap: 6px 16px; }
    .sheet.compact .value, .sheet.compact .row, .sheet.compact li, .sheet.compact .box p { font-size: 12.5px; line-height: 1.35; }
    .sheet.compact .muted { font-size: 11px; }
    .sheet.compact li { margin: 2px 0; }
    .sheet.compact .rx-card { padding: 7px 12px; margin: 5px 0; }
    .sheet.compact .rx-list .rx-card { padding-left: 52px; margin: 0; }
    .sheet.compact .fit > .stamp { padding-top: 14px; }
    .sheet.compact .note { margin: 7px 0 0; padding: 7px 11px; font-size: 11.5px; }
    .sheet.compact table.lines { font-size: 11.5px; }
    .sheet.compact table.lines th, .sheet.compact table.lines td { padding: 5px 7px; }
    .sheet.compact .totals { margin-top: 8px; }
    .sheet.compact .totals .tr { padding: 3px 2px; font-size: 12px; }
    .sheet.compact .grand { margin: 9px 0 12px; padding: 10px 18px; }
    .sheet.compact .grand .g-value { font-size: 24px; }
    .sheet.compact .stamp { margin-top: 12px; }
    .sheet.compact .apex-footer { padding: 10px 26px; }
    .sheet.compact .apex-logo { height: 30px; }
  </style>`;
}

/** Header: clinic logo and name (left), MediFlow mark and document type (right). */
export function clinicHeaderHtml(clinic: PrintClinic, meta: HeaderMeta | string, subtitle = "") {
  const m: HeaderMeta = typeof meta === "string" ? { kind: "Document", title: meta, subtitle } : meta;
  const logoUrl = absoluteUrl(clinic.logoUrl);
  const initials = (clinic.clinicName || "Clinic")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
  const logo = logoUrl
    ? `<div class="logo-box"><img src="${escapeHtml(logoUrl)}" alt="" /></div>`
    : `<div class="logo-box"><span>${escapeHtml(initials || "C")}</span></div>`;
  const chips = [clinic.branchName ? `Branch · ${clinic.branchName}` : "", clinic.clinicTin ? `TIN ${clinic.clinicTin}` : "", ...(m.chips ?? [])]
    .filter(Boolean)
    .map((c) => `<span class="chip">${escapeHtml(c)}</span>`)
    .join("");
  return `<header class="head">
    <div class="head-row">
      <div class="clinic-mark">
        ${logo}
        <div style="min-width:0">
          <p class="clinic-name">${escapeHtml(clinic.clinicName || "Clinic")}</p>
          <div class="clinic-meta">${chips}</div>
        </div>
      </div>
      <div class="doc-block">
        <div class="brand-line"><img src="${absoluteUrl("/assets/mediflow-mark.png")}" alt="" />${escapeHtml(MEDIFLOW_SYSTEM.name)}</div>
        <span class="kind">${escapeHtml(m.kind)}</span>
        <p class="doc-title">${escapeHtml(m.title)}</p>
        ${m.subtitle ? `<p class="doc-sub">${escapeHtml(m.subtitle)}</p>` : ""}
      </div>
    </div>
  </header>`;
}

/** Footer: the dark Apex Solution strip, as on the hotcol-user receipts. */
export function apexFooterHtml(rightNote: string) {
  const site = APEX_SOLUTION.website.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return `<footer class="apex-footer">
    <div class="apex-left">
      <img src="${absoluteUrl(APEX_SOLUTION.logoPath)}" alt="${escapeHtml(APEX_SOLUTION.name)}" class="apex-logo" />
      <div>
        <p class="apex-name">${escapeHtml(APEX_SOLUTION.name)}</p>
        <p class="apex-site">Healthcare software · ${escapeHtml(site)}</p>
      </div>
    </div>
    <div class="apex-right">
      <img src="${absoluteUrl("/assets/mediflow-mark.png")}" alt="${escapeHtml(MEDIFLOW_SYSTEM.name)}" />
      <div>
        <p>Powered by <strong>${escapeHtml(MEDIFLOW_SYSTEM.name)}</strong></p>
        <p>${escapeHtml(rightNote)}</p>
        <p class="apex-time">Printed ${escapeHtml(new Date().toLocaleString())}</p>
      </div>
    </div>
  </footer>`;
}

export function section(title: string, bodyHtml: string, className = "") {
  if (!bodyHtml.trim()) return "";
  return `<section class="sec${className ? ` ${className}` : ""}"><h2>${escapeHtml(title)}</h2>${bodyHtml}</section>`;
}

export function emptyLine(text: string) {
  return `<p class="muted">${escapeHtml(text)}</p>`;
}

export function listItems(items: string[]) {
  if (!items.length) return "";
  return `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
}

/** Label / value pairs in a grid (2 or 3 columns). Empty values show a dash. */
export function infoGrid(items: [string, Cell | undefined | null][], columns: 2 | 3 = 2) {
  return `<div class="grid${columns}">${items
    .map(([label, value]) => {
      const text = value == null || value === "" ? "—" : cellHtml(value);
      return `<div><p class="label">${escapeHtml(label)}</p><p class="value">${text}</p></div>`;
    })
    .join("")}</div>`;
}

export function linesTable(head: { text: string; num?: boolean }[], rows: Cell[][]) {
  if (!rows.length) return "";
  return `<table class="lines"><thead><tr>${head
    .map((h) => `<th${h.num ? ' class="num"' : ""}>${escapeHtml(h.text)}</th>`)
    .join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c, i) => `<td${head[i]?.num ? ' class="num"' : ""}>${cellHtml(c)}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

export function totalsBox(rows: [string, string][]) {
  return `<div class="totals">${rows.map(([l, v]) => `<div class="tr"><span>${escapeHtml(l)}</span><span>${escapeHtml(v)}</span></div>`).join("")}</div>`;
}

export function grandTotal(label: string, value: string, side?: string[]) {
  return `<div class="grand"><div><p class="g-label">${escapeHtml(label)}</p><p class="g-value">${escapeHtml(value)}</p></div>${
    side?.length ? `<div class="g-side">${side.map((s) => `<div>${escapeHtml(s)}</div>`).join("")}</div>` : ""
  }</div>`;
}

/** A dashed cut line between two sheets handed to different people. Shown on screen only. */
export function cutLine(label: string) {
  return `<div class="cut"><span class="scissors">&#9986;</span><span>${escapeHtml(label)}</span><span class="scissors">&#9986;</span></div>`;
}

export function signatureLine(left: string, right: string) {
  return `<div class="stamp"><div class="sign">${escapeHtml(left)}</div><div class="sign">${escapeHtml(right)}</div></div>`;
}

/** A full page: header, body, Apex footer. */
export function sheetHtml(clinic: PrintClinic, meta: HeaderMeta, bodyHtml: string, footerNote: string, compact = false) {
  return `<div class="${compact ? "sheet compact" : "sheet"}">${clinicHeaderHtml(clinic, meta)}<div class="sheet-body"><div class="fit">${bodyHtml}</div></div>${apexFooterHtml(footerNote)}</div>`;
}

export function documentHtml(title: string, sheets: string) {
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>${printStyles()}</head><body>${sheets}<script>
(function () {
  // Every sheet is one A4 page. If its content is taller than the room between header and footer, scale it down to fit.
  var PAGE = 296 * 96 / 25.4;
  function fit() {
    document.querySelectorAll(".sheet").forEach(function (sheet) {
      var body = sheet.querySelector(".sheet-body");
      var inner = sheet.querySelector(".fit");
      var head = sheet.querySelector(".head");
      var foot = sheet.querySelector(".apex-footer");
      if (!body || !inner) return;
      // Measure the content at its natural height (not stretched to the page), then pick the largest scale
      // between 0.4 and 1.3 that still fits: long documents shrink, short receipts grow to fill the page.
      inner.style.flex = "none";
      inner.style.zoom = "1";
      var cs = getComputedStyle(body);
      var pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      var room = PAGE - (head ? head.offsetHeight : 0) - (foot ? foot.offsetHeight : 0) - pad - 2;
      var h = function () { return inner.getBoundingClientRect().height; };
      var lo = 0.4, hi = 1.3;
      inner.style.zoom = String(hi);
      if (h() <= room) {
        lo = hi;
      } else {
        for (var i = 0; i < 10; i++) {
          var mid = (lo + hi) / 2;
          inner.style.zoom = String(mid);
          if (h() <= room) lo = mid; else hi = mid;
        }
      }
      inner.style.zoom = String(lo);
      inner.style.flex = "";
    });
  }
  window.addEventListener("load", fit);
  window.addEventListener("beforeprint", fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})();
</script></body></html>`;
}

export const PRINT_EVENT = "mediflow:print-preview";
export type PrintRequest = { html: string; title: string };

let hostMounted = false;
export function setPrintHostMounted(value: boolean) {
  hostMounted = value;
}

/** Fetch the logos once so the first preview does not wait for them. */
export function preloadPrintAssets() {
  if (typeof window === "undefined") return;
  for (const path of [APEX_SOLUTION.logoPath, "/assets/mediflow-mark.png"]) {
    const img = new Image();
    img.src = absoluteUrl(path);
  }
}

/**
 * Shows the document in the on-page preview (see PrintPreviewHost) where it is printed with one click.
 * Falls back to a print window only when the preview host is not on the page.
 */
export function openPrintWindow(markup: string, title: string) {
  if (typeof window === "undefined") return false;
  if (hostMounted) {
    window.dispatchEvent(new CustomEvent<PrintRequest>(PRINT_EVENT, { detail: { html: markup, title } }));
    return true;
  }
  const win = window.open("", "_blank", "width=900,height=1000");
  if (!win) return false;
  win.document.write(markup);
  win.document.close();
  win.document.title = title;
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } catch {
      /* ignore */
    }
  }, 600);
  return true;
}

export function printDocument(clinic: PrintClinic, meta: HeaderMeta, bodyHtml: string, footerNote: string) {
  return openPrintWindow(documentHtml(meta.title, sheetHtml(clinic, meta, bodyHtml, footerNote)), meta.title);
}
