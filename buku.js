import * as T from "three";

/**
 * Perpustakaan Terbang: buku peserta terbang sambil mengepak.
 * Buku yang sudah dibaca terbang pergi dan hanya hilang di perangkat pembacanya
 * (dicatat di localStorage), pengguna lain tetap melihatnya.
 */
export function buatPerpustakaan(renderer, { onStatus, tenang = false } = {}) {
const scene = new T.Scene();
const D = 14, MAKS = 30;
const camera = new T.PerspectiveCamera(46, 1, 0.1, 100);
camera.position.z = D;
scene.add(new T.HemisphereLight("#fff1dc", "#54307a", 2.1));
const matahari = new T.DirectionalLight("#ffd9a0", 1.6);
matahari.position.set(4, 7, 9);
scene.add(matahari);

const KUNCI = "jbp-sudah-dibaca";
let sudah = new Set();
try { sudah = new Set(JSON.parse(localStorage.getItem(KUNCI)) || []); } catch {}
const simpan = () => { try { localStorage.setItem(KUNCI, JSON.stringify([...sudah])); } catch {} };
const kunci = m => m.id ? "id-" + m.id : (m.waktu || "") + "|" + m.username + "|" + (m.pesan || "").slice(0, 40);

// ---------- Gambar (tekstur) ----------
const tekstur = (w, h, gambar) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  gambar(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
};
const bungkus = (g, teks, lebar) => {
  const baris = [""];
  for (const kata of teks.split(" ")) {
    const coba = baris.at(-1) ? baris.at(-1) + " " + kata : kata;
    if (baris.at(-1) && g.measureText(coba).width > lebar) baris.push(kata);
    else baris[baris.length - 1] = coba;
  }
  return baris;
};
const kertas = (g, W, H) => {
  g.fillStyle = "#fff6e2"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "#d7ae62"; g.lineWidth = 6; g.strokeRect(22, 22, W - 44, H - 44);
};
const halamanPesan = m => tekstur(600, 840, (g, W, H) => {
  kertas(g, W, H);
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#562c7e";
  g.font = "400 58px Marcellus, serif";
  g.fillText("@" + m.username, W / 2, 100, W - 90);
  if (m.waktu) { g.fillStyle = "#7a5a8f"; g.font = "700 26px Nunito, sans-serif"; g.fillText(new Date(m.waktu).toLocaleDateString("id-ID", { dateStyle: "long" }), W / 2, 156); }
  g.fillStyle = "#2a0f45";
  const isi = m.pesan || "Sebuah momen untuk JBP";
  let px = 52, baris;
  do { g.font = `700 ${px}px Nunito, sans-serif`; baris = bungkus(g, isi, W - 96); px -= 2; }
  while (baris.length * (px + 2) * 1.34 > H - 250 && px > 24);
  const tinggi = (px + 2) * 1.34;
  baris.forEach((b, i) => g.fillText(b, W / 2, 470 + (i - (baris.length - 1) / 2) * tinggi, W - 96));
});
const halamanFoto = m => {
  const lukis = (img) => (g, W, H) => {
    kertas(g, W, H);
    g.textAlign = "center"; g.textBaseline = "middle";
    if (img) {
      const k = Math.min(520 / img.width, 720 / img.height), w = img.width * k, h = img.height * k;
      g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    } else {
      g.fillStyle = "#7b3fb0"; g.font = "400 66px Marcellus, serif";
      g.fillText(m.src ? "Memuat foto…" : "Pesan &", W / 2, H / 2 - 45);
      if (!m.src) g.fillText("Kesan", W / 2, H / 2 + 45);
    }
  };
  const t = tekstur(600, 840, lukis(null));
  if (m.src) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { lukis(img)(t.image.getContext("2d"), 600, 840); t.needsUpdate = true; };
    img.src = m.src;
  }
  return t;
};

