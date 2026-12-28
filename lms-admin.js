/**
 * ABC School — Admin LMS Control Module
 * Manages:
 *  - School Mode vs College/University Mode banner & quick switch
 *  - Student LMS Logins (STU-XXXX / Password hashed to /studentPortals/{sha256})
 *  - Regular & Short Courses (3/6/12 Months) + Enrollment Start/End Window & Syllabus Topics
 *  - Short-Course Diploma Approval Center (Auto-Issue vs Manual Approve + Landscape Print)
 *  - Teacher LMS access & course sync (/teacherPortals/{sha256})
 *  - Content & Grading Oversight (Lessons, Assignments, Quizzes, Submissions)
 *  - Unified Forgot-Password Reset Requests (Subcollection + Root Public Collection)
 */
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import { buildDiplomaCertificateHtml, triggerDirectPrint } from "./pdf-studio.js";

function localTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addMonthsToDateStr(baseDateStr, months) {
  const d = new Date(`${baseDateStr || localTodayStr()}T00:00:00`);
  if (Number.isNaN(d.getTime())) return localTodayStr();
  d.setMonth(d.getMonth() + Math.max(1, Number(months || 3)));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function tsMs(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  if (typeof ts === "number") return ts;
  return 0;
}

export async function syncSingleStudentPortal({ db, state, student, extra = {} }) {
  if (!state.user || !student?.lmsKeyHash) return;
  const uid = state.user.uid;
  const lmsConfig = state.settings?.lmsConfig || {};
  const educationMode = lmsConfig.educationMode || state.settings?.educationMode || "school";
  const explicitIds = Array.isArray(student.enrolledCourseIds) ? student.enrolledCourseIds : [];
  const matchedIds = (state.lmsCourses || [])
    .filter((c) => {
      const ids = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
      const sameClass = c.className && student.className && c.className.toLowerCase() === student.className.toLowerCase();
      return ids.includes(student.id) || sameClass;
    })
    .map((c) => c.id);
  const enrolledCourseIds = [...new Set([...explicitIds, ...matchedIds])];

  await setDoc(doc(db, "studentPortals", student.lmsKeyHash), {
    schoolUid: uid,
    schoolName: state.settings?.schoolName || "ABC Model School",
    schoolTagline: state.settings?.tagline || "",
    schoolAddress: state.settings?.address || "",
    schoolPhone: state.settings?.phone || "",
    schoolEmail: state.settings?.email || "",
    schoolLogoUrl: state.settings?.logoUrl || "",
    currency: state.settings?.defaultCurrency || "PKR",
    currentSession: state.settings?.currentSession || "",
    educationMode,
    diplomaIssueMode: lmsConfig.diplomaIssueMode || "auto",
    autoLockExpiredCourses: lmsConfig.autoLockExpiredCourses === true,
    diplomaAccentColor: lmsConfig.diplomaAccentColor || "#4C1D95",
    principalName: lmsConfig.principalName || "Principal / Director",
    challanConfig: state.settings?.challanConfig || {},
    studentDocId: student.id,
    studentId: String(student.lmsPortalId || "").toUpperCase(),
    studentName: student.name || "Student",
    fatherName: student.parentName || "",
    rollNo: student.rollNo || "",
    className: student.className || "",
    section: student.section || "A",
    photoUrl: student.photoUrl || "",
    attendancePercent: Number(student.attendancePercent ?? 100),
    enrolledCourseIds,
    courseEnrollments: student.courseEnrollments || {},
    active: student.lmsActive !== false && student.status !== "Inactive",
    portalKeyHash: student.lmsKeyHash,
    updatedAt: serverTimestamp(),
    ...extra,
  }, { merge: true });
}

export async function syncTeacherPortalCourses({ db, state, teacher }) {
  if (!state.user || !teacher?.portalKeyHash) return;
  const assignedCourseIds = (state.lmsCourses || [])
    .filter((c) => c.teacherDocId === teacher.id || (teacher.portalId && String(c.teacherPortalId || "").toUpperCase() === String(teacher.portalId).toUpperCase()))
    .map((c) => c.id);
  await setDoc(doc(db, "teacherPortals", teacher.portalKeyHash), {
    schoolUid: state.user.uid,
    schoolName: state.settings?.schoolName || "ABC Model School",
    teacherDocId: teacher.id,
    teacherId: String(teacher.portalId || "").toUpperCase(),
    teacherName: teacher.name || "Teacher",
    teacherSubject: teacher.subject || "",
    teacherDepartment: teacher.department || "",
    assignedCourseIds,
    active: teacher.status !== "Inactive",
    portalKeyHash: teacher.portalKeyHash,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export function renderLmsAdminTab(deps) {
  const { db, state, esc, pillClass, openModal, closeModal, showToast, logAudit, sha256Hex, randomCode, randomPassword, updateAdminBadges } = deps;
  const host = document.getElementById("tab-lms");
  if (!host) return;

  const mode = state.subTab.lms || "students";
  const lmsConfig = state.settings?.lmsConfig || {};
  const isCollege = (lmsConfig.educationMode || state.settings?.educationMode || "school") === "college";
  const unitLabel = isCollege ? "Semester" : "Class";
  const courseLabel = isCollege ? "Course" : "Subject";
  const creditLabel = isCollege ? "Credit Hrs" : "Periods/Wk";

  const combinedRequests = [
    ...(state.lmsPublicResetRequests || []).map((r) => ({ ...r, _source: "public" })),
    ...(state.lmsPasswordRequests || []).map((r) => ({ ...r, _source: "private" })),
  ].sort((a, b) => (tsMs(b.createdAt) || Date.parse(b.dateStr || "") || 0) - (tsMs(a.createdAt) || Date.parse(a.dateStr || "") || 0));

  const lmsEnabledCount = state.students.filter((s) => s.lmsPortalId && s.lmsActive !== false).length;
  const reqCount = combinedRequests.filter((r) => !r.status || r.status === "Pending").length;
  const svcPendingCnt = (state.lmsServiceRequests || []).filter((r) => !r.status || r.status === "Pending" || r.status === "In Review").length;
  const tktOpenCnt = (state.lmsTickets || []).filter((t) => !t.status || t.status === "Open").length;
  const selPendingCnt = (state.lmsCourseSelections || []).filter((s) => s.status === "Pending").length;
  const dipPendingCnt = (state.lmsDiplomas || []).filter((d) => d.status === "Pending Approval").length;
  const supportBadge = svcPendingCnt + tktOpenCnt;

  let bodyHtml = "";

  if (mode === "students") {
    bodyHtml = `
      <div class="card-head">
        <div>
          <h3>🎓 Student LMS Logins (${lmsEnabledCount} / ${state.students.length} Active)</h3>
          <span class="tiny muted">Generate Student ID &amp; Password — students log in on Student LMS Portal with NO Google Login needed</span>
        </div>
        <div class="chip-bar">
          <button class="btn btn-sm btn-emerald" id="lmsBulkGenBtn">⚡ Bulk Generate Missing IDs</button>
          <button class="btn btn-sm btn-outline" id="lmsSyncAllBtn">🔄 Sync All to Cloud</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>${unitLabel} / Roll</th><th>LMS ID</th><th>Password</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${state.students.map((s) => `
              <tr>
                <td><strong>${esc(s.name)}</strong><div class="tiny muted">${esc(s.contact || "-")}</div></td>
                <td>${esc(s.className)} (${esc(s.section || "A")}) • #${esc(s.rollNo)}</td>
                <td><code>${esc(s.lmsPortalId || "Not Set")}</code></td>
                <td class="tiny muted">${esc(s.lmsPortalPassword || "—")}</td>
                <td><span class="pill ${s.lmsPortalId && s.lmsActive !== false ? "p-emerald" : "p-amber"}">${s.lmsPortalId ? (s.lmsActive === false ? "Disabled" : "Active") : "Pending"}</span></td>
                <td>
                  <div class="chip-bar">
                    <button class="btn btn-sm btn-primary" data-stu-lms-set="${esc(s.id)}">${s.lmsPortalId ? "Reset / Edit" : "Generate"}</button>
                    ${s.lmsPortalId ? `<button class="btn btn-sm btn-outline" data-stu-lms-toggle="${esc(s.id)}">${s.lmsActive === false ? "Enable" : "Disable"}</button>` : ""}
                  </div>
                </td>
              </tr>`).join("") || `<tr><td colspan="6" class="muted">No students added yet. Add students in the Students tab first.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else if (mode === "courses") {
    bodyHtml = `
      <div class="card-head">
        <div>
          <h3>📚 LMS ${courseLabel}s, Short Courses &amp; Teachers (${(state.lmsCourses || []).length})</h3>
          <span class="tiny muted">Create Regular or 3/6/12-Month Short Courses, assign Teachers &amp; enroll students with validity dates</span>
        </div>
        <button class="btn btn-sm btn-primary" id="lmsAddCourseBtn">+ Add ${courseLabel} / Short Course</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Code &amp; ${courseLabel}</th><th>Type / ${unitLabel}</th><th>${creditLabel}</th><th>Assigned Teacher</th><th>Content</th><th>Actions</th></tr></thead>
          <tbody>
            ${(state.lmsCourses || []).map((c) => {
              const lCnt = (state.lmsLessons || []).filter((l) => l.courseId === c.id).length;
              const aCnt = (state.lmsAssignments || []).filter((a) => a.courseId === c.id).length;
              const qCnt = (state.lmsQuizzes || []).filter((q) => q.courseId === c.id).length;
              const isShort = c.courseType === "short_course";
              const enrolledCnt = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds.length : 0;
              return `
                <tr>
                  <td>
                    <code>${esc(c.code || "CRS")}</code> <strong>${esc(c.title)}</strong>
                    ${isShort ? `<div><span class="pill p-amber">${esc(c.durationLabel || `${c.durationMonths || 3} Months`)}</span>${c.diplomaEligible !== false ? ` <span class="pill p-emerald">🏆 Diploma</span>` : ""}</div>` : ""}
                  </td>
                  <td>${esc(c.className || "All")}${enrolledCnt ? `<div class="tiny muted">${enrolledCnt} custom enrolled</div>` : ""}</td>
                  <td>${Number(c.creditHours || (isCollege ? 3 : 5))}</td>
                  <td><strong>${esc(c.teacherName || "Unassigned")}</strong><div class="tiny muted">${esc(c.teacherPortalId || "")}</div></td>
                  <td class="tiny">${lCnt} Les • ${aCnt} Asg • ${qCnt} Qz</td>
                  <td>
                    <div class="chip-bar">
                      <button class="btn btn-sm btn-emerald" data-crs-enroll="${esc(c.id)}">📅 Enroll</button>
                      <button class="btn btn-sm btn-outline" data-crs-edit="${esc(c.id)}">Edit</button>
                      <button class="btn btn-sm btn-danger" data-crs-del="${esc(c.id)}">Del</button>
                    </div>
                  </td>
                </tr>`;
            }).join("") || `<tr><td colspan="6" class="muted">No LMS ${courseLabel.toLowerCase()}s created yet. Click "+ Add ${courseLabel} / Short Course" to begin.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else if (mode === "diplomas") {
    const dips = state.lmsDiplomas || [];
    const dipMode = lmsConfig.diplomaIssueMode === "manual" ? "manual" : "auto";
    bodyHtml = `
      <div class="card-head" style="background:#F5F3FF;border:1px solid #DDD6FE;border-radius:14px;padding:14px;margin-bottom:16px;">
        <div>
          <h3>🏆 Short-Course Diploma Approval Mode: <span class="pill ${dipMode === "auto" ? "p-emerald" : "p-amber"}">${dipMode === "auto" ? "Auto-Issue Immediately" : "Manual Admin Approval"}</span></h3>
          <span class="tiny muted">Decide whether diplomas issue automatically when a student completes all lectures or wait for your approval here.</span>
        </div>
        <div class="chip-bar">
          <button class="btn btn-sm ${dipMode === "auto" ? "btn-emerald" : "btn-outline"}" id="setDipAutoBtn">⚡ Auto-Issue</button>
          <button class="btn btn-sm ${dipMode === "manual" ? "btn-amber" : "btn-outline"}" id="setDipManualBtn">🛡️ Manual Approve</button>
          <button class="btn btn-sm btn-primary" id="manualIssueDipBtn">+ Award / Issue Diploma</button>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Student &amp; Father</th><th>Course &amp; Duration</th><th>Completion</th><th>Status &amp; Cert #</th><th>Actions</th></tr></thead>
          <tbody>
            ${dips.map((d) => `
              <tr>
                <td>
                  <strong>${esc(d.studentName)}</strong>
                  <div class="tiny muted">ID: <code>${esc(d.studentPortalId || d.rollNo || "-")}</code>${d.fatherName ? ` • S/O - D/O ${esc(d.fatherName)}` : ""}</div>
                </td>
                <td>
                  <strong>${esc(d.courseTitle)}</strong>
                  <div class="tiny muted">${esc(d.durationLabel || `${d.durationMonths || 3} Month Course`)}</div>
                </td>
                <td class="tiny">${Number(d.lessonsCompleted || 0)} / ${Number(d.totalLessons || 0)} Lessons</td>
                <td>
                  <span class="pill ${pillClass(d.status)}">${esc(d.status || "Pending Approval")}</span>
                  <div class="tiny muted">${esc(d.serialNo || "")} • ${esc(d.issuedAtLabel || d.requestedAtLabel || "")}</div>
                </td>
                <td>
                  <div class="chip-bar">
                    ${d.status !== "Issued" ? `<button class="btn btn-sm btn-emerald" data-dip-approve="${esc(d.id)}">✓ Approve &amp; Issue</button>` : ""}
                    ${d.status === "Pending Approval" ? `<button class="btn btn-sm btn-outline" data-dip-reject="${esc(d.id)}">Reject</button>` : ""}
                    <button class="btn btn-sm btn-primary" data-dip-print="${esc(d.id)}">🖨️ Print</button>
                    <button class="btn btn-sm btn-danger" data-dip-del="${esc(d.id)}">Del</button>
                  </div>
                </td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted">No completion diplomas generated yet. Mark courses as "Diploma Eligible" in Courses tab or click "+ Award / Issue Diploma".</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else if (mode === "teachers") {
    bodyHtml = `
      <div class="card-head">
        <div>
          <h3>👩‍🏫 Teacher LMS Access (${state.teachers.length})</h3>
          <span class="tiny muted">Teachers log in on the Student LMS Portal → <strong>Teacher Login</strong> tab using these IDs</span>
        </div>
        <button class="btn btn-sm btn-emerald" id="lmsSyncTeachersBtn">🔄 Sync All Teachers</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Teacher</th><th>Portal ID &amp; Password</th><th>Assigned ${courseLabel}s</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${state.teachers.map((t) => {
              const assigned = (state.lmsCourses || []).filter((c) => c.teacherDocId === t.id || (t.portalId && String(c.teacherPortalId || "").toUpperCase() === String(t.portalId).toUpperCase()));
              return `
                <tr>
                  <td><strong>${esc(t.name)}</strong><div class="tiny muted">${esc(t.subject || t.department || "")}</div></td>
                  <td><code>${esc(t.portalId || "Not Set")}</code><div class="tiny muted">${esc(t.portalPassword || "—")}</div></td>
                  <td>${assigned.length ? assigned.map((c) => `<span class="pill p-blue" style="margin:2px;">${esc(c.code || c.title)}</span>`).join("") : `<span class="tiny muted">None assigned</span>`}</td>
                  <td><span class="pill ${pillClass(t.status)}">${esc(t.status || "Active")}</span></td>
                  <td><button class="btn btn-sm btn-outline" data-tch-sync="${esc(t.id)}">Sync Access</button></td>
                </tr>`;
            }).join("") || `<tr><td colspan="5" class="muted">No teachers added yet. Add teachers in Teachers &amp; HR first.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else if (mode === "oversight") {
    const subs = state.lmsSubmissions || [];
    bodyHtml = `
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-tile kpi-blue"><div class="kpi-icon-badge">🎬</div><div class="kpi-meta"><span>Total Lessons</span><strong>${(state.lmsLessons || []).length}</strong><small>4-Step Format</small></div></div>
        <div class="kpi-tile kpi-amber"><div class="kpi-icon-badge">📝</div><div class="kpi-meta"><span>Assignments &amp; GDB</span><strong>${(state.lmsAssignments || []).length + (state.lmsGdb || []).length}</strong><small>${(state.lmsGdb || []).length} GDB • ${(state.lmsMdb || []).length} MDB</small></div></div>
        <div class="kpi-tile kpi-violet"><div class="kpi-icon-badge">⏱️</div><div class="kpi-meta"><span>Quizzes</span><strong>${(state.lmsQuizzes || []).length}</strong><small>Timed MCQs</small></div></div>
        <div class="kpi-tile kpi-emerald"><div class="kpi-icon-badge">✅</div><div class="kpi-meta"><span>Submissions</span><strong>${subs.length}</strong><small>${subs.filter((s) => s.graded).length} Graded</small></div></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>Type &amp; Item</th><th>Score</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            ${subs.slice(0, 50).map((s) => `
              <tr>
                <td><strong>${esc(s.studentName)}</strong><div class="tiny muted">${esc(s.studentPortalId)}</div></td>
                <td><span class="pill p-blue">${esc(s.itemType)}</span> ${esc(s.itemTitle || "-")}</td>
                <td>${s.graded ? `<strong>${s.obtainedMarks} / ${s.totalMarks}</strong>` : "-"}</td>
                <td><span class="pill ${pillClass(s.status)}">${esc(s.status)}</span></td>
                <td class="tiny muted">${esc(s.submittedAtLabel || "-")}</td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted">No student submissions yet.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else if (mode === "scheme_exams") {
    const scheme = state.lmsStudyScheme || [];
    const lc = state.settings?.lmsConfig || {};
    bodyHtml = `
      <div class="card-head">
        <div>
          <h3>🎫 Exam Entrance Slip &amp; e-ID Settings</h3>
          <span class="tiny muted">Synced live to Student Date Sheet, Exam Entrance Slip &amp; Digital e-ID Card</span>
        </div>
      </div>
      <form id="lmsExamCfgForm" class="form-stack" style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid var(--border);">
        <div class="grid-2-sm">
          <label>Exam Term Heading <input name="examTermTitle" value="${esc(lc.examTermTitle || "")}" placeholder="e.g. Midterm Exam 2026" /></label>
          <label>Default Exam Center / Hall <input name="examCenterLabel" value="${esc(lc.examCenterLabel || "")}" placeholder="Main Campus — Exam Hall" /></label>
        </div>
        <div class="grid-2-sm">
          <label>e-ID Valid Session <input name="eidValidSession" value="${esc(lc.eidValidSession || state.settings?.currentSession || "2025-2026")}" /></label>
          <label>Late Fee / Deadline Notice <input name="examLateFeeNote" value="${esc(lc.examLateFeeNote || "")}" placeholder="Optional late fee or center deadline note" /></label>
        </div>
        <label>Exam Entrance Slip Instructions (1 rule per line)
          <textarea name="examInstructions" rows="3" placeholder="Bring Entrance Slip and e-ID Card.&#10;Arrive 20 minutes early.">${esc(lc.examInstructions || "")}</textarea>
        </label>
        <div><button type="submit" class="btn btn-sm btn-emerald">💾 Save Exam Slip &amp; e-ID Settings</button></div>
      </form>

      <div class="card-head">
        <div>
          <h3>📖 Study Scheme / Syllabus (${scheme.length})</h3>
          <span class="tiny muted">Define ${unitLabel}-wise ${courseLabel.toLowerCase()} plan, categories &amp; ${creditLabel}</span>
        </div>
        <button class="btn btn-sm btn-primary" id="lmsAddSchemeBtn">+ Add Scheme Row</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>${unitLabel}</th><th>Code</th><th>${courseLabel} Title</th><th>Category</th><th>Type</th><th>${creditLabel}</th><th>Action</th></tr></thead>
          <tbody>
            ${scheme.map((r) => `
              <tr>
                <td><span class="pill p-blue">${esc(r.term)}</span></td>
                <td><code>${esc(r.code)}</code></td>
                <td><strong>${esc(r.title)}</strong><div class="tiny muted">${esc(r.group || "")}</div></td>
                <td>${esc(r.category || "Core")}</td>
                <td>${esc(r.type || "Compulsory")}</td>
                <td>${Number(r.credits || (isCollege ? 3 : 5))}</td>
                <td><button class="btn btn-sm btn-danger" data-sch-del="${esc(r.id)}">Del</button></td>
              </tr>`).join("") || `<tr><td colspan="7" class="muted">No custom study scheme rows yet. Students currently see their enrolled ${courseLabel.toLowerCase()}s automatically.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else if (mode === "handbook") {
    const hbs = state.lmsHandbook || [];
    bodyHtml = `
      <div class="card-head">
        <div>
          <h3>📘 Student Handbook Chapters (${hbs.length})</h3>
          <span class="tiny muted">Custom policy chapters appear at the top of the Student LMS Handbook tree-view</span>
        </div>
        <button class="btn btn-sm btn-primary" id="lmsAddHandbookBtn">+ Add Handbook Chapter</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Category</th><th>Chapter Title</th><th>Summary</th><th>Action</th></tr></thead>
          <tbody>
            ${hbs.map((h) => `
              <tr>
                <td><span class="pill p-blue">${esc(h.category)}</span></td>
                <td><strong>${esc(h.title)}</strong></td>
                <td class="tiny">${esc(String(h.body || "").slice(0, 140))}${String(h.body || "").length > 140 ? "..." : ""}</td>
                <td><button class="btn btn-sm btn-danger" data-hb-del="${esc(h.id)}">Del</button></td>
              </tr>`).join("") || `<tr><td colspan="4" class="muted">No custom chapters added yet. Default LMS guide chapters are shown automatically.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else if (mode === "services_tickets") {
    const svcs = state.lmsServiceRequests || [];
    const tkts = state.lmsTickets || [];
    bodyHtml = `
      <div class="card-head">
        <div>
          <h3>🏛️ Student Service Requests (${svcPendingCnt} Pending / ${svcs.length} Total)</h3>
          <span class="tiny muted">Approve or reject certificate, leave, installment &amp; academic requests with official remarks</span>
        </div>
      </div>
      <div class="table-wrap" style="margin-bottom:24px;">
        <table>
          <thead><tr><th>Student</th><th>Category &amp; Request</th><th>Details &amp; Date</th><th>Status</th><th>Remarks &amp; Action</th></tr></thead>
          <tbody>
            ${svcs.map((r) => `
              <tr>
                <td><strong>${esc(r.studentName)}</strong><div class="tiny muted"><code>${esc(r.studentPortalId)}</code> • ${esc(r.className || "")}</div></td>
                <td><span class="pill p-blue">${esc(r.category)}</span><div style="margin-top:3px;"><strong>${esc(r.serviceType)}</strong></div></td>
                <td class="tiny">${esc(r.details)}<div class="muted">${esc(r.dateStr || "")}</div></td>
                <td><span class="pill ${pillClass(r.status)}">${esc(r.status || "Pending")}</span></td>
                <td>
                  <div class="form-stack" style="gap:6px;min-width:210px;">
                    <input type="text" data-svc-reply="${esc(r.id)}" value="${esc(r.adminReply || "")}" placeholder="Admin remarks..." style="padding:6px 8px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;" />
                    <div class="chip-bar">
                      <button class="btn btn-sm btn-emerald" data-svc-act="Approved" data-svc-id="${esc(r.id)}">Approve</button>
                      <button class="btn btn-sm btn-outline" data-svc-act="In Review" data-svc-id="${esc(r.id)}">Review</button>
                      <button class="btn btn-sm btn-danger" data-svc-act="Rejected" data-svc-id="${esc(r.id)}">Reject</button>
                    </div>
                  </div>
                </td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted">No student service requests submitted yet.</td></tr>`}
          </tbody>
        </table>
      </div>

      <div class="card-head">
        <div>
          <h3>🎧 Helpdesk Support Tickets (${tktOpenCnt} Open / ${tkts.length} Total)</h3>
          <span class="tiny muted">Reply directly to student tickets — replies sync live to their LMS Helpdesk</span>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>Department &amp; Subject</th><th>Message &amp; Date</th><th>Status</th><th>Reply &amp; Action</th></tr></thead>
          <tbody>
            ${tkts.map((t) => `
              <tr>
                <td><strong>${esc(t.studentName)}</strong><div class="tiny muted"><code>${esc(t.studentPortalId)}</code> • ${esc(t.className || "")}</div></td>
                <td><span class="pill p-blue">${esc(t.department)}</span><div style="margin-top:3px;"><strong>${esc(t.subject)}</strong></div></td>
                <td class="tiny">${esc(t.message)}<div class="muted">${esc(t.dateStr || "")}</div></td>
                <td><span class="pill ${pillClass(t.status)}">${esc(t.status || "Open")}</span></td>
                <td>
                  <div class="form-stack" style="gap:6px;min-width:210px;">
                    <input type="text" data-tkt-reply="${esc(t.id)}" value="${esc(t.adminReply || "")}" placeholder="Type support reply..." style="padding:6px 8px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;" />
                    <div class="chip-bar">
                      <button class="btn btn-sm btn-primary" data-tkt-act="Replied" data-tkt-id="${esc(t.id)}">Send Reply</button>
                      <button class="btn btn-sm btn-emerald" data-tkt-act="Resolved" data-tkt-id="${esc(t.id)}">Resolve</button>
                    </div>
                  </div>
                </td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted">No support tickets opened yet.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else if (mode === "selection") {
    const lc = state.settings?.lmsConfig || {};
    const sels = state.lmsCourseSelections || [];
    const maxDefault = isCollege ? 18 : 40;
    bodyHtml = `
      <div class="card-head">
        <div>
          <h3>✅ ${courseLabel} Selection Window Settings</h3>
          <span class="tiny muted">Open or close student self-enrollment and cap maximum ${creditLabel}</span>
        </div>
        <span class="pill ${lc.courseSelectionOpen ? "p-emerald" : "p-rose"}">${lc.courseSelectionOpen ? "OPEN" : "CLOSED"}</span>
      </div>
      <form id="lmsSelectionCfgForm" class="form-stack" style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid var(--border);">
        <div class="grid-2-sm">
          <label>Window Status
            <select name="courseSelectionOpen">
              <option value="true" ${lc.courseSelectionOpen ? "selected" : ""}>OPEN — Students can submit ${courseLabel.toLowerCase()} choices</option>
              <option value="false" ${!lc.courseSelectionOpen ? "selected" : ""}>CLOSED — Enrollment locked</option>
            </select>
          </label>
          <label>Deadline Date <input type="date" name="courseSelectionDeadline" value="${esc(lc.courseSelectionDeadline || "")}" /></label>
        </div>
        <div class="grid-2-sm">
          <label>Max Allowed ${creditLabel} <input type="number" min="3" name="maxCourseCredits" value="${Number(lc.maxCourseCredits || maxDefault)}" /></label>
          <div style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-sm btn-emerald">💾 Save Selection Window</button></div>
        </div>
      </form>

      <div class="card-head">
        <div>
          <h3>📋 Student ${courseLabel} Selection Requests (${selPendingCnt} Pending)</h3>
          <span class="tiny muted">1-Click Approve automatically enrolls the student and syncs their Student LMS portal</span>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>Selected ${courseLabel}s</th><th>${creditLabel}</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${sels.map((s) => `
              <tr>
                <td><strong>${esc(s.studentName)}</strong><div class="tiny muted"><code>${esc(s.studentPortalId)}</code> • ${esc(s.className || "")}</div></td>
                <td class="tiny">${(s.courseTitles || s.courseIds || []).map((t) => `<span class="pill p-blue" style="margin:2px;">${esc(t)}</span>`).join("")}</td>
                <td><strong>${Number(s.totalCredits || 0)}</strong><div class="tiny muted">${esc(s.dateStr || "")}</div></td>
                <td><span class="pill ${pillClass(s.status)}">${esc(s.status || "Pending")}</span></td>
                <td>
                  <div class="form-stack" style="gap:6px;min-width:190px;">
                    <input type="text" data-sel-reply="${esc(s.id)}" value="${esc(s.adminReply || "")}" placeholder="Optional note..." style="padding:6px 8px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;" />
                    <div class="chip-bar">
                      <button class="btn btn-sm btn-emerald" data-sel-approve="${esc(s.id)}">Approve &amp; Enroll</button>
                      <button class="btn btn-sm btn-danger" data-sel-reject="${esc(s.id)}">Reject</button>
                    </div>
                  </div>
                </td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted">No ${courseLabel.toLowerCase()} selection requests submitted yet.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  } else {
    bodyHtml = `
      <div class="card-head">
        <div>
          <h3>🔐 Password Reset Requests (${reqCount} Pending / ${combinedRequests.length} Total)</h3>
          <span class="tiny muted">Includes pre-login Forgot Password requests submitted by students &amp; teachers before signing in</span>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Portal ID</th><th>Name &amp; Source</th><th>Contact &amp; Note</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${combinedRequests.map((r) => {
              const matchedStu = state.students.find((x) => r.portalId && String(x.lmsPortalId || "").toUpperCase() === String(r.portalId).toUpperCase());
              return `
                <tr>
                  <td><code>${esc(r.portalId)}</code></td>
                  <td>
                    <strong>${esc(r.personName)}</strong>
                    <div><span class="pill ${r._source === "public" ? "p-amber" : "p-blue"}">${r._source === "public" ? "Forgot Password Form" : "LMS Portal"}</span></div>
                  </td>
                  <td>
                    ${esc(r.contact || "-")}
                    <div class="tiny muted">${esc(r.schoolNote || r.dateStr || "")}</div>
                  </td>
                  <td><span class="pill ${pillClass(r.status || "Pending")}">${esc(r.status || "Pending")}</span></td>
                  <td>
                    <div class="chip-bar">
                      ${matchedStu ? `<button class="btn btn-sm btn-primary" data-req-reset-stu="${esc(matchedStu.id)}">Reset Password</button>` : ""}
                      <button class="btn btn-sm btn-emerald" data-req-done="${esc(r.id)}" data-req-src="${esc(r._source)}">Mark Resolved</button>
                      <button class="btn btn-sm btn-danger" data-req-del="${esc(r.id)}" data-req-src="${esc(r._source)}">Del</button>
                    </div>
                  </td>
                </tr>`;
            }).join("") || `<tr><td colspan="5" class="muted">No password reset requests submitted yet.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  }

  host.innerHTML = `
    <div class="card" style="background:linear-gradient(135deg,#064E3B 0%,#0F766E 60%,#1D4ED8 100%);color:#fff;border:none;">
      <div class="card-head" style="margin:0;">
        <div>
          <h3 style="color:#fff;margin-bottom:4px;">${isCollege ? "🎓 College / University Mode Active" : "🏫 School Mode (Class 1–12) Active"}</h3>
          <div style="font-size:13px;opacity:0.92;">
            ${isCollege ? "Showing Semester, Credit Hours, GPA/CGPA &amp; Midterm/Final across Student LMS." : "Showing Classes, Periods/Week, Marks &amp; Percentage across Student LMS."}
          </div>
        </div>
        <div class="chip-bar">
          <button class="btn btn-sm ${!isCollege ? "btn-gold-sm" : "btn-outline"}" id="quickSwitchSchoolBtn">🏫 School Mode</button>
          <button class="btn btn-sm ${isCollege ? "btn-gold-sm" : "btn-outline"}" id="quickSwitchCollegeBtn">🎓 College / Univ Mode</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="chip-bar" style="margin-bottom:16px;">
        <button class="chip ${mode === "students" ? "active" : ""}" data-lmode="students">🎓 Student Logins</button>
        <button class="chip ${mode === "courses" ? "active" : ""}" data-lmode="courses">📚 ${courseLabel}s &amp; Short Courses</button>
        <button class="chip ${mode === "diplomas" ? "active" : ""}" data-lmode="diplomas">🏆 Diplomas ${dipPendingCnt ? `(${dipPendingCnt})` : ""}</button>
        <button class="chip ${mode === "teachers" ? "active" : ""}" data-lmode="teachers">👩‍🏫 Teacher Access</button>
        <button class="chip ${mode === "scheme_exams" ? "active" : ""}" data-lmode="scheme_exams">📖 Scheme &amp; Exams</button>
        <button class="chip ${mode === "handbook" ? "active" : ""}" data-lmode="handbook">📘 Handbook</button>
        <button class="chip ${mode === "services_tickets" ? "active" : ""}" data-lmode="services_tickets">🧾 Services &amp; Tickets ${supportBadge ? `(${supportBadge})` : ""}</button>
        <button class="chip ${mode === "selection" ? "active" : ""}" data-lmode="selection">✅ ${courseLabel} Selection ${selPendingCnt ? `(${selPendingCnt})` : ""}</button>
        <button class="chip ${mode === "oversight" ? "active" : ""}" data-lmode="oversight">📊 Content &amp; Grades</button>
        <button class="chip ${mode === "requests" ? "active" : ""}" data-lmode="requests">🔐 Reset Requests ${reqCount ? `(${reqCount})` : ""}</button>
      </div>
      ${bodyHtml}
    </div>
  `;

  // Dual Mode Instant Switch
  const switchEduMode = async (nextMode) => {
    const nextCfg = { ...(state.settings?.lmsConfig || {}), educationMode: nextMode };
    await setDoc(doc(db, "users", state.user.uid), { educationMode: nextMode, lmsConfig: nextCfg, updatedAt: serverTimestamp() }, { merge: true });
    state.settings = { ...state.settings, educationMode: nextMode, lmsConfig: nextCfg };
    for (const s of state.students) {
      if (s.lmsKeyHash) await syncSingleStudentPortal({ db, state, student: s }).catch(() => {});
    }
    await logAudit("LMS Mode", "EDITED", `Switched LMS Mode to ${nextMode === "college" ? "College / University Mode" : "School Mode"}`);
    showToast(`Switched to ${nextMode === "college" ? "College / University Mode (CGPA)" : "School Mode (Marks & %)"}!`);
    renderLmsAdminTab(deps);
  };
  host.querySelector("#quickSwitchSchoolBtn").onclick = () => switchEduMode("school");
  host.querySelector("#quickSwitchCollegeBtn").onclick = () => switchEduMode("college");

  host.querySelectorAll("[data-lmode]").forEach((b) => {
    b.onclick = () => { state.subTab.lms = b.dataset.lmode; renderLmsAdminTab(deps); };
  });

  // Helper modal to reset/edit single student login
  const openStudentLoginModal = (s) => {
    if (!s) return;
    openModal(`Student LMS Login — ${s.name}`, `
      <form id="stuLmsForm" class="form-stack">
        <div class="grid-2-sm">
          <label>Student LMS ID * <input name="lmsPortalId" value="${esc(s.lmsPortalId || randomCode("STU"))}" required /></label>
          <label>Password * <input name="lmsPortalPassword" value="${esc(s.lmsPortalPassword || randomPassword())}" required /></label>
        </div>
        <label>Status
          <select name="lmsActive">
            <option value="true" ${s.lmsActive !== false ? "selected" : ""}>Active</option>
            <option value="false" ${s.lmsActive === false ? "selected" : ""}>Disabled</option>
          </select>
        </label>
        <div class="modal-actions">
          <button type="button" class="btn btn-outline" id="cancelSlmsBtn">Cancel</button>
          <button type="submit" class="btn btn-emerald">Save &amp; Sync LMS</button>
        </div>
      </form>
    `, (root) => {
      root.querySelector("#cancelSlmsBtn").onclick = closeModal;
      root.querySelector("#stuLmsForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const portalId = String(fd.get("lmsPortalId") || "").trim().toUpperCase();
        const portalPwd = String(fd.get("lmsPortalPassword") || "").trim();
        const active = fd.get("lmsActive") === "true";
        const oldHash = s.lmsKeyHash || "";
        const newHash = await sha256Hex(`ABC_STUDENT_V1|${portalId}|${portalPwd}`);
        await updateDoc(doc(db, "users", state.user.uid, "students", s.id), {
          lmsPortalId: portalId, lmsPortalPassword: portalPwd, lmsKeyHash: newHash, lmsActive: active, updatedAt: serverTimestamp(),
        });
        if (oldHash && oldHash !== newHash) await deleteDoc(doc(db, "studentPortals", oldHash)).catch(() => {});
        await syncSingleStudentPortal({ db, state, student: { ...s, lmsPortalId: portalId, lmsKeyHash: newHash, lmsActive: active } });
        await logAudit("Student LMS", "EDITED", `Set LMS login ${portalId} for ${s.name}`);
        showToast(`Saved! ID: ${portalId} | Pass: ${portalPwd}`);
        closeModal();
      };
    });
  };

  // Student Logins Actions
  host.querySelector("#lmsBulkGenBtn")?.addEventListener("click", async () => {
    let created = 0;
    for (const s of state.students) {
      if (!s.lmsPortalId) {
        const portalId = randomCode("STU");
        const portalPwd = randomPassword();
        const hash = await sha256Hex(`ABC_STUDENT_V1|${portalId}|${portalPwd}`);
        const updated = { ...s, lmsPortalId: portalId, lmsPortalPassword: portalPwd, lmsKeyHash: hash, lmsActive: true };
        await updateDoc(doc(db, "users", state.user.uid, "students", s.id), {
          lmsPortalId: portalId, lmsPortalPassword: portalPwd, lmsKeyHash: hash, lmsActive: true, updatedAt: serverTimestamp(),
        });
        await syncSingleStudentPortal({ db, state, student: updated });
        created++;
      }
    }
    showToast(created ? `Generated & synced ${created} Student LMS login(s)!` : "All students already have LMS IDs.");
  });

  host.querySelector("#lmsSyncAllBtn")?.addEventListener("click", async () => {
    let count = 0;
    for (const s of state.students) {
      if (s.lmsKeyHash) {
        await syncSingleStudentPortal({ db, state, student: s });
        count++;
      }
    }
    showToast(`Synced ${count} Student LMS portal(s)!`);
  });

  host.querySelectorAll("[data-stu-lms-set]").forEach((b) => {
    b.onclick = () => openStudentLoginModal(state.students.find((x) => x.id === b.dataset.stuLmsSet));
  });

  host.querySelectorAll("[data-stu-lms-toggle]").forEach((b) => {
    b.onclick = async () => {
      const s = state.students.find((x) => x.id === b.dataset.stuLmsToggle);
      if (!s) return;
      const next = s.lmsActive === false;
      await updateDoc(doc(db, "users", state.user.uid, "students", s.id), { lmsActive: next, updatedAt: serverTimestamp() });
      if (s.lmsKeyHash) await syncSingleStudentPortal({ db, state, student: { ...s, lmsActive: next } });
      showToast(`Student LMS ${next ? "Enabled" : "Disabled"}`);
    };
  });

  // Courses & Short-Course Modal
  const openCourseModal = (existing = null) => {
    const c = existing || {};
    const cType = c.courseType || "regular";
    openModal(existing ? `Edit ${courseLabel}: ${c.title}` : `Create LMS ${courseLabel} / Short Course`, `
      <form id="lmsCourseForm" class="form-stack">
        <div class="grid-2-sm">
          <label>Code * <input name="code" value="${esc(c.code || "")}" placeholder="${isCollege ? "CS101" : "DIT-03"}" required /></label>
          <label>${courseLabel} Title * <input name="title" value="${esc(c.title || "")}" placeholder="e.g. Basic Computer Course" required /></label>
        </div>
        <div class="grid-2-sm">
          <label>Course Type
            <select name="courseType" id="crsTypeSel">
              <option value="regular" ${cType === "regular" ? "selected" : ""}>📘 Regular Academic ${courseLabel}</option>
              <option value="short_course" ${cType === "short_course" ? "selected" : ""}>📜 Short Course / Diploma Program</option>
            </select>
          </label>
          <label>${unitLabel} / Batch * <input name="className" value="${esc(c.className || "")}" placeholder="${cType === "short_course" ? "Short Course" : (isCollege ? "Semester 1" : "Class 10")}" required /></label>
        </div>
        <div class="grid-2-sm" id="shortCourseFields" style="${cType === "short_course" ? "" : "opacity:0.75;"}">
          <label>Duration (Months)
            <select name="durationMonths">
              <option value="0" ${!c.durationMonths ? "selected" : ""}>-- N/A (Regular) --</option>
              <option value="1" ${Number(c.durationMonths) === 1 ? "selected" : ""}>1 Month</option>
              <option value="2" ${Number(c.durationMonths) === 2 ? "selected" : ""}>2 Months</option>
              <option value="3" ${Number(c.durationMonths) === 3 ? "selected" : ""}>3 Months</option>
              <option value="6" ${Number(c.durationMonths) === 6 ? "selected" : ""}>6 Months</option>
              <option value="12" ${Number(c.durationMonths) === 12 ? "selected" : ""}>12 Months (1 Year Diploma)</option>
              <option value="24" ${Number(c.durationMonths) === 24 ? "selected" : ""}>24 Months (2 Year Associate)</option>
            </select>
          </label>
          <label>Certificate Duration Label <input name="durationLabel" value="${esc(c.durationLabel || "")}" placeholder="e.g. Three Month Certificate Course" /></label>
        </div>
        <div class="grid-2-sm">
          <label>${creditLabel} <input name="creditHours" type="number" min="1" value="${Number(c.creditHours || (isCollege ? 3 : 5))}" /></label>
          <label>Assign Teacher
            <select name="teacherDocId">
              <option value="">-- Unassigned --</option>
              ${state.teachers.map((t) => `<option value="${esc(t.id)}" ${c.teacherDocId === t.id ? "selected" : ""}>${esc(t.name)} (${esc(t.portalId || "No ID")})</option>`).join("")}
            </select>
          </label>
        </div>
        <label>Syllabus Modules / Topics (Comma separated — printed on Completion Diploma Certificate)
          <textarea name="syllabusTopics" rows="2" placeholder="e.g. MS Word, Excel, PowerPoint, Web Browsing, Typing">${esc(Array.isArray(c.syllabusTopics) ? c.syllabusTopics.join(", ") : (c.syllabusTopics || ""))}</textarea>
        </label>
        <label style="flex-direction:row;align-items:center;gap:8px;font-weight:700;">
          <input type="checkbox" name="diplomaEligible" ${c.diplomaEligible || cType === "short_course" ? "checked" : ""} style="width:auto;" />
          🏆 Award Course Completion Diploma when Student finishes all verified lessons
        </label>
        <p class="tiny muted">Students matching ${unitLabel} OR enrolled via <strong>📅 Enroll</strong> gain instant access.</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-outline" id="cancelCrsBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">${existing ? "Save Changes" : `Create ${courseLabel}`}</button>
        </div>
      </form>
    `, (root) => {
      root.querySelector("#cancelCrsBtn").onclick = closeModal;
      root.querySelector("#lmsCourseForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const teacherDocId = String(fd.get("teacherDocId") || "");
        const teacher = state.teachers.find((t) => t.id === teacherDocId);
        const courseType = String(fd.get("courseType") || "regular");
        const durationMonths = Number(fd.get("durationMonths") || (courseType === "short_course" ? 3 : 0));
        const durationLabel = String(fd.get("durationLabel") || "").trim() || (durationMonths > 0 ? `${durationMonths} Month Course` : "");
        const syllabusTopics = String(fd.get("syllabusTopics") || "")
          .split(/[\n,]/)
          .map((x) => x.trim())
          .filter(Boolean);

        const payload = {
          code: String(fd.get("code") || "").trim().toUpperCase(),
          title: String(fd.get("title") || "").trim(),
          className: String(fd.get("className") || "").trim(),
          courseType,
          durationMonths,
          durationLabel,
          syllabusTopics,
          diplomaEligible: Boolean(fd.get("diplomaEligible")) || courseType === "short_course",
          creditHours: Number(fd.get("creditHours") || (isCollege ? 3 : 5)),
          teacherDocId: teacher?.id || "",
          teacherName: teacher?.name || "",
          teacherPortalId: String(teacher?.portalId || "").toUpperCase(),
          active: true,
          updatedAt: serverTimestamp(),
        };
        if (existing) {
          await updateDoc(doc(db, "users", state.user.uid, "lmsCourses", existing.id), payload);
          await logAudit("LMS Courses", "EDITED", `Updated ${payload.code} ${payload.title}`);
        } else {
          payload.createdAt = serverTimestamp();
          await addDoc(collection(db, "users", state.user.uid, "lmsCourses"), payload);
          await logAudit("LMS Courses", "ADDED", `Created ${payload.code} ${payload.title}`);
        }
        if (teacher?.portalKeyHash) {
          await syncTeacherPortalCourses({ db, state, teacher });
        }
        showToast(`${courseLabel} saved & synced!`);
        closeModal();
      };
    });
  };

  // Enroll Students & Validity Dates Modal
  const openEnrollCourseModal = (course) => {
    if (!course) return;
    const today = localTodayStr();
    const defaultEnd = course.durationMonths > 0 ? addMonthsToDateStr(today, course.durationMonths) : "";
    const currentIds = new Set(Array.isArray(course.enrolledStudentIds) ? course.enrolledStudentIds : []);
    state.students.forEach((s) => {
      if ((s.enrolledCourseIds || []).includes(course.id)) currentIds.add(s.id);
    });

    openModal(`Enroll Students — ${course.code} ${course.title}`, `
      <form id="crsEnrollForm" class="form-stack">
        <div class="grid-2-sm">
          <label>Enrollment Start Date <input type="date" name="startDate" value="${esc(today)}" /></label>
          <label>Expiry / End Date <input type="date" name="endDate" value="${esc(defaultEnd)}" /></label>
        </div>
        <div style="max-height:240px;overflow:auto;border:1px solid var(--border);border-radius:10px;padding:10px;">
          ${state.students.map((s) => `
            <label style="flex-direction:row;align-items:center;gap:8px;margin-bottom:6px;font-weight:600;">
              <input type="checkbox" name="stuIds" value="${esc(s.id)}" ${currentIds.has(s.id) ? "checked" : ""} style="width:auto;" />
              <span>${esc(s.name)} <small class="muted">(${esc(s.className)} • ${esc(s.lmsPortalId || s.rollNo)})</small></span>
            </label>
          `).join("") || `<div class="muted">No students added yet.</div>`}
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-outline" id="cancelEnrollBtn">Cancel</button>
          <button type="submit" class="btn btn-emerald">Save Enrollment &amp; Sync Portals</button>
        </div>
      </form>
    `, (root) => {
      root.querySelector("#cancelEnrollBtn").onclick = closeModal;
      root.querySelector("#crsEnrollForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const startDate = String(fd.get("startDate") || today).trim();
        const endDate = String(fd.get("endDate") || "").trim();
        const selectedIds = fd.getAll("stuIds").map(String);

        await updateDoc(doc(db, "users", state.user.uid, "lmsCourses", course.id), {
          enrolledStudentIds: selectedIds,
          updatedAt: serverTimestamp(),
        });

        for (const s of state.students) {
          const isChecked = selectedIds.includes(s.id);
          const prevIds = Array.isArray(s.enrolledCourseIds) ? s.enrolledCourseIds : [];
          const nextIds = isChecked ? [...new Set([...prevIds, course.id])] : prevIds.filter((x) => x !== course.id);
          const prevMap = { ...(s.courseEnrollments || {}) };
          if (isChecked) {
            prevMap[course.id] = {
              startDate,
              endDate,
              durationMonths: Number(course.durationMonths || 0),
              status: "active",
            };
          } else {
            delete prevMap[course.id];
          }
          if (isChecked || prevIds.includes(course.id) || (s.courseEnrollments || {})[course.id]) {
            await updateDoc(doc(db, "users", state.user.uid, "students", s.id), {
              enrolledCourseIds: nextIds,
              courseEnrollments: prevMap,
              updatedAt: serverTimestamp(),
            });
            if (s.lmsKeyHash) {
              await syncSingleStudentPortal({
                db,
                state,
                student: { ...s, enrolledCourseIds: nextIds, courseEnrollments: prevMap },
              });
            }
          }
        }
        await logAudit("Course Enrollment", "EDITED", `Enrolled ${selectedIds.length} students in ${course.code} (${startDate} -> ${endDate || "Open"})`);
        showToast(`Enrolled ${selectedIds.length} student(s) & synced portals!`);
        closeModal();
      };
    });
  };

  host.querySelector("#lmsAddCourseBtn")?.addEventListener("click", () => openCourseModal(null));
  host.querySelectorAll("[data-crs-enroll]").forEach((b) => {
    b.onclick = () => openEnrollCourseModal((state.lmsCourses || []).find((x) => x.id === b.dataset.crsEnroll));
  });
  host.querySelectorAll("[data-crs-edit]").forEach((b) => {
    b.onclick = () => openCourseModal((state.lmsCourses || []).find((x) => x.id === b.dataset.crsEdit));
  });
  host.querySelectorAll("[data-crs-del]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm(`Delete this ${courseLabel.toLowerCase()}?`)) return;
      await deleteDoc(doc(db, "users", state.user.uid, "lmsCourses", b.dataset.crsDel));
      showToast("Deleted");
    };
  });

  // Diplomas & Short Course Certificate Actions
  const setDiplomaMode = async (nextMode) => {
    const nextCfg = { ...(state.settings?.lmsConfig || {}), diplomaIssueMode: nextMode };
    await setDoc(doc(db, "users", state.user.uid), { lmsConfig: nextCfg, updatedAt: serverTimestamp() }, { merge: true });
    state.settings = { ...state.settings, lmsConfig: nextCfg };
    for (const s of state.students) {
      if (s.lmsKeyHash) await syncSingleStudentPortal({ db, state, student: s }).catch(() => {});
    }
    await logAudit("Diplomas", "EDITED", `Switched Diploma approval mode to ${nextMode}`);
    showToast(`Diploma mode set to ${nextMode === "auto" ? "Auto-Issue" : "Manual Admin Approval"}`);
    renderLmsAdminTab(deps);
  };
  host.querySelector("#setDipAutoBtn")?.addEventListener("click", () => setDiplomaMode("auto"));
  host.querySelector("#setDipManualBtn")?.addEventListener("click", () => setDiplomaMode("manual"));

  host.querySelector("#manualIssueDipBtn")?.addEventListener("click", () => {
    openModal("Award / Issue Course Diploma", `
      <form id="manualDipForm" class="form-stack">
        <label>Select Student *
          <select name="studentDocId" required>
            ${state.students.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.className)} • ${esc(s.lmsPortalId || s.rollNo)})</option>`).join("") || `<option value="">No Students</option>`}
          </select>
        </label>
        <label>Select Course / Program *
          <select name="courseId" required>
            ${(state.lmsCourses || []).map((c) => `<option value="${esc(c.id)}">${esc(c.code)} — ${esc(c.title)} ${c.durationLabel ? `(${esc(c.durationLabel)})` : ""}</option>`).join("") || `<option value="custom">Custom Certificate Course</option>`}
          </select>
        </label>
        <div class="grid-2-sm">
          <label>Serial / Cert No <input name="serialNo" value="CERT-${Date.now().toString().slice(-5)}" required /></label>
          <label>Grade / Honors <input name="grade" value="A+" placeholder="A+ / Pass" /></label>
        </div>
        <label>Topics / Modules Printed on Certificate (Optional override)
          <input name="syllabusTopics" placeholder="Leave blank to use Course syllabus topics" />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn btn-outline" id="cancelMdBtn">Cancel</button>
          <button type="submit" class="btn btn-emerald">🏆 Issue &amp; Sync to Student Portal</button>
        </div>
      </form>
    `, (root) => {
      root.querySelector("#cancelMdBtn").onclick = closeModal;
      root.querySelector("#manualDipForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const stu = state.students.find((x) => x.id === fd.get("studentDocId"));
        if (!stu) return showToast("Select a valid student", true);
        const crs = (state.lmsCourses || []).find((x) => x.id === fd.get("courseId"));
        const customTopics = String(fd.get("syllabusTopics") || "").split(",").map((x) => x.trim()).filter(Boolean);
        const topics = customTopics.length ? customTopics : (Array.isArray(crs?.syllabusTopics) ? crs.syllabusTopics : []);
        const today = localTodayStr();
        const docId = `${stu.lmsPortalId || stu.id}__${crs?.id || Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, "_");
        await setDoc(doc(db, "users", state.user.uid, "lmsDiplomas", docId), {
          studentDocId: stu.id,
          studentPortalId: stu.lmsPortalId || stu.rollNo || "",
          studentName: stu.name || "Student",
          fatherName: stu.parentName || "",
          rollNo: stu.rollNo || "",
          photoUrl: stu.photoUrl || "",
          courseId: crs?.id || "",
          courseCode: crs?.code || "CERT",
          courseTitle: crs?.title || "Certificate Course",
          durationMonths: Number(crs?.durationMonths || 3),
          durationLabel: crs?.durationLabel || `${crs?.durationMonths || 3} Month Course`,
          syllabusTopics: topics,
          grade: String(fd.get("grade") || "A+").trim(),
          serialNo: String(fd.get("serialNo") || `CERT-${Date.now().toString().slice(-5)}`).trim(),
          status: "Issued",
          lessonsCompleted: 1,
          totalLessons: 1,
          issuedAtLabel: today,
          requestedAtLabel: today,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
        await logAudit("Diplomas", "ADDED", `Issued Diploma to ${stu.name} for ${crs?.title || "Course"}`);
        showToast(`Diploma issued to ${stu.name}!`);
        closeModal();
      };
    });
  });

  host.querySelectorAll("[data-dip-approve]").forEach((b) => {
    b.onclick = async () => {
      await updateDoc(doc(db, "users", state.user.uid, "lmsDiplomas", b.dataset.dipApprove), {
        status: "Issued",
        issuedAtLabel: localTodayStr(),
        updatedAt: serverTimestamp(),
      });
      await logAudit("Diplomas", "EDITED", `Approved & issued Diploma #${b.dataset.dipApprove}`);
      showToast("Diploma approved & issued to student!");
    };
  });
  host.querySelectorAll("[data-dip-reject]").forEach((b) => {
    b.onclick = async () => {
      await updateDoc(doc(db, "users", state.user.uid, "lmsDiplomas", b.dataset.dipReject), {
        status: "Rejected",
        updatedAt: serverTimestamp(),
      });
      showToast("Diploma marked rejected");
    };
  });
  host.querySelectorAll("[data-dip-print]").forEach((b) => {
    b.onclick = () => {
      const dip = (state.lmsDiplomas || []).find((x) => x.id === b.dataset.dipPrint);
      if (!dip) return;
      triggerDirectPrint(buildDiplomaCertificateHtml({
        schoolName: state.settings?.schoolName || "ABC Model School",
        address: state.settings?.address || "",
        phone: state.settings?.phone || "",
        email: state.settings?.email || "",
        logoUrl: state.settings?.logoUrl || "",
        principalName: state.settings?.lmsConfig?.principalName || "Principal / Director",
        diploma: dip,
        accentColor: state.settings?.lmsConfig?.diplomaAccentColor || "#4C1D95",
      }));
    };
  });
  host.querySelectorAll("[data-dip-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "lmsDiplomas", b.dataset.dipDel));
      showToast("Diploma record deleted");
    };
  });

  // Teacher sync actions
  host.querySelector("#lmsSyncTeachersBtn")?.addEventListener("click", async () => {
    let n = 0;
    for (const t of state.teachers) {
      if (t.portalKeyHash) { await syncTeacherPortalCourses({ db, state, teacher: t }); n++; }
    }
    showToast(`Synced ${n} Teacher LMS login(s)!`);
  });
  host.querySelectorAll("[data-tch-sync]").forEach((b) => {
    b.onclick = async () => {
      const t = state.teachers.find((x) => x.id === b.dataset.tchSync);
      if (!t || !t.portalKeyHash) return showToast("Set Teacher Portal ID & Password in Teachers & HR first.", true);
      await syncTeacherPortalCourses({ db, state, teacher: t });
      showToast(`Synced ${t.name}'s Teacher LMS access!`);
    };
  });

  // Password Reset Requests Actions (Public + Private)
  host.querySelectorAll("[data-req-reset-stu]").forEach((b) => {
    b.onclick = () => openStudentLoginModal(state.students.find((x) => x.id === b.dataset.reqResetStu));
  });
  host.querySelectorAll("[data-req-done]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.reqDone;
      const src = b.dataset.reqSrc;
      const ref = src === "public"
        ? doc(db, "lmsPublicResetRequests", id)
        : doc(db, "users", state.user.uid, "lmsPasswordRequests", id);
      await updateDoc(ref, { status: "Completed", updatedAt: serverTimestamp() });
      updateAdminBadges?.();
      showToast("Reset request marked resolved!");
    };
  });
  host.querySelectorAll("[data-req-del]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.reqDel;
      const src = b.dataset.reqSrc;
      const ref = src === "public"
        ? doc(db, "lmsPublicResetRequests", id)
        : doc(db, "users", state.user.uid, "lmsPasswordRequests", id);
      await deleteDoc(ref);
      updateAdminBadges?.();
      showToast("Request deleted");
    };
  });

  // Phase 2: Exam Slip & e-ID Settings
  host.querySelector("#lmsExamCfgForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const nextCfg = {
      ...(state.settings?.lmsConfig || {}),
      examTermTitle: String(fd.get("examTermTitle") || "").trim(),
      examCenterLabel: String(fd.get("examCenterLabel") || "").trim(),
      eidValidSession: String(fd.get("eidValidSession") || "").trim(),
      examLateFeeNote: String(fd.get("examLateFeeNote") || "").trim(),
      examInstructions: String(fd.get("examInstructions") || "").trim(),
    };
    await setDoc(doc(db, "users", state.user.uid), { lmsConfig: nextCfg, updatedAt: serverTimestamp() }, { merge: true });
    state.settings = { ...state.settings, lmsConfig: nextCfg };
    await logAudit("LMS Exams", "EDITED", "Updated Exam Entrance Slip & e-ID card settings");
    showToast("Exam Slip & e-ID settings saved!");
  });

  // Phase 2: Study Scheme CRUD
  host.querySelector("#lmsAddSchemeBtn")?.addEventListener("click", () => {
    openModal(`Add Study Scheme Row`, `
      <form id="lmsSchemeForm" class="form-stack">
        <div class="grid-2-sm">
          <label>${unitLabel} * <input name="term" placeholder="${isCollege ? "Semester 1" : "Class 10"}" required /></label>
          <label>Code * <input name="code" placeholder="${isCollege ? "CS101" : "MTH-10"}" required /></label>
        </div>
        <label>${courseLabel} Title * <input name="title" required placeholder="${isCollege ? "Introduction to Computing" : "Mathematics"}" /></label>
        <div class="grid-2-sm">
          <label>Category <input name="category" value="Core" /></label>
          <label>Type <select name="type"><option>Compulsory</option><option>Elective</option><option>Lab / Practical</option></select></label>
        </div>
        <div class="grid-2-sm">
          <label>${creditLabel} <input name="credits" type="number" min="1" value="${isCollege ? 3 : 5}" /></label>
          <label>Group / Faculty <input name="group" placeholder="Science / CS Dept" /></label>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-outline" id="cancelSchBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Row</button>
        </div>
      </form>
    `, (root) => {
      root.querySelector("#cancelSchBtn").onclick = closeModal;
      root.querySelector("#lmsSchemeForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await addDoc(collection(db, "users", state.user.uid, "lmsStudyScheme"), {
          term: String(fd.get("term") || "").trim(),
          code: String(fd.get("code") || "").trim().toUpperCase(),
          title: String(fd.get("title") || "").trim(),
          category: String(fd.get("category") || "Core").trim(),
          type: String(fd.get("type") || "Compulsory").trim(),
          credits: Number(fd.get("credits") || (isCollege ? 3 : 5)),
          group: String(fd.get("group") || "").trim(),
          createdAt: serverTimestamp(),
        });
        await logAudit("Study Scheme", "ADDED", `Added ${fd.get("code")} — ${fd.get("title")}`);
        showToast("Study scheme row added!");
        closeModal();
      };
    });
  });

  host.querySelectorAll("[data-sch-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "lmsStudyScheme", b.dataset.schDel));
      showToast("Scheme row deleted");
    };
  });

  // Phase 2: Handbook CRUD
  host.querySelector("#lmsAddHandbookBtn")?.addEventListener("click", () => {
    openModal("Add Student Handbook Chapter", `
      <form id="lmsHbForm" class="form-stack">
        <div class="grid-2-sm">
          <label>Category * <input name="category" placeholder="Academic Rules / Exams / Fees" required /></label>
          <label>Chapter Title * <input name="title" placeholder="e.g. Examination Dress Code" required /></label>
        </div>
        <label>Policy Details * <textarea name="body" rows="5" required placeholder="Write clear policy instructions for students..."></textarea></label>
        <div class="modal-actions">
          <button type="button" class="btn btn-outline" id="cancelHbBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">Publish Chapter</button>
        </div>
      </form>
    `, (root) => {
      root.querySelector("#cancelHbBtn").onclick = closeModal;
      root.querySelector("#lmsHbForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await addDoc(collection(db, "users", state.user.uid, "lmsHandbook"), {
          category: String(fd.get("category") || "General Policy").trim(),
          title: String(fd.get("title") || "").trim(),
          body: String(fd.get("body") || "").trim(),
          createdAt: serverTimestamp(),
        });
        await logAudit("Handbook", "ADDED", `Added handbook chapter: ${fd.get("title")}`);
        showToast("Handbook chapter published!");
        closeModal();
      };
    });
  });

  host.querySelectorAll("[data-hb-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "lmsHandbook", b.dataset.hbDel));
      showToast("Chapter deleted");
    };
  });

  // Phase 3: Student Services Approve / Review / Reject
  host.querySelectorAll("[data-svc-act]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.svcId;
      const status = b.dataset.svcAct;
      const replyEl = host.querySelector(`[data-svc-reply="${CSS.escape(id)}"]`);
      const adminReply = replyEl ? replyEl.value.trim() : "";
      await updateDoc(doc(db, "users", state.user.uid, "lmsServiceRequests", id), {
        status,
        adminReply,
        updatedAt: serverTimestamp(),
      });
      await logAudit("Student Services", "EDITED", `Marked service request ${status}`);
      updateAdminBadges?.();
      showToast(`Service request marked ${status}!`);
    };
  });

  // Phase 3: Helpdesk Tickets Reply / Resolve
  host.querySelectorAll("[data-tkt-act]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.tktId;
      const status = b.dataset.tktAct;
      const replyEl = host.querySelector(`[data-tkt-reply="${CSS.escape(id)}"]`);
      const adminReply = replyEl ? replyEl.value.trim() : "";
      await updateDoc(doc(db, "users", state.user.uid, "lmsTickets", id), {
        status,
        adminReply,
        updatedAt: serverTimestamp(),
      });
      await logAudit("Helpdesk Ticket", "EDITED", `Updated ticket status to ${status}`);
      updateAdminBadges?.();
      showToast(`Ticket marked ${status}!`);
    };
  });

  // Phase 3: Course Selection Window Toggle
  host.querySelector("#lmsSelectionCfgForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const nextCfg = {
      ...(state.settings?.lmsConfig || {}),
      courseSelectionOpen: fd.get("courseSelectionOpen") === "true",
      courseSelectionDeadline: String(fd.get("courseSelectionDeadline") || "").trim(),
      maxCourseCredits: Math.max(3, Number(fd.get("maxCourseCredits") || (isCollege ? 18 : 40))),
    };
    await setDoc(doc(db, "users", state.user.uid), { lmsConfig: nextCfg, updatedAt: serverTimestamp() }, { merge: true });
    state.settings = { ...state.settings, lmsConfig: nextCfg };
    await logAudit("Course Selection", "EDITED", `Set window ${nextCfg.courseSelectionOpen ? "OPEN" : "CLOSED"}`);
    showToast(`${courseLabel} selection window is now ${nextCfg.courseSelectionOpen ? "OPEN" : "CLOSED"}!`);
  });

  // Phase 3: 1-Click Approve & Enroll Course Selection
  host.querySelectorAll("[data-sel-approve]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.selApprove;
      const req = (state.lmsCourseSelections || []).find((x) => x.id === id);
      if (!req) return;
      const replyEl = host.querySelector(`[data-sel-reply="${CSS.escape(id)}"]`);
      const adminReply = replyEl ? replyEl.value.trim() : "Approved & enrolled by Admin.";
      const courseIds = Array.isArray(req.courseIds) ? req.courseIds : [];

      await updateDoc(doc(db, "users", state.user.uid, "lmsCourseSelections", id), {
        status: "Approved",
        adminReply,
        updatedAt: serverTimestamp(),
      });

      const stu = state.students.find((x) =>
        x.id === req.studentDocId ||
        (req.studentPortalId && String(x.lmsPortalId || "").toUpperCase() === String(req.studentPortalId).toUpperCase())
      );
      if (stu) {
        const mergedIds = [...new Set([...(Array.isArray(stu.enrolledCourseIds) ? stu.enrolledCourseIds : []), ...courseIds])];
        await updateDoc(doc(db, "users", state.user.uid, "students", stu.id), {
          enrolledCourseIds: mergedIds,
          updatedAt: serverTimestamp(),
        });
        if (stu.lmsKeyHash) {
          await syncSingleStudentPortal({ db, state, student: { ...stu, enrolledCourseIds: mergedIds } });
        }
      }
      await logAudit("Course Selection", "EDITED", `Approved & enrolled ${req.studentName} (${courseIds.length} courses)`);
      updateAdminBadges?.();
      showToast(`Approved & enrolled ${req.studentName}!`);
    };
  });

  host.querySelectorAll("[data-sel-reject]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.selReject;
      const replyEl = host.querySelector(`[data-sel-reply="${CSS.escape(id)}"]`);
      const adminReply = replyEl ? replyEl.value.trim() : "Rejected by Administration.";
      await updateDoc(doc(db, "users", state.user.uid, "lmsCourseSelections", id), {
        status: "Rejected",
        adminReply,
        updatedAt: serverTimestamp(),
      });
      await logAudit("Course Selection", "EDITED", "Rejected course selection request");
      updateAdminBadges?.();
      showToast("Selection request rejected");
    };
  });
}
