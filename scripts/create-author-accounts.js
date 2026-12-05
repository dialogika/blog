/**
 * Buat banyak akun login + data penulis sekaligus (batch).
 * =======================================================
 * Versi batch dari scripts/create-author-account.js untuk onboarding
 * beberapa penulis sekaligus, baik dari file JSON maupun dari koleksi
 * `authors` yang sudah ada di Firestore dialogika-blog.
 *
 * Butuh scripts/serviceAccountKey.json (project dialogika-blog).
 *
 * Contoh:
 *   node scripts/create-author-accounts.js --from-firestore --dry-run
 *   node scripts/create-author-accounts.js --from-firestore --access=editor
 *   node scripts/create-author-accounts.js --file=scripts/author-accounts.json
 *
 * Isi file JSON: array (atau { accounts: [...] }) berisi per akun:
 *   { name, email, role?, access?, photoURL?, bio?, password? }
 *   - role     = jabatan yang tampil di artikel (mis. "Content Writer")
 *   - access   = role blog di users/{uid}: admin | editor | contributor
 *
 * Opsi:
 *   --file=             path file daftar akun (default scripts/author-accounts.json)
 *   --from-firestore    ambil daftar dari koleksi `authors` (abaikan --file)
 *   --include-inactive  ikutkan penulis yang active:false (khusus --from-firestore)
 *   --access=           role blog default bila akun tidak menentukannya (default editor)
 *   --password=         password default bila akun & file tidak mengisi password
 *   --update-existing   setel ulang password akun lama (default: tidak ditimpa)
 *   --link-uid          pakai dokumen authors existing (dicari via email) agar UID tersambung
 *   --dry-run           hanya tampilkan rencana, tidak menulis apa pun
 *
 * Akun bersifat idempotent: email yang sudah ada akan dipakai ulang UID-nya.
 * Password hanya diset saat akun baru dibuat, atau saat akun lama + --update-existing.
 * Script ini tidak menyentuh atau mengubah firestore.rules.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const SERVICE_ACCOUNT = path.join(__dirname, "serviceAccountKey.json");
const DEFAULT_FILE = path.join(__dirname, "author-accounts.json");

const ACCESS_VALUES = ["admin", "editor", "contributor"];

function arg(name) {
  const found = process.argv.find((a) => a.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function loadAccounts(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File daftar akun tidak ditemukan: ${filePath}`);
  }
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const list = Array.isArray(raw)
    ? raw
    : raw && Array.isArray(raw.accounts)
      ? raw.accounts
      : null;
  if (!list) throw new Error("Format file harus array atau { accounts: [...] }.");
  return list;
}

async function loadAccountsFromFirestore(admin, options) {
  const snapshot = await admin.firestore().collection("authors").get();
  const accounts = [];
  snapshot.forEach((doc) => {
    const data = doc.data() || {};
    const name = String(data.name || data.displayName || "").trim();
    const email = String(data.email || "").trim();
    if (!name || !email) return;
    if (!options.includeInactive && data.active === false) return;
    accounts.push({
      name,
      email,
      role: data.role || "Penulis",
      access: options.access,
      photoURL: data.photoURL || "",
      bio: data.bio || "",
    });
  });
  return accounts;
}

function initAdmin() {
  const credentialPath =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    (fs.existsSync(SERVICE_ACCOUNT) ? SERVICE_ACCOUNT : "");
  if (!credentialPath) {
    console.error("scripts/serviceAccountKey.json tidak ditemukan.");
    process.exit(1);
  }
  const admin = require("firebase-admin");
  const serviceAccount = require(path.resolve(credentialPath));
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: serviceAccount.project_id || "dialogika-blog",
    });
  }
  return { admin, projectId: serviceAccount.project_id || "dialogika-blog" };
}

async function uniqueUsername(db, name, uid) {
  const base = (slugify(name).replace(/-/g, "_") || "user").slice(0, 24);
  let username =
    base.length >= 3 ? base : base + "_" + uid.slice(0, 4).toLowerCase();
  let n = 1;
  while ((await db.collection("usernames").doc(username).get()).exists) {
    username = `${base}_${++n}`;
  }
  return username;
}

/** Cari dokumen authors existing (slug nama, lalu via email) supaya tidak duplikat. */
async function resolveAuthorId(db, name, email) {
  const slug = slugify(name);
  if (slug) {
    const byId = await db.collection("authors").doc(slug).get();
    if (byId.exists) return slug;
  }
  const byEmail = await db
    .collection("authors")
    .where("email", "==", email)
    .limit(1)
    .get();
  if (!byEmail.empty) return byEmail.docs[0].id;
  return slug || email;
}

