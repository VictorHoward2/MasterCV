import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const args = {
    input: path.join(ROOT, "data", "master-cv.json"),
    htmlOut: path.join(ROOT, "index.html"),
    pdfOut: null,
    noPdf: false,
    screenshots: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--input" && argv[i + 1]) args.input = path.resolve(argv[++i]);
    else if (a === "--html-out" && argv[i + 1]) args.htmlOut = path.resolve(argv[++i]);
    else if (a === "--pdf-out" && argv[i + 1]) args.pdfOut = path.resolve(argv[++i]);
    else if (a === "--no-pdf") args.noPdf = true;
    else if (a === "--screenshots") args.screenshots = true;
  }
  return args;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Allow only simple inline emphasis tags (<strong>, <em>, <code>) in highlight bullets
function safeRichText(str) {
  const escaped = escapeHtml(str);
  return escaped
    .replace(/&lt;strong&gt;(.*?)&lt;\/strong&gt;/gi, "<strong>$1</strong>")
    .replace(/&lt;em&gt;(.*?)&lt;\/em&gt;/gi, "<em>$1</em>")
    .replace(/&lt;code&gt;(.*?)&lt;\/code&gt;/gi, "<code>$1</code>");
}

function safeUrl(url) {
  const trimmed = String(url ?? "").trim();
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return escapeHtml(trimmed);
  return "#";
}

function renderTags(tags, ariaLabel = "Technologies") {
  if (!Array.isArray(tags) || tags.length === 0) return "";
  return `<ul class="tag-list" aria-label="${escapeHtml(ariaLabel)}">${tags
    .map((t) => `<li class="tag">${escapeHtml(t)}</li>`)
    .join("")}</ul>`;
}