// ---------- Buku ----------
const PW = 1, PH = 1.4;
const geoSampul = new T.BoxGeometry(PW, PH, .05), geoTumpuk = new T.BoxGeometry(PW - .07, PH - .09, .08);
const geoLembar = new T.PlaneGeometry(PW - .09, PH - .11), geoHias = new T.BoxGeometry(.72, 1.1, .012);
const geoPunggung = new T.BoxGeometry(.09, PH, .08), geoKena = new T.BoxGeometry(2 * PW + .3, PH + .3, .9);
const pasang = (geo, mat, x, y, z, induk) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); induk.add(m); return m; };
const WARNA = ["#7b3fb0", "#b5475f", "#2f7d68", "#c28a2c", "#3f5bb5", "#a04a8c"];
const matSampul = WARNA.map(c => new T.MeshStandardMaterial({ color: c, roughness: .55, metalness: .15, emissive: c, emissiveIntensity: .18 }));
const matEmas = new T.MeshStandardMaterial({ color: "#f7c95c", roughness: .3, metalness: .55, emissive: "#8a6216", emissiveIntensity: .5 });
const matTepi = new T.MeshStandardMaterial({ color: "#f3ddb0", roughness: .9 });
// halaman saat terbang: hanya garis-garis tulisan, isinya baru terlihat setelah diambil
const matLembar = new T.MeshStandardMaterial({ roughness: .9, emissive: "#fff0d0", emissiveIntensity: .22, map: tekstur(128, 180, g => {
  g.fillStyle = "#fff6e2"; g.fillRect(0, 0, 128, 180);
  g.fillStyle = "#b99c7c";
  for (let y = 22; y < 162; y += 12) g.fillRect(16, y, y % 48 === 10 ? 60 : 96, 3);
}) });
const matKena = new T.MeshBasicMaterial({ visible: false });

function buatBuku(m, i) {
  const akar = new T.Group();
  const sampul = matSampul[i % matSampul.length];
  // dua belahan buku berengsel di punggung; inilah yang mengepak
  const belahan = [-1, 1].map(s => {
    const g = new T.Group(); akar.add(g);
    pasang(geoSampul, sampul, s * PW / 2, 0, -.065, g);
    pasang(geoHias, matEmas, s * PW / 2, 0, -.09, g).scale.z = .5;
    pasang(geoTumpuk, matTepi, s * PW / 2, 0, -.005, g);
    pasang(geoLembar, matLembar, s * PW / 2, 0, .038, g);
    return g;
  });
  pasang(geoPunggung, matEmas, 0, 0, -.075, akar);
  // lembaran lepas yang ikut berkibar
  const lembar = [0, 1].map(() => {
    const g = new T.Group(); akar.add(g);
    pasang(geoLembar, matLembar, PW / 2, 0, .05, g).material = matLembar;
    return g;
  });
  // label nama di bawah buku
  const matNama = new T.SpriteMaterial({ map: tekstur(256, 64, g => {
    g.fillStyle = "rgba(34,13,58,.86)"; g.beginPath(); g.roundRect(4, 6, 248, 52, 26); g.fill();
    g.fillStyle = "#ffe9a8"; g.font = "800 32px Nunito, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("@" + m.username, 128, 34, 226);
  }) });
  const nama = new T.Sprite(matNama); scene.add(nama);
  const kena = pasang(geoKena, matKena, 0, 0, 0, akar);
  scene.add(akar);

  const acak = (a, b) => a + Math.random() * (b - a);
  const gel = () => ({ f: acak(.13, .3), f2: acak(.34, .6), p: acak(0, 6.3), p2: acak(0, 6.3) });
  const buku = { m, i, akar, belahan, lembar, nama, kena, x: gel(), y: gel(), z: gel(), k: gel(), fase: acak(0, 6.3), laju: acak(6.5, 9), p: 0, arah: 0, halaman: null, kunci: kunci(m), pergi: 0, masuk: 0 };
  kena.userData.buku = buku;
  return buku;
}

const bukaHalaman = b => {
  if (b.halaman) return;
  b.halaman = [halamanFoto(b.m), halamanPesan(b.m)].map((map, k) =>
    pasang(geoLembar, new T.MeshBasicMaterial({ map }), (k ? 1 : -1) * PW / 2, 0, .058, b.belahan[k]));
};
const tutupHalaman = b => {
  b.halaman?.forEach(h => { h.removeFromParent(); h.material.map.dispose(); h.material.dispose(); });
  b.halaman = null;
};
const redup = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshBasicMaterial({ color: "#12082a", transparent: true, opacity: 0, depthWrite: false }));
scene.add(redup);

let semua = [], daftar = [], dipilih = null, aktif = false, statusLama = "";

