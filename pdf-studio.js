/**
 * Card Design Studio, Admit Card, Result Card, Student ID Card & Leaving Certificate Engine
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

function getDefaultDesign(cardType, savedDesigns) {
  const saved = (savedDesigns || []).find((d) => d.cardType === cardType || d.id === cardType);
  const base = {
    cardType,
    templateId: cardType === "ADMIT_CARD" ? "ROYAL_NAVY" : cardType === "RESULT_CARD" ? "MODERN_DARK_SPLIT" : "WAVE_PORTRAIT",
    orientation: "Portrait",
    primaryHex: cardType === "ADMIT_CARD" ? "#312E81" : cardType === "RESULT_CARD" ? "#15803D" : "#7C3AED",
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
  resultRemarks: "Excellent performance! Keep up the great work."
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
        return { subject: e.subject || e.title, total, obt, grade: e.grade || computeGrade((obt * 100) / Math.max(total, 1)) };
      })
    : [
        { subject: "English", total: 100, obt: 86, grade: "A" },
        { subject: "Mathematics", total: 100, obt: 92, grade: "A+" },
        { subject: "Science", total: 100, obt: 84, grade: "A" },
        { subject: "Urdu", total: 100, obt: 88, grade: "A" }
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

  const previewHtml =
    studioState.kind === "ADMIT_CARD"
      ? buildAdmitCardHtml()
      : studioState.kind === "RESULT_CARD"
      ? buildResultCardHtml()
      : buildStudentIdHtml();

  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div>
          <h3>PC Cards &amp; Print Studio (ID Card, Admit Card &amp; Result Card)</h3>
          <span class="tiny muted">Customize colors, templates, CNIC fields &amp; print directly on any Windows/Mac printer or Save as PDF</span>
        </div>
        <div class="chip-bar">
          <button class="btn btn-primary" id="studioPrintBtn" type="button">🖨️ Print / Save PDF on PC</button>
          <button class="btn btn-emerald" id="studioSaveDesignBtn" type="button">☁️ Save Design to Cloud</button>
        </div>
      </div>
      <div class="chip-bar">
        <button class="chip ${studioState.kind === "STUDENT_ID" ? "active" : ""}" data-kind="STUDENT_ID">🪪 Student ID Card</button>
        <button class="chip ${studioState.kind === "ADMIT_CARD" ? "active" : ""}" data-kind="ADMIT_CARD">📝 Admit Card (Date Sheet)</button>
        <button class="chip ${studioState.kind === "RESULT_CARD" ? "active" : ""}" data-kind="RESULT_CARD">🏆 Result Card / Marksheet</button>
      </div>
    </div>

    <div class="studio-split">
      <div class="card form-stack">
        <label>Select Student
          <select id="studioStudentSel">
            ${students.length ? students.map((s) => `<option value="${esc(s.id)}" ${s.id === stu.id ? "selected" : ""}>${esc(s.name)} (${esc(s.className)} • Roll #${esc(s.rollNo)})</option>`).join("") : `<option value="">Demo Student</option>`}
          </select>
        </label>

        <label>Design Template Preset
          <select id="studioPresetSel">
            ${Object.entries(CARD_PRESETS).map(([k, p]) => `<option value="${k}" ${d.templateId === k ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
          </select>
        </label>

        <div class="grid-2-sm">
          <label>Primary Color <input type="color" id="studioPrimaryHex" value="${esc(d.primaryHex)}" /></label>
          <label>Accent Color <input type="color" id="studioAccentHex" value="${esc(d.accentHex)}" /></label>
          <label>Card Background <input type="color" id="studioBgHex" value="${esc(d.cardBgHex)}" /></label>
          <label>Text Color <input type="color" id="studioTextHex" value="${esc(d.textColorHex)}" /></label>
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
        ` : `
          <label>Exam Title <input id="studioResultTitle" value="${esc(studioState.resultExamTitle)}" /></label>
          <label>Position / Rank <input id="studioResultRank" value="${esc(studioState.resultRank)}" /></label>
          <label>Remarks <input id="studioResultRemarks" value="${esc(studioState.resultRemarks)}" /></label>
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

  const bindVal = (id, cb) => {
    const el = document.getElementById(id);
    if (el) el.onchange = el.oninput = () => { cb(el.value); document.getElementById("studioStage").innerHTML = studioState.kind === "ADMIT_CARD" ? buildAdmitCardHtml() : studioState.kind === "RESULT_CARD" ? buildResultCardHtml() : buildStudentIdHtml(); };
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
  bindVal("studioResultTitle", (v) => { studioState.resultExamTitle = v; });
  bindVal("studioResultRank", (v) => { studioState.resultRank = v; });
  bindVal("studioResultRemarks", (v) => { studioState.resultRemarks = v; });

  host.querySelectorAll(".studio-chk").forEach((chk) => {
    chk.onchange = () => {
      d[chk.dataset.key] = chk.checked;
      document.getElementById("studioStage").innerHTML = buildStudentIdHtml();
    };
  });

  document.getElementById("studioPrintBtn").onclick = () => {
    const html = studioState.kind === "ADMIT_CARD" ? buildAdmitCardHtml() : studioState.kind === "RESULT_CARD" ? buildResultCardHtml() : buildStudentIdHtml();
    triggerDirectPrint(html);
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
