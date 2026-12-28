/**
 * Card Design Studio, Admit Card, Result Card (Standard + Board Official DMC),
 * Student ID Card, Dual Fee Challan Templates, Course Completion Diploma,
 * Academic Prospectus & Leaving Certificate Print Engine.
 * Syncs templates directly with Firestore `users/{uid}/cardDesigns/{cardType}` and prints via PC Print / PDF.
 */

const CARD_PRESETS = {
  WAVE_PORTRAIT: { label: "Wave Gradient", primaryHex: "#7C3AED", secondaryHex: "#4C1D95", accentHex: "#FDE047", cardBgHex: "#FFFFFF", textColorHex: "#0F172A", photoShape: "Circle", orientation: "Portrait" },
  MODERN_DARK_SPLIT: { label: "Modern Dark", primaryHex: "#16A34A", secondaryHex: "#111827", accentHex: "#22C55E", cardBgHex: "#1E293B", textColorHex: "#F8FAFC", photoShape: "RoundedSquare", orientation: "Portrait" },
  CLASSIC_LANDSCAPE: { label: "Campus Landscape", primaryHex: "#1D4ED8", secondaryHex: "#0F172A", accentHex: "#F59E0B", cardBgHex: "#FFFFFF", textColorHex: "#0F172A", photoShape: "RoundedSquare", orientation: "Landscape" },
  ROYAL_NAVY: { label: "Royal Navy", primaryHex: "#082754", secondaryHex: "#1E3A8A", accentHex: "#FDE047", cardBgHex: "#FFFFFF", textColorHex: "#0F172A", photoShape: "Circle", orientation: "Portrait" },
  CUSTOM_SCRATCH: { label: "Custom Studio", primaryHex: "#0D9488", secondaryHex: "#134E4A", accentHex: "#FEF08A", cardBgHex: "#FFFBEB", textColorHex: "#0F172A", photoShape: "RoundedSquare", orientation: "Portrait" }
};

