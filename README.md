# ABC School — PC & Web Admin Portal (Installable Desktop PWA)

A standalone **Desktop / Web School Admin Portal** for Windows, Mac, and Chromebook school owners.
It connects directly to the **exact same Firebase Google Account & Firestore Database** used by the Android School App (`app/`), Parent Portal (`parent-portal/`), and Super Admin Console (`super-admin-portal/`).

## Key Features
- **1-Click PC App Installation (PWA)**: Works in Google Chrome / Microsoft Edge on Windows, Mac & Chromebook. Click **Install App on PC** to add it to your Desktop / Start Menu.
- **Same Google Sign-In & Live Cloud Sync**: Any student, parent, fee, attendance, exam mark, card design, or audit log updated on PC appears immediately on Mobile (and vice versa).
- **Direct PC Printing & Save as PDF**: Print **Student ID Cards (Front & Back)**, **Admit Cards (Date Sheet)**, **Result Cards**, **Fee Receipts**, **Weekly Timetables**, **Audit Logs**, and **School Leaving Certificates** (with automatic student Inactive marking).
- **ImgBB + 10KB Compression Fallback**: Automatically uploads photos to ImgBB if configured in Super Admin, or compresses thumbnails under 10KB.
- **Live Dynamic Modules**: Automatically loads any custom modules published from the Super Admin Console without updating or reinstalling the portal.

## How to Host & Run
1. Deploy this folder (`school-admin-portal/`) to **Firebase Hosting**, Vercel, Netlify, GitHub Pages, or any HTTPS static host.
   - Example with Firebase Hosting (`firebase deploy --only hosting`) or local preview:
     ```bash
     npx serve school-admin-portal
     ```
2. Make sure your hosting domain (e.g., `your-school-portal.web.app` or `localhost`) is added under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In popup works smoothly.
3. Open the URL in **Chrome** or **Microsoft Edge** on Windows/Mac, click **Install PC App** (or the Install icon in the address bar), and sign in with your School Google Account.