// Pemandangan desa di bawah buku-buku (bagian atas gambarnya transparan, menyatu dengan langit)
const matDesa = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 });
const desa = new T.Mesh(new T.PlaneGeometry(1, 1), matDesa);
desa.position.z = -8; desa.renderOrder = -10; desa.visible = false;
scene.add(desa);
new T.TextureLoader().load("aset/desa.webp", t => {
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  matDesa.map = t; matDesa.needsUpdate = true;
});
function aturDesa(dt, t2) {
  matDesa.opacity = Math.max(0, Math.min(1, matDesa.opacity + (aktif ? dt : -dt) * 2.5));
  desa.visible = !!matDesa.map && matDesa.opacity > .01;
  if (!desa.visible) return;
  const rasio = matDesa.map.image.width / matDesa.map.image.height;
  const hh = (D - desa.position.z) * t2, hw = hh * camera.aspect;
  const lebar = Math.max(2 * hh * .66 * rasio, 2 * hw * 1.02), tinggi = lebar / rasio;
  // di layar tegak gambarnya digeser pelan supaya seluruh desa kebagian terlihat
  const geser = (lebar - 2 * hw) / 2, f = .54 + (tenang ? 0 : .18 * Math.sin(waktu * .09));
  desa.scale.set(lebar, tinggi, 1);
  desa.position.set(Math.max(-geser, Math.min(geser, (.5 - f) * lebar)), -hh + tinggi / 2, desa.position.z);
}
const halus = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
const qa = new T.Quaternion(), qTerbang = new T.Quaternion(), qDepan = new T.Quaternion();
const posTerbang = new T.Vector3(), posBaca = new T.Vector3(), posKeluar = new T.Vector3();
const gelombang = (g, t) => .64 * Math.sin(g.f * t + g.p) + .36 * Math.sin(g.f2 * t + g.p2);
let waktu = Math.random() * 100;

function lapor() {
  const sisa = semua.filter(m => !sudah.has(kunci(m))).length;
  const s = { buka: !!dipilih && dipilih.arah > 0, sisa, total: semua.length };
  const cap = JSON.stringify(s);
  if (cap !== statusLama) { statusLama = cap; onStatus?.(s); }
}
const buang = b => {
  tutupHalaman(b); b.akar.removeFromParent(); b.nama.removeFromParent();
  b.nama.material.map.dispose(); b.nama.material.dispose();
};
// Isi langit dengan buku yang belum dibaca; yang sudah pergi diganti buku berikutnya
function susun() {
  const belum = semua.filter(m => !sudah.has(kunci(m)));
  const perlu = new Map(belum.slice(0, MAKS).map(m => [kunci(m), m]));
  daftar = daftar.filter(b => {
    if (b === dipilih || b.pergi) { perlu.delete(b.kunci); return true; }
    if (perlu.has(b.kunci)) { perlu.delete(b.kunci); return true; }
    buang(b); return false;
  });
  for (const m of perlu.values()) daftar.push(buatBuku(m, semua.indexOf(m)));
  lapor();
}
function ambil(b) {
  if (dipilih || !b || b.pergi) return;
  dipilih = b; b.arah = 1; bukaHalaman(b); lapor();
}
// Lepaskan: buku menutup halaman, terbang pergi, dan tidak muncul lagi di perangkat ini
function lepas() {
  if (!dipilih) return;
  const b = dipilih;
  dipilih = null;
  sudah.add(b.kunci); simpan();
  b.arah = 0; b.pergi = 1e-4;
  b.sisi = Math.random() < .5 ? -1 : 1;
  lapor();
}

const sinar = new T.Raycaster(), titik = new T.Vector2();
const arahkan = (x, y) => {
  titik.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2);
  scene.updateMatrixWorld();
  sinar.setFromCamera(titik, camera);
};
const yangBisa = () => daftar.filter(b => !b.pergi).map(b => b.kena);