async function processAccount(admin, account, options) {
  const name = String(account.name || "").trim();
  const email = String(account.email || "").trim().toLowerCase();
  if (!name) throw new Error("name wajib diisi.");
  if (!email) throw new Error("email wajib diisi.");

  const access = String(account.access || options.access || "editor").trim();
  if (!ACCESS_VALUES.includes(access)) {
    throw new Error(`access "${access}" tidak valid (admin|editor|contributor).`);
  }

  const jobTitle = String(account.role || "Penulis").trim();
  const password = String(account.password || options.password || "");
  const photoURL = String(account.photoURL || "").trim();
  const bio = String(account.bio || "").trim();

  const db = admin.firestore();

  // 1. Akun Firebase Authentication (idempotent).
  let user;
  let created = false;
  try {
    user = await admin.auth().createUser({
      email,
      displayName: name,
      emailVerified: true,
      ...(password ? { password } : {}),
      ...(photoURL ? { photoURL } : {}),
    });
    created = true;
  } catch (error) {
    if (error.code === "auth/email-already-exists") {
      user = await admin.auth().getUserByEmail(email);
    } else {
      throw error;
    }
  }
  const uid = user.uid;

  // Password akun lama hanya ditimpa bila diminta eksplisit.
  let passwordUpdated = false;
  if (!created && password && options.updateExisting) {
    await admin.auth().updateUser(uid, { password });
    passwordUpdated = true;
  }

  // 2. Data penulis internal + profil publik.
  const authorId = options.linkUid
    ? await resolveAuthorId(db, name, email)
    : slugify(name) || uid;
  const publicProfile = {
    name,
    role: jobTitle,
    bio,
    photoURL: photoURL || user.photoURL || "",
    active: account.active !== false,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  await Promise.all([
    db
      .collection("authors")
      .doc(authorId)
      .set(Object.assign({ email, uid }, publicProfile), { merge: true }),
    db.collection("author_profiles").doc(authorId).set(publicProfile, { merge: true }),
  ]);

  // 3. Profil akses (role blog) supaya lolos firestore.rules.
  const userRef = db.collection("users").doc(uid);
  const existing = await userRef.get();
  let username = existing.exists ? existing.data().username || "" : "";
  if (!username) {
    username = await uniqueUsername(db, name, uid);
    await db.collection("usernames").doc(username).set({ uid });
  }
  const now = admin.firestore.FieldValue.serverTimestamp();
  await userRef.set(
    {
      username,
      displayName: name,
      photoURL: publicProfile.photoURL,
      bio: existing.exists ? existing.data().bio || "" : "",
      role: access,
      status: "active",
      ...(existing.exists ? {} : { createdAt: now }),
      updatedAt: now,
    },
    { merge: true }
  );

  return { name, email, uid, authorId, access, created, passwordUpdated };
}

function printPlan(accounts, source, fallbackAccess, fallbackPassword) {
  console.log(`[dry-run] ${accounts.length} akun dari ${source}`);
  accounts.forEach((a, i) => {
    const access = String(a.access || fallbackAccess).trim();
    const hasPassword = Boolean(a.password || fallbackPassword);
    console.log(
      `  ${i + 1}. ${a.name || "(tanpa nama)"} <${a.email || "(tanpa email)"}> ` +
        `→ ${access}${hasPassword ? " [password diset]" : " [tanpa password]"}`
    );
  });
}

async function main() {
  const filePath = path.resolve(arg("file") || DEFAULT_FILE);
  const fromFirestore = hasFlag("from-firestore");
  const options = {
    access: arg("access") || "editor",
    password: arg("password") || "",
    dryRun: hasFlag("dry-run"),
    includeInactive: hasFlag("include-inactive"),
    updateExisting: hasFlag("update-existing"),
    linkUid: hasFlag("link-uid"),
  };

  if (!ACCESS_VALUES.includes(options.access)) {
    console.error("--access harus admin, editor, atau contributor.");
    process.exit(1);
  }

  let admin = null;
  if (fromFirestore) {
    admin = initAdmin();
  }

  const accounts = fromFirestore
    ? await loadAccountsFromFirestore(admin.admin, options)
    : loadAccounts(filePath);

  if (!accounts.length) {
    console.error("Daftar akun kosong.");
    process.exit(1);
  }

  if (options.dryRun) {
    printPlan(
      accounts,
      fromFirestore ? "Firestore authors" : filePath,
      options.access,
      options.password
    );
    return;
  }

  if (!admin) admin = initAdmin();

  console.log(`Memproses ${accounts.length} akun (project: ${admin.projectId})…`);
  const results = [];
  for (const account of accounts) {
    try {
      const result = await processAccount(admin.admin, account, options);
      results.push({ ...result, ok: true });
      console.log(
        `  ✓ ${result.name} <${result.email}> → ${result.access}` +
          (result.created ? " (akun baru)" : " (akun lama dipakai ulang)") +
          (result.passwordUpdated ? " [password diperbarui]" : "")
      );
    } catch (error) {
      results.push({ name: account.name, email: account.email, ok: false, error: error.message });
      console.error(`  ✗ ${account.name || account.email || "(tanpa nama)"}: ${error.message}`);
    }
  }

  const ok = results.filter((r) => r.ok).length;
  console.log(`\nSelesai: ${ok}/${results.length} akun berhasil.`);
}

main().catch((error) => {
  console.error("Gagal:", error.message);
  process.exit(1);
});
