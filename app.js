/**
 * ABC School — PC & Web Admin Portal (1-Click Installable PWA)
 * Real-time sync with Firebase Google Sign-In & Firestore SaaS Database.
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import {
  buildChallanPrintHtml,
  buildProspectusPrintHtml,
  renderCardStudioTab,
  renderCertificatesTab,
  selectStudentForCertificate,
  selectStudentForStudio,
  triggerDirectPrint,
} from "./pdf-studio.js";
import {
  renderLmsAdminTab,
  syncSingleStudentPortal,
  syncTeacherPortalCourses,
} from "./lms-admin.js";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCOcida1Rfc3ek3E7IYbT9L6w_9UqRV7jo",
  authDomain: "gen-lang-client-0187698588.firebaseapp.com",
  projectId: "gen-lang-client-0187698588",
  storageBucket: "gen-lang-client-0187698588.firebasestorage.app",
  messagingSenderId: "914481659135",
  appId: "1:914481659135:web:7292b661e652b32423a0ca",
};
const FIRESTORE_DB_ID = "ai-studio-android-kotlinwe-5f7fab15-ff55-4cf2-8374-cd35edb6e79b";

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app, FIRESTORE_DB_ID);

const PORTAL_ROLES = [
  { id: "attendance", title: "Attendance", prefix: "ATT" },
  { id: "parents", title: "Parents Management", prefix: "PAR" },
  { id: "academics", title: "Academy Management", prefix: "ACD" },
  { id: "fees", title: "Fees Management", prefix: "FEE" },
  { id: "students", title: "Student Management", prefix: "STU" },
  { id: "reports", title: "Reports", prefix: "RPT" },
  { id: "front_office", title: "Front Office", prefix: "FO" },
  { id: "teacher", title: "Teacher", prefix: "TCH" },
  { id: "exams", title: "Examinations", prefix: "EXM" },
];

const state = {
  user: null,
  account: null,
  platformConfig: { trialDays: 60, monthlyFeePkr: 3000, monthlyFeeUsd: 15, imgbbApiKey: "" },
  paymentMethods: [],
  myRenewals: [],
  settings: { schoolName: "ABC Model School", tagline: "Learn • Grow • Excel", currentSession: "2025-2026", defaultCurrency: "PKR" },
  students: [],
  parents: [],
  teachers: [],
  academics: [],
  attendance: [],
  fees: [],
  finance: [],
  exams: [],
  transport: [],
  library: [],
  inventory: [],
  communications: [],
  frontOffice: [],
  events: [],
  discipline: [],
  certificates: [],
  portalUsers: [],
  auditLogs: [],
  cardDesigns: [],
  dynamicModules: [],
  dynamicRecords: [],
  lmsCourses: [],
  lmsLessons: [],
  lmsAssignments: [],
  lmsQuizzes: [],
  lmsSubmissions: [],
  lmsAnnouncements: [],
  lmsPasswordRequests: [],
  lmsPublicResetRequests: [],
  lmsStudyScheme: [],
  lmsHandbook: [],
  lmsGdb: [],
  lmsMdb: [],
  lmsServiceRequests: [],
  lmsTickets: [],
  lmsCourseSelections: [],
  lmsDiplomas: [],
  prospectusData: null,
  activeTab: "dashboard",
  activeDynamicId: "",
  subTab: { fees: "fees", academics: "class", exams: "exam", campus: "portals", lms: "students" },
  search: "",
};

let unsubs = [];
let deferredInstallPrompt = null;

/* ==================== PWA SERVICE WORKER & PC INSTALL ==================== */
const isStandalonePwa = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

function applyStandaloneUi() {
  const standalone = isStandalonePwa();
  document.documentElement.classList.toggle("standalone-mode", standalone);
  const installLoginBtn = document.getElementById("installPwaLoginBtn");
  const installNavBtn = document.getElementById("installPwaNavBtn");
  const installTopBtn = document.getElementById("installPwaTopBtn");
  const installHint = document.getElementById("installHintLogin");
  if (standalone) {
    if (installLoginBtn) installLoginBtn.hidden = true;
    if (installNavBtn) installNavBtn.hidden = true;
    if (installTopBtn) installTopBtn.hidden = true;
    if (installHint) installHint.hidden = true;
  }
}
applyStandaloneUi();
window.matchMedia?.("(display-mode: standalone)").addEventListener?.("change", applyStandaloneUi);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!isStandalonePwa()) {
    const installLoginBtn = document.getElementById("installPwaLoginBtn");
    const installNavBtn = document.getElementById("installPwaNavBtn");
    const installTopBtn = document.getElementById("installPwaTopBtn");
    if (installLoginBtn) installLoginBtn.hidden = false;
    if (installNavBtn) installNavBtn.hidden = false;
    if (installTopBtn) installTopBtn.hidden = false;
  }
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  const installLoginBtn = document.getElementById("installPwaLoginBtn");
  const installNavBtn = document.getElementById("installPwaNavBtn");
  const installTopBtn = document.getElementById("installPwaTopBtn");
  if (installLoginBtn) installLoginBtn.hidden = true;
  if (installNavBtn) installNavBtn.hidden = true;
  if (installTopBtn) installTopBtn.hidden = true;
  showToast("ABC School PC App installed! Launch it anytime from Desktop / Start Menu.");
});

async function promptInstallPwa() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  } else {
    showToast("In Chrome or Microsoft Edge, click the Install icon in the top-right address bar to install on PC.");
  }
}

document.getElementById("installPwaLoginBtn").onclick = promptInstallPwa;
document.getElementById("installPwaTopBtn").onclick = promptInstallPwa;
const installPwaNavBtn = document.getElementById("installPwaNavBtn");
if (installPwaNavBtn) installPwaNavBtn.onclick = promptInstallPwa;

/* ==================== HELPERS ==================== */
function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(msg, isError = false) {
  const host = document.getElementById("toastHost");
  if (!host) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.style.background = isError ? "#991B1B" : "#0F172A";
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function tsMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  if (typeof ts === "number") return ts;
  return 0;
}

function pillClass(status) {
  const s = String(status || "").toLowerCase();
  if (["active", "paid", "present", "pass", "published", "income", "available", "in stock", "completed", "on route", "added", "approved", "resolved", "issued"].includes(s)) return "p-emerald";
  if (["pending", "pending approval", "late", "leave", "upcoming", "low stock", "open", "edited", "replied", "in review"].includes(s)) return "p-amber";
  if (["absent", "overdue", "blocked", "fail", "inactive", "suspended", "expense", "out of stock", "deleted", "cancelled", "rejected", "locked"].includes(s)) return "p-rose";
  return "p-blue";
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

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomCode(prefix) {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

function randomPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function cur() {
  return state.settings.defaultCurrency || "PKR";
}

/* ==================== IMAGE COMPRESSION & IMGBB UPLOAD ==================== */
function compressToUnder10Kb(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.width;
      let h = img.height;
      const maxDim = 220;
      if (w > maxDim || h > maxDim) {
        const ratio = Math.min(maxDim / w, maxDim / h);
        w = Math.max(40, Math.round(w * ratio));
        h = Math.max(40, Math.round(h * ratio));
      }
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      let q = 0.72;
      let dataUrl = "";
      for (let attempt = 0; attempt < 6; attempt++) {
        canvas.width = w;
        canvas.height = h;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        dataUrl = canvas.toDataURL("image/jpeg", q);
        if (dataUrl.length <= 13500) break; // ~10KB binary base64
        q -= 0.14;
        w = Math.max(60, Math.round(w * 0.8));
        h = Math.max(60, Math.round(h * 0.8));
      }
      resolve(dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Invalid image file"));
    };
    img.src = url;
  });
}

async function uploadPhotoFile(file) {
  if (!file) return "";
  const dataUrl = await compressToUnder10Kb(file);
  const apiKey = String(state.platformConfig?.imgbbApiKey || "").trim();
  if (apiKey) {
    try {
      const form = new FormData();
      form.append("image", dataUrl.split(",")[1]);
      const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        body: form,
      });
      if (res.ok) {
        const json = await res.json();
        const url = json?.data?.display_url || json?.data?.url;
        if (url) return url;
      }
    } catch {
      // Fall back to compressed <=10KB thumbnail below
    }
  }
  return dataUrl;
}