function update(dt, diRak) {
  if (!diRak && aktif) lepas();     // pindah stasiun saat membaca = buku dilepas
  aktif = diRak;
  const terlihat = aktif || matDesa.opacity > .01 || daftar.some(b => b.pergi);
  if (!terlihat) { for (const b of daftar) b.masuk = 0; return false; }
  waktu += dt * (tenang ? .12 : 1);
  camera.aspect = innerWidth / Math.max(1, innerHeight);
  camera.updateProjectionMatrix();
  const t2 = Math.tan(T.MathUtils.degToRad(23));
  const hh = D * t2, hw = hh * camera.aspect;
  const skala = Math.max(.4, Math.min(.95, Math.sqrt(4 * hw * hh / (Math.max(1, daftar.length) * 7))));
  const jarak = Math.max((2.08 / .95) / (2 * t2 * camera.aspect), (PH / .68) / (2 * t2));
  posBaca.set(0, 0, D - jarak);
  aturDesa(dt, t2);

  let habis = false;
  for (const b of daftar) {
    b.akar.visible = aktif || b.pergi > 0;
    if (b.arah) b.p = Math.min(1, b.p + dt / (tenang ? .4 : 1.3));
    if (b.pergi) {
      b.pergi = Math.min(1, b.pergi + dt / (tenang ? .5 : 2));
      if (b.pergi === 1) habis = true;
    }
    b.masuk = Math.min(1, b.masuk + dt / (tenang ? .2 : 1.4));
    const gerak = halus(b.p);
    const ax = Math.max(.5, hw - 1.05 * skala), ay = Math.max(.5, hh - 2.3);
    b.fase += dt * b.laju * (tenang ? .25 : 1) * (b.pergi ? 1.5 : 1 - gerak);
    const kepak = Math.sin(b.fase);
    posTerbang.set(ax * gelombang(b.x, waktu), ay * gelombang(b.y, waktu) - .35 - kepak * .14 * skala, 2.6 * gelombang(b.z, waktu));
    // buku datang dari samping saat pengunjung tiba
    posTerbang.x += (b.i % 2 ? 1 : -1) * (hw * 2) * (1 - halus(b.masuk));
    const vx = b.x.f * .64 * Math.cos(b.x.f * waktu + b.x.p) + b.x.f2 * .36 * Math.cos(b.x.f2 * waktu + b.x.p2);
    qTerbang.setFromAxisAngle(Z, b.pergi ? -b.sisi * .45 : -vx * 1.5);
    qTerbang.multiply(qa.setFromAxisAngle(Y, .8 * gelombang(b.k, waktu)));
    qTerbang.multiply(qa.setFromAxisAngle(X, -Math.PI / 2 + .6 + .16 * Math.sin(waktu * b.k.f2 * 2 + b.k.p2)));

    let ukuran = T.MathUtils.lerp(skala, 1, gerak), lipat = gerak;
    if (b.pergi) {
      // terbang menjauh ke atas sampai keluar layar
      const q = halus(b.pergi);
      lipat = gerak * (1 - halus(b.pergi / .35));
      posKeluar.set(b.sisi * (hw + 3), hh + 3, -6);
      b.akar.position.lerpVectors(gerak > .5 ? posBaca : posTerbang, posKeluar, q * q);
      b.akar.position.y -= kepak * .18 * (1 - q);
      b.akar.quaternion.slerpQuaternions(qDepan, qTerbang, halus(b.pergi / .35));
      ukuran = T.MathUtils.lerp(gerak > .5 ? 1 : skala, .3, q);
    } else {
      b.akar.position.lerpVectors(posTerbang, posBaca, gerak);
      b.akar.quaternion.slerpQuaternions(qTerbang, qDepan, gerak);
    }
    b.akar.scale.setScalar(ukuran);
    const sudut = T.MathUtils.lerp(.3 + kepak * .72, .04, lipat);
    b.belahan[0].rotation.y = sudut; b.belahan[1].rotation.y = -sudut;
    b.lembar.forEach((l, k) => {
      l.visible = lipat < .5;
      l.rotation.y = -(Math.PI * (k ? .64 : .36) + Math.sin(b.fase * 1.6 + k * 2.4) * .3);
    });
    b.halaman?.forEach(h => h.visible = lipat > .3);
    b.nama.visible = aktif && b.p < .05 && !b.pergi;
    b.nama.position.copy(b.akar.position); b.nama.position.y -= .9 * skala;
    b.nama.scale.set(1.5 * skala, .375 * skala, 1);
  }
  if (habis) {
    daftar = daftar.filter(b => b.pergi < 1 || (buang(b), false));
    susun();
  }
  redup.position.z = D - jarak - .6;
  redup.material.opacity = .72 * halus((dipilih?.p || 0) / .6);
  redup.visible = redup.material.opacity > .01;
  return true;
}

return {
  isi(d) { semua = d; susun(); },
  update,
  gambar() {
    const pemetaan = renderer.toneMapping;
    renderer.toneMapping = T.NoToneMapping;   // warna halaman tetap asli
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, camera);
    renderer.autoClear = true;
    renderer.toneMapping = pemetaan;
  },
  ketuk(x, y) {
    arahkan(x, y);
    if (dipilih) { if (!sinar.intersectObject(dipilih.kena, false).length) lepas(); return; }
    const kena = sinar.intersectObjects(yangBisa(), false)[0];
    if (kena) ambil(kena.object.userData.buku);
  },
  diAtasBuku(x, y) { arahkan(x, y); return !dipilih && sinar.intersectObjects(yangBisa(), false).length > 0; },
  acak() { const a = daftar.filter(b => !b.pergi); ambil(a[Math.random() * a.length | 0]); },
  lepas,
  ulang() { sudah.clear(); simpan(); susun(); }
};
}