function renderHtml(cv, cssContent) {
  const meta = cv.meta ?? {};
  const labels = {
    summary: "Tóm tắt chuyên môn",
    experience: "Kinh nghiệm làm việc",
    projects: "Dự án nổi bật",
    skills: "Kỹ năng",
    education: "Học vấn",
    certifications: "Chứng chỉ & Giải thưởng",
    languages: "Ngôn ngữ",
    credential: "Credential",
    techAria: "Technologies",
    navAria: "CV Navigation",
    contactAria: "Contact Information",
    printPdf: "Download PDF",
    updatedAt: "Updated",
    sampleNote: "Sample data. Update data/master-cv.json with your CV details.",
    ...(meta.labels ?? {}),
  };

  const lang = escapeHtml(meta.lang ?? "vi");
  const title = escapeHtml(meta.title ?? `${cv.basics?.name ?? "CV"} — Resume`);
  const description = escapeHtml(meta.description ?? `CV của ${cv.basics?.name ?? ""}`);
  const accentOverride =
    meta.accentColor && /^#[0-9a-f]{3,8}$/i.test(meta.accentColor)
      ? `\n:root { --accent-light: ${meta.accentColor}; }`
      : "";

  const b = cv.basics ?? {};
  const contactItems = [];
  if (b.location) contactItems.push(`<li><span>${escapeHtml(b.location)}</span></li>`);
  if (b.email) {
    contactItems.push(
      `<li><a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a></li>`
    );
  }
  if (b.phone) {
    const telHref = String(b.phone).replace(/[^\d+]/g, "");
    contactItems.push(`<li><a href="tel:${escapeHtml(telHref)}">${escapeHtml(b.phone)}</a></li>`);
  }
  if (b.website) {
    const display = b.website.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    contactItems.push(
      `<li><a href="${safeUrl(b.website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(display)}</a></li>`
    );
  }
  for (const link of b.links ?? []) {
    if (!link?.url) continue;
    contactItems.push(
      `<li><a href="${safeUrl(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.display ?? link.label ?? link.url)}</a></li>`
    );
  }

  const navLabels = meta.navLabels ?? {};
  const navLinks = [];
  if (b.summary) navLinks.push(`<a href="#summary">${escapeHtml(navLabels.summary ?? labels.summary)}</a>`);
  if (cv.experience?.length) navLinks.push(`<a href="#experience">${escapeHtml(navLabels.experience ?? labels.experience)}</a>`);
  if (cv.projects?.length) navLinks.push(`<a href="#projects">${escapeHtml(navLabels.projects ?? labels.projects)}</a>`);
  if (cv.skills?.length) navLinks.push(`<a href="#skills">${escapeHtml(navLabels.skills ?? labels.skills)}</a>`);
  if (cv.education?.length) navLinks.push(`<a href="#education">${escapeHtml(navLabels.education ?? labels.education)}</a>`);

  const summarySection = b.summary
    ? `<section class="cv-section" id="summary" aria-labelledby="heading-summary">
        <h2 class="section-title" id="heading-summary">${escapeHtml(labels.summary)}</h2>
        <p class="summary-text">${safeRichText(b.summary)}</p>
      </section>`
    : "";

  const experienceSection = cv.experience?.length
    ? `<section class="cv-section" id="experience" aria-labelledby="heading-experience">
        <h2 class="section-title" id="heading-experience">${escapeHtml(labels.experience)}</h2>
        <div class="entry-list">
          ${cv.experience
            .map((item) => {
              const dateRange = [item.start, item.end].filter(Boolean).join(" – ");
              const bullets = (item.highlights ?? [])
                .map((h) => `<li>${safeRichText(h)}</li>`)
                .join("");
              return `<article class="entry">
                <div class="entry-header">
                  <div class="entry-title-group">
                    <h3 class="entry-role">${escapeHtml(item.role)}</h3>
                    <p class="entry-org">${escapeHtml(item.company)}</p>
                  </div>
                  <div class="entry-meta">
                    ${dateRange ? `<time>${escapeHtml(dateRange)}</time>` : ""}
                    ${item.location ? `<span>· ${escapeHtml(item.location)}</span>` : ""}
                  </div>
                </div>
                ${item.description ? `<p class="entry-desc">${safeRichText(item.description)}</p>` : ""}
                ${bullets ? `<ul class="entry-highlights">${bullets}</ul>` : ""}
                ${renderTags(item.tags, labels.techAria)}
              </article>`;
            })
            .join("\n          ")}
        </div>
      </section>`
    : "";

  const projectsSection = cv.projects?.length
    ? `<section class="cv-section" id="projects" aria-labelledby="heading-projects">
        <h2 class="section-title" id="heading-projects">${escapeHtml(labels.projects)}</h2>
        <div class="entry-list">
          ${cv.projects
            .map((proj) => {
              const nameHtml = proj.url
                ? `<a href="${safeUrl(proj.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(proj.name)}</a>`
                : escapeHtml(proj.name);
              const bullets = (proj.highlights ?? [])
                .map((h) => `<li>${safeRichText(h)}</li>`)
                .join("");
              return `<article class="entry">
                <div class="entry-header">
                  <div class="entry-title-group">
                    <h3 class="entry-role">${nameHtml}</h3>
                    ${proj.role ? `<p class="entry-org">${escapeHtml(proj.role)}</p>` : ""}
                  </div>
                  <div class="entry-meta">
                    ${proj.date ? `<time>${escapeHtml(proj.date)}</time>` : ""}
                  </div>
                </div>
                ${proj.description ? `<p class="entry-desc">${safeRichText(proj.description)}</p>` : ""}
                ${bullets ? `<ul class="entry-highlights">${bullets}</ul>` : ""}
                ${renderTags(proj.tags, labels.techAria)}
              </article>`;
            })
            .join("\n          ")}
        </div>
      </section>`
    : "";

  const skillsSection = cv.skills?.length
    ? `<section class="cv-section" id="skills" aria-labelledby="heading-skills">
        <h2 class="section-title" id="heading-skills">${escapeHtml(labels.skills)}</h2>
        <dl class="skills-grid">
          ${cv.skills
            .map(
              (s) =>
                `<dt>${escapeHtml(s.group)}</dt><dd>${escapeHtml((s.items ?? []).join(", "))}</dd>`
            )
            .join("\n          ")}
        </dl>
      </section>`
    : "";

  const educationSection = cv.education?.length
    ? `<section class="cv-section" id="education" aria-labelledby="heading-education">
        <h2 class="section-title" id="heading-education">${escapeHtml(labels.education)}</h2>
        <div class="entry-list">
          ${cv.education
            .map((edu) => {
              const dateRange = [edu.start, edu.end].filter(Boolean).join(" – ");
              return `<article class="entry">
                <div class="entry-header">
                  <div class="entry-title-group">
                    <h3 class="entry-role">${escapeHtml(edu.school)}</h3>
                    <p class="entry-org">${escapeHtml(edu.degree)}</p>
                  </div>
                  <div class="entry-meta">
                    ${dateRange ? `<time>${escapeHtml(dateRange)}</time>` : ""}
                  </div>
                </div>
                ${edu.details ? `<p class="entry-desc">${safeRichText(edu.details)}</p>` : ""}
              </article>`;
            })
            .join("\n          ")}
        </div>
      </section>`
    : "";

  const certsHtml = cv.certifications?.length
    ? `<section class="cv-section" id="certifications" aria-labelledby="heading-certs">
        <h2 class="section-title" id="heading-certs">${escapeHtml(labels.certifications)}</h2>
        <ul class="compact-list">
          ${cv.certifications
            .map((c) => {
              const nameHtml = c.url
                ? `<a href="${safeUrl(c.url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(c.name)}</strong></a>`
                : `<strong>${escapeHtml(c.name)}</strong>`;
              const credHtml = c.url
                ? ` · <a class="cert-link" href="${safeUrl(c.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(labels.credential)}</a>`
                : "";
              return `<li class="compact-item">
                <span>${nameHtml}${c.issuer ? ` — ${escapeHtml(c.issuer)}` : ""}${credHtml}</span>
                ${c.date ? `<time class="compact-meta">${escapeHtml(c.date)}</time>` : ""}
              </li>`;
            })
            .join("\n          ")}
        </ul>
      </section>`
    : "";

  const langsHtml = cv.languages?.length
    ? `<section class="cv-section" id="languages" aria-labelledby="heading-langs">
        <h2 class="section-title" id="heading-langs">${escapeHtml(labels.languages)}</h2>
        <ul class="compact-list">
          ${cv.languages
            .map(
              (l) => `<li class="compact-item compact-item--inline">
                <strong>${escapeHtml(l.name)}:</strong>
                <span class="compact-meta">${escapeHtml(l.level)}</span>
              </li>`
            )
            .join("\n          ")}
        </ul>
      </section>`
    : "";

  const bottomSection =
    certsHtml && langsHtml
      ? `<div class="two-col-meta">${certsHtml}${langsHtml}</div>`
      : `${certsHtml}${langsHtml}`;

  const sampleBanner = meta.showSampleBanner
    ? `<aside class="sample-banner" aria-label="Ghi chú dữ liệu mẫu">
        <p>${escapeHtml(labels.sampleNote)}</p>
      </aside>`
    : "";

  const pdfFileName = meta.pdfFileName ?? "CV.pdf";
  const pdfHref = meta.pdfHref ?? `./dist/${pdfFileName}`;
  const actionButton = pdfHref
    ? `<a class="btn-print" href="${escapeHtml(pdfHref)}" target="_blank" rel="noopener">${escapeHtml(labels.printPdf)}</a>`
    : `<button class="btn-print" type="button" onclick="window.print()">${escapeHtml(labels.printPdf)}</button>`;

  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="description" content="${description}">
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>${cssContent}${accentOverride}</style>
</head>
<body>
  <header class="toolbar">
    <div class="toolbar-inner">
      <nav class="toolbar-nav" aria-label="${escapeHtml(labels.navAria)}">
        ${navLinks.join("\n        ")}
      </nav>
      <div class="toolbar-actions">
        ${meta.updatedAt ? `<span class="toolbar-updated">${escapeHtml(labels.updatedAt)}: ${escapeHtml(meta.updatedAt)}</span>` : ""}
        ${actionButton}
      </div>
    </div>
  </header>

  ${sampleBanner}

  <main class="page-shell">
    <article class="cv-sheet">
      <header class="cv-header">
        <div>
          <h1 class="cv-name">${escapeHtml(b.name)}</h1>
          ${b.headline ? `<p class="cv-headline">${escapeHtml(b.headline)}</p>` : ""}
        </div>
        ${contactItems.length ? `<ul class="contact-list" aria-label="${escapeHtml(labels.contactAria)}">${contactItems.join("")}</ul>` : ""}
      </header>

      ${summarySection}
      ${experienceSection}
      ${projectsSection}
      ${skillsSection}
      ${educationSection}
      ${bottomSection}
    </article>
  </main>
</body>
</html>
`;
}