/* ==================== AUDIT LOGGING ==================== */
async function logAudit(moduleName, action, summary) {
  if (!state.user) return;
  const uid = state.user.uid;
  const actorId = state.user.email || "ADMIN-GOOGLE";
  const actorName = state.user.displayName || actorId.split("@")[0] || "School Admin";
  const nowLabel = new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  try {
    await addDoc(collection(db, "users", uid, "auditLogs"), {
      actorId,
      actorName,
      actorRole: "School Admin (PC)",
      module: moduleName,
      action: String(action || "EDITED").toUpperCase(),
      summary: String(summary || "").slice(0, 300),
      timestampLabel: nowLabel,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

/* ==================== AUTH & SUBSCRIPTION GATE ==================== */
async function handleGoogleSignIn() {
  const errEl = document.getElementById("authError");
  errEl.hidden = true;
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (e) {
    errEl.textContent = e?.message || "Google Sign-In failed.";
    errEl.hidden = false;
    document.getElementById("loginCardAnchor")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

document.getElementById("googleSignInBtn").onclick = handleGoogleSignIn;
const googleSignInNavBtn = document.getElementById("googleSignInNavBtn");
if (googleSignInNavBtn) googleSignInNavBtn.onclick = handleGoogleSignIn;
const lpWhyStartBtn = document.getElementById("lpWhyStartBtn");
if (lpWhyStartBtn) {
  lpWhyStartBtn.onclick = () => {
    document.getElementById("loginCardAnchor")?.scrollIntoView({ behavior: "smooth", block: "center" });
    handleGoogleSignIn();
  };
}
const lpGetStartedBtn = document.getElementById("lpGetStartedBtn");
if (lpGetStartedBtn) {
  lpGetStartedBtn.onclick = () => {
    document.getElementById("loginCardAnchor")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
}

document.getElementById("signOutBtn").onclick = async () => {
  stopListeners();
  await signOut(auth);
};
document.getElementById("lockSignOutBtn").onclick = async () => {
  stopListeners();
  await signOut(auth);
};

function stopListeners() {
  unsubs.forEach((u) => {
    try { u(); } catch {}
  });
  unsubs = [];
  navStack.length = 0;
  navStack.push({ tab: "dashboard", dynamicId: "" });
  state.activeTab = "dashboard";
  state.activeDynamicId = "";
  updateBackBtn();
}

function evaluateAccessStatus() {
  const acc = state.account;
  const now = Date.now();
  const trialDays = Math.max(60, Number(state.platformConfig?.trialDays || 60));
  const trialMs = trialDays * 86400000;

  if (!acc) return { allowed: true, label: "Initializing...", sub: "Syncing school data", isTrial: true };
  if (acc.approvalStatus === "Suspended") {
    return { allowed: false, title: "School Account Suspended", message: acc.adminMessage || "Your school account has been suspended by Super Admin.", label: "Suspended", sub: "Contact Super Admin" };
  }
  if (acc.approvalStatus === "Approved") {
    const expMs = tsMillis(acc.accessExpiresAt);
    if (expMs > now) {
      const daysLeft = Math.ceil((expMs - now) / 86400000);
      return { allowed: true, label: `${acc.subscriptionStatus || "Active"} Plan`, sub: `${daysLeft} days left`, isTrial: false };
    }
    return { allowed: false, title: "Monthly Plan Expired", message: acc.adminMessage || "Your approved school subscription has expired. Submit monthly payment receipt below — all your school data stays 100% safe.", label: "Expired", sub: "Renewal required" };
  }

  const createdMs = tsMillis(acc.createdAt);
  const authMs = Number(acc.authCreatedAtMillis || 0);
  const originMs = createdMs > 0 && authMs > 0 ? Math.min(createdMs, authMs) : (createdMs || authMs || now);
  if ((now - originMs) < trialMs) {
    const daysLeft = Math.max(1, Math.ceil((originMs + trialMs - now) / 86400000));
    return { allowed: true, label: `Free Trial (${daysLeft}d left)`, sub: `${trialDays}-day free access`, isTrial: true };
  }
  return {
    allowed: false,
    title: `${trialDays}-Day Free Window Completed`,
    message: acc.adminMessage || `Your ${trialDays}-day free trial has ended. Please submit your monthly renewal payment to unlock the PC & Android School Portal — zero data is deleted.`,
    label: "Locked",
    sub: "Renewal required",
  };
}

function renderGateAndWorkspace() {
  const authGate = document.getElementById("authGate");
  const lockScreen = document.getElementById("lockScreen");
  const workspace = document.getElementById("workspace");

  if (!state.user) {
    authGate.hidden = false;
    lockScreen.hidden = true;
    workspace.hidden = true;
    return;
  }

  const access = evaluateAccessStatus();
  if (!access.allowed) {
    authGate.hidden = true;
    lockScreen.hidden = false;
    workspace.hidden = true;
    renderLockScreen(access);
    return;
  }

  authGate.hidden = true;
  lockScreen.hidden = true;
  workspace.hidden = false;

  document.getElementById("planTitle").textContent = access.label;
  document.getElementById("planSub").textContent = access.sub;
  document.getElementById("userEmailLabel").textContent = state.user.email || state.user.displayName || "Admin";
  document.getElementById("sideSchoolName").textContent = state.settings.schoolName || "ABC Model School";
  document.getElementById("sideTagline").textContent = state.settings.tagline || "PC Admin Portal";
  const sideLogo = document.getElementById("sideLogoHost");
  sideLogo.innerHTML = state.settings.logoUrl ? `<img src="${esc(state.settings.logoUrl)}" alt="Logo" />` : "🏫";

  renderDynamicNav();
  renderCurrentTab();
}

function renderLockScreen(access) {
  document.getElementById("lockTitle").textContent = access.title;
  document.getElementById("lockMessage").textContent = access.message;
  document.getElementById("lockAccountInfo").innerHTML = `
    <strong>${esc(state.settings.schoolName || state.user.displayName || "My School")}</strong><br/>
    Google Account: ${esc(state.user.email)} • Monthly Fee: PKR ${Number(state.platformConfig.monthlyFeePkr || 3000)} / USD $${Number(state.platformConfig.monthlyFeeUsd || 15)}
  `;
  const activeMethods = (state.paymentMethods || []).filter((m) => m.active !== false);
  document.getElementById("paymentChannelsBox").innerHTML = activeMethods.length
    ? activeMethods.map((m) => `
      <div class="info-strip" style="margin:0;">
        <strong>${esc(m.providerType)} — ${esc(m.title)}</strong><br/>
        Account: ${esc(m.accountTitle)} • <code>${esc(m.accountNumber)}</code>
        ${m.instructions ? `<div class="tiny muted">${esc(m.instructions)}</div>` : ""}
      </div>
    `).join("")
    : `<div class="info-strip">Contact Super Admin (${esc(state.platformConfig.adminEmail || "support")}) for payment details.</div>`;

  document.getElementById("myRenewalsBox").innerHTML = (state.myRenewals || []).map((r) => `
    <div class="info-strip" style="margin:0;display:flex;justify-content:space-between;align-items:center;">
      <div><strong>${esc(r.paymentMethodTitle)}</strong> • ${esc(r.amountLabel)}<div class="tiny muted">TxID: ${esc(r.transactionId)}</div></div>
      <span class="pill ${pillClass(r.status)}">${esc(r.status)}</span>
    </div>
  `).join("");
}

document.getElementById("renewalForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!state.user) return;
  const btn = document.getElementById("submitRenewalBtn");
  btn.disabled = true;
  try {
    const fd = new FormData(e.target);
    const file = document.getElementById("renewalReceiptFile").files[0];
    const receiptUrl = file ? await uploadPhotoFile(file) : "";
    await addDoc(collection(db, "renewalRequests"), {
      schoolUid: state.user.uid,
      schoolName: state.settings.schoolName || state.user.displayName || "My School",
      userEmail: state.user.email || "",
      whatsappNumber: state.account?.whatsappNumber || state.settings.phone || "",
      paymentMethodTitle: String(fd.get("paymentMethod") || "").trim(),
      amountLabel: String(fd.get("amountLabel") || "").trim(),
      transactionId: String(fd.get("transactionId") || "").trim(),
      receiptUrl,
      userNote: String(fd.get("senderNote") || "").trim(),
      status: "Pending",
      adminReply: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    e.target.reset();
    showToast("Renewal request submitted! Super Admin will verify shortly.");
  } catch (err) {
    showToast(err?.message || "Failed to submit renewal.", true);
  } finally {
    btn.disabled = false;
  }
};

async function ensureUserBootstrapped(user) {
  const uid = user.uid;
  const accRef = doc(db, "accounts", uid);
  const accSnap = await getDoc(accRef);
  if (!accSnap.exists()) {
    const authCreatedMs = user.metadata?.creationTime ? Date.parse(user.metadata.creationTime) : Date.now();
    await setDoc(accRef, {
      uid,
      email: user.email || "",
      displayName: user.displayName || "",
      schoolName: user.displayName ? `${user.displayName} School` : "My School",
      phone: "",
      whatsappNumber: "",
      cityOrAddress: "",
      approvalStatus: "AutoTrial",
      subscriptionStatus: "Trial",
      authCreatedAtMillis: Number.isFinite(authCreatedMs) ? authCreatedMs : Date.now(),
      monthlyRenewalsCount: 0,
      adminMessage: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  const userRef = doc(db, "users", uid);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) {
    await setDoc(userRef, {
      userId: uid,
      schoolName: accSnap.data()?.schoolName || "ABC Model School",
      tagline: "Learn • Grow • Excel",
      currentSession: "2025-2026",
      defaultCurrency: "PKR",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

function updateAdminBadges() {
  const svcPending = (state.lmsServiceRequests || []).filter((r) => !r.status || r.status === "Pending" || r.status === "In Review").length;
  const tktOpen = (state.lmsTickets || []).filter((t) => !t.status || t.status === "Open").length;
  const selPending = (state.lmsCourseSelections || []).filter((s) => s.status === "Pending").length;
  const privReq = (state.lmsPasswordRequests || []).filter((r) => !r.status || r.status === "Pending").length;
  const pubReq = (state.lmsPublicResetRequests || []).filter((r) => !r.status || r.status === "Pending").length;
  const dipPending = (state.lmsDiplomas || []).filter((d) => d.status === "Pending Approval").length;
  const total = svcPending + tktOpen + selPending + privReq + pubReq + dipPending;

  const lmsNav = document.querySelector('.nav-item[data-tab="lms"]');
  if (lmsNav) {
    const labelSpan = lmsNav.querySelectorAll("span")[1];
    if (labelSpan) {
      labelSpan.innerHTML = total > 0
        ? `Student LMS Control <span class="nav-badge">${total}</span>`
        : "Student LMS Control";
    }
  }
}

function sortNewest(a, b) {
  const ta = tsMillis(a.createdAt || a.updatedAt) || Date.parse(a.dateStr || "") || 0;
  const tb = tsMillis(b.createdAt || b.updatedAt) || Date.parse(b.dateStr || "") || 0;
  return tb - ta;
}

function startListeners(uid) {
  stopListeners();
  const watchCol = (colName, stateKey, sorter) => {
    const u = onSnapshot(
      collection(db, "users", uid, colName),
      (snap) => {
        const arr = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (sorter) arr.sort(sorter);
        state[stateKey] = arr;
        updateAdminBadges();
        renderCurrentTab();
      },
      (err) => {
        console.warn(`[Admin Snapshot Error: ${colName}]`, err);
      }
    );
    unsubs.push(u);
  };

  unsubs.push(onSnapshot(doc(db, "accounts", uid), (s) => {
    if (s.exists()) state.account = { id: s.id, ...s.data() };
    renderGateAndWorkspace();
  }));
  unsubs.push(onSnapshot(doc(db, "users", uid), (s) => {
    if (s.exists()) state.settings = { ...state.settings, ...s.data() };
    renderGateAndWorkspace();
  }));
  unsubs.push(onSnapshot(doc(db, "platformConfig", "main"), (s) => {
    if (s.exists()) state.platformConfig = { ...state.platformConfig, ...s.data() };
    renderGateAndWorkspace();
  }));
  unsubs.push(onSnapshot(collection(db, "paymentMethods"), (snap) => {
    state.paymentMethods = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (!evaluateAccessStatus().allowed) renderGateAndWorkspace();
  }));
  unsubs.push(onSnapshot(query(collection(db, "renewalRequests"), where("schoolUid", "==", uid)), (snap) => {
    state.myRenewals = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (!evaluateAccessStatus().allowed) renderGateAndWorkspace();
  }));
  unsubs.push(onSnapshot(collection(db, "platformDynamicModules"), (snap) => {
    state.dynamicModules = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((m) => m.active !== false && (!m.targetSchoolUid || m.targetSchoolUid === uid) && m.showInAdminDrawer !== false)
      .sort((a, b) => (a.orderIndex || 100) - (b.orderIndex || 100));
    renderDynamicNav();
    if (state.activeTab === "dynamic") renderCurrentTab();
  }));
  unsubs.push(onSnapshot(
    query(collection(db, "lmsPublicResetRequests"), where("schoolUid", "==", uid)),
    (snap) => {
      state.lmsPublicResetRequests = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(sortNewest);
      updateAdminBadges();
      if (state.activeTab === "lms" || state.activeTab === "dashboard") renderCurrentTab();
    },
    (err) => console.warn("[Admin Snapshot Error: lmsPublicResetRequests]", err)
  ));
  unsubs.push(onSnapshot(
    doc(db, "users", uid, "lmsMeta", "prospectus"),
    (s) => {
      if (s.exists()) {
        state.prospectusData = { id: s.id, ...s.data() };
        if (state.activeTab === "academics") renderCurrentTab();
      }
    },
    (err) => console.warn("[Admin Snapshot Error: prospectus]", err)
  ));

  watchCol("students", "students", (a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  watchCol("parents", "parents", (a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  watchCol("teachers", "teachers", (a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  watchCol("academics", "academics", (a, b) => String(a.title || "").localeCompare(String(b.title || "")));
  watchCol("attendance", "attendance", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("fees", "fees", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("finance", "finance", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("exams", "exams", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("transport", "transport");
  watchCol("library", "library");
  watchCol("inventory", "inventory");
  watchCol("communications", "communications", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("frontOffice", "frontOffice", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("events", "events");
  watchCol("discipline", "discipline");
  watchCol("certificates", "certificates", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("portalUsers", "portalUsers", (a, b) => String(a.personName || "").localeCompare(String(b.personName || "")));
  watchCol("auditLogs", "auditLogs", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("cardDesigns", "cardDesigns");
  watchCol("dynamicRecords", "dynamicRecords", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("lmsCourses", "lmsCourses", (a, b) => String(a.code || "").localeCompare(String(b.code || "")));
  watchCol("lmsLessons", "lmsLessons", (a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
  watchCol("lmsAssignments", "lmsAssignments", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("lmsQuizzes", "lmsQuizzes", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("lmsSubmissions", "lmsSubmissions", (a, b) => tsMillis(b.updatedAt) - tsMillis(a.updatedAt));
  watchCol("lmsAnnouncements", "lmsAnnouncements", (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  watchCol("lmsPasswordRequests", "lmsPasswordRequests", sortNewest);
  watchCol("lmsStudyScheme", "lmsStudyScheme", (a, b) => String(a.term || "").localeCompare(String(b.term || "")));
  watchCol("lmsHandbook", "lmsHandbook", (a, b) => String(a.category || "").localeCompare(String(b.category || "")));
  watchCol("lmsGdb", "lmsGdb", sortNewest);
  watchCol("lmsMdb", "lmsMdb", sortNewest);
  watchCol("lmsServiceRequests", "lmsServiceRequests", sortNewest);
  watchCol("lmsTickets", "lmsTickets", sortNewest);
  watchCol("lmsCourseSelections", "lmsCourseSelections", sortNewest);
  watchCol("lmsDiplomas", "lmsDiplomas", sortNewest);
}

onAuthStateChanged(auth, async (user) => {
  state.user = user || null;
  if (!user) {
    stopListeners();
    renderGateAndWorkspace();
    return;
  }
  await ensureUserBootstrapped(user);
  startListeners(user.uid);
  renderGateAndWorkspace();
});

/* ==================== NAVIGATION & DRAWER ==================== */
const sidebar = document.getElementById("sidebar");
const drawerBackdrop = document.getElementById("drawerBackdrop");
const closeDrawer = () => {
  sidebar.classList.remove("open");
  drawerBackdrop.classList.remove("open");
};
document.getElementById("menuToggleBtn").onclick = () => {
  sidebar.classList.toggle("open");
  drawerBackdrop.classList.toggle("open");
};
drawerBackdrop.onclick = closeDrawer;

const TAB_TITLES = {
  dashboard: ["Dashboard Overview", "Live desktop command center synced with Android & Parent Portals"],
  students: ["Students Directory", "B-Form/CNIC, Parent CNIC, Photos, ID Cards & Leaving Certificates"],
  parents: ["Parents & Portal Sync", "Generate Parent IDs/Passwords and push real-time Parent Portal snapshots"],
  teachers: ["Teachers & HR", "Manage faculty, salaries, and Teacher Portal credentials"],
  attendance: ["Attendance Register", "Daily Student & Staff attendance tracking"],
  fees: ["Fees & Finance Ledger", "Student fee collection, printable receipts & income/expense ledger"],
  academics: ["Academics & Timetable", "Sessions, Classes, Subjects & printable Weekly Timetable"],
  exams: ["Exams & Results", "Exam schedule, marks entry & one-click Result Card studio"],
  studio: ["PC Cards & Print Studio", "Design Student ID Cards, Admit Cards & Result Cards and Print directly on PC"],
  certificates: ["Leaving Certificates", "Official School Leaving Certificate generator with auto-inactive student status"],
  campus: ["Campus Operations & Staff Portals", "Role Portals, Notices, Transport, Library, Inventory & Front Office"],
  lms: ["Student & Teacher LMS Control", "Dual Mode (School / College-University), Student Logins, Courses, Teacher Access & Oversight"],
  audit: ["Admin Activity & Audit Logs", "Track which admin/staff added, edited, or deleted every record"],
  settings: ["School Profile & Settings", "School branding, logo, currency, Institute Mode & LMS preferences"],
  dynamic: ["Live Custom Module", "Synced dynamically from Super Admin Console"],
};

const navStack = [{ tab: "dashboard", dynamicId: "" }];

function updateBackBtn() {
  const backBtn = document.getElementById("navBackBtn");
  if (backBtn) backBtn.hidden = navStack.length <= 1;
}

function switchTab(tab, dynamicId = "", pushHistory = true) {
  const prevSame = state.activeTab === tab && (tab !== "dynamic" || state.activeDynamicId === dynamicId);
  state.activeTab = tab;
  if (dynamicId) state.activeDynamicId = dynamicId;

  if (pushHistory && !prevSame) {
    navStack.push({ tab, dynamicId: tab === "dynamic" ? state.activeDynamicId : "" });
    try {
      history.pushState({ tab, dynamicId: state.activeDynamicId }, "", `#${tab}${dynamicId ? `/${dynamicId}` : ""}`);
    } catch {}
  }
  updateBackBtn();

  document.querySelectorAll(".nav-item[data-tab]").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab && tab !== "dynamic");
  });
  document.querySelectorAll(".nav-item[data-dyn]").forEach((b) => {
    b.classList.toggle("active", tab === "dynamic" && b.dataset.dyn === state.activeDynamicId);
  });
  document.querySelectorAll(".tab-view").forEach((v) => v.classList.remove("active"));
  const target = document.getElementById(`tab-${tab}`);
  if (target) target.classList.add("active");

  if (tab === "dynamic") {
    const mod = state.dynamicModules.find((m) => m.id === state.activeDynamicId);
    document.getElementById("pageHeading").textContent = mod?.title || "Live Module";
    document.getElementById("pageSubheading").textContent = mod?.subtitle || "Real-time Super Admin module";
  } else {
    const [h, sub] = TAB_TITLES[tab] || ["School Portal", ""];
    document.getElementById("pageHeading").textContent = h;
    document.getElementById("pageSubheading").textContent = sub;
  }
  window.scrollTo({ top: 0, behavior: "instant" });
  closeDrawer();
  renderCurrentTab();
}

const navBackBtn = document.getElementById("navBackBtn");
if (navBackBtn) {
  navBackBtn.onclick = () => {
    if (navStack.length > 1) {
      navStack.pop();
      const prev = navStack[navStack.length - 1];
      switchTab(prev.tab, prev.dynamicId, false);
    }
  };
}

window.addEventListener("popstate", (e) => {
  if (e.state && e.state.tab) {
    if (navStack.length > 1) navStack.pop();
    switchTab(e.state.tab, e.state.dynamicId || "", false);
  } else if (navStack.length > 1) {
    navStack.pop();
    const prev = navStack[navStack.length - 1];
    switchTab(prev.tab, prev.dynamicId, false);
  }
});

document.getElementById("navMenu").addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-item[data-tab]");
  if (btn) switchTab(btn.dataset.tab);
});

document.getElementById("globalSearch").addEventListener("input", (e) => {
  state.search = String(e.target.value || "").trim().toLowerCase();
  renderCurrentTab();
});

function renderDynamicNav() {
  const grp = document.getElementById("dynamicNavGroup");
  const list = document.getElementById("dynamicNavList");
  if (!state.dynamicModules.length) {
    grp.hidden = true;
    list.innerHTML = "";
    return;
  }
  grp.hidden = false;
  list.innerHTML = state.dynamicModules.map((m) => `
    <button class="nav-item ${state.activeTab === "dynamic" && state.activeDynamicId === m.id ? "active" : ""}" data-dyn="${esc(m.id)}">
      <span>🧩</span><span>${esc(m.title)}</span>
    </button>
  `).join("");
  list.querySelectorAll("[data-dyn]").forEach((btn) => {
    btn.onclick = () => switchTab("dynamic", btn.dataset.dyn);
  });
}

/* ==================== CRUD MODAL ENGINE ==================== */
const crudModal = document.getElementById("crudModal");
document.getElementById("crudModalClose").onclick = () => { crudModal.hidden = true; };
crudModal.onclick = (e) => { if (e.target === crudModal) crudModal.hidden = true; };

function openModal(title, bodyHtml, onMount) {
  document.getElementById("crudModalTitle").textContent = title;
  document.getElementById("crudModalBody").innerHTML = bodyHtml;
  crudModal.hidden = false;
  if (onMount) onMount(document.getElementById("crudModalBody"));
}
function closeModal() {
  crudModal.hidden = true;
}

/* ==================== PARENT & STAFF PORTAL SYNC ==================== */
async function syncSingleParentPortal(parent) {
  if (!state.user || !parent.portalKeyHash) return;
  const uid = state.user.uid;
  const linkedStudents = state.students.filter((s) =>
    (parent.linkedStudentIds || []).includes(s.id) ||
    (parent.linkedStudentNames || []).some((n) => n.toLowerCase() === (s.name || "").toLowerCase())
  ).slice(0, 20);

  const childrenPayload = linkedStudents.map((stu) => {
    const stuAtt = state.attendance.filter((a) =>
      a.recordType === "Student" &&
      (a.personName || "").toLowerCase() === (stu.name || "").toLowerCase() &&
      (!a.className || a.className.toLowerCase() === (stu.className || "").toLowerCase())
    );
    const presentCount = stuAtt.filter((a) => a.status === "Present").length;
    const absentCount = stuAtt.filter((a) => a.status === "Absent").length;
    const lateCount = stuAtt.filter((a) => a.status === "Late").length;
    const leaveCount = stuAtt.filter((a) => a.status === "Leave").length;
    const attPct = stuAtt.length ? Math.round(((presentCount + lateCount) * 100) / stuAtt.length) : Number(stu.attendancePercent || 100);

    const stuExams = state.exams.filter((e) =>
      (e.studentName || "").toLowerCase() === (stu.name || "").toLowerCase() ||
      (e.rollNo && e.rollNo.toLowerCase() === (stu.rollNo || "").toLowerCase() && (e.className || "").toLowerCase() === (stu.className || "").toLowerCase()) ||
      (e.kind === "exam" && (e.className || "").toLowerCase() === (stu.className || "").toLowerCase())
    );
    const resRows = stuExams.filter((e) => e.kind === "result");
    const totalMarks = resRows.reduce((a, r) => a + Number(r.totalMarks || 0), 0);
    const obtainedMarks = resRows.reduce((a, r) => a + Number(r.obtainedMarks || 0), 0);
    const overallPercent = totalMarks > 0 ? Math.round((obtainedMarks * 100) / totalMarks) : 0;

    const stuFees = state.fees.filter((f) =>
      (f.studentName || "").toLowerCase() === (stu.name || "").toLowerCase() &&
      (!f.className || f.className.toLowerCase() === (stu.className || "").toLowerCase())
    );
    const feesTotal = stuFees.length ? stuFees.reduce((a, f) => a + Number(f.feeAmount || 0), 0) : Number(stu.totalFees || 0);
    const feesPaid = stuFees.length ? stuFees.reduce((a, f) => a + Number(f.paidAmount || 0), 0) : Number(stu.feesPaid || 0);
    const activeRoute = state.transport.find((t) => t.kind === "route" || t.kind === "bus");

    return {
      studentId: stu.id,
      name: stu.name || "",
      rollNo: stu.rollNo || "",
      className: stu.className || "",
      section: stu.section || "A",
      gender: stu.gender || "Boy",
      status: stu.status || "Active",
      photoUrl: stu.photoUrl || "",
      admissionDate: stu.admissionDate || "",
      attendancePercent: attPct,
      presentCount,
      absentCount,
      lateCount,
      leaveCount,
      attendanceHistory: stuAtt.slice(0, 30).map((a) => ({ dateStr: a.dateStr || "", status: a.status || "", timeStr: a.timeStr || "" })),
      totalMarks,
      obtainedMarks,
      overallPercent,
      overallGrade: resRows.length ? computeGrade(overallPercent) : "-",
      examResults: stuExams.slice(0, 40).map((e) => ({
        kind: e.kind || "exam",
        title: e.title || "",
        subject: e.subject || "",
        dateStr: e.dateStr || "",
        totalMarks: Number(e.totalMarks || 0),
        obtainedMarks: Number(e.obtainedMarks || 0),
        grade: e.grade || "",
        status: e.status || "",
      })),
      feesTotal,
      feesPaid,
      feesPending: Math.max(0, feesTotal - feesPaid),
      feeHistory: stuFees.slice(0, 25).map((f) => ({
        category: f.category || "",
        feeAmount: Number(f.feeAmount || 0),
        paidAmount: Number(f.paidAmount || 0),
        method: f.method || "",
        dateStr: f.dateStr || "",
        status: f.status || "",
      })),
      transportRoute: activeRoute?.title || "",
      transportStatus: activeRoute?.status || "",
    };
  });

  const notices = state.communications
    .filter((c) => /all|parent|student/i.test(c.audience || ""))
    .slice(0, 20)
    .map((c) => ({ title: c.title || "", content: c.content || "", dateStr: c.dateStr || "", audience: c.audience || "", channel: c.channel || "" }));

  await setDoc(doc(db, "parentPortals", parent.portalKeyHash), {
    schoolUid: uid,
    schoolName: state.settings.schoolName || "ABC Model School",
    schoolTagline: state.settings.tagline || "",
    schoolPhone: state.settings.phone || "",
    schoolLogoUrl: state.settings.logoUrl || "",
    currency: cur(),
    parentDocId: parent.id,
    portalId: (parent.portalId || "").toUpperCase(),
    parentName: parent.name || "Parent",
    parentPhone: parent.phone || "",
    parentStatus: parent.status || "Active",
    active: (parent.status || "Active") === "Active",
    children: childrenPayload,
    notices,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

/* ==================== TAB RENDERERS ==================== */
function filterBySearch(items, keys) {
  if (!state.search) return items;
  return items.filter((item) => keys.some((k) => String(item[k] || "").toLowerCase().includes(state.search)));
}

function renderCurrentTab() {
  if (!state.user || !evaluateAccessStatus().allowed) return;
  switch (state.activeTab) {
    case "dashboard": return renderDashboard();
    case "students": return renderStudents();
    case "parents": return renderParents();
    case "teachers": return renderTeachers();
    case "attendance": return renderAttendance();
    case "fees": return renderFeesAndFinance();
    case "academics": return renderAcademics();
    case "exams": return renderExams();
    case "studio":
      return renderCardStudioTab({
        state,
        onSaveCardDesign: async (design) => {
          const uid = state.user.uid;
          await setDoc(doc(db, "users", uid, "cardDesigns", design.cardType), {
            ...design,
            userId: uid,
            updatedAt: serverTimestamp(),
          });
          await logAudit("Card Studio", "EDITED", `Saved ${design.cardType} template (${design.templateId})`);
        },
        showToast,
      });
    case "certificates":
      return renderCertificatesTab({
        state,
        onMarkStudentInactive: async (stu) => {
          const uid = state.user.uid;
          await updateDoc(doc(db, "users", uid, "students", stu.id), {
            status: "Inactive",
            updatedAt: serverTimestamp(),
          });
          await addDoc(collection(db, "users", uid, "certificates"), {
            userId: uid,
            studentName: stu.name || "",
            className: stu.className || "",
            certificateType: "Leaving",
            issueDate: todayStr(),
            serialNo: "LC-" + Date.now().toString().slice(-4),
            remarks: "Issued from PC Admin Portal — Student marked Inactive",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await logAudit("Leaving Certificate", "EDITED", `Issued Leaving Certificate & marked ${stu.name} Inactive`);
        },
        showToast,
      });
    case "campus": return renderCampus();
    case "lms": return renderLmsAdminTab({ db, state, esc, pillClass, openModal, closeModal, showToast, logAudit, sha256Hex, randomCode, randomPassword, updateAdminBadges });
    case "audit": return renderAudit();
    case "settings": return renderSettings();
    case "dynamic": return renderDynamicModule();
  }
}

/* -------------------- 1. DASHBOARD -------------------- */
function renderDashboard() {
  const host = document.getElementById("tab-dashboard");
  const activeStudents = state.students.filter((s) => s.status === "Active").length;
  const feesCollected = state.fees.reduce((a, f) => a + Number(f.paidAmount || 0), 0);
  const feesTotal = state.fees.reduce((a, f) => a + Number(f.feeAmount || 0), 0);
  const feesPending = Math.max(0, feesTotal - feesCollected);
  const presentToday = state.attendance.filter((a) => a.dateStr === todayStr() && a.status === "Present").length;

  const svcPending = (state.lmsServiceRequests || []).filter((r) => !r.status || r.status === "Pending" || r.status === "In Review").length;
  const tktOpen = (state.lmsTickets || []).filter((t) => !t.status || t.status === "Open").length;
  const reqPending = (state.lmsPasswordRequests || []).filter((r) => !r.status || r.status === "Pending").length
    + (state.lmsPublicResetRequests || []).filter((r) => !r.status || r.status === "Pending").length;
  const selPending = (state.lmsCourseSelections || []).filter((s) => s.status === "Pending").length;
  const dipPending = (state.lmsDiplomas || []).filter((d) => d.status === "Pending Approval").length;
  const totalAlerts = svcPending + tktOpen + reqPending + selPending + dipPending;

  host.innerHTML = `
    ${totalAlerts > 0 ? `
      <div class="card" style="background:linear-gradient(135deg,#FFFBEB,#FEF3C7);border:1.5px solid #F59E0B;">
        <div class="card-head" style="margin-bottom:8px;">
          <div>
            <h3 style="color:#92400E;">🔔 Pending Student LMS Requests (${totalAlerts})</h3>
            <span class="tiny" style="color:#78350F;">Students are waiting for your response on tickets, password resets, course selections, or diplomas.</span>
          </div>
          <div class="chip-bar">
            ${svcPending + tktOpen ? `<button class="btn btn-sm btn-primary" data-jump-lms="services_tickets">🧾 Services &amp; Tickets (${svcPending + tktOpen})</button>` : ""}
            ${reqPending ? `<button class="btn btn-sm btn-danger" data-jump-lms="requests">🔐 Password Resets (${reqPending})</button>` : ""}
            ${selPending ? `<button class="btn btn-sm btn-emerald" data-jump-lms="selection">✅ Course Selection (${selPending})</button>` : ""}
            ${dipPending ? `<button class="btn btn-sm btn-violet" data-jump-lms="diplomas">🏆 Diplomas (${dipPending})</button>` : ""}
          </div>
        </div>
      </div>
    ` : ""}

    <div class="kpi-grid">
      <div class="kpi-tile kpi-blue" id="kpiStudents">
        <div class="kpi-icon-badge">👨‍🎓</div>
        <div class="kpi-meta">
          <span>Total Students</span>
          <strong>${state.students.length}</strong>
          <small>${activeStudents} Active Enrolled</small>
        </div>
      </div>
      <div class="kpi-tile kpi-emerald" id="kpiTeachers">
        <div class="kpi-icon-badge">👩‍🏫</div>
        <div class="kpi-meta">
          <span>Teachers &amp; Parents</span>
          <strong>${state.teachers.length}</strong>
          <small>${state.parents.length} Parents Linked</small>
        </div>
      </div>
      <div class="kpi-tile kpi-amber" id="kpiFees">
        <div class="kpi-icon-badge">💳</div>
        <div class="kpi-meta">
          <span>Fees Collected</span>
          <strong>${cur()} ${feesCollected.toLocaleString()}</strong>
          <small>Pending: ${cur()} ${feesPending.toLocaleString()}</small>
        </div>
      </div>
      <div class="kpi-tile kpi-violet" id="kpiAttendance">
        <div class="kpi-icon-badge">✅</div>
        <div class="kpi-meta">
          <span>Today Present</span>
          <strong>${presentToday}</strong>
          <small>${state.auditLogs.length} Audit Events Logged</small>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div>
          <h3>Quick PC Actions</h3>
          <span class="tiny muted">Every update syncs live with Android App &amp; Parent Portal</span>
        </div>
      </div>
      <div class="spotlight-grid">
        <button class="action-card ac-blue" id="qaAddStudent" type="button">
          <div class="ac-icon">👨‍🎓</div>
          <div><strong>+ Add Student</strong><small>B-Form, Father/Mother CNIC &amp; Photo</small></div>
        </button>
        <button class="action-card ac-emerald" id="qaAddFee" type="button">
          <div class="ac-icon">💳</div>
          <div><strong>+ Collect Fee</strong><small>Generate &amp; print fee receipt</small></div>
        </button>
        <button class="action-card ac-amber" id="qaMarkAtt" type="button">
          <div class="ac-icon">✅</div>
          <div><strong>Mark Attendance</strong><small>Student &amp; staff daily register</small></div>
        </button>
        <button class="action-card ac-violet" id="qaOpenStudio" type="button">
          <div class="ac-icon">🪪</div>
          <div><strong>Cards &amp; Print Studio</strong><small>ID, Admit &amp; Result Card designer</small></div>
        </button>
        <button class="action-card ac-rose" id="qaOpenCert" type="button">
          <div class="ac-icon">📜</div>
          <div><strong>Leaving Certificate</strong><small>Auto-inactivate &amp; print PDF</small></div>
        </button>
        <button class="action-card ac-cyan" id="qaPrintSummary" type="button">
          <div class="ac-icon">🖨️</div>
          <div><strong>Print School Report</strong><small>Full roster &amp; fee summary</small></div>
        </button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><h3>Recent Students</h3><button class="btn btn-sm btn-outline" id="dashSeeStudents">View All →</button></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Student</th><th>Class</th><th>Status</th></tr></thead>
            <tbody>
              ${state.students.slice(0, 6).map((s) => `
                <tr>
                  <td><strong>${esc(s.name)}</strong><div class="tiny muted">Roll #${esc(s.rollNo)}</div></td>
                  <td>${esc(s.className)} (${esc(s.section || "A")})</td>
                  <td><span class="pill ${pillClass(s.status)}">${esc(s.status || "Active")}</span></td>
                </tr>
              `).join("") || `<tr><td colspan="3" class="muted">No students added yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Recent Admin Audit Trail</h3><button class="btn btn-sm btn-outline" id="dashSeeAudit">Full Log →</button></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Actor / ID</th><th>Action</th><th>Summary</th></tr></thead>
            <tbody>
              ${state.auditLogs.slice(0, 6).map((l) => `
                <tr>
                  <td><strong>${esc(l.actorName)}</strong><div class="tiny muted">${esc(l.actorId)}</div></td>
                  <td><span class="pill ${pillClass(l.action)}">${esc(l.action)}</span></td>
                  <td>${esc(l.summary)}<div class="tiny muted">${esc(l.module)} • ${esc(l.timestampLabel)}</div></td>
                </tr>
              `).join("") || `<tr><td colspan="3" class="muted">No activity logged yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  host.querySelectorAll("[data-jump-lms]").forEach((b) => {
    b.onclick = () => {
      state.subTab.lms = b.dataset.jumpLms;
      switchTab("lms");
    };
  });
  document.getElementById("kpiStudents").onclick = () => switchTab("students");
  document.getElementById("kpiTeachers").onclick = () => switchTab("teachers");
  document.getElementById("kpiFees").onclick = () => switchTab("fees");
  document.getElementById("kpiAttendance").onclick = () => switchTab("attendance");
  document.getElementById("qaAddStudent").onclick = () => openStudentModal();
  document.getElementById("qaAddFee").onclick = () => openFeeModal();
  document.getElementById("qaMarkAtt").onclick = () => openAttendanceModal();
  document.getElementById("qaOpenStudio").onclick = () => switchTab("studio");
  document.getElementById("qaOpenCert").onclick = () => switchTab("certificates");
  document.getElementById("dashSeeStudents").onclick = () => switchTab("students");
  document.getElementById("dashSeeAudit").onclick = () => switchTab("audit");
  document.getElementById("qaPrintSummary").onclick = () => {
    triggerDirectPrint(`
      <div class="a4-sheet">
        <div class="a4-header"><h2>${esc(state.settings.schoolName)}</h2><div class="tiny muted">Executive Summary Report • ${todayStr()}</div></div>
        <p><strong>Total Students:</strong> ${state.students.length} (${activeStudents} Active) | <strong>Teachers/Staff:</strong> ${state.teachers.length} | <strong>Parents:</strong> ${state.parents.length}</p>
        <p><strong>Total Fees Billed:</strong> ${cur()} ${feesTotal.toLocaleString()} | <strong>Collected:</strong> ${cur()} ${feesCollected.toLocaleString()} | <strong>Pending:</strong> ${cur()} ${feesPending.toLocaleString()}</p>
        <h4>Student Roster</h4>
        <table><thead><tr><th>Roll</th><th>Name</th><th>Class</th><th>Father</th><th>Phone</th><th>Status</th></tr></thead><tbody>
        ${state.students.map((s) => `<tr><td>${esc(s.rollNo)}</td><td>${esc(s.name)}</td><td>${esc(s.className)}</td><td>${esc(s.parentName)}</td><td>${esc(s.contact)}</td><td>${esc(s.status)}</td></tr>`).join("")}
        </tbody></table>
      </div>
    `);
  };
}

/* -------------------- 2. STUDENTS -------------------- */
function renderStudents() {
  const host = document.getElementById("tab-students");
  const rows = filterBySearch(state.students, ["name", "rollNo", "className", "parentName", "studentCnic", "contact"]);
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>All Students (${rows.length})</h3><span class="tiny muted">Includes B-Form / CNIC, Father &amp; Mother CNIC, Blood Group &amp; Photos</span></div>
        <button class="btn btn-primary" id="addStudentBtn">+ Add Student</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Photo &amp; Student</th><th>Roll &amp; Class</th><th>B-Form / Parents</th><th>Contact</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${rows.map((s) => `
              <tr>
                <td>
                  <div style="display:flex;align-items:center;gap:10px;">
                    ${s.photoUrl ? `<img class="avatar-thumb" src="${esc(s.photoUrl)}" alt="${esc(s.name)}" />` : `<div class="avatar-thumb" style="display:grid;place-items:center;font-weight:800;">${esc((s.name || "S").charAt(0))}</div>`}
                    <div><strong>${esc(s.name)}</strong><div class="tiny muted">${esc(s.gender || "Boy")} • DOB: ${esc(s.dob || "-")}</div></div>
                  </div>
                </td>
                <td><strong>#${esc(s.rollNo)}</strong><div class="tiny muted">${esc(s.className)} (${esc(s.section || "A")})</div></td>
                <td><div>B-Form: ${esc(s.studentCnic || "-")}</div><div class="tiny muted">Father: ${esc(s.parentName || "-")}</div></td>
                <td>${esc(s.contact || "-")}</td>
                <td><span class="pill ${pillClass(s.status)}">${esc(s.status || "Active")}</span></td>
                <td>
                  <div class="chip-bar">
                    <button class="btn btn-sm btn-outline" data-stu-card="${esc(s.id)}">🪪 Card</button>
                    <button class="btn btn-sm btn-outline" data-stu-cert="${esc(s.id)}">📜 Cert</button>
                    <button class="btn btn-sm btn-outline" data-stu-edit="${esc(s.id)}">Edit</button>
                    <button class="btn btn-sm btn-danger" data-stu-del="${esc(s.id)}">Del</button>
                  </div>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="6" class="muted">No students found. Click "+ Add Student" to create one.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("addStudentBtn").onclick = () => openStudentModal();
  host.querySelectorAll("[data-stu-edit]").forEach((b) => {
    b.onclick = () => openStudentModal(state.students.find((x) => x.id === b.dataset.stuEdit));
  });
  host.querySelectorAll("[data-stu-card]").forEach((b) => {
    b.onclick = () => {
      selectStudentForStudio(b.dataset.stuCard, "STUDENT_ID");
      switchTab("studio");
    };
  });
  host.querySelectorAll("[data-stu-cert]").forEach((b) => {
    b.onclick = () => {
      selectStudentForCertificate(b.dataset.stuCert);
      switchTab("certificates");
    };
  });
  host.querySelectorAll("[data-stu-del]").forEach((b) => {
    b.onclick = async () => {
      const stu = state.students.find((x) => x.id === b.dataset.stuDel);
      if (!stu || !confirm(`Delete student ${stu.name}?`)) return;
      await deleteDoc(doc(db, "users", state.user.uid, "students", stu.id));
      await logAudit("Students", "DELETED", `Deleted student ${stu.name} (Roll #${stu.rollNo})`);
      showToast("Student deleted");
    };
  });
}

function openStudentModal(existing = null) {
  const s = existing || {};
  openModal(existing ? `Edit Student: ${s.name}` : "Add New Student", `
    <form id="stuForm" class="form-stack">
      <div class="grid-2-sm">
        <label>Student Name * <input name="name" value="${esc(s.name)}" required /></label>
        <label>Roll / Adm No * <input name="rollNo" value="${esc(s.rollNo)}" required /></label>
      </div>
      <div class="grid-2-sm">
        <label>Class * <input name="className" value="${esc(s.className)}" placeholder="e.g. Class 10" required /></label>
        <label>Section <input name="section" value="${esc(s.section || "A")}" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Gender
          <select name="gender">
            <option value="Boy" ${s.gender === "Boy" ? "selected" : ""}>Boy</option>
            <option value="Girl" ${s.gender === "Girl" ? "selected" : ""}>Girl</option>
          </select>
        </label>
        <label>Status
          <select name="status">
            <option value="Active" ${!s.status || s.status === "Active" ? "selected" : ""}>Active</option>
            <option value="Inactive" ${s.status === "Inactive" ? "selected" : ""}>Inactive</option>
            <option value="Alumni" ${s.status === "Alumni" ? "selected" : ""}>Alumni</option>
          </select>
        </label>
      </div>
      <div class="grid-2-sm">
        <label>Student B-Form / CNIC (Optional) <input name="studentCnic" value="${esc(s.studentCnic)}" placeholder="37302-XXXXXXX-X" /></label>
        <label>Date of Birth <input name="dob" value="${esc(s.dob)}" placeholder="DD-MM-YYYY" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Father Name <input name="parentName" value="${esc(s.parentName)}" /></label>
        <label>Father CNIC (Optional) <input name="fatherCnic" value="${esc(s.fatherCnic)}" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Mother Name (Optional) <input name="motherName" value="${esc(s.motherName)}" /></label>
        <label>Mother CNIC (Optional) <input name="motherCnic" value="${esc(s.motherCnic)}" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Blood Group <input name="bloodGroup" value="${esc(s.bloodGroup)}" placeholder="O+, A+, B+" /></label>
        <label>Contact Phone <input name="contact" value="${esc(s.contact)}" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Admission Date <input name="admissionDate" value="${esc(s.admissionDate || todayStr())}" /></label>
        <label>Total Annual Fees <input type="number" name="totalFees" value="${Number(s.totalFees || 0)}" /></label>
      </div>
      <label>Home Address <input name="address" value="${esc(s.address)}" /></label>
      <label>Upload Student Photo (ImgBB / Auto-compressed 10KB)
        <input type="file" id="stuPhotoFile" accept="image/*" />
      </label>
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelStuBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">${existing ? "Save Changes" : "Create Student"}</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelStuBtn").onclick = closeModal;
    root.querySelector("#stuForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const file = root.querySelector("#stuPhotoFile").files[0];
      const photoUrl = file ? await uploadPhotoFile(file) : (s.photoUrl || "");
      const payload = {
        userId: state.user.uid,
        name: String(fd.get("name")).trim(),
        rollNo: String(fd.get("rollNo")).trim(),
        className: String(fd.get("className")).trim(),
        section: String(fd.get("section") || "A").trim(),
        gender: String(fd.get("gender") || "Boy"),
        status: String(fd.get("status") || "Active"),
        studentCnic: String(fd.get("studentCnic") || "").trim(),
        dob: String(fd.get("dob") || "").trim(),
        parentName: String(fd.get("parentName") || "").trim(),
        fatherCnic: String(fd.get("fatherCnic") || "").trim(),
        motherName: String(fd.get("motherName") || "").trim(),
        motherCnic: String(fd.get("motherCnic") || "").trim(),
        bloodGroup: String(fd.get("bloodGroup") || "").trim(),
        contact: String(fd.get("contact") || "").trim(),
        admissionDate: String(fd.get("admissionDate") || "").trim(),
        totalFees: Number(fd.get("totalFees") || 0),
        feesPaid: Number(s.feesPaid || 0),
        attendancePercent: Number(s.attendancePercent ?? 100),
        address: String(fd.get("address") || "").trim(),
        photoUrl,
        updatedAt: serverTimestamp(),
      };
      if (existing) {
        await updateDoc(doc(db, "users", state.user.uid, "students", s.id), payload);
        await logAudit("Students", "EDITED", `Updated student ${payload.name} (Roll #${payload.rollNo})`);
        showToast("Student updated!");
      } else {
        payload.createdAt = serverTimestamp();
        await addDoc(collection(db, "users", state.user.uid, "students"), payload);
        await logAudit("Students", "ADDED", `Added student ${payload.name} (${payload.className})`);
        showToast("Student added!");
      }
      closeModal();
    };
  });
}

/* -------------------- 3. PARENTS & PORTAL SYNC -------------------- */
function renderParents() {
  const host = document.getElementById("tab-parents");
  const rows = filterBySearch(state.parents, ["name", "phone", "portalId", "className"]);
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Parents Directory &amp; Web Portal Sync (${rows.length})</h3><span class="tiny muted">Issue Parent ID &amp; Password to let parents check live attendance, fees &amp; results</span></div>
        <div class="chip-bar">
          <button class="btn btn-outline" id="syncAllParentsBtn">🔄 Sync All Parent Portals</button>
          <button class="btn btn-primary" id="addParentBtn">+ Add Parent</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Parent</th><th>Portal ID</th><th>Linked Students</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${rows.map((p) => `
              <tr>
                <td><strong>${esc(p.name)}</strong><div class="tiny muted">${esc(p.phone)}</div></td>
                <td><code>${esc(p.portalId || "Not Set")}</code></td>
                <td>${esc((p.linkedStudentNames || []).join(", ") || p.className || "-")}</td>
                <td><span class="pill ${pillClass(p.status)}">${esc(p.status || "Active")}</span></td>
                <td>
                  <div class="chip-bar">
                    <button class="btn btn-sm btn-emerald" data-par-sync="${esc(p.id)}">Sync</button>
                    <button class="btn btn-sm btn-outline" data-par-edit="${esc(p.id)}">Edit</button>
                    <button class="btn btn-sm btn-danger" data-par-del="${esc(p.id)}">Del</button>
                  </div>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="5" class="muted">No parents added yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("addParentBtn").onclick = () => openParentModal();
  document.getElementById("syncAllParentsBtn").onclick = async () => {
    let count = 0;
    for (const p of state.parents) {
      if (p.portalKeyHash) {
        await syncSingleParentPortal(p);
        count++;
      }
    }
    showToast(`Synced ${count} Parent Portal(s)!`);
  };
  host.querySelectorAll("[data-par-sync]").forEach((b) => {
    b.onclick = async () => {
      const p = state.parents.find((x) => x.id === b.dataset.parSync);
      if (!p || !p.portalKeyHash) return showToast("Set Portal ID & Password first via Edit.", true);
      await syncSingleParentPortal(p);
      showToast(`Synced ${p.name}'s Parent Portal!`);
    };
  });
  host.querySelectorAll("[data-par-edit]").forEach((b) => {
    b.onclick = () => openParentModal(state.parents.find((x) => x.id === b.dataset.parEdit));
  });
  host.querySelectorAll("[data-par-del]").forEach((b) => {
    b.onclick = async () => {
      const p = state.parents.find((x) => x.id === b.dataset.parDel);
      if (!p || !confirm(`Delete parent ${p.name}?`)) return;
      await deleteDoc(doc(db, "users", state.user.uid, "parents", p.id));
      if (p.portalKeyHash) await deleteDoc(doc(db, "parentPortals", p.portalKeyHash)).catch(() => {});
      await logAudit("Parents", "DELETED", `Deleted parent ${p.name}`);
      showToast("Parent removed");
    };
  });
}

function openParentModal(existing = null) {
  const p = existing || {};
  const genId = p.portalId || randomCode("PAR");
  const genPwd = existing ? "" : randomPassword();
  openModal(existing ? `Edit Parent: ${p.name}` : "Add Parent & Portal Login", `
    <form id="parForm" class="form-stack">
      <div class="grid-2-sm">
        <label>Parent Name * <input name="name" value="${esc(p.name)}" required /></label>
        <label>Phone * <input name="phone" value="${esc(p.phone)}" required /></label>
      </div>
      <div class="grid-2-sm">
        <label>Email (Optional) <input name="email" value="${esc(p.email)}" /></label>
        <label>Status
          <select name="status">
            <option value="Active" ${!p.status || p.status === "Active" ? "selected" : ""}>Active</option>
            <option value="Pending" ${p.status === "Pending" ? "selected" : ""}>Pending</option>
            <option value="Blocked" ${p.status === "Blocked" ? "selected" : ""}>Blocked</option>
          </select>
        </label>
      </div>
      <div class="grid-2-sm">
        <label>Parent Portal ID * <input name="portalId" value="${esc(genId)}" required /></label>
        <label>Portal Password ${existing ? "(Leave blank to keep current)" : "*"} <input name="portalPassword" value="${esc(genPwd)}" placeholder="${existing ? "Optional new password" : "Password"}" ${existing ? "" : "required"} /></label>
      </div>
      <div>
        <strong class="tiny">Link Children (Students):</strong>
        <div style="max-height:150px;overflow:auto;border:1px solid var(--border);border-radius:10px;padding:8px;margin-top:6px;">
          ${state.students.map((stu) => {
            const checked = (p.linkedStudentIds || []).includes(stu.id);
            return `<label style="flex-direction:row;align-items:center;gap:8px;margin-bottom:4px;font-weight:500;">
              <input type="checkbox" name="childIds" value="${esc(stu.id)}" ${checked ? "checked" : ""} />
              ${esc(stu.name)} (${esc(stu.className)} • Roll #${esc(stu.rollNo)})
            </label>`;
          }).join("") || `<span class="tiny muted">No students available to link yet.</span>`}
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelParBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">${existing ? "Save & Sync" : "Create & Sync"}</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelParBtn").onclick = closeModal;
    root.querySelector("#parForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const portalId = String(fd.get("portalId") || "").trim().toUpperCase();
      const portalPwd = String(fd.get("portalPassword") || "").trim();
      const oldHash = p.portalKeyHash || "";
      const newHash = portalPwd ? await sha256Hex(`ABC_PARENT_V1|${portalId}|${portalPwd}`) : oldHash;
      const linkedStudentIds = fd.getAll("childIds").map(String);
      const linkedStudentNames = linkedStudentIds.map((id) => state.students.find((s) => s.id === id)?.name || "").filter(Boolean);

      const payload = {
        userId: state.user.uid,
        name: String(fd.get("name")).trim(),
        phone: String(fd.get("phone")).trim(),
        email: String(fd.get("email") || "").trim(),
        className: linkedStudentIds.map((id) => state.students.find((s) => s.id === id)?.className || "").filter(Boolean).join(", "),
        childrenCount: linkedStudentIds.length || 1,
        status: String(fd.get("status") || "Active"),
        portalId,
        portalKeyHash: newHash,
        linkedStudentIds,
        linkedStudentNames,
        updatedAt: serverTimestamp(),
      };
      let docId = p.id;
      if (existing) {
        await updateDoc(doc(db, "users", state.user.uid, "parents", docId), payload);
        if (oldHash && newHash && oldHash !== newHash) await deleteDoc(doc(db, "parentPortals", oldHash)).catch(() => {});
        await logAudit("Parents", "EDITED", `Updated parent ${payload.name} (${portalId})`);
      } else {
        payload.createdAt = serverTimestamp();
        const ref = await addDoc(collection(db, "users", state.user.uid, "parents"), payload);
        docId = ref.id;
        await logAudit("Parents", "ADDED", `Added parent ${payload.name} (${portalId})`);
      }
      if (newHash) await syncSingleParentPortal({ id: docId, ...payload });
      showToast(portalPwd ? `Saved! Portal ID: ${portalId} | Password: ${portalPwd}` : "Parent updated & synced!");
      closeModal();
    };
  });
}

/* -------------------- 4. TEACHERS & HR -------------------- */
function renderTeachers() {
  const host = document.getElementById("tab-teachers");
  const rows = filterBySearch(state.teachers, ["name", "subject", "department", "portalId"]);
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Teachers &amp; HR (${rows.length})</h3><span class="tiny muted">Manage staff profiles, salaries &amp; mobile/teacher portal credentials</span></div>
        <button class="btn btn-primary" id="addTeacherBtn">+ Add Teacher / Staff</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Staff Name</th><th>Role / Subject</th><th>Department</th><th>Salary</th><th>Portal ID / Pass</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${rows.map((t) => `
              <tr>
                <td><strong>${esc(t.name)}</strong><div class="tiny muted">${esc(t.phone || "-")}</div></td>
                <td>${esc(t.subject)} <span class="tiny muted">(${esc(t.roleType || "Teacher")})</span></td>
                <td>${esc(t.department)}</td>
                <td>${cur()} ${Number(t.salary || 0).toLocaleString()}</td>
                <td><code>${esc(t.portalId || "-")}</code><div class="tiny muted">${esc(t.portalPassword || "")}</div></td>
                <td><span class="pill ${pillClass(t.status)}">${esc(t.status || "Active")}</span></td>
                <td>
                  <div class="chip-bar">
                    <button class="btn btn-sm btn-outline" data-tch-edit="${esc(t.id)}">Edit</button>
                    <button class="btn btn-sm btn-danger" data-tch-del="${esc(t.id)}">Del</button>
                  </div>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="7" class="muted">No teachers or staff added yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
  document.getElementById("addTeacherBtn").onclick = () => openTeacherModal();
  host.querySelectorAll("[data-tch-edit]").forEach((b) => {
    b.onclick = () => openTeacherModal(state.teachers.find((x) => x.id === b.dataset.tchEdit));
  });
  host.querySelectorAll("[data-tch-del]").forEach((b) => {
    b.onclick = async () => {
      const t = state.teachers.find((x) => x.id === b.dataset.tchDel);
      if (!t || !confirm(`Delete ${t.name}?`)) return;
      await deleteDoc(doc(db, "users", state.user.uid, "teachers", t.id));
      await logAudit("Teachers", "DELETED", `Deleted staff ${t.name}`);
      showToast("Teacher removed");
    };
  });
}

function openTeacherModal(existing = null) {
  const t = existing || {};
  openModal(existing ? `Edit Teacher: ${t.name}` : "Add Teacher / Staff", `
    <form id="tchForm" class="form-stack">
      <div class="grid-2-sm">
        <label>Full Name * <input name="name" value="${esc(t.name)}" required /></label>
        <label>Role Type
          <select name="roleType">
            <option value="Teacher" ${t.roleType !== "Staff" ? "selected" : ""}>Teacher</option>
            <option value="Staff" ${t.roleType === "Staff" ? "selected" : ""}>Staff</option>
          </select>
        </label>
      </div>
      <div class="grid-2-sm">
        <label>Subject / Designation * <input name="subject" value="${esc(t.subject)}" required /></label>
        <label>Department * <input name="department" value="${esc(t.department || "Academics")}" required /></label>
      </div>
      <div class="grid-2-sm">
        <label>Phone <input name="phone" value="${esc(t.phone)}" /></label>
        <label>Monthly Salary <input type="number" name="salary" value="${Number(t.salary || 0)}" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Portal Login ID <input name="portalId" value="${esc(t.portalId || randomCode("TCH"))}" /></label>
        <label>Portal Password <input name="portalPassword" value="${esc(t.portalPassword || randomPassword())}" /></label>
      </div>
      <label>Status
        <select name="status">
          <option value="Active" ${t.status !== "Inactive" ? "selected" : ""}>Active</option>
          <option value="Inactive" ${t.status === "Inactive" ? "selected" : ""}>Inactive</option>
        </select>
      </label>
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelTchBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">Save Staff</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelTchBtn").onclick = closeModal;
    root.querySelector("#tchForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const portalId = String(fd.get("portalId") || "").trim().toUpperCase();
      const portalPassword = String(fd.get("portalPassword") || "").trim();
      const teacherHash = portalId && portalPassword ? await sha256Hex(`ABC_TEACHER_V1|${portalId}|${portalPassword}`) : "";
      const payload = {
        userId: state.user.uid,
        name: String(fd.get("name")).trim(),
        roleType: String(fd.get("roleType") || "Teacher"),
        subject: String(fd.get("subject")).trim(),
        department: String(fd.get("department")).trim(),
        phone: String(fd.get("phone") || "").trim(),
        salary: Number(fd.get("salary") || 0),
        attendanceStatus: t.attendanceStatus || "Present",
        status: String(fd.get("status") || "Active"),
        portalId,
        portalPassword,
        portalKeyHash: teacherHash,
        updatedAt: serverTimestamp(),
      };
      let savedTeacherId = t.id;
      if (existing) {
        await updateDoc(doc(db, "users", state.user.uid, "teachers", t.id), payload);
        await logAudit("Teachers", "EDITED", `Updated ${payload.name} (${portalId})`);
      } else {
        payload.createdAt = serverTimestamp();
        const ref = await addDoc(collection(db, "users", state.user.uid, "teachers"), payload);
        savedTeacherId = ref.id;
        await logAudit("Teachers", "ADDED", `Added ${payload.name} (${portalId})`);
      }
      if (teacherHash) {
        await syncTeacherPortalCourses({
          db,
          state,
          teacher: { id: savedTeacherId, ...payload, portalKeyHash: teacherHash },
        });
      }
      showToast("Teacher saved & synced!");
      closeModal();
    };
  });
}

/* -------------------- 5. ATTENDANCE -------------------- */
function renderAttendance() {
  const host = document.getElementById("tab-attendance");
  const rows = filterBySearch(state.attendance, ["personName", "className", "dateStr", "status"]);
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Attendance Register (${rows.length})</h3><span class="tiny muted">1-click quick attendance for Students or manual log entry</span></div>
        <button class="btn btn-primary" id="addAttBtn">+ Mark Attendance</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Type / Class</th><th>Date &amp; Time</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${rows.slice(0, 60).map((a) => `
              <tr>
                <td><strong>${esc(a.personName)}</strong></td>
                <td>${esc(a.recordType || "Student")} • ${esc(a.className || "-")}</td>
                <td>${esc(a.dateStr)} ${a.timeStr ? `• ${esc(a.timeStr)}` : ""}</td>
                <td><span class="pill ${pillClass(a.status)}">${esc(a.status)}</span></td>
                <td><button class="btn btn-sm btn-danger" data-att-del="${esc(a.id)}">Del</button></td>
              </tr>
            `).join("") || `<tr><td colspan="5" class="muted">No attendance records yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
  document.getElementById("addAttBtn").onclick = () => openAttendanceModal();
  host.querySelectorAll("[data-att-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "attendance", b.dataset.attDel));
      await logAudit("Attendance", "DELETED", "Deleted an attendance entry");
      showToast("Attendance entry deleted");
    };
  });
}

function openAttendanceModal() {
  openModal("Mark Attendance", `
    <form id="attForm" class="form-stack">
      <label>Student / Person Name *
        <input name="personName" list="attPeopleList" required placeholder="Select or type name" />
        <datalist id="attPeopleList">
          ${state.students.map((s) => `<option value="${esc(s.name)}">${esc(s.className)} (Roll #${esc(s.rollNo)})</option>`).join("")}
          ${state.teachers.map((t) => `<option value="${esc(t.name)}">Staff (${esc(t.department)})</option>`).join("")}
        </datalist>
      </label>
      <div class="grid-2-sm">
        <label>Class / Dept <input name="className" placeholder="e.g. Class 10" /></label>
        <label>Record Type
          <select name="recordType"><option value="Student">Student</option><option value="Staff">Staff</option></select>
        </label>
      </div>
      <div class="grid-2-sm">
        <label>Date <input type="date" name="dateStr" value="${todayStr()}" required /></label>
        <label>Status
          <select name="status">
            <option value="Present">Present</option>
            <option value="Absent">Absent</option>
            <option value="Late">Late</option>
            <option value="Leave">Leave</option>
          </select>
        </label>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelAttBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">Save Attendance</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelAttBtn").onclick = closeModal;
    root.querySelector("#attForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const personName = String(fd.get("personName")).trim();
      const matchedStu = state.students.find((s) => s.name.toLowerCase() === personName.toLowerCase());
      const payload = {
        userId: state.user.uid,
        personName,
        className: String(fd.get("className") || matchedStu?.className || "").trim(),
        dateStr: String(fd.get("dateStr") || todayStr()),
        status: String(fd.get("status") || "Present"),
        timeStr: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        recordType: String(fd.get("recordType") || "Student"),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await addDoc(collection(db, "users", state.user.uid, "attendance"), payload);
      await logAudit("Attendance", "ADDED", `Marked ${payload.personName} as ${payload.status} (${payload.dateStr})`);
      showToast("Attendance saved!");
      closeModal();
    };
  });
}

/* -------------------- 6. FEES & FINANCE -------------------- */
function renderFeesAndFinance() {
  const host = document.getElementById("tab-fees");
  const mode = state.subTab.fees || "fees";
  const feesRows = filterBySearch(state.fees, ["studentName", "className", "category", "status", "challanNo"]);
  const finRows = filterBySearch(state.finance, ["title", "kind", "category"]);

  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div class="chip-bar">
          <button class="chip ${mode === "fees" ? "active" : ""}" data-fmode="fees">💳 Student Fees (${state.fees.length})</button>
          <button class="chip ${mode === "finance" ? "active" : ""}" data-fmode="finance">📒 Income &amp; Expenses (${state.finance.length})</button>
        </div>
        <button class="btn btn-primary" id="addFeeOrFinBtn">${mode === "fees" ? "+ Collect / Add Fee" : "+ Add Ledger Entry"}</button>
      </div>
      <div class="table-wrap">
        ${mode === "fees" ? `
          <table>
            <thead><tr><th>Student</th><th>Category &amp; Method</th><th>Fee / Paid</th><th>Issue &amp; Due Date</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${feesRows.map((f) => `
                <tr>
                  <td><strong>${esc(f.studentName)}</strong><div class="tiny muted">${esc(f.className)}${f.challanNo ? ` • #${esc(f.challanNo)}` : ""}</div></td>
                  <td>${esc(f.category)}${f.feePeriod ? ` (${esc(f.feePeriod)})` : ""} • ${esc(f.method)}</td>
                  <td>${cur()} ${Number(f.feeAmount || 0).toLocaleString()}<div class="tiny muted">Paid: ${cur()} ${Number(f.paidAmount || 0).toLocaleString()}</div></td>
                  <td>${esc(f.dateStr || "-")}${f.dueDate ? `<div class="tiny muted">Due: ${esc(f.dueDate)}</div>` : ""}</td>
                  <td><span class="pill ${pillClass(f.status)}">${esc(f.status)}</span></td>
                  <td>
                    <div class="chip-bar">
                      <button class="btn btn-sm btn-outline" data-fee-print="${esc(f.id)}" data-fmt="single" title="Print Institute Single-Copy Fee Slip">🖨️ 1-Copy</button>
                      <button class="btn btn-sm btn-primary" data-fee-print="${esc(f.id)}" data-fmt="4copy" title="Print 4-Copy Bank Challan on A4">🏦 4-Copy</button>
                      <button class="btn btn-sm btn-danger" data-fee-del="${esc(f.id)}">Del</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" class="muted">No fee records yet.</td></tr>`}
            </tbody>
          </table>
        ` : `
          <table>
            <thead><tr><th>Title</th><th>Kind</th><th>Category</th><th>Amount</th><th>Date</th><th>Action</th></tr></thead>
            <tbody>
              ${finRows.map((f) => `
                <tr>
                  <td><strong>${esc(f.title)}</strong><div class="tiny muted">${esc(f.notes)}</div></td>
                  <td><span class="pill ${pillClass(f.kind)}">${esc(f.kind)}</span></td>
                  <td>${esc(f.category)}</td>
                  <td><strong>${cur()} ${Number(f.amount || 0).toLocaleString()}</strong></td>
                  <td>${esc(f.dateStr)}</td>
                  <td><button class="btn btn-sm btn-danger" data-fin-del="${esc(f.id)}">Del</button></td>
                </tr>
              `).join("") || `<tr><td colspan="6" class="muted">No finance entries yet.</td></tr>`}
            </tbody>
          </table>
        `}
      </div>
    </div>
  `;

  host.querySelectorAll("[data-fmode]").forEach((b) => {
    b.onclick = () => { state.subTab.fees = b.dataset.fmode; renderFeesAndFinance(); };
  });
  document.getElementById("addFeeOrFinBtn").onclick = () => (mode === "fees" ? openFeeModal() : openFinanceModal());
  host.querySelectorAll("[data-fee-print]").forEach((b) => {
    b.onclick = () => {
      const f = state.fees.find((x) => x.id === b.dataset.feePrint);
      if (!f) return;
      const stu = state.students.find((s) => (s.name || "").toLowerCase() === (f.studentName || "").toLowerCase()) || {};
      const chCfg = {
        ...(state.settings?.challanConfig || {}),
        templateType: b.dataset.fmt || state.settings?.challanConfig?.templateType || "single",
        sessionLabel: state.settings?.currentSession || "",
      };
      triggerDirectPrint(buildChallanPrintHtml({
        schoolName: state.settings?.schoolName || "ABC Model School",
        tagline: state.settings?.tagline || "",
        address: state.settings?.address || "",
        phone: state.settings?.phone || "",
        logoUrl: state.settings?.logoUrl || "",
        currency: cur(),
        student: { ...stu, currentSession: state.settings?.currentSession || "" },
        fee: f,
        cfg: chCfg,
      }));
    };
  });
  host.querySelectorAll("[data-fee-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "fees", b.dataset.feeDel));
      await logAudit("Fees", "DELETED", "Deleted fee voucher");
      showToast("Fee deleted");
    };
  });
  host.querySelectorAll("[data-fin-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "finance", b.dataset.finDel));
      await logAudit("Finance", "DELETED", "Deleted finance ledger record");
      showToast("Ledger record deleted");
    };
  });
}

function openFeeModal() {
  openModal("Add / Collect Fee & Generate Challan", `
    <form id="feeForm" class="form-stack">
      <label>Student Name *
        <input name="studentName" list="feeStuList" required />
        <datalist id="feeStuList">${state.students.map((s) => `<option value="${esc(s.name)}">${esc(s.className)}</option>`).join("")}</datalist>
      </label>
      <div class="grid-2-sm">
        <label>Class / Program <input name="className" placeholder="e.g. Class 10 / BS-CS" /></label>
        <label>Category <input name="category" value="Tuition Fee" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Fee Period (e.g. Sept 2026) <input name="feePeriod" placeholder="September 2026" /></label>
        <label>Challan No (Auto if blank) <input name="challanNo" placeholder="${Date.now().toString().slice(-6)}" /></label>
      </div>
      <div class="grid-3-sm">
        <label>Issue Date <input type="date" name="dateStr" value="${todayStr()}" /></label>
        <label>Due Date <input type="date" name="dueDate" value="${todayStr()}" /></label>
        <label>Validity Date <input type="date" name="validityDate" value="${todayStr()}" /></label>
      </div>
      <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:10px;padding:10px;">
        <div class="tiny muted" style="margin-bottom:6px;font-weight:700;">Optional Itemized Heads (Leave 0 to use Total Fee below)</div>
        <div class="grid-3-sm">
          <label>Tuition <input type="number" class="fee-head" name="tuitionFee" value="0" /></label>
          <label>Fine <input type="number" class="fee-head" name="fineFee" value="0" /></label>
          <label>Admission <input type="number" class="fee-head" name="admissionFee" value="0" /></label>
          <label>Registration <input type="number" class="fee-head" name="regFee" value="0" /></label>
          <label>Verification <input type="number" class="fee-head" name="verifFee" value="0" /></label>
          <label>Exam Fee <input type="number" class="fee-head" name="examFee" value="0" /></label>
          <label>Hostel Fee <input type="number" class="fee-head" name="hostelFee" value="0" /></label>
          <label>After Due Amt <input type="number" name="afterDueAmount" value="0" placeholder="Auto" /></label>
        </div>
      </div>
      <div class="grid-2-sm">
        <label>Total Fee Amount * <input type="number" id="feeTotalInput" name="feeAmount" required value="3000" /></label>
        <label>Paid Amount * <input type="number" name="paidAmount" required value="3000" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Method
          <select name="method"><option>Cash</option><option>Bank Transfer</option><option>EasyPaisa / JazzCash</option></select>
        </label>
        <label>Status
          <select name="status"><option value="Paid">Paid</option><option value="Pending">Pending</option><option value="Overdue">Overdue</option></select>
        </label>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelFeeBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">Save Fee Voucher</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelFeeBtn").onclick = closeModal;
    const heads = root.querySelectorAll(".fee-head");
    const totalInput = root.querySelector("#feeTotalInput");
    heads.forEach((h) => {
      h.oninput = () => {
        const sum = Array.from(heads).reduce((a, x) => a + Number(x.value || 0), 0);
        if (sum > 0) totalInput.value = sum;
      };
    });
    root.querySelector("#feeForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const stuName = String(fd.get("studentName")).trim();
      const matched = state.students.find((s) => s.name.toLowerCase() === stuName.toLowerCase());
      const payload = {
        userId: state.user.uid,
        studentName: stuName,
        className: String(fd.get("className") || matched?.className || "").trim(),
        category: String(fd.get("category") || "Tuition").trim(),
        feePeriod: String(fd.get("feePeriod") || "").trim(),
        challanNo: String(fd.get("challanNo") || Date.now().toString().slice(-6)).trim(),
        dueDate: String(fd.get("dueDate") || "").trim(),
        validityDate: String(fd.get("validityDate") || "").trim(),
        tuitionFee: Number(fd.get("tuitionFee") || 0),
        fineFee: Number(fd.get("fineFee") || 0),
        admissionFee: Number(fd.get("admissionFee") || 0),
        regFee: Number(fd.get("regFee") || 0),
        verifFee: Number(fd.get("verifFee") || 0),
        examFee: Number(fd.get("examFee") || 0),
        hostelFee: Number(fd.get("hostelFee") || 0),
        afterDueAmount: Number(fd.get("afterDueAmount") || 0),
        feeAmount: Number(fd.get("feeAmount") || 0),
        paidAmount: Number(fd.get("paidAmount") || 0),
        method: String(fd.get("method") || "Cash"),
        status: String(fd.get("status") || "Paid"),
        dateStr: String(fd.get("dateStr") || todayStr()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await addDoc(collection(db, "users", state.user.uid, "fees"), payload);
      await logAudit("Fees", "ADDED", `Logged ${payload.status} fee (${cur()} ${payload.paidAmount}) for ${payload.studentName}`);
      showToast("Fee voucher recorded!");
      closeModal();
    };
  });
}

function openFinanceModal() {
  openModal("Add Income / Expense Entry", `
    <form id="finForm" class="form-stack">
      <div class="grid-2-sm">
        <label>Title * <input name="title" required placeholder="e.g. Electricity Bill" /></label>
        <label>Type
          <select name="kind"><option value="Income">Income</option><option value="Expense">Expense</option></select>
        </label>
      </div>
      <div class="grid-2-sm">
        <label>Category <input name="category" value="General" /></label>
        <label>Amount * <input type="number" name="amount" required /></label>
      </div>
      <label>Date <input type="date" name="dateStr" value="${todayStr()}" /></label>
      <label>Notes <input name="notes" /></label>
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelFinBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">Save Entry</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelFinBtn").onclick = closeModal;
    root.querySelector("#finForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        userId: state.user.uid,
        title: String(fd.get("title")).trim(),
        kind: String(fd.get("kind") || "Income"),
        category: String(fd.get("category") || "General").trim(),
        amount: Number(fd.get("amount") || 0),
        dateStr: String(fd.get("dateStr") || todayStr()),
        notes: String(fd.get("notes") || "").trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await addDoc(collection(db, "users", state.user.uid, "finance"), payload);
      await logAudit("Finance", "ADDED", `${payload.kind}: ${payload.title} (${cur()} ${payload.amount})`);
      showToast("Finance entry saved!");
      closeModal();
    };
  });
}

/* -------------------- 7. ACADEMICS & TIMETABLE -------------------- */
function getDefaultProspectus() {
  const existingCourses = (state.lmsCourses || []).map((c) => `${c.title}${c.courseType === "short_course" ? ` (${c.durationLabel || `${c.durationMonths || 3} Months`})` : ""}`);
  return {
    heading: "Academic Programs",
    heroTitle: state.settings?.tagline || "Quality Education at Your Doorstep",
    accentColor: "#082754",
    badgeColor: "#F59E0B",
    notes: "Admissions open on merit & entry criteria.\nTransfer & certificate rules apply per institute policy.",
    headOffice: state.settings?.address || "Main Campus",
    branchOffice: "",
    faculties: [
      {
        name: "FACULTY OF COMPUTER SCIENCE & IT",
        programs: [
          { title: "BS / Degree Program", duration: "4-Year", items: ["Computer Science", "Software Engineering", "Information Technology"] },
          { title: "Short Courses & Diplomas", duration: "3–6 Months", items: existingCourses.length ? existingCourses : ["Office Automation [New]", "Web Development", "Graphic Designing"] },
        ],
      },
      {
        name: "FACULTY OF MANAGEMENT & ARTS",
        programs: [
          { title: "Associate Degree Program", duration: "2-Year", items: ["Accounting & Finance", "Business Administration", "Education"] },
          { title: "Diploma Program", duration: "1-Year", items: ["Banking & Finance", "English Language"] },
        ],
      },
    ],
  };
}

function renderAcademics() {
  const host = document.getElementById("tab-academics");
  const kind = state.subTab.academics || "class";

  if (kind === "prospectus") {
    const prosp = state.prospectusData || getDefaultProspectus();
    const preview = buildProspectusPrintHtml({
      schoolName: state.settings?.schoolName || "ABC Model School",
      tagline: state.settings?.tagline || "",
      address: state.settings?.address || "",
      phone: state.settings?.phone || "",
      email: state.settings?.email || "",
      logoUrl: state.settings?.logoUrl || "",
      session: state.settings?.currentSession || "",
      prospectus: prosp,
    });

    host.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div class="chip-bar">
            <button class="chip" data-akind="class">🏫 Classes</button>
            <button class="chip" data-akind="subject">📘 Subjects</button>
            <button class="chip" data-akind="timetable">🗓️ Weekly Timetable</button>
            <button class="chip" data-akind="session">📅 Sessions</button>
            <button class="chip active" data-akind="prospectus">📣 Academic Prospectus</button>
          </div>
          <div class="chip-bar">
            <button class="btn btn-outline" id="prospImportBtn">📥 Pull From LMS Courses</button>
            <button class="btn btn-primary" id="prospPrintBtn">🖨️ Print / Save Prospectus PDF</button>
          </div>
        </div>

        <div class="studio-split">
          <form id="prospForm" class="form-stack">
            <div class="grid-2-sm">
              <label>Brochure Heading <input name="heading" value="${esc(prosp.heading || "Academic Programs")}" required /></label>
              <label>Slogan / Hero Banner <input name="heroTitle" value="${esc(prosp.heroTitle || "")}" /></label>
            </div>
            <div class="grid-2-sm">
              <label>Header / Faculty Color <input type="color" name="accentColor" value="${esc(prosp.accentColor || "#082754")}" /></label>
              <label>Program Badge Color <input type="color" name="badgeColor" value="${esc(prosp.badgeColor || "#F59E0B")}" /></label>
            </div>
            <div class="grid-2-sm">
              <label>Head Office / Campus <input name="headOffice" value="${esc(prosp.headOffice || "")}" /></label>
              <label>Branch / Admissions Office <input name="branchOffice" value="${esc(prosp.branchOffice || "")}" /></label>
            </div>
            <label>Eligibility &amp; Admission Notes (1 per line)
              <textarea name="notes" rows="2">${esc(prosp.notes || "")}</textarea>
            </label>
            <div>
              <div class="card-head" style="margin-bottom:6px;">
                <strong class="tiny">Faculties &amp; Programs (${(prosp.faculties || []).length})</strong>
                <button type="button" class="btn btn-sm btn-outline" id="addFacBtn">+ Add Faculty</button>
              </div>
              <div id="facEditorList" class="form-stack" style="gap:10px;">
                ${(prosp.faculties || []).map((fac, fi) => `
                  <div style="border:1px solid var(--border);border-radius:10px;padding:10px;background:#F8FAFC;">
                    <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
                      <input type="text" data-fac-name="${fi}" value="${esc(fac.name)}" placeholder="FACULTY OF ..." style="flex:1;" />
                      <button type="button" class="btn btn-sm btn-outline" data-add-prog="${fi}">+ Program</button>
                      <button type="button" class="btn btn-sm btn-danger" data-del-fac="${fi}">✕</button>
                    </div>
                    ${(fac.programs || []).map((p, pi) => `
                      <div style="border-top:1px dashed #CBD5E1;padding-top:6px;margin-top:6px;">
                        <div class="grid-2-sm" style="margin-bottom:4px;">
                          <input type="text" data-p-title="${fi}:${pi}" value="${esc(p.title)}" placeholder="BS / Diploma / Short Course" />
                          <div style="display:flex;gap:4px;">
                            <input type="text" data-p-dur="${fi}:${pi}" value="${esc(p.duration || "")}" placeholder="4-Year / 3-Months" style="flex:1;" />
                            <button type="button" class="btn btn-sm btn-danger" data-del-prog="${fi}:${pi}">✕</button>
                          </div>
                        </div>
                        <textarea rows="2" data-p-items="${fi}:${pi}" placeholder="One course per line (add [New] for New badge)">${esc(Array.isArray(p.items) ? p.items.join("\n") : (p.items || ""))}</textarea>
                      </div>
                    `).join("")}
                  </div>
                `).join("")}
              </div>
            </div>
            <button type="submit" class="btn btn-emerald">💾 Save Prospectus to Cloud</button>
          </form>
          <div class="studio-preview-stage" id="prospStage">${preview}</div>
        </div>
      </div>
    `;

    host.querySelectorAll("[data-akind]").forEach((b) => {
      b.onclick = () => { state.subTab.academics = b.dataset.akind; renderAcademics(); };
    });

    const readFormDraft = () => {
      const form = document.getElementById("prospForm");
      const fd = new FormData(form);
      const faculties = (prosp.faculties || []).map((fac, fi) => ({
        name: form.querySelector(`[data-fac-name="${fi}"]`)?.value?.trim() || fac.name,
        programs: (fac.programs || []).map((p, pi) => ({
          title: form.querySelector(`[data-p-title="${fi}:${pi}"]`)?.value?.trim() || p.title,
          duration: form.querySelector(`[data-p-dur="${fi}:${pi}"]`)?.value?.trim() || "",
          items: (form.querySelector(`[data-p-items="${fi}:${pi}"]`)?.value || "").split("\n").map((x) => x.trim()).filter(Boolean),
        })),
      }));
      return {
        heading: String(fd.get("heading") || "Academic Programs").trim(),
        heroTitle: String(fd.get("heroTitle") || "").trim(),
        accentColor: String(fd.get("accentColor") || "#082754"),
        badgeColor: String(fd.get("badgeColor") || "#F59E0B"),
        headOffice: String(fd.get("headOffice") || "").trim(),
        branchOffice: String(fd.get("branchOffice") || "").trim(),
        notes: String(fd.get("notes") || "").trim(),
        faculties,
      };
    };

    const refreshProspStage = () => {
      const draft = readFormDraft();
      state.prospectusData = draft;
      document.getElementById("prospStage").innerHTML = buildProspectusPrintHtml({
        schoolName: state.settings?.schoolName || "ABC Model School",
        tagline: state.settings?.tagline || "",
        address: state.settings?.address || "",
        phone: state.settings?.phone || "",
        email: state.settings?.email || "",
        logoUrl: state.settings?.logoUrl || "",
        session: state.settings?.currentSession || "",
        prospectus: draft,
      });
    };

    document.getElementById("prospForm").oninput = refreshProspStage;
    document.getElementById("addFacBtn").onclick = () => {
      const draft = readFormDraft();
      draft.faculties.push({ name: "FACULTY OF STUDIES", programs: [{ title: "Certificate Program", duration: "6 Months", items: ["Course Title [New]"] }] });
      state.prospectusData = draft;
      renderAcademics();
    };
    host.querySelectorAll("[data-del-fac]").forEach((b) => {
      b.onclick = () => {
        const draft = readFormDraft();
        draft.faculties.splice(Number(b.dataset.delFac), 1);
        state.prospectusData = draft;
        renderAcademics();
      };
    });
    host.querySelectorAll("[data-add-prog]").forEach((b) => {
      b.onclick = () => {
        const draft = readFormDraft();
        const fi = Number(b.dataset.addProg);
        draft.faculties[fi]?.programs.push({ title: "Diploma Program", duration: "1-Year", items: ["Subject 1", "Subject 2"] });
        state.prospectusData = draft;
        renderAcademics();
      };
    });
    host.querySelectorAll("[data-del-prog]").forEach((b) => {
      b.onclick = () => {
        const [fi, pi] = b.dataset.delProg.split(":").map(Number);
        const draft = readFormDraft();
        draft.faculties[fi]?.programs.splice(pi, 1);
        state.prospectusData = draft;
        renderAcademics();
      };
    });

    document.getElementById("prospImportBtn").onclick = () => {
      const draft = readFormDraft();
      const shortCourses = (state.lmsCourses || []).filter((c) => c.courseType === "short_course").map((c) => `${c.title} (${c.durationLabel || `${c.durationMonths || 3} Months`})`);
      const regularCourses = (state.lmsCourses || []).filter((c) => c.courseType !== "short_course").map((c) => `${c.code}: ${c.title}`);
      draft.faculties.push({
        name: "OFFERED LMS & SHORT COURSES",
        programs: [
          { title: "Regular Academic Courses", duration: "Full Term", items: regularCourses.length ? regularCourses : ["No regular LMS courses yet"] },
          { title: "Short Courses & Diplomas", duration: "3–12 Months", items: shortCourses.length ? shortCourses : ["No short courses yet"] },
        ],
      });
      state.prospectusData = draft;
      renderAcademics();
      showToast("Imported active LMS Courses into Prospectus!");
    };

    document.getElementById("prospPrintBtn").onclick = () => {
      const draft = readFormDraft();
      triggerDirectPrint(buildProspectusPrintHtml({
        schoolName: state.settings?.schoolName || "ABC Model School",
        tagline: state.settings?.tagline || "",
        address: state.settings?.address || "",
        phone: state.settings?.phone || "",
        email: state.settings?.email || "",
        logoUrl: state.settings?.logoUrl || "",
        session: state.settings?.currentSession || "",
        prospectus: draft,
      }));
    };

    document.getElementById("prospForm").onsubmit = async (e) => {
      e.preventDefault();
      const draft = readFormDraft();
      await setDoc(doc(db, "users", state.user.uid, "lmsMeta", "prospectus"), {
        ...draft,
        updatedAt: serverTimestamp(),
      });
      state.prospectusData = draft;
      await logAudit("Prospectus", "EDITED", "Updated & saved Academic Programs Prospectus");
      showToast("Academic Prospectus saved to Cloud!");
    };
    return;
  }

  const list = filterBySearch(state.academics.filter((a) => (a.kind || "class") === kind), ["title", "subtitle", "codeOrSection", "dayOfWeek"]);
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div class="chip-bar">
          <button class="chip ${kind === "class" ? "active" : ""}" data-akind="class">🏫 Classes</button>
          <button class="chip ${kind === "subject" ? "active" : ""}" data-akind="subject">📘 Subjects</button>
          <button class="chip ${kind === "timetable" ? "active" : ""}" data-akind="timetable">🗓️ Weekly Timetable</button>
          <button class="chip ${kind === "session" ? "active" : ""}" data-akind="session">📅 Sessions</button>
          <button class="chip" data-akind="prospectus">📣 Academic Prospectus</button>
        </div>
        <div class="chip-bar">
          ${kind === "timetable" ? `<button class="btn btn-outline" id="printTtBtn">🖨️ Print Timetable</button>` : ""}
          <button class="btn btn-primary" id="addAcadBtn">+ Add ${esc(kind)}</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Title</th><th>Details / Teacher</th><th>Code / Day &amp; Time</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${list.map((a) => `
              <tr>
                <td><strong>${esc(a.title)}</strong></td>
                <td>${esc(a.subtitle || "-")}</td>
                <td>${esc(a.dayOfWeek || a.codeOrSection || "-")} ${a.timeSlot ? `• ${esc(a.timeSlot)}` : ""}</td>
                <td><span class="pill ${pillClass(a.status)}">${esc(a.status || "Active")}</span></td>
                <td><button class="btn btn-sm btn-danger" data-acad-del="${esc(a.id)}">Del</button></td>
              </tr>
            `).join("") || `<tr><td colspan="5" class="muted">No ${esc(kind)} records added yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
  host.querySelectorAll("[data-akind]").forEach((b) => {
    b.onclick = () => { state.subTab.academics = b.dataset.akind; renderAcademics(); };
  });
  document.getElementById("addAcadBtn").onclick = () => openAcademicModal(kind);
  const pBtn = document.getElementById("printTtBtn");
  if (pBtn) {
    pBtn.onclick = () => {
      const tt = state.academics.filter((a) => a.kind === "timetable");
      triggerDirectPrint(`
        <div class="a4-sheet">
          <div class="a4-header"><h2>${esc(state.settings.schoolName)}</h2><div class="tiny muted">Official Weekly Timetable • Session ${esc(state.settings.currentSession)}</div></div>
          <table><thead><tr><th>Day</th><th>Time Slot</th><th>Subject</th><th>Teacher / Room</th><th>Class</th></tr></thead><tbody>
          ${tt.map((r) => `<tr><td>${esc(r.dayOfWeek)}</td><td>${esc(r.timeSlot)}</td><td><strong>${esc(r.title)}</strong></td><td>${esc(r.subtitle)}</td><td>${esc(r.codeOrSection)}</td></tr>`).join("")}
          </tbody></table>
        </div>
      `);
    };
  }
  host.querySelectorAll("[data-acad-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "academics", b.dataset.acadDel));
      await logAudit("Academics", "DELETED", `Deleted ${kind} item`);
      showToast("Deleted");
    };
  });
}

function openAcademicModal(kind) {
  openModal(`Add ${kind.toUpperCase()}`, `
    <form id="acadForm" class="form-stack">
      <label>${kind === "timetable" ? "Subject / Period *" : "Title *"} <input name="title" required placeholder="e.g. Class 10 / Mathematics" /></label>
      <label>${kind === "timetable" ? "Teacher / Room" : "Description / Teacher"} <input name="subtitle" /></label>
      <div class="grid-2-sm">
        <label>${kind === "timetable" ? "Class & Section" : "Code / Section"} <input name="codeOrSection" placeholder="A / MTH-101" /></label>
        <label>Status <input name="status" value="Active" /></label>
      </div>
      ${kind === "timetable" ? `
        <div class="grid-2-sm">
          <label>Day of Week <input name="dayOfWeek" value="Monday" /></label>
          <label>Time Slot <input name="timeSlot" value="09:00 AM - 09:45 AM" /></label>
        </div>
      ` : ""}
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelAcadBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">Save</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelAcadBtn").onclick = closeModal;
    root.querySelector("#acadForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        userId: state.user.uid,
        kind,
        title: String(fd.get("title")).trim(),
        subtitle: String(fd.get("subtitle") || "").trim(),
        codeOrSection: String(fd.get("codeOrSection") || "").trim(),
        status: String(fd.get("status") || "Active").trim(),
        dayOfWeek: String(fd.get("dayOfWeek") || "").trim(),
        timeSlot: String(fd.get("timeSlot") || "").trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await addDoc(collection(db, "users", state.user.uid, "academics"), payload);
      await logAudit("Academics", "ADDED", `Added ${kind}: ${payload.title}`);
      showToast("Saved!");
      closeModal();
    };
  });
}

/* -------------------- 8. EXAMS & RESULTS -------------------- */
function renderExams() {
  const host = document.getElementById("tab-exams");
  const kind = state.subTab.exams || "exam";
  const rows = filterBySearch(state.exams.filter((e) => (e.kind || "exam") === kind), ["title", "studentName", "className", "subject"]);
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div class="chip-bar">
          <button class="chip ${kind === "exam" ? "active" : ""}" data-ekind="exam">📝 Exam Schedules</button>
          <button class="chip ${kind === "result" ? "active" : ""}" data-ekind="result">🏆 Student Marks / Results</button>
        </div>
        <div class="chip-bar">
          <button class="btn btn-violet" id="goResultStudioBtn">🖨️ Result &amp; Admit Card Studio</button>
          <button class="btn btn-primary" id="addExamBtn">+ Add ${kind === "exam" ? "Exam" : "Student Marks"}</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>${kind === "exam" ? "Exam Title" : "Student"}</th><th>Class &amp; Subject</th><th>Date / Marks</th><th>Grade / Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${rows.map((e) => `
              <tr>
                <td><strong>${esc(kind === "exam" ? e.title : e.studentName)}</strong><div class="tiny muted">${esc(kind === "exam" ? e.dateStr : e.title)}</div></td>
                <td>${esc(e.className)} • ${esc(e.subject)}</td>
                <td>${kind === "exam" ? esc(e.dateStr || "-") : `<strong>${e.obtainedMarks} / ${e.totalMarks}</strong>`}</td>
                <td><span class="pill ${pillClass(e.status)}">${esc(kind === "result" ? `${e.grade} (${e.status})` : e.status)}</span></td>
                <td>
                  <div class="chip-bar">
                    ${kind === "result" ? `<button class="btn btn-sm btn-outline" data-res-card="${esc(e.studentName)}">🖨️ Card</button>` : ""}
                    <button class="btn btn-sm btn-danger" data-ex-del="${esc(e.id)}">Del</button>
                  </div>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="5" class="muted">No ${esc(kind)} records yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
  host.querySelectorAll("[data-ekind]").forEach((b) => {
    b.onclick = () => { state.subTab.exams = b.dataset.ekind; renderExams(); };
  });
  document.getElementById("goResultStudioBtn").onclick = () => {
    selectStudentForStudio(state.students[0]?.id || "", "RESULT_CARD");
    switchTab("studio");
  };
  document.getElementById("addExamBtn").onclick = () => openExamModal(kind);
  host.querySelectorAll("[data-res-card]").forEach((b) => {
    b.onclick = () => {
      const stu = state.students.find((s) => (s.name || "").toLowerCase() === b.dataset.resCard.toLowerCase());
      selectStudentForStudio(stu?.id || "", "RESULT_CARD");
      switchTab("studio");
    };
  });
  host.querySelectorAll("[data-ex-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "exams", b.dataset.exDel));
      await logAudit("Exams", "DELETED", `Deleted ${kind} record`);
      showToast("Record deleted");
    };
  });
}

function openExamModal(kind) {
  openModal(kind === "exam" ? "Schedule Exam" : "Enter Student Marks", `
    <form id="examForm" class="form-stack">
      <label>Exam Title * <input name="title" required value="Annual Examination" /></label>
      ${kind === "result" ? `
        <label>Student Name *
          <input name="studentName" list="examStuList" required />
          <datalist id="examStuList">${state.students.map((s) => `<option value="${esc(s.name)}">${esc(s.className)}</option>`).join("")}</datalist>
        </label>
      ` : ""}
      <div class="grid-2-sm">
        <label>Class * <input name="className" required placeholder="Class 10" /></label>
        <label>Subject * <input name="subject" required placeholder="Mathematics" /></label>
      </div>
      <div class="grid-2-sm">
        <label>Total Marks <input type="number" name="totalMarks" value="100" /></label>
        ${kind === "result" ? `<label>Obtained Marks * <input type="number" name="obtainedMarks" required value="85" /></label>` : `<label>Exam Date <input type="date" name="dateStr" value="${todayStr()}" /></label>`}
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelExBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">Save</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelExBtn").onclick = closeModal;
    root.querySelector("#examForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const total = Number(fd.get("totalMarks") || 100);
      const obt = Number(fd.get("obtainedMarks") || 0);
      const pct = total > 0 ? (obt * 100) / total : 0;
      const stuName = String(fd.get("studentName") || "").trim();
      const matched = state.students.find((s) => s.name.toLowerCase() === stuName.toLowerCase());
      const payload = {
        userId: state.user.uid,
        kind,
        title: String(fd.get("title")).trim(),
        studentName: stuName,
        rollNo: matched?.rollNo || "",
        className: String(fd.get("className") || matched?.className || "").trim(),
        subject: String(fd.get("subject") || "").trim(),
        dateStr: String(fd.get("dateStr") || todayStr()),
        totalMarks: total,
        obtainedMarks: obt,
        grade: kind === "result" ? computeGrade(pct) : "-",
        status: kind === "result" ? (pct >= 40 ? "Pass" : "Fail") : "Upcoming",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await addDoc(collection(db, "users", state.user.uid, "exams"), payload);
      await logAudit("Exams", "ADDED", `${kind === "result" ? `Entered marks ${obt}/${total} for ${stuName}` : `Scheduled ${payload.title} (${payload.subject})`}`);
      showToast("Saved!");
      closeModal();
    };
  });
}

/* -------------------- 9. CAMPUS OPERATIONS & STAFF PORTALS -------------------- */
function renderCampus() {
  const host = document.getElementById("tab-campus");
  const mode = state.subTab.campus || "portals";

  let tableHtml = "";
  if (mode === "portals") {
    tableHtml = `
      <table>
        <thead><tr><th>Staff Name</th><th>Role / Dept</th><th>Login ID &amp; Password</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          ${state.portalUsers.map((u) => `
            <tr>
              <td><strong>${esc(u.personName)}</strong><div class="tiny muted">${esc(u.phone || "-")}</div></td>
              <td>${esc(u.roleId)} • ${esc(u.departmentOrClass || "-")}</td>
              <td><code>${esc(u.portalId)}</code> • <span class="tiny muted">${esc(u.portalPassword)}</span></td>
              <td><span class="pill ${u.active !== false ? "p-emerald" : "p-rose"}">${u.active !== false ? "Active" : "Blocked"}</span></td>
              <td>
                <div class="chip-bar">
                  <button class="btn btn-sm btn-outline" data-pu-toggle="${esc(u.id)}">${u.active !== false ? "Disable" : "Enable"}</button>
                  <button class="btn btn-sm btn-danger" data-pu-del="${esc(u.id)}">Del</button>
                </div>
              </td>
            </tr>
          `).join("") || `<tr><td colspan="5" class="muted">No staff portal logins created yet.</td></tr>`}
        </tbody>
      </table>`;
  } else if (mode === "notices") {
    tableHtml = `
      <table>
        <thead><tr><th>Title</th><th>Audience</th><th>Date</th><th>Message</th><th>Action</th></tr></thead>
        <tbody>
          ${state.communications.map((c) => `
            <tr><td><strong>${esc(c.title)}</strong></td><td>${esc(c.audience)}</td><td>${esc(c.dateStr)}</td><td>${esc(c.content)}</td>
            <td><button class="btn btn-sm btn-danger" data-camp-del="communications:${esc(c.id)}">Del</button></td></tr>
          `).join("") || `<tr><td colspan="5" class="muted">No notices posted yet.</td></tr>`}
        </tbody>
      </table>`;
  } else if (mode === "transport") {
    tableHtml = `
      <table>
        <thead><tr><th>Bus / Route</th><th>Area</th><th>Capacity</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          ${state.transport.map((t) => `
            <tr><td><strong>${esc(t.title)}</strong></td><td>${esc(t.modelOrArea)}</td><td>${esc(t.capacityOrDistance)}</td><td><span class="pill ${pillClass(t.status)}">${esc(t.status)}</span></td>
            <td><button class="btn btn-sm btn-danger" data-camp-del="transport:${esc(t.id)}">Del</button></td></tr>
          `).join("") || `<tr><td colspan="5" class="muted">No transport routes yet.</td></tr>`}
        </tbody>
      </table>`;
  } else if (mode === "library") {
    tableHtml = `
      <table>
        <thead><tr><th>Book Title</th><th>Category</th><th>Author / Issued To</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          ${state.library.map((l) => `
            <tr><td><strong>${esc(l.bookTitle)}</strong></td><td>${esc(l.category)}</td><td>${esc(l.authorOrStudent)}</td><td><span class="pill ${pillClass(l.status)}">${esc(l.status)}</span></td>
            <td><button class="btn btn-sm btn-danger" data-camp-del="library:${esc(l.id)}">Del</button></td></tr>
          `).join("") || `<tr><td colspan="5" class="muted">No library books yet.</td></tr>`}
        </tbody>
      </table>`;
  } else {
    tableHtml = `
      <table>
        <thead><tr><th>Item Name</th><th>Category</th><th>Quantity</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          ${state.inventory.map((i) => `
            <tr><td><strong>${esc(i.itemName)}</strong></td><td>${esc(i.category)}</td><td>${i.quantity}</td><td><span class="pill ${pillClass(i.status)}">${esc(i.status)}</span></td>
            <td><button class="btn btn-sm btn-danger" data-camp-del="inventory:${esc(i.id)}">Del</button></td></tr>
          `).join("") || `<tr><td colspan="5" class="muted">No inventory items yet.</td></tr>`}
        </tbody>
      </table>`;
  }

  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div class="chip-bar">
          <button class="chip ${mode === "portals" ? "active" : ""}" data-cmode="portals">🔑 Staff Portals (${state.portalUsers.length})</button>
          <button class="chip ${mode === "notices" ? "active" : ""}" data-cmode="notices">📢 Notices (${state.communications.length})</button>
          <button class="chip ${mode === "transport" ? "active" : ""}" data-cmode="transport">🚌 Transport (${state.transport.length})</button>
          <button class="chip ${mode === "library" ? "active" : ""}" data-cmode="library">📚 Library (${state.library.length})</button>
          <button class="chip ${mode === "inventory" ? "active" : ""}" data-cmode="inventory">📦 Inventory (${state.inventory.length})</button>
        </div>
        <button class="btn btn-primary" id="addCampusBtn">+ Add ${esc(mode)}</button>
      </div>
      <div class="table-wrap">${tableHtml}</div>
    </div>
  `;

  host.querySelectorAll("[data-cmode]").forEach((b) => {
    b.onclick = () => { state.subTab.campus = b.dataset.cmode; renderCampus(); };
  });
  document.getElementById("addCampusBtn").onclick = () => openCampusModal(mode);
  host.querySelectorAll("[data-pu-toggle]").forEach((b) => {
    b.onclick = async () => {
      const u = state.portalUsers.find((x) => x.id === b.dataset.puToggle);
      if (!u) return;
      const next = u.active === false;
      await updateDoc(doc(db, "users", state.user.uid, "portalUsers", u.id), { active: next, updatedAt: serverTimestamp() });
      if (u.portalKeyHash) await updateDoc(doc(db, "portalAccess", u.portalKeyHash), { active: next, updatedAt: serverTimestamp() }).catch(() => {});
      await logAudit("Staff Portals", "EDITED", `${next ? "Enabled" : "Disabled"} portal access for ${u.personName} (${u.portalId})`);
      showToast(`Portal ${next ? "Enabled" : "Disabled"}`);
    };
  });
  host.querySelectorAll("[data-pu-del]").forEach((b) => {
    b.onclick = async () => {
      const u = state.portalUsers.find((x) => x.id === b.dataset.puDel);
      if (!u || !confirm(`Delete portal login for ${u.personName}?`)) return;
      await deleteDoc(doc(db, "users", state.user.uid, "portalUsers", u.id));
      if (u.portalKeyHash) await deleteDoc(doc(db, "portalAccess", u.portalKeyHash)).catch(() => {});
      await logAudit("Staff Portals", "DELETED", `Removed ${u.portalId} (${u.personName})`);
      showToast("Portal login deleted");
    };
  });
  host.querySelectorAll("[data-camp-del]").forEach((b) => {
    b.onclick = async () => {
      const [col, id] = b.dataset.campDel.split(":");
      await deleteDoc(doc(db, "users", state.user.uid, col, id));
      await logAudit(col, "DELETED", `Deleted ${col} item`);
      showToast("Deleted");
    };
  });
}

function openCampusModal(mode) {
  if (mode === "portals") {
    openModal("Create Role Staff Portal Login", `
      <form id="campForm" class="form-stack">
        <div class="grid-2-sm">
          <label>Staff Name * <input name="personName" required /></label>
          <label>Portal Role *
            <select name="roleId" id="campRoleSel">
              ${PORTAL_ROLES.map((r) => `<option value="${r.id}">${esc(r.title)} (${r.prefix})</option>`).join("")}
            </select>
          </label>
        </div>
        <div class="grid-2-sm">
          <label>Phone <input name="phone" /></label>
          <label>Class / Dept <input name="departmentOrClass" /></label>
        </div>
        <div class="grid-2-sm">
          <label>Portal ID * <input name="portalId" id="campPortalId" value="${randomCode("ATT")}" required /></label>
          <label>Password * <input name="portalPassword" value="${randomPassword()}" required /></label>
        </div>
        <div class="modal-actions">
          <button class="btn btn-outline" type="button" id="cancelCampBtn">Cancel</button>
          <button class="btn btn-primary" type="submit">Create Portal Login</button>
        </div>
      </form>
    `, (root) => {
      root.querySelector("#campRoleSel").onchange = (e) => {
        const r = PORTAL_ROLES.find((x) => x.id === e.target.value);
        if (r) root.querySelector("#campPortalId").value = randomCode(r.prefix);
      };
      root.querySelector("#cancelCampBtn").onclick = closeModal;
      root.querySelector("#campForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const portalId = String(fd.get("portalId")).trim().toUpperCase();
        const portalPassword = String(fd.get("portalPassword")).trim();
        const hash = await sha256Hex(`ABC_PORTAL_V2|${portalId}|${portalPassword}`);
        const payload = {
          userId: state.user.uid,
          schoolUid: state.user.uid,
          schoolName: state.settings.schoolName || "ABC Model School",
          personName: String(fd.get("personName")).trim(),
          phone: String(fd.get("phone") || "").trim(),
          roleId: String(fd.get("roleId")),
          departmentOrClass: String(fd.get("departmentOrClass") || "").trim(),
          portalId,
          portalPassword,
          portalKeyHash: hash,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await addDoc(collection(db, "users", state.user.uid, "portalUsers"), payload);
        await setDoc(doc(db, "portalAccess", hash), payload);
        await logAudit("Staff Portals", "ADDED", `Created ${payload.roleId} portal (${portalId}) for ${payload.personName}`);
        showToast(`Portal Created: ${portalId} / ${portalPassword}`);
        closeModal();
      };
    });
    return;
  }

  const labelA = mode === "notices" ? "Notice Title" : mode === "transport" ? "Bus / Route Name" : mode === "library" ? "Book Title" : "Item Name";
  const labelB = mode === "notices" ? "Message" : mode === "transport" ? "Area / Driver" : mode === "library" ? "Author / Student" : "Category";
  openModal(`Add ${mode.toUpperCase()}`, `
    <form id="campSimpleForm" class="form-stack">
      <label>${labelA} * <input name="a" required /></label>
      <label>${labelB} * <input name="b" required /></label>
      <label>${mode === "inventory" ? "Quantity" : mode === "notices" ? "Audience" : "Status"} <input name="c" value="${mode === "inventory" ? "10" : mode === "notices" ? "All Students & Parents" : "Active"}" /></label>
      <div class="modal-actions">
        <button class="btn btn-outline" type="button" id="cancelCsBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">Save</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector("#cancelCsBtn").onclick = closeModal;
    root.querySelector("#campSimpleForm").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const a = String(fd.get("a")).trim(), b = String(fd.get("b")).trim(), c = String(fd.get("c")).trim();
      const col = mode === "notices" ? "communications" : mode;
      const docMap = mode === "notices"
        ? { userId: state.user.uid, title: a, content: b, audience: c, channel: "In-App", dateStr: todayStr(), status: "Sent" }
        : mode === "transport"
        ? { userId: state.user.uid, kind: "route", title: a, modelOrArea: b, capacityOrDistance: "30 Seats", status: "On Route" }
        : mode === "library"
        ? { userId: state.user.uid, kind: "book", bookTitle: a, authorOrStudent: b, category: "General", status: "Available" }
        : { userId: state.user.uid, itemName: a, category: b, quantity: Number(c || 0), status: Number(c || 0) > 5 ? "In Stock" : "Low Stock" };
      docMap.createdAt = serverTimestamp();
      docMap.updatedAt = serverTimestamp();
      await addDoc(collection(db, "users", state.user.uid, col), docMap);
      await logAudit(col, "ADDED", `Added ${a}`);
      showToast("Saved!");
      closeModal();
    };
  });
}

/* -------------------- 10. AUDIT LOGS -------------------- */
function renderAudit() {
  const host = document.getElementById("tab-audit");
  const rows = filterBySearch(state.auditLogs, ["actorId", "actorName", "actorRole", "module", "action", "summary"]);
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Admin &amp; Staff Activity Audit Log (${rows.length})</h3><span class="tiny muted">Shows exact Staff/Admin ID, Role, Date/Time &amp; details of every entry</span></div>
        <button class="btn btn-outline" id="printAuditBtn">🖨️ Print Audit Log</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Staff / Admin ID</th><th>Role</th><th>Module</th><th>Action</th><th>Summary</th><th>Timestamp</th></tr></thead>
          <tbody>
            ${rows.map((l) => `
              <tr>
                <td><strong>${esc(l.actorName)}</strong><div class="tiny muted"><code>${esc(l.actorId)}</code></div></td>
                <td>${esc(l.actorRole)}</td>
                <td>${esc(l.module)}</td>
                <td><span class="pill ${pillClass(l.action)}">${esc(l.action)}</span></td>
                <td>${esc(l.summary)}</td>
                <td class="tiny muted">${esc(l.timestampLabel)}</td>
              </tr>
            `).join("") || `<tr><td colspan="6" class="muted">No audit logs recorded yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
  document.getElementById("printAuditBtn").onclick = () => {
    triggerDirectPrint(`
      <div class="a4-sheet">
        <div class="a4-header"><h2>${esc(state.settings.schoolName)} — Audit Log Report</h2><div class="tiny muted">Generated ${todayStr()}</div></div>
        <table><thead><tr><th>Actor ID</th><th>Name</th><th>Module</th><th>Action</th><th>Summary</th><th>Time</th></tr></thead><tbody>
        ${rows.map((l) => `<tr><td>${esc(l.actorId)}</td><td>${esc(l.actorName)}</td><td>${esc(l.module)}</td><td>${esc(l.action)}</td><td>${esc(l.summary)}</td><td>${esc(l.timestampLabel)}</td></tr>`).join("")}
        </tbody></table>
      </div>
    `);
  };
}

/* -------------------- 11. SETTINGS -------------------- */
function renderSettings() {
  const host = document.getElementById("tab-settings");
  const s = state.settings;
  const lc = s.lmsConfig || {};
  const ch = s.challanConfig || {};
  const eduMode = lc.educationMode || s.educationMode || "school";
  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>School Profile &amp; Branding</h3><span class="tiny muted">Appears on all Student ID Cards, Admit Cards, Result Cards, Fee Challans, Diplomas, Parent &amp; Student LMS Portals</span></div>
      </div>
      <form id="settingsForm" class="form-stack">
        <div class="grid-2-sm">
          <label>Institute / School Name * <input name="schoolName" value="${esc(s.schoolName)}" required /></label>
          <label>Tagline / Motto <input name="tagline" value="${esc(s.tagline)}" /></label>
        </div>
        <div class="grid-2-sm">
          <label>Current Academic Session <input name="currentSession" value="${esc(s.currentSession || "2025-2026")}" /></label>
          <label>Currency Symbol <input name="defaultCurrency" value="${esc(s.defaultCurrency || "PKR")}" /></label>
        </div>
        <div class="grid-2-sm">
          <label>Phone <input name="phone" value="${esc(s.phone)}" /></label>
          <label>Email <input name="email" value="${esc(s.email)}" /></label>
        </div>
        <label>Campus Address <input name="address" value="${esc(s.address)}" /></label>

        <div style="border-top:1px solid var(--border);margin:10px 0 4px;padding-top:14px;">
          <h4 style="margin:0 0 8px;color:var(--navy);">🎓 Student LMS &amp; Institute Mode Toggle</h4>
          <p class="tiny muted" style="margin:0 0 10px;">Choose how labels, grades, and credits appear across both Admin LMS Control and Student/Teacher LMS Portals.</p>
          <div class="grid-2-sm">
            <label>Institute / LMS Mode *
              <select name="educationMode">
                <option value="school" ${eduMode === "school" ? "selected" : ""}>🏫 School Mode (Class 1–12, Periods, Marks / %)</option>
                <option value="college" ${eduMode === "college" ? "selected" : ""}>🎓 College / University Mode (Semester, Credit Hours, CGPA)</option>
              </select>
            </label>
            <label>Passing Percentage (%)
              <input name="passingPercent" type="number" min="20" max="80" value="${Number(lc.passingPercent || 40)}" />
            </label>
          </div>
          <div class="grid-2-sm" style="margin-top:10px;">
            <label>Minimum Video Watch Tracking (%)
              <input name="minVideoWatchPct" type="number" min="20" max="100" value="${Number(lc.minVideoWatchPct || 25)}" />
            </label>
            <label>Allow Student Assignment Submissions
              <select name="allowStudentSubmissions">
                <option value="true" ${lc.allowStudentSubmissions !== false ? "selected" : ""}>Enabled (Students Can Submit)</option>
                <option value="false" ${lc.allowStudentSubmissions === false ? "selected" : ""}>Disabled (Read-Only)</option>
              </select>
            </label>
          </div>
        </div>

        <div style="border-top:1px solid var(--border);margin:10px 0 4px;padding-top:14px;">
          <h4 style="margin:0 0 8px;color:var(--navy);">🏆 Short-Course Diplomas &amp; Validity Lock</h4>
          <div class="grid-2-sm">
            <label>Diploma Issuance Mode
              <select name="diplomaIssueMode">
                <option value="auto" ${lc.diplomaIssueMode !== "manual" ? "selected" : ""}>⚡ Auto-Issue Immediately When All Lessons Complete</option>
                <option value="manual" ${lc.diplomaIssueMode === "manual" ? "selected" : ""}>🛡️ Manual Admin Approval Required</option>
              </select>
            </label>
            <label>Expired Short-Course Access
              <select name="autoLockExpiredCourses">
                <option value="false" ${lc.autoLockExpiredCourses !== true ? "selected" : ""}>Allow Ongoing Access After End Date</option>
                <option value="true" ${lc.autoLockExpiredCourses === true ? "selected" : ""}>🔒 Auto-Lock Lessons After End Date</option>
              </select>
            </label>
          </div>
          <div class="grid-2-sm" style="margin-top:10px;">
            <label>Principal / Director Signature Name <input name="principalName" value="${esc(lc.principalName || "")}" placeholder="e.g. Dr. Ahmad Khan" /></label>
            <label>Diploma Border Color <input type="color" name="diplomaAccentColor" value="${esc(lc.diplomaAccentColor || "#4C1D95")}" /></label>
          </div>
        </div>

        <div style="border-top:1px solid var(--border);margin:10px 0 4px;padding-top:14px;">
          <h4 style="margin:0 0 8px;color:var(--navy);">💳 Printable Fee Challan &amp; Bank Settings</h4>
          <div class="grid-2-sm">
            <label>Default Student Challan Format
              <select name="challanTemplateType">
                <option value="single" ${ch.templateType !== "4copy" ? "selected" : ""}>📄 Single-Copy Institute Fee Slip (Itemized)</option>
                <option value="4copy" ${ch.templateType === "4copy" ? "selected" : ""}>🏦 4-Copy Bank Challan on A4 (Student / Campus / Accounts / Bank)</option>
              </select>
            </label>
            <label>Challan Theme Color <input type="color" name="challanAccentColor" value="${esc(ch.accentColor || "#1E3A8A")}" /></label>
          </div>
          <div class="grid-2-sm" style="margin-top:10px;">
            <label>Bank Name <input name="bankName" value="${esc(ch.bankName || "")}" placeholder="e.g. UBL / HBL / Meezan Bank" /></label>
            <label>Bank Account / IBAN <input name="bankAccount" value="${esc(ch.bankAccount || "")}" placeholder="Account Number / Code" /></label>
          </div>
          <div class="grid-2-sm" style="margin-top:10px;">
            <label>Mobile Wallet Label <input name="walletLabel" value="${esc(ch.walletLabel || "EasyPaisa / JazzCash")}" /></label>
            <label>Mobile Wallet Number <input name="walletNumber" value="${esc(ch.walletNumber || "")}" placeholder="03XX-XXXXXXX" /></label>
          </div>
          <div class="grid-2-sm" style="margin-top:10px;">
            <label>Late Fee Fine Per Day <input type="number" min="0" name="lateFinePerDay" value="${Number(ch.lateFinePerDay || 0)}" /></label>
            <label>Non-Refundable Footer Note <input name="challanNote" value="${esc(ch.challanNote || "All fee are non refundable.")}" /></label>
          </div>
          <label style="margin-top:10px;">4-Copy Payment Channels (1 per line)
            <textarea name="paymentChannels" rows="3">${esc(ch.paymentChannels || "1. Deposit at designated Bank Branch\n2. IBFT / Mobile Banking App\n3. EasyPaisa / JazzCash Bill Payment")}</textarea>
          </label>
        </div>

        <label>Upload School Crest / Logo (ImgBB / Auto-compressed)
          <input type="file" id="schoolLogoFile" accept="image/*" />
        </label>
        <div><button class="btn btn-primary" type="submit">💾 Save School, Challan &amp; LMS Settings</button></div>
      </form>
    </div>
  `;
  document.getElementById("settingsForm").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const file = document.getElementById("schoolLogoFile").files[0];
    const logoUrl = file ? await uploadPhotoFile(file) : (s.logoUrl || "");
    const educationMode = String(fd.get("educationMode") || "school");
    const lmsConfig = {
      ...lc,
      educationMode,
      passingPercent: Number(fd.get("passingPercent") || 40),
      minVideoWatchPct: Number(fd.get("minVideoWatchPct") || 25),
      allowStudentSubmissions: fd.get("allowStudentSubmissions") !== "false",
      diplomaIssueMode: String(fd.get("diplomaIssueMode") || "auto"),
      autoLockExpiredCourses: fd.get("autoLockExpiredCourses") === "true",
      principalName: String(fd.get("principalName") || "").trim(),
      diplomaAccentColor: String(fd.get("diplomaAccentColor") || "#4C1D95"),
    };
    const challanConfig = {
      templateType: String(fd.get("challanTemplateType") || "single"),
      accentColor: String(fd.get("challanAccentColor") || "#1E3A8A"),
      bankName: String(fd.get("bankName") || "").trim(),
      bankAccount: String(fd.get("bankAccount") || "").trim(),
      walletLabel: String(fd.get("walletLabel") || "EasyPaisa / JazzCash").trim(),
      walletNumber: String(fd.get("walletNumber") || "").trim(),
      lateFinePerDay: Number(fd.get("lateFinePerDay") || 0),
      challanNote: String(fd.get("challanNote") || "All fee are non refundable.").trim(),
      paymentChannels: String(fd.get("paymentChannels") || "").trim(),
    };
    const payload = {
      userId: state.user.uid,
      schoolName: String(fd.get("schoolName")).trim(),
      tagline: String(fd.get("tagline") || "").trim(),
      currentSession: String(fd.get("currentSession") || "2025-2026").trim(),
      defaultCurrency: String(fd.get("defaultCurrency") || "PKR").trim(),
      phone: String(fd.get("phone") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      address: String(fd.get("address") || "").trim(),
      educationMode,
      lmsConfig,
      challanConfig,
      logoUrl,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", state.user.uid), payload, { merge: true });
    state.settings = { ...state.settings, ...payload };
    for (const stu of state.students) {
      if (stu.lmsKeyHash) await syncSingleStudentPortal({ db, state, student: stu }).catch(() => {});
    }
    await logAudit("Settings", "EDITED", `Updated school, challan & LMS settings (${educationMode})`);
    showToast("All settings saved and synced to portals!");
  };
}

/* -------------------- 12. LIVE DYNAMIC MODULES -------------------- */
function renderDynamicModule() {
  const host = document.getElementById("tab-dynamic");
  const mod = state.dynamicModules.find((m) => m.id === state.activeDynamicId);
  if (!mod) {
    host.innerHTML = `<div class="card"><p class="muted">Select a live module from the sidebar.</p></div>`;
    return;
  }
  const recs = filterBySearch(state.dynamicRecords.filter((r) => r.moduleId === mod.id), ["title", "status", "createdBy"]);
  const fields = Array.isArray(mod.fields) ? mod.fields : [];

  host.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>${esc(mod.title)} (${recs.length})</h3><span class="tiny muted">${esc(mod.subtitle)}</span></div>
        <button class="btn btn-primary" id="addDynRecBtn">+ Add ${esc(mod.title)} Record</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Title</th>${fields.map((f) => `<th>${esc(f.label)}</th>`).join("")}<th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${recs.map((r) => `
              <tr>
                <td><strong>${esc(r.title)}</strong><div class="tiny muted">By ${esc(r.createdBy || "Admin")}</div></td>
                ${fields.map((f) => `<td>${esc((r.values || {})[f.key] || "-")}</td>`).join("")}
                <td><span class="pill ${pillClass(r.status)}">${esc(r.status || "Active")}</span></td>
                <td><button class="btn btn-sm btn-danger" data-dyn-del="${esc(r.id)}">Del</button></td>
              </tr>
            `).join("") || `<tr><td colspan="${fields.length + 3}" class="muted">No records in ${esc(mod.title)} yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("addDynRecBtn").onclick = () => {
    openModal(`Add ${mod.title}`, `
      <form id="dynForm" class="form-stack">
        <label>Title * <input name="title" required /></label>
        ${fields.map((f) => {
          if (f.type === "DROPDOWN") {
            const opts = String(f.optionsCsv || "").split(",").map((x) => x.trim()).filter(Boolean);
            return `<label>${esc(f.label)} <select name="f_${esc(f.key)}">${opts.map((o) => `<option>${esc(o)}</option>`).join("")}</select></label>`;
          }
          const t = f.type === "NUMBER" ? "number" : f.type === "DATE" ? "date" : "text";
          return `<label>${esc(f.label)} ${f.required ? "*" : ""} <input type="${t}" name="f_${esc(f.key)}" ${f.required ? "required" : ""} /></label>`;
        }).join("")}
        <label>Status <select name="status"><option>Active</option><option>Pending</option><option>Completed</option></select></label>
        <div class="modal-actions">
          <button class="btn btn-outline" type="button" id="cancelDynBtn">Cancel</button>
          <button class="btn btn-primary" type="submit">Save Record</button>
        </div>
      </form>
    `, (root) => {
      root.querySelector("#cancelDynBtn").onclick = closeModal;
      root.querySelector("#dynForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const values = {};
        fields.forEach((f) => { values[f.key] = String(fd.get(`f_${f.key}`) || "").trim(); });
        await addDoc(collection(db, "users", state.user.uid, "dynamicRecords"), {
          userId: state.user.uid,
          moduleId: mod.id,
          title: String(fd.get("title")).trim(),
          status: String(fd.get("status") || "Active"),
          values,
          createdBy: state.user.displayName || state.user.email || "PC Admin",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAudit(mod.title, "ADDED", `Added record "${fd.get("title")}"`);
        showToast("Record added!");
        closeModal();
      };
    });
  };

  host.querySelectorAll("[data-dyn-del]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "users", state.user.uid, "dynamicRecords", b.dataset.dynDel));
      await logAudit(mod.title, "DELETED", `Deleted ${mod.title} record`);
      showToast("Record deleted");
    };
  });
}
