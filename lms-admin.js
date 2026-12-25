/**
 * ABC School — Admin LMS Control Module
 * Manages:
 *  - School Mode vs College/University Mode banner & quick switch
 *  - Student LMS Logins (STU-XXXX / Password hashed to /studentPortals/{sha256})
 *  - Courses / Subjects creation & Teacher / Student assignment
 *  - Teacher LMS access & course sync (/teacherPortals/{sha256})
 *  - Content & Grading Oversight (Lessons, Assignments, Quizzes, Submissions)
 *  - Forgot-Password Reset Requests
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
    schoolLogoUrl: state.settings?.logoUrl || "",
    currency: state.settings?.defaultCurrency || "PKR",
    educationMode,
    studentDocId: student.id,
    studentId: String(student.lmsPortalId || "").toUpperCase(),
    studentName: student.name || "Student",
    rollNo: student.rollNo || "",
    className: student.className || "",
    section: student.section || "A",
    photoUrl: student.photoUrl || "",
    attendancePercent: Number(student.attendancePercent ?? 100),
    enrolledCourseIds,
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
  const { db, state, esc, pillClass, openModal, closeModal, showToast, logAudit, sha256Hex, randomCode, randomPassword } = deps;
  const host = document.getElementById("tab-lms");
  if (!host) return;

  const mode = state.subTab.lms || "students";
  const lmsConfig = state.settings?.lmsConfig || {};
  const isCollege = (lmsConfig.educationMode || state.settings?.educationMode || "school") === "college";
  const unitLabel = isCollege ? "Semester" : "Class";
  const courseLabel = isCollege ? "Course" : "Subject";
  const creditLabel = isCollege ? "Credit Hrs" : "Periods/Wk";

  const lmsEnabledCount = state.students.filter((s) => s.lmsPortalId && s.lmsActive !== false).length;
  const reqCount = (state.lmsPasswordRequests || []).filter((r) => r.status === "Pending").length;
  const svcPendingCnt = (state.lmsServiceRequests || []).filter((r) => !r.status || r.status === "Pending" || r.status === "In Review").length;
  const tktOpenCnt = (state.lmsTickets || []).filter((t) => !t.status || t.status === "Open").length;
  const selPendingCnt = (state.lmsCourseSelections || []).filter((s) => s.status === "Pending").length;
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
          <h3>📚 LMS ${courseLabel}s &amp; Teacher Assignments (${(state.lmsCourses || []).length})</h3>
          <span class="tiny muted">Assign a Teacher to control Lessons, Assignments, Quizzes &amp; Grading for each ${courseLabel.toLowerCase()}</span>
        </div>
        <button class="btn btn-sm btn-primary" id="lmsAddCourseBtn">+ Add ${courseLabel}</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Code &amp; ${courseLabel}</th><th>${unitLabel}</th><th>${creditLabel}</th><th>Assigned Teacher</th><th>Content</th><th>Actions</th></tr></thead>
          <tbody>
            ${(state.lmsCourses || []).map((c) => {
              const lCnt = (state.lmsLessons || []).filter((l) => l.courseId === c.id).length;
              const aCnt = (state.lmsAssignments || []).filter((a) => a.courseId === c.id).length;
              const qCnt = (state.lmsQuizzes || []).filter((q) => q.courseId === c.id).length;
              return `
                <tr>
                  <td><code>${esc(c.code || "CRS")}</code> <strong>${esc(c.title)}</strong></td>
                  <td>${esc(c.className || "All")}</td>
                  <td>${Number(c.creditHours || (isCollege ? 3 : 5))}</td>
                  <td><strong>${esc(c.teacherName || "Unassigned")}</strong><div class="tiny muted">${esc(c.teacherPortalId || "")}</div></td>
                  <td class="tiny">${lCnt} Les • ${aCnt} Asg • ${qCnt} Qz</td>
                  <td>
                    <div class="chip-bar">
                      <button class="btn btn-sm btn-outline" data-crs-edit="${esc(c.id)}">Edit</button>
                      <button class="btn btn-sm btn-danger" data-crs-del="${esc(c.id)}">Del</button>
                    </div>
                  </td>
                </tr>`;
            }).join("") || `<tr><td colspan="6" class="muted">No LMS ${courseLabel.toLowerCase()}s created yet. Click "+ Add ${courseLabel}" to begin.</td></tr>`}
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
    const reqs = state.lmsPasswordRequests || [];
    bodyHtml = `
      <div class="card-head">
        <div><h3>🔐 Student Password Reset Requests (${reqCount} Pending)</h3></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Portal ID</th><th>Name</th><th>Contact</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${reqs.map((r) => `
              <tr>
                <td><code>${esc(r.portalId)}</code></td>
                <td><strong>${esc(r.personName)}</strong><div class="tiny muted">${esc(r.schoolNote || "")}</div></td>
                <td>${esc(r.contact || "-")}</td>
                <td><span class="pill ${pillClass(r.status)}">${esc(r.status || "Pending")}</span></td>
                <td><button class="btn btn-sm btn-emerald" data-req-done="${esc(r.id)}">Mark Resolved</button></td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted">No pending password requests.</td></tr>`}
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
        <button class="chip ${mode === "courses" ? "active" : ""}" data-lmode="courses">📚 ${courseLabel}s &amp; Teachers</button>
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
    // Push updated mode into active student portal docs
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
    b.onclick = () => {
      const s = state.students.find((x) => x.id === b.dataset.stuLmsSet);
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

  // Courses & Teacher Assignment
  const openCourseModal = (existing = null) => {
    const c = existing || {};
    openModal(existing ? `Edit ${courseLabel}: ${c.title}` : `Create LMS ${courseLabel}`, `
      <form id="lmsCourseForm" class="form-stack">
        <div class="grid-2-sm">
          <label>Code * <input name="code" value="${esc(c.code || "")}" placeholder="${isCollege ? "CS101" : "MTH-10"}" required /></label>
          <label>${courseLabel} Title * <input name="title" value="${esc(c.title || "")}" placeholder="${isCollege ? "Intro to Computing" : "Mathematics"}" required /></label>
        </div>
        <div class="grid-2-sm">
          <label>${unitLabel} * <input name="className" value="${esc(c.className || "")}" placeholder="${isCollege ? "Semester 1" : "Class 10"}" required /></label>
          <label>${creditLabel} <input name="creditHours" type="number" min="1" value="${Number(c.creditHours || (isCollege ? 3 : 5))}" /></label>
        </div>
        <label>Assign Teacher
          <select name="teacherDocId">
            <option value="">-- Unassigned --</option>
            ${state.teachers.map((t) => `<option value="${esc(t.id)}" ${c.teacherDocId === t.id ? "selected" : ""}>${esc(t.name)} (${esc(t.portalId || "No ID")})</option>`).join("")}
          </select>
        </label>
        <p class="tiny muted">Students whose ${unitLabel} matches <strong>"${esc(unitLabel)}"</strong> above are automatically enrolled.</p>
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
        const payload = {
          code: String(fd.get("code") || "").trim().toUpperCase(),
          title: String(fd.get("title") || "").trim(),
          className: String(fd.get("className") || "").trim(),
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

  host.querySelector("#lmsAddCourseBtn")?.addEventListener("click", () => openCourseModal(null));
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

  host.querySelectorAll("[data-req-done]").forEach((b) => {
    b.onclick = async () => {
      await updateDoc(doc(db, "users", state.user.uid, "lmsPasswordRequests", b.dataset.reqDone), { status: "Completed", updatedAt: serverTimestamp() });
      showToast("Request marked resolved");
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
      showToast("Selection request rejected");
    };
  });
}