function findBrowser() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function runBrowser(browserPath, args, tmpProfile) {
  return spawnSync(
    browserPath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--incognito",
      `--user-data-dir=${tmpProfile}`,
      ...args,
    ],
    { encoding: "utf-8" }
  );
}

async function captureMobileScreenshot(browserPath, fileUrl, outPng, tmpProfile) {
  const proc = spawn(
    browserPath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--incognito",
      "--remote-debugging-port=0",
      `--user-data-dir=${tmpProfile}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  );

  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("DevTools startup timeout")), 10000);
    proc.stderr.on("data", (buf) => {
      const m = buf.toString().match(/ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });

  try {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = targets.find((t) => t.type === "page");
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve) => ws.addEventListener("open", resolve));
    let id = 0;
    const pending = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    });
    const send = (method, params = {}) =>
      new Promise((resolve) => {
        const mid = ++id;
        pending.set(mid, resolve);
        ws.send(JSON.stringify({ id: mid, method, params }));
      });

    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await send("Page.navigate", { url: fileUrl });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const shot = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(outPng, Buffer.from(shot.result.data, "base64"));
    ws.close();
  } finally {
    proc.kill();
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cv = JSON.parse(fs.readFileSync(args.input, "utf-8"));
  const css = fs.readFileSync(path.join(ROOT, "templates", "styles.css"), "utf-8");

  const html = renderHtml(cv, css);
  fs.mkdirSync(path.dirname(args.htmlOut), { recursive: true });
  fs.writeFileSync(args.htmlOut, html, "utf-8");
  console.log(`HTML -> ${args.htmlOut}`);

  if (args.noPdf && !args.screenshots) return;

  const browser = findBrowser();
  if (!browser) {
    console.warn("Không tìm thấy Chrome/Edge để xuất PDF hoặc chụp ảnh preview.");
    return;
  }

  const distDir = path.join(ROOT, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  const pdfFileName = cv.meta?.pdfFileName ?? "CV.pdf";
  const pdfOut = args.pdfOut ?? path.join(distDir, pdfFileName);
  const fileUrl = pathToFileURL(args.htmlOut).href;
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "mastercv-chrome-"));

  try {
    if (!args.noPdf) {
      fs.mkdirSync(path.dirname(pdfOut), { recursive: true });
      const res = runBrowser(
        browser,
        ["--no-pdf-header-footer", `--print-to-pdf=${pdfOut}`, "--virtual-time-budget=5000", fileUrl],
        tmpProfile
      );
      if (res.status !== 0 || !fs.existsSync(pdfOut)) {
        throw new Error(`Xuất PDF thất bại (code ${res.status}): ${res.stderr}`);
      }
      const kb = (fs.statSync(pdfOut).size / 1024).toFixed(1);
      console.log(`PDF  -> ${pdfOut} (${kb} KB)`);
    }

    if (args.screenshots) {
      const desktopPng = path.join(distDir, "preview-desktop.png");
      const mobilePng = path.join(distDir, "preview-mobile.png");

      runBrowser(
        browser,
        [
          "--window-size=1280,1000",
          "--hide-scrollbars",
          `--screenshot=${desktopPng}`,
          "--virtual-time-budget=5000",
          fileUrl,
        ],
        tmpProfile
      );
      console.log(`IMG  -> ${desktopPng}`);

      await captureMobileScreenshot(browser, fileUrl, mobilePng, tmpProfile);
      console.log(`IMG  -> ${mobilePng}`);
    }
  } finally {
    fs.rmSync(tmpProfile, { recursive: true, force: true });
  }
}

main();
