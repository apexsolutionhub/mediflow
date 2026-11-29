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
    html, body { margin: 0; padding: 0; }
    * { box-sizing: border-box; }
    html, body { min-width: 210mm; }
    body { margin: 0; font-family: "Segoe UI", system-ui, -apple-system, sans-serif; color: #0f1c2e; background: #fff;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .sheet { min-height: 296mm; display: flex; flex-direction: column; page-break-after: always; background: #fff; }
    .sheet:last-child { page-break-after: auto; }
    .sheet-body { flex: 1; padding: 16px 20px 18px; }
    /* One page per document: the checkout health report and the outside prescription are each fitted to a single A4 sheet. */
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0 8px; align-items: stretch; }
    .pair > .sec { margin-bottom: 5px; min-width: 0; }
    .pair table.lines { font-size: 10.5px; }
    .pair .grid2 { grid-template-columns: 1fr; gap: 1px; }
    .pair .label { margin: 3px 0 0; font-size: 9px; }
    .pair .value { margin: 0; }
    .sheet.compact .head { padding: 9px 18px 8px; }
    .sheet.compact .logo-box { width: 44px; height: 44px; }
    .sheet.compact .clinic-name { font-size: 18px; }
    .sheet.compact .doc-title { font-size: 15px; margin-top: 4px; }
    .sheet.compact .kind { margin-top: 5px; }
    .sheet.compact .sheet-body { padding: 10px 16px 8px; }
    .sheet.compact .sec { margin: 0 0 5px; padding: 5px 10px; }
    .sheet.compact .sec h2 { margin: 0 0 4px; font-size: 10.5px; }
    .sheet.compact .grid2, .sheet.compact .grid3 { gap: 4px 14px; }
    .sheet.compact .value, .sheet.compact .row, .sheet.compact li, .sheet.compact .box p { font-size: 11.5px; line-height: 1.35; }
    .sheet.compact .muted { font-size: 10.5px; }
    .sheet.compact li { margin: 2px 0; }
    .sheet.compact .rx-card { padding: 6px 10px; margin: 5px 0; }
    .sheet.compact .note { margin: 6px 0 0; padding: 6px 10px; font-size: 11px; }
    .sheet.compact table.lines { font-size: 11px; }
    .sheet.compact table.lines th { padding: 4px 8px; }
    .sheet.compact table.lines td { padding: 4px 8px; }
    .sheet.compact .totals { margin: 6px 0 0; padding: 5px 11px; }
    .sheet.compact .totals .tr { font-size: 11.5px; padding: 1px 0; }
    .sheet.compact .grand { margin: 6px 0 0; padding: 8px 14px; }
    .sheet.compact .grand .g-value { font-size: 21px; }
    .sheet.compact .stamp { margin: 8px 0 0; }
    .sheet.compact .apex-footer { padding: 9px 16px; }
    .sheet.compact .apex-logo { height: 30px; }

    .head { position: relative; background: linear-gradient(115deg, #0b2b63 0%, #12489a 55%, #0d9488 100%); color: #fff; padding: 16px 20px 14px; }
    .head-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .clinic-mark { display: flex; gap: 12px; align-items: center; min-width: 0; }
    .logo-box { flex: none; width: 54px; height: 54px; border-radius: 14px; background: #fff; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 0 0 2px rgba(255,255,255,.35); overflow: hidden; }
    .logo-box img { max-width: 46px; max-height: 46px; object-fit: contain; }
    .logo-box span { font-weight: 800; font-size: 19px; color: #0b2b63; letter-spacing: .02em; }
    .clinic-name { margin: 0; font-size: 21px; font-weight: 800; letter-spacing: .01em; line-height: 1.15; }
    .clinic-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .chip { display: inline-block; padding: 2px 9px; border-radius: 999px; background: rgba(255,255,255,.17); border: 1px solid rgba(255,255,255,.3);
      font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .doc-block { text-align: right; min-width: 0; }
    .brand-line { display: flex; justify-content: flex-end; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; opacity: .95; }
    .brand-line img { height: 22px; width: 22px; border-radius: 6px; object-fit: cover; background: #fff; }
    .kind { display: inline-block; margin-top: 8px; padding: 3px 11px; border-radius: 999px; background: #fff; color: #0b2b63; font-size: 10.5px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; }
    .doc-title { margin: 6px 0 0; font-size: 17px; font-weight: 800; }
    .doc-sub { margin: 3px 0 0; font-size: 11.5px; opacity: .88; }

    .kicker { font-size: 10px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: #e8951e; margin: 0 0 4px; }
    .sec { margin: 0 0 12px; padding: 11px 14px; border: 1px solid #d7e0ec; border-radius: 12px; background: #fbfcfe; break-inside: avoid; }
    .sec h2 { margin: 0 0 8px; font-size: 11.5px; letter-spacing: .13em; text-transform: uppercase; color: #12489a; display: flex; align-items: center; gap: 6px; }
    .sec h2::before { content: ""; width: 4px; height: 13px; border-radius: 2px; background: #0d9488; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; }
    .grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px 14px; }
    .label { font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: #5b6b82; margin: 0 0 2px; font-weight: 600; }
    .value { margin: 0; font-size: 13px; line-height: 1.45; color: #0f1c2e; word-break: break-word; }
    .row { display: grid; grid-template-columns: 140px 1fr; gap: 8px; font-size: 13px; margin: 0 0 6px; }
    .row .label { font-size: 12px; text-transform: none; letter-spacing: 0; }
    .muted { margin: 0; font-size: 12px; color: #5b6b82; }
    ul { margin: 0; padding-left: 18px; }
    li { margin: 4px 0; font-size: 13px; line-height: 1.45; }
    .rx-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin: 8px 0; background: #fff; }
    .rx-name { margin: 0; font-weight: 700; color: #12305f; }
    .rx-meta { margin: 4px 0 0; font-size: 12px; color: #475569; white-space: pre-wrap; }
    .box { border: 1px solid #d7e0ec; border-radius: 12px; padding: 10px 14px; margin: 8px 0; background: #fff; }
    .box p { margin: 4px 0 0; font-size: 13px; line-height: 1.5; }
    .note { margin: 10px 0 0; padding: 9px 12px; border-radius: 10px; border: 1px dashed #e8951e; background: #fff8eb; font-size: 12px; color: #7a4b00; }
    .badge { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    .badge.warn { background: #fff7ed; color: #b45309; border-color: #fed7aa; }
    .badge.bad { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }

    table.lines { width: 100%; border-collapse: collapse; font-size: 12.5px; border: 1px solid #d7e0ec; border-radius: 10px; overflow: hidden; }
    table.lines th { background: #eef3fb; color: #12489a; text-align: left; font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; padding: 8px 10px; }
    table.lines td { padding: 8px 10px; border-top: 1px solid #e8eef7; vertical-align: top; }
    table.lines .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    table.lines .sub { display: block; color: #5b6b82; font-size: 11px; margin-top: 1px; }
    .totals { margin: 12px 0 0; border: 1px solid #d7e0ec; border-radius: 12px; padding: 10px 14px; background: #fbfcfe; }
    .totals .tr { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; padding: 3px 0; font-variant-numeric: tabular-nums; }
    .totals .tr span:first-child { color: #5b6b82; }
    .grand { margin: 12px 0 0; padding: 12px 16px; border-radius: 12px; background: linear-gradient(115deg, #ecfdf5, #e6f4f1); border: 1px solid #a7f3d0;
      display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
    .grand .g-label { font-size: 10px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #047857; margin: 0; }
    .grand .g-value { margin: 2px 0 0; font-size: 26px; font-weight: 800; color: #064e3b; font-variant-numeric: tabular-nums; }
    .grand .g-side { font-size: 12.5px; color: #065f46; line-height: 1.5; }
    .stamp { margin: 14px 0 0; display: flex; justify-content: space-between; gap: 16px; font-size: 11px; color: #5b6b82; }
    .stamp .sign { flex: 1; border-top: 1px solid #9aa7ba; padding-top: 4px; text-align: center; }

    .apex-footer { margin-top: auto; display: flex; justify-content: space-between; gap: 16px; align-items: center;
      background: #09090b; color: #fff; padding: 12px 18px; break-inside: avoid; page-break-inside: avoid; }
    .apex-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .apex-logo { height: 38px; width: auto; max-width: 140px; object-fit: contain; }
    .apex-name { margin: 0; font-size: 13px; font-weight: 700; }
    .apex-site { margin: 2px 0 0; font-size: 11px; color: #a1a1aa; }
    .apex-right { display: flex; align-items: center; gap: 9px; text-align: right; font-size: 11px; color: #d4d4d8; line-height: 1.45; }
    .apex-right img { height: 28px; width: 28px; border-radius: 7px; object-fit: cover; flex: none; }
    .apex-right strong { color: #fff; }
    .apex-time { margin: 2px 0 0; font-variant-numeric: tabular-nums; color: #a1a1aa; }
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

export function section(title: string, bodyHtml: string) {
  if (!bodyHtml.trim()) return "";
  return `<section class="sec"><h2>${escapeHtml(title)}</h2>${bodyHtml}</section>`;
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
      inner.style.zoom = "1";
      var cs = getComputedStyle(body);
      var pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      var room = PAGE - (head ? head.offsetHeight : 0) - (foot ? foot.offsetHeight : 0) - pad - 2;
      var h = function () { return inner.getBoundingClientRect().height; };
      if (h() > room) {
        // Text re-wraps as it shrinks, so search for the largest scale that still fits.
        var lo = 0.4, hi = 1;
        for (var i = 0; i < 9; i++) {
          var mid = (lo + hi) / 2;
          inner.style.zoom = String(mid);
          if (h() <= room) lo = mid; else hi = mid;
        }
        inner.style.zoom = String(lo);
      }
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