function esc(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function localTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatReadableDate(dateStr) {
  const s = String(dateStr || "").trim();
  if (!s) return "-";
  const d = new Date(s.length === 10 ? `${s}T00:00:00` : s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function numberToWords(num) {
  const n = Math.round(Number(num || 0));
  if (!Number.isFinite(n) || n <= 0) return "Zero";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const belowThousand = (x) => {
    if (x === 0) return "";
    if (x < 20) return ones[x];
    if (x < 100) return `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`;
    return `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? " " + belowThousand(x % 100) : ""}`;
  };
  const parts = [];
  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const rest = n % 1000;
  if (millions) parts.push(`${belowThousand(millions)} Million`);
  if (thousands) parts.push(`${belowThousand(thousands)} Thousand`);
  if (rest) parts.push(belowThousand(rest));
  return parts.join(" ").trim();
}

export function currencyAmountWords(amount, currency = "PKR") {
  const word = numberToWords(amount);
  const prefix = String(currency).toUpperCase() === "PKR" ? "Rupees" : String(currency || "Rupees");
  return `${prefix} ${word} Only`;
}

function dobToWords(dobStr) {
  const raw = String(dobStr || "").trim();
  if (!raw) return "-";
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const parts = raw.split(/[-/]/).map((x) => x.trim());
  if (parts.length === 3) {
    let year = 0, month = 0, day = 0;
    if (parts[0].length === 4) {
      year = Number(parts[0]); month = Number(parts[1]); day = Number(parts[2]);
    } else if (parts[2].length === 4) {
      day = Number(parts[0]); month = Number(parts[1]); year = Number(parts[2]);
    }
    if (year > 1950 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${numberToWords(day)} ${months[month - 1]} ${numberToWords(year)}`;
    }
  }
  return raw;
}

export function renderPseudoBarcode(seedText) {
  const txt = String(seedText || "ABC-ADMIN-DOC");
  let x = 0;
  const bars = [];
  for (let i = 0; i < 36; i++) {
    const code = txt.charCodeAt(i % txt.length) + i * 7;
    const w = (code % 3) + 1.5;
    if (code % 2 === 0 || i % 3 === 0) {
      bars.push(`<rect x="${x}" y="0" width="${w}" height="28" fill="#0F172A" />`);
    }
    x += w + ((code % 2) + 1.4);
  }
  return `<svg viewBox="0 0 ${Math.ceil(x)} 28" width="100%" height="26" preserveAspectRatio="none" aria-hidden="true">${bars.join("")}</svg>`;
}

/**
 * Dual-Template Print-Ready Fee Challan HTML Builder
 */
export function buildChallanPrintHtml({
  schoolName = "Institute Portal",
  tagline = "",
  address = "",
  phone = "",
  logoUrl = "",
  currency = "PKR",
  student = {},
  fee = {},
  cfg = {},
}) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(cfg.accentColor || "")) ? cfg.accentColor : "#1E3A8A";
  const templateType = cfg.templateType === "4copy" ? "4copy" : "single";
  const challanNo = fee.challanNo || fee.id?.slice(-6).toUpperCase() || String(Date.now()).slice(-6);
  const stuName = student.studentName || student.name || fee.studentName || "Student";
  const stuId = student.studentId || student.lmsPortalId || student.rollNo || "-";
  const stuClass = student.className || fee.className || "-";
  const sessionLabel = student.currentSession || cfg.sessionLabel || "";
  const issueDate = fee.dateStr || localTodayStr();
  const dueDate = fee.dueDate || cfg.defaultDueDate || issueDate;
  const validityDate = fee.validityDate || cfg.defaultValidityDate || dueDate;
  const bankName = cfg.bankName || "Bank Account";
  const bankAccount = cfg.bankAccount || "Configure in Admin Settings";
  const altLabel = cfg.walletLabel || "EasyPaisa / JazzCash";
  const altNumber = cfg.walletNumber || "-";
  const lateFinePerDay = Number(fee.lateFinePerDay ?? cfg.lateFinePerDay ?? 0);
  const noteText = cfg.challanNote || "All fee are non refundable.";

  const totalBilled = Number(fee.feeAmount || 0);
  const breakdown = {
    tuition: Number(fee.tuitionFee ?? (/tuition/i.test(fee.category || "") ? totalBilled : 0)),
    fine: Number(fee.fineFee ?? (/fine/i.test(fee.category || "") ? totalBilled : 0)),
    admission: Number(fee.admissionFee ?? (/admission/i.test(fee.category || "") ? totalBilled : 0)),
    reg: Number(fee.regFee ?? (/reg/i.test(fee.category || "") ? totalBilled : 0)),
    verif: Number(fee.verifFee ?? (/verif/i.test(fee.category || "") ? totalBilled : 0)),
    exam: Number(fee.examFee ?? (/exam/i.test(fee.category || "") ? totalBilled : 0)),
    hostel: Number(fee.hostelFee ?? (/hostel/i.test(fee.category || "") ? totalBilled : 0)),
  };
  const itemSum = Object.values(breakdown).reduce((a, b) => a + b, 0);
  if (itemSum === 0 && totalBilled > 0) breakdown.tuition = totalBilled;
  const grandTotal = itemSum > 0 ? itemSum : totalBilled;
  const afterDue = Number(fee.afterDueAmount || (grandTotal + (lateFinePerDay > 0 ? lateFinePerDay * 5 : 0)));

  if (templateType === "4copy") {
    const copies = ["Student Copy", "Campus Copy", "Accounts Copy", "Bank Copy"];
    const channelsHtml = (cfg.paymentChannels || "1. Deposit at designated Bank Branch\n2. IBFT / Mobile Banking App\n3. EasyPaisa / JazzCash Bill Payment")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((line) => `<div>${esc(line)}</div>`)
      .join("");

    return `
      <div class="challan-4copy-page" style="--challan-accent:${esc(accent)};">
        ${copies.map((copyLabel) => `
          <div class="challan-strip">
            <div class="challan-side-label">${esc(copyLabel)}</div>
            <div class="challan-strip-body">
              <div class="challan-strip-head">
                <div class="challan-brand-row">
                  ${logoUrl ? `<img class="challan-logo" src="${esc(logoUrl)}" alt="Logo" />` : `<div class="challan-logo-box">${esc(schoolName.charAt(0))}</div>`}
                  <div>
                    <div class="challan-inst-name">${esc(schoolName)}</div>
                    <div class="challan-inst-sub">${esc(tagline || address || "Official Fee Voucher")}</div>
                  </div>
                </div>
                <div class="challan-due-tag">Due Date: <strong>${esc(formatReadableDate(dueDate))}</strong></div>
              </div>

              <div class="challan-strip-grid">
                <div class="challan-meta-col">
                  <div><span>Issue Date:</span> <strong>${esc(formatReadableDate(issueDate))}</strong></div>
                  <div><span>Fee Period:</span> <strong>${esc(fee.feePeriod || fee.category || "Tuition Fee")}</strong></div>
                  <div><span>Challan ID:</span> <strong>${esc(challanNo)}</strong></div>
                  <div><span>Student ID:</span> <strong>${esc(stuId)}</strong></div>
                  <div><span>Class / Sec:</span> <strong>${esc(stuClass)}</strong></div>
                  <div><span>Bank / Code:</span> <strong>${esc(bankName)} (${esc(bankAccount)})</strong></div>
                </div>
                <div class="challan-amt-col">
                  <table>
                    <thead><tr><th>Fee Description</th><th style="text-align:right;">Amount (${esc(currency)})</th></tr></thead>
                    <tbody>
                      <tr><td>${esc(fee.category || "Institute Fee")}</td><td style="text-align:right;">${grandTotal.toLocaleString()}</td></tr>
                      <tr><td><strong>Amount Payable (Within Due Date)</strong></td><td style="text-align:right;"><strong>${grandTotal.toLocaleString()}</strong></td></tr>
                      <tr><td colspan="2" class="challan-words">${esc(currencyAmountWords(grandTotal, currency))}</td></tr>
                      <tr><td>Amount Payable (After Due Date)</td><td style="text-align:right;">${afterDue.toLocaleString()}</td></tr>
                      <tr><td colspan="2" class="challan-words">${esc(currencyAmountWords(afterDue, currency))}</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div class="challan-strip-foot">
                <div class="challan-channels">
                  <strong>NOTE: Fee may be deposited via:</strong>
                  <div class="challan-chan-grid">${channelsHtml}</div>
                </div>
                <div class="challan-barcode-mini">${renderPseudoBarcode(`${challanNo}-${stuId}`)}</div>
              </div>
              <div class="challan-pv-line">
                <span>&gt;&gt;&gt; P.V. # ${esc(stuId)} &gt;&gt;&gt; Challan: ${esc(challanNo)} &gt;&gt;&gt; Name: ${esc(stuName.toUpperCase())} &gt;&gt;&gt; Status: ${esc(fee.status || "Pending")}</span>
              </div>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  return `
    <div class="challan-single-sheet" style="--challan-accent:${esc(accent)};">
      <div class="cs-top-row">
        <div class="cs-brand">
          ${logoUrl ? `<img class="cs-logo" src="${esc(logoUrl)}" alt="Logo" />` : `<div class="cs-logo-fallback">${esc(schoolName.charAt(0))}</div>`}
          <div>
            <h2>${esc(schoolName)}</h2>
            <div class="tiny muted">${esc(address || tagline || "")} ${phone ? `• ${esc(phone)}` : ""}</div>
          </div>
        </div>
        <div class="cs-challan-no">
          <span>Fee Challan No.</span>
          <strong>${esc(challanNo)}</strong>
        </div>
      </div>

      <div class="cs-bank-row">
        <div><span>${esc(bankName)}:</span> <strong>${esc(bankAccount)}</strong></div>
        <div><span>${esc(altLabel)}:</span> <strong>${esc(altNumber)}</strong></div>
      </div>

      <div class="cs-stu-row">
        <div><span>Name:</span> <strong>${esc(stuName)}</strong></div>
        <div><span>Class / Program:</span> <strong>${esc(stuClass)}</strong></div>
        <div><span>Session:</span> <strong>${esc(sessionLabel || "-")}</strong></div>
        <div><span>Roll / ID:</span> <strong>${esc(stuId)}</strong></div>
      </div>

      <div class="cs-dates-row">
        <div><span>Fee From:</span> <strong>${esc(fee.feePeriod || fee.category || "-")}</strong></div>
        <div><span>Issue Date:</span> <strong>${esc(formatReadableDate(issueDate))}</strong></div>
        <div><span>Due Date:</span> <strong>${esc(formatReadableDate(dueDate))}</strong></div>
        <div><span>Validity:</span> <strong>${esc(formatReadableDate(validityDate))}</strong></div>
      </div>

      <table class="cs-fee-table">
        <thead>
          <tr>
            <th>Tuition Fee</th><th>Fine</th><th>Admission Fee</th><th>Reg Fee</th>
            <th>Verif Fee</th><th>Exam Fee</th><th>Hostel Fee</th><th>Total (${esc(currency)})</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${breakdown.tuition ? breakdown.tuition.toLocaleString() : "-"}</td>
            <td>${breakdown.fine ? breakdown.fine.toLocaleString() : "-"}</td>
            <td>${breakdown.admission ? breakdown.admission.toLocaleString() : "-"}</td>
            <td>${breakdown.reg ? breakdown.reg.toLocaleString() : "-"}</td>
            <td>${breakdown.verif ? breakdown.verif.toLocaleString() : "-"}</td>
            <td>${breakdown.exam ? breakdown.exam.toLocaleString() : "-"}</td>
            <td>${breakdown.hostel ? breakdown.hostel.toLocaleString() : "-"}</td>
            <td><strong>${grandTotal.toLocaleString()}</strong></td>
          </tr>
        </tbody>
      </table>

      <div class="cs-bottom-meta">
        <div>
          <div class="tiny"><strong>In Words:</strong> ${esc(currencyAmountWords(grandTotal, currency))} &nbsp;|&nbsp; <strong>Paid:</strong> ${esc(currency)} ${Number(fee.paidAmount || 0).toLocaleString()} (${esc(fee.status || "Pending")})</div>
          <div class="tiny"><strong>Note:</strong> ${esc(noteText)} ${lateFinePerDay > 0 ? `${esc(currency)} ${lateFinePerDay} per day late fee fine after due date.` : ""}</div>
        </div>
        <div class="cs-sign-box">
          <div class="cs-sig-line">Accounts / Cashier Sig &amp; Stamp</div>
        </div>
      </div>
    </div>
  `;
}

/** Landscape Short-Course Certificate / Diploma Printer */
export function buildDiplomaCertificateHtml({
  schoolName = "Learning Institute",
  address = "",
  phone = "",
  email = "",
  logoUrl = "",
  principalName = "Principal / Director",
  diploma = {},
  accentColor = "#4C1D95",
}) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(accentColor || "")) ? accentColor : "#4C1D95";
  const stuName = diploma.studentName || "Student Name";
  const fatherName = diploma.fatherName || "";
  const relation = diploma.relationLabel || "S/O - D/O";
  const courseTitle = diploma.courseTitle || "Certificate Course";
  const durationLabel = diploma.durationLabel || `${diploma.durationMonths || 3} Month Course`;
  const topics = Array.isArray(diploma.syllabusTopics)
    ? diploma.syllabusTopics
    : String(diploma.syllabusTopics || "").split(",").map((x) => x.trim()).filter(Boolean);
  const serial = diploma.serialNo || "CERT-001";
  const issueDate = formatReadableDate(diploma.issuedAtLabel || localTodayStr());

  return `
    <div class="diploma-cert-sheet" style="--cert-accent:${esc(accent)};">
      <div class="diploma-ribbon-border">
        <div class="diploma-top-banner">
          <div class="diploma-banner-title">${esc(schoolName.toUpperCase())}</div>
          ${address ? `<div class="diploma-banner-sub">${esc(address)}</div>` : ""}
        </div>

        <div class="diploma-meta-strip">
          <div>
            <div><strong>Roll / Reg No:</strong> ${esc(diploma.rollNo || diploma.studentPortalId || "-")}</div>
            <div class="tiny muted"><strong>Cert ID:</strong> ${esc(serial)}</div>
          </div>
          <div class="diploma-brand-center">
            ${logoUrl ? `<img src="${esc(logoUrl)}" alt="Crest" class="diploma-crest" />` : `<div class="diploma-crest-fallback">🎓</div>`}
            <div class="diploma-cert-heading">CERTIFICATE OF COMPLETION</div>
          </div>
          <div style="text-align:right;">
            <div><strong>Date of Issue:</strong></div>
            <div>${esc(issueDate)}</div>
            ${diploma.photoUrl ? `<img src="${esc(diploma.photoUrl)}" alt="${esc(stuName)}" class="diploma-stu-photo" />` : ""}
          </div>
        </div>

        <div class="diploma-narrative">
          <div class="diploma-intro">This Certificate has been awarded to</div>
          <div class="diploma-stu-name">${esc(stuName)}</div>
          ${fatherName ? `<div class="diploma-father">${esc(relation)} <strong>${esc(fatherName)}</strong></div>` : ""}
          <div class="diploma-intro" style="margin-top:6px;">For Successful Completion of</div>
          <div class="diploma-course-title">${esc(durationLabel)} — ${esc(courseTitle)}</div>
        </div>

        <div class="diploma-bottom-grid">
          <div class="diploma-courses-box">
            <div class="diploma-courses-hd">Courses / Modules Covered:</div>
            <div class="diploma-courses-list">
              ${topics.length ? topics.map((t) => `<span class="diploma-topic-tag">• ${esc(t)}</span>`).join("") : `<span>• Complete Practical &amp; Theoretical Curriculum Completed (${esc(diploma.lessonsCompleted || 0)} Verified Modules)</span>`}
            </div>
          </div>

          <div class="diploma-seal-col">
            <div class="diploma-gold-seal">
              <span>VERIFIED</span>
              <strong>${esc(diploma.grade ? `GRADE ${diploma.grade}` : "DIPLOMA")}</strong>
            </div>
            <div class="diploma-sig-block">
              <div class="diploma-sig-line"><strong>${esc(principalName)}</strong><br/><span>Principal / Controller</span></div>
            </div>
          </div>
        </div>

        <div class="diploma-footer-bar">
          <div>${esc(schoolName)} ${address ? `• ${esc(address)}` : ""} ${phone ? `• Ph: ${esc(phone)}` : ""} ${email ? `• ${esc(email)}` : ""}</div>
          <div class="diploma-barcode-box">${renderPseudoBarcode(`${serial}-${stuName}`)}</div>
        </div>
      </div>
    </div>
  `;
}

/** Academic Programs Brochure / Prospectus A4 Sheet */
export function buildProspectusPrintHtml({
  schoolName = "ABC Model School",
  tagline = "Quality Education at Your Doorstep",
  address = "",
  phone = "",
  email = "",
  logoUrl = "",
  session = "",
  prospectus = {},
}) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(prospectus.accentColor || "")) ? prospectus.accentColor : "#082754";
  const badgeHex = /^#[0-9a-fA-F]{6}$/.test(String(prospectus.badgeColor || "")) ? prospectus.badgeColor : "#F59E0B";
  const heading = prospectus.heading || "Academic Programs";
  const heroTitle = prospectus.heroTitle || tagline || "Quality Education at Your Doorstep";
  const faculties = Array.isArray(prospectus.faculties) ? prospectus.faculties : [];
  const notes = String(prospectus.notes || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const headOffice = prospectus.headOffice || address || "";
  const branchOffice = prospectus.branchOffice || "";

  return `
    <div class="prospectus-sheet" style="--prosp-accent:${esc(accent)};--prosp-badge:${esc(badgeHex)};">
      <div class="prosp-hero">
        <div class="prosp-hero-left">
          ${logoUrl ? `<img src="${esc(logoUrl)}" alt="Logo" class="prosp-logo" />` : `<div class="prosp-logo-box">🎓</div>`}
          <div>
            <div class="prosp-school-name">${esc(schoolName)}</div>
            <h1 class="prosp-title">${esc(heading)}</h1>
            ${session ? `<div class="tiny" style="color:#475569;font-weight:700;">Admissions &amp; Academic Session ${esc(session)}</div>` : ""}
          </div>
        </div>
        <div class="prosp-hero-slogan">
          <div class="prosp-slogan-main">${esc(heroTitle)}</div>
        </div>
      </div>

      <div class="prosp-faculties">
        ${faculties.map((fac) => `
          <div class="prosp-fac-block">
            <div class="prosp-fac-bar">${esc(String(fac.name || "FACULTY / DEPARTMENT").toUpperCase())}</div>
            <div class="prosp-prog-grid">
              ${(fac.programs || []).map((p) => {
                const items = Array.isArray(p.items)
                  ? p.items
                  : String(p.items || "").split("\n").map((x) => x.trim()).filter(Boolean);
                return `
                  <div class="prosp-prog-col">
                    <div class="prosp-prog-pill">${esc(p.title || "Program")}${p.duration ? ` | ${esc(p.duration)}` : ""}</div>
                    <ul>
                      ${items.map((item) => {
                        const isNew = /\bnew\b/i.test(item);
                        const clean = item.replace(/\s*\[new\]|\s*\(new\)/gi, "").trim();
                        return `<li>${esc(clean)}${isNew ? ` <span class="prosp-new-tag">New</span>` : ""}</li>`;
                      }).join("") || `<li class="muted">Curriculum details at campus office</li>`}
                    </ul>
                  </div>`;
              }).join("")}
            </div>
          </div>
        `).join("")}
      </div>

      ${notes.length ? `
        <div class="prosp-notes-box">
          <span class="prosp-notes-tag">Note:</span>
          <ul>${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
        </div>
      ` : ""}

      <div class="prosp-offices-foot">
        <div>
          <strong>Head Office / Campus</strong>
          <div>${esc(headOffice || "Main Campus")}</div>
        </div>
        ${branchOffice ? `
          <div>
            <strong>Admissions / Branch Office</strong>
            <div>${esc(branchOffice)}</div>
          </div>
        ` : ""}
        <div style="text-align:right;">
          <strong>Contact &amp; Helpdesk</strong>
          <div>${phone ? `📞 ${esc(phone)}` : ""} ${email ? `<br/>✉️ ${esc(email)}` : ""}</div>
        </div>
      </div>
    </div>
  `;
}

function getDefaultDesign(cardType, savedDesigns) {
  const saved = (savedDesigns || []).find((d) => d.cardType === cardType || d.id === cardType);
  const base = {
    cardType,
    templateId: cardType === "ADMIT_CARD" ? "ROYAL_NAVY" : cardType === "RESULT_CARD" ? "MODERN_DARK_SPLIT" : "WAVE_PORTRAIT",
    resultStyle: "board_dmc",
    orientation: "Portrait",
    primaryHex: cardType === "ADMIT_CARD" ? "#312E81" : cardType === "RESULT_CARD" ? "#047857" : "#7C3AED",
    accentHex: "#FDE047",
    cardBgHex: "#FFFFFF",
    textColorHex: "#0F172A",
    photoShape: cardType === "STUDENT_ID" ? "Circle" : "RoundedSquare",
    cornerRadiusDp: 16,
    customBadgeText: "",
    customFooterText: "If found, please return to School Office.",
    backSideTerms: "1. Carry this card daily inside campus.\n2. Card is non-transferable.\n3. Report immediately if lost or stolen.\n4. Valid for current academic session only.",
    signatureLabel: "Principal",
    showPhoto: true,
    showBFormCnic: true,
    showFatherName: true,
    showFatherCnic: false,
    showMotherName: false,
    showMotherCnic: false,
    showDob: true,
    showBloodGroup: true,
    showPhone: true,
    showAddress: true,
    showQrCode: true,
    showBackSide: true
  };
  return saved ? { ...base, ...saved } : base;
}

function computeGrade(pct) {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B";
  if (pct >= 60) return "C";
  if (pct >= 50) return "D";
  if (pct >= 40) return "E";
  return "F";
}

function buildQrImageUrl(payload) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(payload)}`;
}

export function triggerDirectPrint(html) {
  const mount = document.getElementById("printMount");
  if (!mount) return;
  mount.innerHTML = html;
  const imgs = Array.from(mount.querySelectorAll("img"));
  const waits = imgs.map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise((resolve) => {
      img.onload = resolve;
      img.onerror = resolve;
      setTimeout(resolve, 2500);
    });
  });
  Promise.all(waits).then(() => {
    window.print();
  });
}

let studioState = {
  kind: "STUDENT_ID",
  studentId: "",
  challanMode: "single",
  feeId: "",
  diplomaId: "",
  design: null,
  admitExamTitle: "Annual Examination",
  admitRows: [
    { date: "15-03-2026", day: "Monday", subject: "English", code: "ENG-101", time: "09:00 AM - 12:00 PM" },
    { date: "17-03-2026", day: "Wednesday", subject: "Mathematics", code: "MTH-102", time: "09:00 AM - 12:00 PM" },
    { date: "19-03-2026", day: "Friday", subject: "Science", code: "SCI-103", time: "09:00 AM - 12:00 PM" },
    { date: "21-03-2026", day: "Saturday", subject: "Urdu", code: "URD-104", time: "09:00 AM - 12:00 PM" }
  ],
  resultExamTitle: "Annual Examination Result",
  resultRank: "1st",
  resultRemarks: "Excellent performance! Keep up the great work.",
  dmcSerialNo: "884592",
  dmcCertNo: "90392",
  dmcRegNo: "",
  dmcGroup: "Science",
  dmcCandidateType: "Regular"
};

export function selectStudentForStudio(studentId, kind = "STUDENT_ID") {
  studioState.studentId = studentId;
  studioState.kind = kind;
  studioState.design = null;
}

export function renderCardStudioTab(ctx) {
  const host = document.getElementById("tab-studio");
  if (!host) return;
  const { state, onSaveCardDesign, showToast } = ctx;
  const students = state.students || [];
  const settings = state.settings || {};
  const schoolName = settings.schoolName || "ABC Model School";
  const tagline = settings.tagline || "Learn • Grow • Excel";
  const session = settings.currentSession || "2025-2026";
  const address = settings.address || "Main Campus, City Road";
  const phone = settings.phone || "";
  const currency = settings.defaultCurrency || "PKR";

  if (!studioState.studentId && students.length) {
    studioState.studentId = students[0].id;
  }
  const stu = students.find((s) => s.id === studioState.studentId) || {
    name: "Student Name",
    rollNo: "101",
    className: "Class 10",
    section: "A",
    parentName: "Father Name",
    motherName: "",
    studentCnic: "",
    fatherCnic: "",
    motherCnic: "",
    dob: "",
    bloodGroup: "",
    contact: "",
    address: "",
    photoUrl: ""
  };

  if (!studioState.design || studioState.design.cardType !== studioState.kind) {
    studioState.design = getDefaultDesign(studioState.kind, state.cardDesigns);
  }
  const d = studioState.design;

  const studentExams = (state.exams || []).filter(
    (e) => e.kind === "result" && (e.studentName || "").toLowerCase() === (stu.name || "").toLowerCase()
  );
  const marksRows = studentExams.length
    ? studentExams.map((e) => {
        const total = Number(e.totalMarks) || 100;
        const obt = Number(e.obtainedMarks) || 0;
        const subPct = ((obt * 100) / Math.max(total, 1)).toFixed(1);
        return { subject: e.subject || e.title, total, obt, subPct, grade: e.grade || computeGrade(Number(subPct)), remarks: Number(subPct) >= 40 ? "Pass" : "Fail" };
      })
    : [
        { subject: "English", total: 100, obt: 86, subPct: "86.0", grade: "A", remarks: "Pass" },
        { subject: "Mathematics", total: 100, obt: 92, subPct: "92.0", grade: "A+", remarks: "Pass" },
        { subject: "Science", total: 100, obt: 84, subPct: "84.0", grade: "A", remarks: "Pass" },
        { subject: "Urdu", total: 100, obt: 88, subPct: "88.0", grade: "A", remarks: "Pass" }
      ];

  function buildStudentIdHtml() {
    const isLandscape = d.orientation === "Landscape";
    const qrPayload = `ABC|${stu.rollNo}|${stu.name}|${stu.className}|${stu.studentCnic || ""}`;
    const photoRadius = d.photoShape === "Circle" ? "50%" : "14px";
    const rows = [];
    if (d.showBFormCnic && stu.studentCnic) rows.push(["B-Form / CNIC", stu.studentCnic]);
    if (d.showFatherName) rows.push(["Father", stu.parentName || "-"]);
    if (d.showFatherCnic && stu.fatherCnic) rows.push(["Father CNIC", stu.fatherCnic]);
    if (d.showMotherName && stu.motherName) rows.push(["Mother", stu.motherName]);
    if (d.showMotherCnic && stu.motherCnic) rows.push(["Mother CNIC", stu.motherCnic]);
    if (d.showDob && stu.dob) rows.push(["DOB", stu.dob]);
    if (d.showBloodGroup && stu.bloodGroup) rows.push(["Blood Group", stu.bloodGroup]);
    if (d.showPhone && stu.contact) rows.push(["Phone", stu.contact]);
    if (d.showAddress && stu.address) rows.push(["Address", stu.address]);

    const frontHtml = `
      <div class="id-card-sheet ${isLandscape ? "landscape" : ""}" style="background:${esc(d.cardBgHex)};color:${esc(d.textColorHex)};border:3px solid ${esc(d.primaryHex)};border-radius:${Number(d.cornerRadiusDp || 16)}px;">
        <div style="background:${esc(d.primaryHex)};color:#fff;padding:16px 14px 12px;text-align:center;">
          <div style="font-size:18px;font-weight:800;">${esc(schoolName)}</div>
          <div style="font-size:11px;color:${esc(d.accentHex)};margin-top:2px;">${esc(tagline)}</div>
        </div>
        <div style="background:${esc(d.accentHex)};color:#0F172A;text-align:center;font-size:11px;font-weight:800;padding:5px 10px;">
          ${esc(d.customBadgeText || "STUDENT IDENTITY CARD")} • ${esc(session)}
        </div>
        <div style="padding:14px 18px;display:flex;${isLandscape ? "flex-direction:row;align-items:center;gap:16px;" : "flex-direction:column;align-items:center;gap:10px;"}flex:1;">
          ${d.showPhoto ? `
            <div style="width:94px;height:94px;border-radius:${photoRadius};border:3px solid ${esc(d.primaryHex)};overflow:hidden;background:#E0F2FE;display:grid;place-items:center;flex-shrink:0;">
              ${stu.photoUrl ? `<img src="${esc(stu.photoUrl)}" alt="${esc(stu.name)}" style="width:100%;height:100%;object-fit:cover;" />` : `<span style="font-size:28px;font-weight:800;color:${esc(d.primaryHex)};">${esc((stu.name || "S").charAt(0))}</span>`}
            </div>
          ` : ""}
          <div style="width:100%;text-align:${isLandscape ? "left" : "center"};">
            <div style="font-size:17px;font-weight:800;">${esc(stu.name)}</div>
            <div style="font-size:12px;font-weight:700;color:${esc(d.primaryHex)};margin-bottom:8px;">
              Class ${esc(stu.className)} (${esc(stu.section)}) • Roll #${esc(stu.rollNo)}
            </div>
            <div style="background:rgba(148,163,184,0.12);border-radius:10px;padding:10px 12px;font-size:12px;text-align:left;display:grid;grid-template-columns:100px 1fr;gap:4px 8px;">
              ${rows.slice(0, 6).map(([k, v]) => `<span style="opacity:0.72;font-weight:600;">${esc(k)}:</span><strong>${esc(v)}</strong>`).join("")}
            </div>
            ${d.showQrCode ? `
              <div style="margin-top:10px;display:flex;justify-content:${isLandscape ? "flex-start" : "center"};">
                <img src="${buildQrImageUrl(qrPayload)}" alt="QR" style="width:76px;height:76px;border-radius:6px;background:#fff;padding:3px;" />
              </div>
            ` : ""}
          </div>
        </div>
        <div style="padding:8px 12px;text-align:center;font-size:10.5px;opacity:0.75;border-top:1px solid rgba(148,163,184,0.22);">
          ${esc(d.customFooterText || `If found, return to ${schoolName}`)}
        </div>
      </div>
    `;

    const backHtml = d.showBackSide ? `
      <div class="id-card-sheet ${isLandscape ? "landscape" : ""}" style="background:${esc(d.cardBgHex)};color:${esc(d.textColorHex)};border:3px solid ${esc(d.primaryHex)};border-radius:${Number(d.cornerRadiusDp || 16)}px;padding:18px;justify-content:space-between;">
        <div>
          <div style="background:${esc(d.primaryHex)};color:#fff;text-align:center;padding:8px 12px;border-radius:8px;font-weight:800;font-size:13px;margin-bottom:14px;">
            TERMS &amp; CONDITIONS
          </div>
          <ul style="padding-left:18px;margin:0;font-size:12.5px;line-height:1.7;">
            ${String(d.backSideTerms || "").split("\n").filter(Boolean).map((l) => `<li>${esc(l)}</li>`).join("")}
          </ul>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:18px;">
          ${d.showQrCode ? `<img src="${buildQrImageUrl(qrPayload)}" alt="QR" style="width:82px;height:82px;background:#fff;padding:3px;border-radius:6px;" />` : `<span></span>`}
          <div style="text-align:center;min-width:130px;">
            <div style="border-top:1.5px solid currentColor;padding-top:5px;font-size:12px;font-weight:700;">
              ${esc(d.signatureLabel || "Principal")}
            </div>
          </div>
        </div>
      </div>
    ` : "";

    return frontHtml + backHtml;
  }

  function buildAdmitCardHtml() {
    return `
      <div class="a4-sheet" style="border-color:${esc(d.primaryHex)};">
        <div class="a4-header">
          <h2 style="margin:0;color:${esc(d.primaryHex)};">${esc(schoolName)}</h2>
          <div class="tiny muted">${esc(address)}${phone ? ` • Contact: ${esc(phone)}` : ""}</div>
          <div style="font-size:12px;font-weight:700;color:#4F46E5;margin-top:4px;">Official Examination Admit Card / Roll No Slip</div>
        </div>
        <div class="a4-banner" style="background:${esc(d.primaryHex)};">
          <div style="font-size:17px;">ADMIT CARD</div>
          <div style="font-size:12px;color:${esc(d.accentHex)};margin-top:2px;">${esc(studioState.admitExamTitle)} • Session ${esc(session)}</div>
        </div>
        <div class="a4-top-grid">
          <div class="a4-info-grid">
            <span class="muted">Student Name:</span><strong>${esc(stu.name)}</strong>
            <span class="muted">Roll / Adm No:</span><strong>${esc(stu.rollNo)}</strong>
            <span class="muted">Class &amp; Section:</span><strong>${esc(stu.className)} (${esc(stu.section)})</strong>
            ${stu.studentCnic ? `<span class="muted">B-Form / CNIC:</span><strong>${esc(stu.studentCnic)}</strong>` : ""}
            <span class="muted">Father's Name:</span><strong>${esc(stu.parentName || "-")}</strong>
            <span class="muted">Date of Birth:</span><strong>${esc(stu.dob || "-")}</strong>
            <span class="muted">Address:</span><strong>${esc(stu.address || "-")}</strong>
          </div>
          <div class="a4-photo-box" style="border-color:${esc(d.primaryHex)};">
            ${stu.photoUrl ? `<img src="${esc(stu.photoUrl)}" alt="${esc(stu.name)}" />` : "STUDENT<br/>PHOTO"}
          </div>
        </div>
        <h4 style="margin:0 0 8px;">EXAMINATION SCHEDULE / DATE SHEET</h4>
        <table>
          <thead>
            <tr style="background:${esc(d.primaryHex)};color:#fff;">
              <th style="background:transparent;color:#fff;">#</th>
              <th style="background:transparent;color:#fff;">Date</th>
              <th style="background:transparent;color:#fff;">Day</th>
              <th style="background:transparent;color:#fff;">Subject</th>
              <th style="background:transparent;color:#fff;">Code</th>
              <th style="background:transparent;color:#fff;">Time</th>
            </tr>
          </thead>
          <tbody>
            ${studioState.admitRows.map((r, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${esc(r.date)}</td>
                <td>${esc(r.day)}</td>
                <td><strong>${esc(r.subject)}</strong></td>
                <td>${esc(r.code)}</td>
                <td>${esc(r.time)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
        <div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:10px 14px;margin-top:16px;font-size:12px;color:#78350F;">
          <strong>IMPORTANT INSTRUCTIONS:</strong>
          <ol style="margin:6px 0 0;padding-left:18px;">
            <li>Bring this Admit Card to the examination hall daily.</li>
            <li>Arrive at least 20 minutes before the paper starts.</li>
            <li>Mobile phones and smart watches are strictly prohibited.</li>
          </ol>
        </div>
        <div class="sig-row">
          <div class="sig-line">Class Teacher</div>
          <div class="sig-line">Controller of Exams</div>
          <div class="sig-line">${esc(d.signatureLabel || "Principal")}</div>
        </div>
      </div>
    `;
  }

  function buildResultCardHtml() {
    const totalMax = marksRows.reduce((a, r) => a + r.total, 0) || 1;
    const totalObt = marksRows.reduce((a, r) => a + r.obt, 0);
    const pct = ((totalObt * 100) / totalMax).toFixed(1);
    const grade = computeGrade(Number(pct));
    const status = Number(pct) >= 40 ? "PASS" : "FAIL";

    if (d.resultStyle === "board_dmc") {
      const serialNo = studioState.dmcSerialNo || stu.rollNo || "001";
      const certNo = studioState.dmcCertNo || "C-101";
      const regNo = studioState.dmcRegNo || stu.lmsPortalId || stu.rollNo || "-";
      const dobDisplay = stu.dob || "-";
      const dobWords = dobToWords(stu.dob);
      const totalWords = numberToWords(totalObt);
      const controllerName = settings.lmsConfig?.principalName || d.signatureLabel || "Controller of Examinations";

      return `
        <div class="board-dmc-sheet" style="--dmc-accent:${esc(d.primaryHex)};--dmc-gold:${esc(d.accentHex)};">
          <div class="dmc-outer-border">
            <div class="dmc-inner-border">
              <div class="dmc-top-strip">
                <div>Sr. No. <strong>${esc(serialNo)}</strong></div>
                <div style="text-align:center;">
                  <div class="dmc-inst-title">${esc(schoolName.toUpperCase())}</div>
                  <div class="dmc-inst-sub">${esc(address || tagline)}</div>
                </div>
                <div style="text-align:right;">C.NO. <strong>${esc(certNo)}</strong></div>
              </div>

              <div class="dmc-sub-header">
                <div class="dmc-crest-col">
                  ${settings.logoUrl ? `<img src="${esc(settings.logoUrl)}" alt="Crest" class="dmc-crest-img" />` : `<div class="dmc-crest-fallback">🏛️</div>`}
                </div>
                <div class="dmc-title-col">
                  <div class="dmc-doc-pill">PROVISIONAL RESULT CARD / MARKS CERTIFICATE</div>
                  <div class="dmc-exam-title">${esc(studioState.resultExamTitle)} — Session ${esc(session)}</div>
                  <div class="dmc-roll-tag">Roll No: <strong>${esc(stu.rollNo)}</strong> &nbsp;|&nbsp; Position: <strong>${esc(studioState.resultRank || "-")}</strong></div>
                </div>
                <div class="dmc-photo-col">
                  ${stu.photoUrl ? `<img src="${esc(stu.photoUrl)}" alt="${esc(stu.name)}" />` : `<span>STUDENT<br/>PHOTO</span>`}
                </div>
              </div>

              <div class="dmc-cert-statement">
                Certified that <strong>${esc(stu.name)}</strong>, S/O - D/O <strong>${esc(stu.parentName || "-")}</strong>,
                appeared in the <strong>${esc(studioState.resultExamTitle)}</strong> (${esc(stu.className)} • ${esc(studioState.dmcGroup)})
                and has secured the marks detailed below:
              </div>

              <div class="dmc-candidate-grid">
                <div><span>Registration No:</span> <strong>${esc(regNo)}</strong></div>
                <div><span>Class / Group:</span> <strong>${esc(stu.className)} (${esc(studioState.dmcGroup)})</strong></div>
                <div><span>Candidate Type:</span> <strong>${esc(studioState.dmcCandidateType)}</strong></div>
                <div><span>B-Form / CNIC:</span> <strong>${esc(stu.studentCnic || "-")}</strong></div>
                <div><span>Date of Birth:</span> <strong>${esc(dobDisplay)}</strong></div>
                <div><span>DOB (In Words):</span> <strong>${esc(dobWords)}</strong></div>
              </div>

              <table class="dmc-marks-table">
                <thead>
                  <tr>
                    <th>Sr.</th>
                    <th style="text-align:left;">Subject Name</th>
                    <th>Max Marks</th>
                    <th>Obtained Marks</th>
                    <th>Percentile (%)</th>
                    <th>Relative Grade</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${marksRows.map((r, i) => `
                    <tr>
                      <td>${i + 1}</td>
                      <td style="text-align:left;"><strong>${esc(r.subject)}</strong></td>
                      <td>${r.total}</td>
                      <td><strong>${r.obt}</strong></td>
                      <td>${esc(r.subPct)}%</td>
                      <td><strong>${esc(r.grade)}</strong></td>
                      <td>${esc(r.remarks)}</td>
                    </tr>
                  `).join("")}
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="2" style="text-align:right;"><strong>TOTAL MARKS:</strong></td>
                    <td><strong>${totalMax}</strong></td>
                    <td><strong>${totalObt}</strong></td>
                    <td><strong>${pct}%</strong></td>
                    <td><strong>${grade}</strong></td>
                    <td><strong>${status}</strong></td>
                  </tr>
                </tfoot>
              </table>

              <div class="dmc-summary-words">
                <div>The Candidate has been declared <strong>${status}</strong> having obtained Marks <strong>${totalObt} / ${totalMax}</strong> (${pct}% • Grade <strong>${grade}</strong>).</div>
                <div><strong>Marks in Words:</strong> <em>${esc(totalWords)} Only</em></div>
                <div><strong>Remarks:</strong> ${esc(studioState.resultRemarks)}</div>
              </div>

              <div class="dmc-footer-sign">
                <div class="dmc-barcode-block">
                  ${renderPseudoBarcode(`${serialNo}-${stu.rollNo}-${totalObt}`)}
                  <div class="tiny muted">Date of Issue: ${esc(formatReadableDate(localTodayStr()))}</div>
                </div>
                <div class="dmc-sig-item">
                  <div class="sig-line">Prepared &amp; Checked By</div>
                </div>
                <div class="dmc-sig-item">
                  <div class="sig-line">${esc(controllerName)}</div>
                </div>
              </div>

              <div class="dmc-warning-note">
                NOTE: Errors and Omissions Expected. Any erasure, cutting, or unauthorized alteration renders this Result Card invalid.
              </div>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="a4-sheet" style="border-color:${esc(d.primaryHex)};">
        <div class="a4-banner" style="background:${esc(d.primaryHex)};margin-top:0;">
          <div style="font-size:20px;">${esc(schoolName)}</div>
          <div style="font-size:11.5px;opacity:0.9;">${esc(address)}${phone ? ` • ${esc(phone)}` : ""}</div>
          <div style="font-size:13px;color:${esc(d.accentHex)};margin-top:6px;">RESULT CARD • ${esc(studioState.resultExamTitle)} (${esc(session)})</div>
        </div>
        <div class="a4-top-grid" style="background:#F0FDF4;padding:14px;border-radius:8px;">
          <div class="a4-info-grid">
            <span class="muted">Student Name:</span><strong>${esc(stu.name)}</strong>
            <span class="muted">Roll / Adm No:</span><strong>${esc(stu.rollNo)}</strong>
            <span class="muted">Class &amp; Section:</span><strong>${esc(stu.className)} (${esc(stu.section)})</strong>
            ${stu.studentCnic ? `<span class="muted">B-Form / CNIC:</span><strong>${esc(stu.studentCnic)}</strong>` : ""}
            <span class="muted">Father's Name:</span><strong>${esc(stu.parentName || "-")}</strong>
            <span class="muted">Position / Rank:</span><strong>${esc(studioState.resultRank)}</strong>
          </div>
          <div class="a4-photo-box" style="border-color:${esc(d.primaryHex)};">
            ${stu.photoUrl ? `<img src="${esc(stu.photoUrl)}" alt="${esc(stu.name)}" />` : "STUDENT<br/>PHOTO"}
          </div>
        </div>
        <h4 style="margin:0 0 8px;color:${esc(d.primaryHex)};">SUBJECT-WISE MARKS STATEMENT</h4>
        <table>
          <thead>
            <tr style="background:${esc(d.primaryHex)};color:#fff;">
              <th style="background:transparent;color:#fff;">#</th>
              <th style="background:transparent;color:#fff;">Subject</th>
              <th style="background:transparent;color:#fff;">Total</th>
              <th style="background:transparent;color:#fff;">Obtained</th>
              <th style="background:transparent;color:#fff;">Grade</th>
            </tr>
          </thead>
          <tbody>
            ${marksRows.map((r, i) => `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${esc(r.subject)}</strong></td>
                <td>${r.total}</td>
                <td><strong>${r.obt}</strong></td>
                <td><strong style="color:#15803D;">${esc(r.grade)}</strong></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;background:#EFF6FF;padding:12px;border-radius:8px;margin-top:16px;text-align:center;font-weight:800;font-size:13px;">
          <div style="color:#1D4ED8;">TOTAL: ${totalObt} / ${totalMax}</div>
          <div style="color:#7C3AED;">PERCENT: ${pct}%</div>
          <div style="color:#15803D;">GRADE: ${grade}</div>
          <div style="color:${status === "PASS" ? "#16A34A" : "#DC2626"};">STATUS: ${status}</div>
        </div>
        <div style="background:#FEF3C7;padding:10px 14px;border-radius:8px;margin-top:12px;font-size:12.5px;font-weight:700;color:#92400E;">
          REMARKS: ${esc(studioState.resultRemarks)}
        </div>
        <div class="sig-row">
          <div class="sig-line">Class Teacher</div>
          <div class="sig-line">Controller of Exams</div>
          <div class="sig-line">${esc(d.signatureLabel || "Principal")}</div>
        </div>
      </div>
    `;
  }

  function buildStudioChallanHtml() {
    const chCfg = {
      ...(settings.challanConfig || {}),
      templateType: studioState.challanMode || settings.challanConfig?.templateType || "single",
      accentColor: d.primaryHex || settings.challanConfig?.accentColor || "#1E3A8A",
      sessionLabel: session,
    };
    const stuFees = (state.fees || []).filter((f) => (f.studentName || "").toLowerCase() === (stu.name || "").toLowerCase());
    const chosenFee = (state.fees || []).find((f) => f.id === studioState.feeId) || stuFees[0] || {
      studentName: stu.name,
      className: stu.className,
      category: "Tuition Fee",
      feePeriod: session,
      feeAmount: 3000,
      paidAmount: 0,
      status: "Pending",
      dateStr: localTodayStr(),
    };
    return buildChallanPrintHtml({
      schoolName,
      tagline,
      address,
      phone,
      logoUrl: settings.logoUrl || "",
      currency,
      student: { ...stu, currentSession: session },
      fee: chosenFee,
      cfg: chCfg,
    });
  }

  function buildStudioDiplomaHtml() {
    const dips = state.lmsDiplomas || [];
    const chosen = dips.find((x) => x.id === studioState.diplomaId) || dips.find((x) => (x.studentName || "").toLowerCase() === (stu.name || "").toLowerCase());
    const shortCourse = (state.lmsCourses || []).find((c) => c.courseType === "short_course" || c.diplomaEligible) || (state.lmsCourses || [])[0];
    const diplomaPayload = chosen || {
      studentName: stu.name,
      fatherName: stu.parentName || "",
      rollNo: stu.rollNo || stu.lmsPortalId || "",
      photoUrl: stu.photoUrl || "",
      courseTitle: shortCourse?.title || "Certificate Course",
      durationMonths: shortCourse?.durationMonths || 3,
      durationLabel: shortCourse?.durationLabel || `${shortCourse?.durationMonths || 3} Month Course`,
      syllabusTopics: shortCourse?.syllabusTopics || "",
      serialNo: `CERT-${stu.rollNo || "101"}`,
      issuedAtLabel: localTodayStr(),
    };
    return buildDiplomaCertificateHtml({
      schoolName,
      address,
      phone,
      email: settings.email || "",
      logoUrl: settings.logoUrl || "",
      principalName: settings.lmsConfig?.principalName || d.signatureLabel || "Principal / Director",
      diploma: diplomaPayload,
      accentColor: d.primaryHex || settings.lmsConfig?.diplomaAccentColor || "#4C1D95",
    });
  }

  function getPreviewHtml() {
    if (studioState.kind === "ADMIT_CARD") return buildAdmitCardHtml();
    if (studioState.kind === "RESULT_CARD") return buildResultCardHtml();
    if (studioState.kind === "CHALLAN") return buildStudioChallanHtml();
    if (studioState.kind === "DIPLOMA") return buildStudioDiplomaHtml();
    return buildStudentIdHtml();
  }

  const previewHtml = getPreviewHtml();
  const stuFees = (state.fees || []).filter((f) => !stu.name || (f.studentName || "").toLowerCase() === (stu.name || "").toLowerCase());

  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div>
          <h3>PC Cards &amp; Print Studio (ID Card, Admit Card, Board DMC, Challan &amp; Diploma)</h3>
          <span class="tiny muted">Customize colors, templates &amp; print directly on any Windows/Mac printer or Save as PDF</span>
        </div>
        <div class="chip-bar">
          <button class="btn btn-primary" id="studioPrintBtn" type="button">🖨️ Print / Save PDF on PC</button>
          <button class="btn btn-emerald" id="studioSaveDesignBtn" type="button">☁️ Save Design to Cloud</button>
        </div>
      </div>
      <div class="chip-bar">
        <button class="chip ${studioState.kind === "STUDENT_ID" ? "active" : ""}" data-kind="STUDENT_ID">🪪 Student ID Card</button>
        <button class="chip ${studioState.kind === "ADMIT_CARD" ? "active" : ""}" data-kind="ADMIT_CARD">📝 Admit Card</button>
        <button class="chip ${studioState.kind === "RESULT_CARD" ? "active" : ""}" data-kind="RESULT_CARD">🏆 Result Card / Board DMC</button>
        <button class="chip ${studioState.kind === "CHALLAN" ? "active" : ""}" data-kind="CHALLAN">💳 Fee Challan (1 &amp; 4 Copy)</button>
        <button class="chip ${studioState.kind === "DIPLOMA" ? "active" : ""}" data-kind="DIPLOMA">📜 Course Diploma</button>
      </div>
    </div>

    <div class="studio-split">
      <div class="card form-stack">
        <label>Select Student
          <select id="studioStudentSel">
            ${students.length ? students.map((s) => `<option value="${esc(s.id)}" ${s.id === stu.id ? "selected" : ""}>${esc(s.name)} (${esc(s.className)} • Roll #${esc(s.rollNo)})</option>`).join("") : `<option value="">Demo Student</option>`}
          </select>
        </label>

        ${studioState.kind !== "CHALLAN" && studioState.kind !== "DIPLOMA" ? `
          <label>Design Template Preset
            <select id="studioPresetSel">
              ${Object.entries(CARD_PRESETS).map(([k, p]) => `<option value="${k}" ${d.templateId === k ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
            </select>
          </label>
        ` : ""}

        <div class="grid-2-sm">
          <label>Primary / Border Color <input type="color" id="studioPrimaryHex" value="${esc(d.primaryHex)}" /></label>
          <label>Accent / Seal Color <input type="color" id="studioAccentHex" value="${esc(d.accentHex)}" /></label>
          ${studioState.kind === "STUDENT_ID" ? `
            <label>Card Background <input type="color" id="studioBgHex" value="${esc(d.cardBgHex)}" /></label>
            <label>Text Color <input type="color" id="studioTextHex" value="${esc(d.textColorHex)}" /></label>
          ` : ""}
        </div>

        ${studioState.kind === "STUDENT_ID" ? `
          <div class="grid-2-sm">
            <label>Orientation
              <select id="studioOrientation">
                <option value="Portrait" ${d.orientation === "Portrait" ? "selected" : ""}>Portrait</option>
                <option value="Landscape" ${d.orientation === "Landscape" ? "selected" : ""}>Landscape</option>
              </select>
            </label>
            <label>Photo Shape
              <select id="studioPhotoShape">
                <option value="Circle" ${d.photoShape === "Circle" ? "selected" : ""}>Circle</option>
                <option value="RoundedSquare" ${d.photoShape !== "Circle" ? "selected" : ""}>Rounded Square</option>
              </select>
            </label>
          </div>
          <label>Badge Title <input id="studioBadgeText" value="${esc(d.customBadgeText || "STUDENT IDENTITY CARD")}" /></label>
          <label>Footer Text <input id="studioFooterText" value="${esc(d.customFooterText || "")}" /></label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12.5px;">
            <label style="flex-direction:row;align-items:center;gap:6px;"><input type="checkbox" class="studio-chk" data-key="showPhoto" ${d.showPhoto ? "checked" : ""}/> Photo</label>
            <label style="flex-direction:row;align-items:center;gap:6px;"><input type="checkbox" class="studio-chk" data-key="showBFormCnic" ${d.showBFormCnic ? "checked" : ""}/> B-Form / CNIC</label>
            <label style="flex-direction:row;align-items:center;gap:6px;"><input type="checkbox" class="studio-chk" data-key="showFatherName" ${d.showFatherName ? "checked" : ""}/> Father Name</label>
            <label style="flex-direction:row;align-items:center;gap:6px;"><input type="checkbox" class="studio-chk" data-key="showFatherCnic" ${d.showFatherCnic ? "checked" : ""}/> Father CNIC</label>
            <label style="flex-direction:row;align-items:center;gap:6px;"><input type="checkbox" class="studio-chk" data-key="showMotherName" ${d.showMotherName ? "checked" : ""}/> Mother Name</label>
            <label style="flex-direction:row;align-items:center;gap:6px;"><input type="checkbox" class="studio-chk" data-key="showQrCode" ${d.showQrCode ? "checked" : ""}/> QR Code</label>
            <label style="flex-direction:row;align-items:center;gap:6px;"><input type="checkbox" class="studio-chk" data-key="showBackSide" ${d.showBackSide ? "checked" : ""}/> Back Side</label>
          </div>
          <label>Back Side Terms <textarea id="studioBackTerms" rows="3">${esc(d.backSideTerms || "")}</textarea></label>
        ` : studioState.kind === "ADMIT_CARD" ? `
          <label>Exam Title <input id="studioAdmitTitle" value="${esc(studioState.admitExamTitle)}" /></label>
          <label>Principal / Authority Label <input id="studioSigLabel" value="${esc(d.signatureLabel || "Principal")}" /></label>
        ` : studioState.kind === "RESULT_CARD" ? `
          <label>Result Card Format
            <select id="studioResultStyle">
              <option value="board_dmc" ${d.resultStyle === "board_dmc" ? "selected" : ""}>🏛️ Board Official Result Card / DMC (Detailed)</option>
              <option value="standard" ${d.resultStyle !== "board_dmc" ? "selected" : ""}>🎨 Modern School Grade Sheet</option>
            </select>
          </label>
          <label>Exam Title <input id="studioResultTitle" value="${esc(studioState.resultExamTitle)}" /></label>
          <div class="grid-2-sm">
            <label>Position / Rank <input id="studioResultRank" value="${esc(studioState.resultRank)}" /></label>
            <label>Serial / Sr No. <input id="studioDmcSerial" value="${esc(studioState.dmcSerialNo)}" /></label>
          </div>
          ${d.resultStyle === "board_dmc" ? `
            <div class="grid-2-sm">
              <label>C.NO / Cert No <input id="studioDmcCert" value="${esc(studioState.dmcCertNo)}" /></label>
              <label>Group / Program <input id="studioDmcGroup" value="${esc(studioState.dmcGroup)}" /></label>
            </div>
            <div class="grid-2-sm">
              <label>Registration No <input id="studioDmcReg" value="${esc(studioState.dmcRegNo)}" placeholder="${esc(stu.lmsPortalId || stu.rollNo)}" /></label>
              <label>Candidate Type
                <select id="studioDmcType">
                  <option value="Regular" ${studioState.dmcCandidateType === "Regular" ? "selected" : ""}>Regular</option>
                  <option value="Private" ${studioState.dmcCandidateType === "Private" ? "selected" : ""}>Private</option>
                </select>
              </label>
            </div>
          ` : ""}
          <label>Remarks <input id="studioResultRemarks" value="${esc(studioState.resultRemarks)}" /></label>
        ` : studioState.kind === "CHALLAN" ? `
          <label>Challan Template Format
            <select id="studioChallanMode">
              <option value="single" ${studioState.challanMode === "single" ? "selected" : ""}>📄 Single-Copy Institute Fee Slip (Itemized + Bank/EasyPaisa)</option>
              <option value="4copy" ${studioState.challanMode === "4copy" ? "selected" : ""}>🏦 4-Copy Bank Challan on A4 (Student / Campus / Accounts / Bank)</option>
            </select>
          </label>
          <label>Fee Voucher Record
            <select id="studioFeeSel">
              ${(stuFees.length ? stuFees : state.fees || []).map((f) => `<option value="${esc(f.id)}" ${f.id === studioState.feeId ? "selected" : ""}>${esc(f.studentName)} — ${esc(f.category)} (${currency} ${Number(f.feeAmount || 0).toLocaleString()})</option>`).join("") || `<option value="">Sample Fee Challan</option>`}
            </select>
          </label>
          <p class="tiny muted">Tip: Configure Bank Name, IBAN, EasyPaisa &amp; Late Fine in <strong>School Settings</strong>.</p>
        ` : `
          <label>Issued / Pending Diploma Record
            <select id="studioDiplomaSel">
              ${(state.lmsDiplomas || []).map((dip) => `<option value="${esc(dip.id)}" ${dip.id === studioState.diplomaId ? "selected" : ""}>${esc(dip.studentName)} — ${esc(dip.courseTitle)} (${esc(dip.status)})</option>`).join("") || `<option value="">Preview for Selected Student</option>`}
            </select>
          </label>
          <label>Principal / Director Signature <input id="studioSigLabel" value="${esc(d.signatureLabel || "Principal")}" /></label>
        `}
      </div>

      <div class="studio-preview-stage" id="studioStage">${previewHtml}</div>
    </div>
  `;

  host.querySelectorAll("[data-kind]").forEach((btn) => {
    btn.onclick = () => {
      studioState.kind = btn.dataset.kind;
      studioState.design = getDefaultDesign(studioState.kind, state.cardDesigns);
      renderCardStudioTab(ctx);
    };
  });

  const refreshStage = () => {
    const stage = document.getElementById("studioStage");
    if (stage) stage.innerHTML = getPreviewHtml();
  };

  const stuSel = document.getElementById("studioStudentSel");
  if (stuSel) {
    stuSel.onchange = () => {
      studioState.studentId = stuSel.value;
      renderCardStudioTab(ctx);
    };
  }

  const presetSel = document.getElementById("studioPresetSel");
  if (presetSel) {
    presetSel.onchange = () => {
      const p = CARD_PRESETS[presetSel.value];
      if (p) {
        studioState.design = { ...d, templateId: presetSel.value, ...p };
        renderCardStudioTab(ctx);
      }
    };
  }

  const bindVal = (id, cb, rerenderFull = false) => {
    const el = document.getElementById(id);
    if (el) {
      el.onchange = el.oninput = () => {
        cb(el.value);
        if (rerenderFull) renderCardStudioTab(ctx);
        else refreshStage();
      };
    }
  };
  bindVal("studioPrimaryHex", (v) => { d.primaryHex = v; });
  bindVal("studioAccentHex", (v) => { d.accentHex = v; });
  bindVal("studioBgHex", (v) => { d.cardBgHex = v; });
  bindVal("studioTextHex", (v) => { d.textColorHex = v; });
  bindVal("studioOrientation", (v) => { d.orientation = v; });
  bindVal("studioPhotoShape", (v) => { d.photoShape = v; });
  bindVal("studioBadgeText", (v) => { d.customBadgeText = v; });
  bindVal("studioFooterText", (v) => { d.customFooterText = v; });
  bindVal("studioBackTerms", (v) => { d.backSideTerms = v; });
  bindVal("studioAdmitTitle", (v) => { studioState.admitExamTitle = v; });
  bindVal("studioSigLabel", (v) => { d.signatureLabel = v; });
  bindVal("studioResultStyle", (v) => { d.resultStyle = v; }, true);
  bindVal("studioResultTitle", (v) => { studioState.resultExamTitle = v; });
  bindVal("studioResultRank", (v) => { studioState.resultRank = v; });
  bindVal("studioDmcSerial", (v) => { studioState.dmcSerialNo = v; });
  bindVal("studioDmcCert", (v) => { studioState.dmcCertNo = v; });
  bindVal("studioDmcGroup", (v) => { studioState.dmcGroup = v; });
  bindVal("studioDmcReg", (v) => { studioState.dmcRegNo = v; });
  bindVal("studioDmcType", (v) => { studioState.dmcCandidateType = v; });
  bindVal("studioResultRemarks", (v) => { studioState.resultRemarks = v; });
  bindVal("studioChallanMode", (v) => { studioState.challanMode = v; });
  bindVal("studioFeeSel", (v) => { studioState.feeId = v; });
  bindVal("studioDiplomaSel", (v) => { studioState.diplomaId = v; });

  host.querySelectorAll(".studio-chk").forEach((chk) => {
    chk.onchange = () => {
      d[chk.dataset.key] = chk.checked;
      refreshStage();
    };
  });

  document.getElementById("studioPrintBtn").onclick = () => {
    triggerDirectPrint(getPreviewHtml());
  };

  document.getElementById("studioSaveDesignBtn").onclick = async () => {
    await onSaveCardDesign(d);
    showToast("Card Design saved & synced with Mobile App!");
  };
}

let certState = {
  studentId: "",
  serialNo: "44",
  generalRegNo: "7186",
  nationality: "Pakistani",
  religion: "Islam",
  progress: "Good",
  conduct: "Satisfactory",
  reason: "Course Completed / Transfer",
  remarks: "Cleared all library books and dues."
};

export function selectStudentForCertificate(studentId) {
  certState.studentId = studentId;
}

export function renderCertificatesTab(ctx) {
  const host = document.getElementById("tab-certificates");
  if (!host) return;
  const { state, onMarkStudentInactive, showToast } = ctx;
  const students = state.students || [];
  const settings = state.settings || {};

  if (!certState.studentId && students.length) {
    certState.studentId = students[0].id;
  }
  const stu = students.find((s) => s.id === certState.studentId) || {
    id: "",
    name: "Student Name",
    rollNo: "101",
    className: "Class 10",
    parentName: "Father Name",
    motherName: "-",
    dob: "15-03-2009",
    admissionDate: "15-06-2024",
    status: "Active",
    photoUrl: ""
  };
  const today = new Date().toLocaleDateString("en-GB").replaceAll("/", "-");

  function buildCertificateHtml() {
    return `
      <div class="a4-sheet" style="border-color:#1E3A8A;">
        <div class="a4-header">
          <h2 style="margin:0;color:#1E3A8A;">${esc(settings.schoolName || "ABC Model School")}</h2>
          <div class="tiny muted">${esc(settings.address || "Main Campus, City Road")}${settings.phone ? ` • Contact: ${esc(settings.phone)}` : ""}</div>
        </div>
        <div class="a4-banner" style="background:#1E3A8A;">
          SCHOOL LEAVING / CHARACTER CERTIFICATE
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:10px;">
          <div style="flex:1;">
            <div style="display:flex;gap:36px;font-weight:700;font-size:13px;margin-bottom:12px;">
              <span>Serial No: ${esc(certState.serialNo)}</span>
              <span>General Reg. No: ${esc(certState.generalRegNo)}</span>
            </div>
            <div class="a4-info-grid">
              <span class="muted">1. Full Name of Student:</span><strong>${esc(stu.name)}</strong>
              <span class="muted">Father's Name:</span><strong>${esc(stu.parentName || "-")}</strong>
              <span class="muted">2. Mother's Name:</span><strong>${esc(stu.motherName || "-")}</strong>
              <span class="muted">3. Nationality &amp; Religion:</span><strong>${esc(certState.nationality)} • ${esc(certState.religion)}</strong>
            </div>
          </div>
          <div class="a4-photo-box" style="border-color:#1E3A8A;">
            ${stu.photoUrl ? `<img src="${esc(stu.photoUrl)}" alt="${esc(stu.name)}" />` : "STUDENT<br/>PHOTO"}
          </div>
        </div>
        <div class="a4-info-grid" style="grid-template-columns:200px 1fr;gap:8px 12px;border-top:1px solid #E2E8F0;padding-top:12px;">
          <span class="muted">4. Date of Birth (Figures):</span><strong>${esc(stu.dob || "15-03-2009")}</strong>
          <span class="muted">5. Date of Admission:</span><strong>${esc(stu.admissionDate || "15-06-2024")}</strong>
          <span class="muted">6. Last Class Studied:</span><strong>${esc(stu.className || "-")}</strong>
          <span class="muted">7. Progress &amp; Conduct:</span><strong>${esc(certState.progress)} • ${esc(certState.conduct)}</strong>
          <span class="muted">8. Date of Leaving School:</span><strong>${today}</strong>
          <span class="muted">9. Reason of Leaving:</span><strong>${esc(certState.reason)}</strong>
          <span class="muted">10. Remarks:</span><strong>${esc(certState.remarks)}</strong>
        </div>
        <p class="tiny muted" style="margin-top:20px;">Certified that the above information is correct in accordance with the school general register.</p>
        <div class="sig-row">
          <div class="sig-line">Class Teacher</div>
          <div class="sig-line">Clerk / Admin</div>
          <div class="sig-line">Principal</div>
        </div>
      </div>
    `;
  }

  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div>
          <h3>School Leaving &amp; Character Certificate Generator</h3>
          <span class="tiny muted">Issuing or printing a Leaving Certificate automatically marks the student status as Inactive</span>
        </div>
        <button class="btn btn-violet" id="issuePrintCertBtn" type="button">🖨️ Issue, Auto-Inactivate &amp; Print PDF</button>
      </div>
    </div>

    <div class="studio-split">
      <div class="card form-stack">
        <label>Select Student
          <select id="certStudentSel">
            ${students.length ? students.map((s) => `<option value="${esc(s.id)}" ${s.id === stu.id ? "selected" : ""}>${esc(s.name)} (${esc(s.status)}) • ${esc(s.className)}</option>`).join("") : `<option value="">No Students</option>`}
          </select>
        </label>
        <div class="grid-2-sm">
          <label>Serial No <input id="certSerial" value="${esc(certState.serialNo)}" /></label>
          <label>General Reg. No <input id="certRegNo" value="${esc(certState.generalRegNo)}" /></label>
        </div>
        <div class="grid-2-sm">
          <label>Nationality <input id="certNat" value="${esc(certState.nationality)}" /></label>
          <label>Religion <input id="certRel" value="${esc(certState.religion)}" /></label>
        </div>
        <div class="grid-2-sm">
          <label>Progress <input id="certProg" value="${esc(certState.progress)}" /></label>
          <label>Conduct <input id="certCond" value="${esc(certState.conduct)}" /></label>
        </div>
        <label>Reason of Leaving <input id="certReason" value="${esc(certState.reason)}" /></label>
        <label>Remarks <input id="certRemarks" value="${esc(certState.remarks)}" /></label>
      </div>

      <div class="studio-preview-stage" id="certStage">${buildCertificateHtml()}</div>
    </div>
  `;

  const sel = document.getElementById("certStudentSel");
  if (sel) sel.onchange = () => { certState.studentId = sel.value; renderCertificatesTab(ctx); };

  const bindC = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.oninput = () => { certState[key] = el.value; document.getElementById("certStage").innerHTML = buildCertificateHtml(); };
  };
  bindC("certSerial", "serialNo");
  bindC("certRegNo", "generalRegNo");
  bindC("certNat", "nationality");
  bindC("certRel", "religion");
  bindC("certProg", "progress");
  bindC("certCond", "conduct");
  bindC("certReason", "reason");
  bindC("certRemarks", "remarks");

  document.getElementById("issuePrintCertBtn").onclick = async () => {
    if (stu.id && stu.status === "Active") {
      await onMarkStudentInactive(stu);
      showToast(`${stu.name} marked Inactive & certificate ready to print!`);
    }
    triggerDirectPrint(buildCertificateHtml());
  };
}
