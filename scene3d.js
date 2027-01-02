import * as T from "three";
import { buatPerpustakaan } from "./buku.js?v=4";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/**
 * Jember Book Party — 3D Garden World (Universal 10+1 Layer Pipeline)
 * 0. Stage, Scale & Camera        6. Custom Surface Shaders (Water, Sky, Runes, Wind)
 * 1. Macro FBM Displacement       7. Atmosphere, Fog & Volumetric God Rays
 * 2. Component-Based Hero Models  8. Twilight PMREM Environment & Lighting Rig
 * 3. GPU Instancing & Scatter     9. Secondary Motion (Bokeh Fireflies, Petals, Books)
 * 4. Procedural PBR Texture Sets  10. ACES Tone Mapping, Bloom & Color Grading
 * 5. Soft Shadows & Contact AO    +1. Papan pesan & Perpustakaan Terbang (buku bisa diklik)
 */
export async function initJBP3D({ canvas, jejak, filosofi, onProgress, onReady, onError }) {
  try {
    const tenang = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || innerWidth < 760;

    onProgress?.("Menyiapkan tipografi…");
    await Promise.race([
      Promise.all([document.fonts.load("40px Marcellus"), document.fonts.load("30px Nunito")]),
      new Promise(r => setTimeout(r, 2500))
    ]);

    // ------------------------------------------------------------------
    // LAYER 0: Stage, Scale & Renderer (1 unit = 1 meter)
    // ------------------------------------------------------------------
    const renderer = new T.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      powerPreference: "high-performance"
    });
    const maxPR = isMobile ? 1.35 : 1.75;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxPR));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = T.SRGBColorSpace;

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(46, 1, 0.15, 320);

    // Deterministic RNG + 2D Value Noise / FBM
    let seed = 1337;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const hash2 = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };
    const vnoise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy), b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    const fbm = (x, y, oct = 4) => {
      let val = 0, amp = 0.5, freq = 1;
      for (let i = 0; i < oct; i++) {
        val += amp * vnoise(x * freq, y * freq);
        freq *= 2.02;
        amp *= 0.5;
      }
      return val;
    };

    const makeCanvasTex = (w, h, drawFn, { srgb = true, repeat = null, aniso = 4 } = {}) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      drawFn(c.getContext("2d"), w, h);
      const t = new T.CanvasTexture(c);
      t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
      t.anisotropy = aniso;
      if (repeat) {
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.repeat.set(repeat[0], repeat[1]);
      }
      return t;
    };

    // ------------------------------------------------------------------
    // LAYER 4: Distinct Procedural PBR Texture Sets
    // ------------------------------------------------------------------
    onProgress?.("Meracik tekstur PBR…");

    // 1. Carved Plum Stone (albedo + bump + roughness)
    const stoneRepeat = [2, 2];
    const stoneMap = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#3f215e";
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 32) {
        const off = ((y / 32) % 2) * 32;
        for (let x = -32; x < W + 32; x += 64) {
          const shade = 52 + (rand() * 24) | 0;
          const b = 88 + (rand() * 28) | 0;
          g.fillStyle = `rgb(${shade}, ${shade * 0.54 | 0}, ${b})`;
          g.fillRect(x + off + 2, y + 2, 60, 28);
          g.fillStyle = `rgba(210,180,255,${0.03 + rand() * 0.05})`;
          g.fillRect(x + off + 2, y + 2, 60, 4);
        }
      }
      for (let i = 0; i < 3200; i++) {
        const v = rand() > 0.5 ? 255 : 0;
        g.fillStyle = `rgba(${v},${v},${v},${0.03 + rand() * 0.04})`;
        g.fillRect(rand() * W, rand() * H, 2, 2);
      }
    }, { srgb: true, repeat: stoneRepeat });

    const stoneBump = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#909090";
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 32) {
        const off = ((y / 32) % 2) * 32;
        g.fillStyle = "#262626";
        g.fillRect(0, y, W, 3);
        for (let x = -32; x < W + 32; x += 64) {
          g.fillStyle = "#282828";
          g.fillRect(x + off, y, 3, 32);
          const v = 135 + (rand() * 55) | 0;
          g.fillStyle = `rgba(${v},${v},${v},0.35)`;
          g.fillRect(x + off + 3, y + 3, 58, 26);
        }
      }
      for (let i = 0; i < 2400; i++) {
        const v = 80 + (rand() * 140) | 0;
        g.fillStyle = `rgba(${v},${v},${v},0.25)`;
        g.fillRect(rand() * W, rand() * H, 2, 2);
      }
    }, { srgb: false, repeat: stoneRepeat });

    const stoneRough = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#c8c8c8";
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 2200; i++) {
        const v = 155 + (rand() * 85) | 0;
        g.fillStyle = `rgba(${v},${v},${v},0.35)`;
        g.fillRect(rand() * W, rand() * H, 4 + rand() * 8, 3 + rand() * 6);
      }
    }, { srgb: false, repeat: stoneRepeat });

    // 2. Aged Timber Wood Grain
    const woodMap = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#5c3622";
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y++) {
        const wave = Math.sin(y * 0.08) * 10;
        const lum = (Math.sin(y * 0.45 + wave * 0.25) * 0.5 + 0.5);
        g.fillStyle = `rgba(${90 + lum * 45 | 0}, ${52 + lum * 28 | 0}, ${32 + lum * 18 | 0}, 0.55)`;
        g.fillRect(0, y, W, 1);
      }
      for (let i = 0; i < 1600; i++) {
        const v = rand() > 0.5 ? 160 : 30;
        g.fillStyle = `rgba(${v},${v * 0.65 | 0},${v * 0.4 | 0},0.1)`;
        g.fillRect(rand() * W, rand() * H, 12 + rand() * 28, 1);
      }
    }, { srgb: true, repeat: [1, 2] });

    const woodBump = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#808080";
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 2400; i++) {
        const v = 70 + (rand() * 120) | 0;
        g.fillStyle = `rgba(${v},${v},${v},0.4)`;
        g.fillRect(rand() * W, rand() * H, 10 + rand() * 34, 1);
      }
    }, { srgb: false, repeat: [1, 2] });

    // 3. Brushed Antique Gold / Brass
    const goldRough = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#484848";
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 2200; i++) {
        const v = 40 + (rand() * 90) | 0;
        g.fillStyle = `rgba(${v},${v},${v},0.3)`;
        g.fillRect(rand() * W, rand() * H, 18 + rand() * 40, 1);
      }
    }, { srgb: false, repeat: [2, 2] });

    // 4. Mossy Garden Earth
    // Tekstur sengaja terang: warna tanah sudah datang dari vertex color (kalau gelap dua-duanya jadi hitam)
    const groundMap = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#c4d6c4";
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 3800; i++) {
        const pick = rand();
        if (pick < 0.45) g.fillStyle = `rgba(150,196,152,${0.35 + rand() * 0.4})`;
        else if (pick < 0.78) g.fillStyle = `rgba(108,150,126,${0.3 + rand() * 0.35})`;
        else if (pick < 0.92) g.fillStyle = `rgba(164,140,196,${0.25 + rand() * 0.3})`;
        else g.fillStyle = `rgba(238,248,200,${0.35 + rand() * 0.35})`;
        const r = 2 + rand() * 7;
        g.fillRect(rand() * W, rand() * H, r, r);
      }
    }, { srgb: true, repeat: [12, 34] });

    const groundBump = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#7a7a7a";
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 4200; i++) {
        const v = 40 + (rand() * 175) | 0;
        g.fillStyle = `rgba(${v},${v},${v},0.35)`;
        const r = 1 + rand() * 5;
        g.fillRect(rand() * W, rand() * H, r, r);
      }
    }, { srgb: false, repeat: [12, 34] });

    // 5. Granular Corkboard
    const corkMap = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#9d6b3f";
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 5200; i++) {
        const shade = (rand() - 0.5) * 48;
        g.fillStyle = `rgb(${155 + shade | 0},${106 + shade * 0.8 | 0},${62 + shade * 0.6 | 0})`;
        const r = 1 + rand() * 3.5;
        g.fillRect(rand() * W, rand() * H, r, r);
      }
    }, { srgb: true, repeat: [2, 2] });

    // 6. Parchment Grain
    const paperMap = makeCanvasTex(256, 256, (g, W, H) => {
      g.fillStyle = "#f2e1be";
      g.fillRect(0, 0, W, H);
      const vg = g.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, W * 0.72);
      vg.addColorStop(0, "rgba(255,248,225,0)");
      vg.addColorStop(1, "rgba(155,112,58,0.28)");
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 1800; i++) {
        const v = rand() > 0.5 ? 255 : 140;
        g.fillStyle = `rgba(${v},${v * 0.88 | 0},${v * 0.7 | 0},0.12)`;
        g.fillRect(rand() * W, rand() * H, 1 + rand() * 4, 1);
      }
    }, { srgb: true });

    // Contact Shadow Radial Decal (Layer 5)
    const contactTex = makeCanvasTex(128, 128, (g, W, H) => {
      const grad = g.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W / 2);
      grad.addColorStop(0, "rgba(8,2,18,0.72)");
      grad.addColorStop(0.5, "rgba(10,3,22,0.34)");
      grad.addColorStop(1, "rgba(10,3,22,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
    }, { srgb: true });
    const contactMat = new T.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75
    });

    // Shared PBR Materials
    const matStone = new T.MeshStandardMaterial({
      color: "#d9c9f0",
      map: stoneMap,
      bumpMap: stoneBump,
      bumpScale: 0.04,
      roughnessMap: stoneRough,
      roughness: 0.9,
      metalness: 0.06
    });
    const matStoneTrim = new T.MeshStandardMaterial({
      color: "#57327d",
      bumpMap: stoneBump,
      bumpScale: 0.025,
      roughness: 0.62,
      metalness: 0.14
    });
    const matWood = new T.MeshStandardMaterial({
      color: "#b4825b",
      map: woodMap,
      bumpMap: woodBump,
      bumpScale: 0.03,
      roughness: 0.76,
      metalness: 0.04
    });
    const matGold = new T.MeshStandardMaterial({
      color: "#f2c65e",
      metalness: 0.92,
      roughness: 0.34,
      roughnessMap: goldRough,
      emissive: "#2f1e05",
      emissiveIntensity: 0.55
    });
    const matEmeraldTrim = new T.MeshStandardMaterial({
      color: "#225f4c",
      bumpMap: woodBump,
      bumpScale: 0.02,
      roughness: 0.52,
      metalness: 0.18
    });
    const matIron = new T.MeshStandardMaterial({
      color: "#262036",
      metalness: 0.78,
      roughness: 0.48
    });
    const matPaper = new T.MeshStandardMaterial({
      color: "#fff8e8",
      map: paperMap,
      roughness: 0.92,
      metalness: 0.0
    });
    const matCork = new T.MeshStandardMaterial({
      color: "#e6b98b",
      map: corkMap,
      bumpMap: corkMap,
      bumpScale: 0.04,
      roughness: 0.95
    });
    const matLampCore = new T.MeshBasicMaterial({
      color: new T.Color(2.9, 1.9, 0.85)
    });
    const matLampHalo = new T.MeshBasicMaterial({
      color: "#ffbe68",
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: T.AdditiveBlending
    });

    const addMesh = (geo, mat, x = 0, y = 0, z = 0, parent = scene, { cast = true, receive = true } = {}) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = receive;
      parent.add(m);
      return m;
    };
    const addBox = (w, h, d, mat, x = 0, y = 0, z = 0, parent = scene, r = 0.05) =>
      addMesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), mat, x, y, z, parent);
    const addContactShadow = (x, z, rx, rz = rx, parent = scene, y = 0.025) => {
      const d = new T.Mesh(new T.PlaneGeometry(rx * 2, rz * 2), contactMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, y, z);
      d.renderOrder = 1;
      parent.add(d);
      return d;
    };

    const texLoader = new T.TextureLoader();
    const loadImage = (url, w, h, x, y, z, parent, fallback, { transparent = false, alphaTest = 0, doubleSide = false, lit = false, emissiveMix = 0.28, onLoaded = null } = {}) => {
      const mat = lit
        ? new T.MeshStandardMaterial({
            color: "#fff5e1",
            roughness: 0.72,
            metalness: 0.05,
            transparent,
            alphaTest,
            side: doubleSide ? T.DoubleSide : T.FrontSide
          })
        : new T.MeshBasicMaterial({
            color: transparent ? "#ffffff" : "#fff5e1",
            transparent,
            alphaTest,
            side: doubleSide ? T.DoubleSide : T.FrontSide
          });
      if (transparent) mat.opacity = 0; // avoid solid white box before image loads

      const pl = new T.Mesh(new T.PlaneGeometry(w, h), mat);
      pl.position.set(x, y, z);
      pl.castShadow = false;
      pl.receiveShadow = lit;
      parent.add(pl);

      const apply = t => {
        t.colorSpace = T.SRGBColorSpace;
        t.anisotropy = 4;
        if (!transparent && t.image) {
          const a = t.image.width / t.image.height, b = w / h;
          t.repeat.set(Math.min(1, b / a), Math.min(1, a / b));
          t.offset.set((1 - t.repeat.x) / 2, (1 - t.repeat.y) / 2);
        }
        mat.map = t;
        if (lit) {
          mat.emissive = new T.Color("#fff0d4");
          mat.emissiveMap = t;
          mat.emissiveIntensity = emissiveMix;
        }
        mat.color.set("#ffffff");
        if (transparent) mat.opacity = 1;
        mat.needsUpdate = true;
        onLoaded?.(t, mat);
      };
      texLoader.load(url, apply, undefined, () => fallback && texLoader.load(fallback, apply));
      return pl;
    };

    // High-DPI Lit Parchment Plaques (readable + receives warm light)
    const makePlaque = (parts, w, h, x, y, z, parent, { bg = "#f6e7c6", fg = "#2a0f45", border = "#c99a45", emissiveStrength = 0.19, backFrame = false } = {}) => {
      const tex = makeCanvasTex(Math.round(w * 260), Math.round(h * 260), (g, W, H) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        // Subtle aged vignette on parchment
        const vg = g.createRadialGradient(W / 2, H / 2, W * 0.18, W / 2, H / 2, W * 0.7);
        vg.addColorStop(0, "rgba(255,250,235,0.08)");
        vg.addColorStop(1, "rgba(120,76,34,0.22)");
        g.fillStyle = vg;
        g.fillRect(0, 0, W, H);
        // Ornate double border
        g.strokeStyle = border;
        g.lineWidth = 10;
        g.strokeRect(14, 14, W - 28, H - 28);
        g.lineWidth = 3;
        g.strokeRect(26, 26, W - 52, H - 52);
        // Corner diamonds
        g.fillStyle = border;
        for (const [cx, cy] of [[26, 26], [W - 26, 26], [26, H - 26], [W - 26, H - 26]]) {
          g.beginPath();
          g.moveTo(cx, cy - 10); g.lineTo(cx + 10, cy);
          g.lineTo(cx, cy + 10); g.lineTo(cx - 10, cy);
          g.closePath(); g.fill();
        }
        g.textAlign = "center";
        g.textBaseline = "top";
        g.fillStyle = fg;
        let yy, skala = 1;
        const layout = (drawY) => {
          yy = 0;
          for (const [txt, px] of parts) {
            const f = px * skala;
            g.font = `${px > 42 ? "400" : "700"} ${f}px ${px > 42 ? "Marcellus" : "Nunito"}, serif`;
            let line = "";
            for (const word of String(txt).split(" ")) {
              if (line && g.measureText(line + " " + word).width > W - 88) {
                if (drawY) g.fillText(line, W / 2, drawY + yy);
                yy += f * 1.24;
                line = word;
              } else line += (line ? " " : "") + word;
            }
            if (drawY) g.fillText(line, W / 2, drawY + yy);
            yy += f * 1.24 + 10 * skala;
          }
        };
        layout(0);
        while (yy > H - 72 && skala > 0.48) { skala -= 0.04; layout(0); }
        layout((H - yy) / 2 + 6);
      }, { srgb: true });

      const mat = new T.MeshStandardMaterial({
        map: tex,
        emissive: new T.Color("#fff0d0"),
        emissiveMap: tex,
        emissiveIntensity: emissiveStrength,
        roughness: 0.88,
        metalness: 0.02
      });
      if (backFrame) {
        addBox(w + 0.14, h + 0.14, 0.08, matGold, x, y, z - 0.045, parent, 0.025);
      }
      const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z);
      m.castShadow = false;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // ------------------------------------------------------------------
    // LAYER 8: Twilight PMREM Environment Map & Lighting Rig
    // ------------------------------------------------------------------
    onProgress?.("Menyalakan langit senja…");

    const pmrem = new T.PMREMGenerator(renderer);
    const envScene = new T.Scene();
    const envDome = new T.Mesh(
      new T.SphereGeometry(20, 32, 20),
      new T.ShaderMaterial({
        side: T.BackSide,
        uniforms: {},
        vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vD;
          void main(){
            float y = vD.y;
            vec3 zenith = vec3(0.08, 0.03, 0.22);
            vec3 mid = vec3(0.32, 0.13, 0.50);
            vec3 horizon = vec3(1.15, 0.56, 0.44);
            vec3 ground = vec3(0.06, 0.12, 0.10);
            vec3 col = y > 0.0
              ? mix(horizon, mix(mid, zenith, smoothstep(0.12, 0.85, y)), smoothstep(0.0, 0.28, y))
              : mix(horizon * 0.45, ground, smoothstep(0.0, -0.35, y));
            float sunDir = max(0.0, dot(vD, normalize(vec3(0.28, 0.18, -0.92))));
            col += vec3(1.8, 1.05, 0.55) * pow(sunDir, 24.0);
            float moonDir = max(0.0, dot(vD, normalize(vec3(-0.35, 0.36, -0.85))));
            col += vec3(0.85, 0.78, 1.4) * pow(moonDir, 38.0);
            gl_FragColor = vec4(col, 1.0);
          }`
      })
    );
    envScene.add(envDome);
    const envRT = pmrem.fromScene(envScene, 0.035);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.85;
    pmrem.dispose();

    // Soft exponential depth fog matched to twilight sky horizon
    scene.fog = new T.FogExp2("#5f477c", 0.0155);

    const hemi = new T.HemisphereLight("#d1b8ff", "#255745", 1.48);
    scene.add(hemi);

    const keyLight = new T.DirectionalLight("#ffca8e", 2.65);
    keyLight.castShadow = true;
    const shadowSize = isMobile ? 1024 : 2048;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.035;
    Object.assign(keyLight.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 48 });
    scene.add(keyLight, keyLight.target);

    const rimLight = new T.DirectionalLight("#90b0ff", 1.15);
    rimLight.position.set(-7, 6, -12);
    scene.add(rimLight);

    // Pooled warm practical light that moves softly to hero focus
    const heroWarmLight = new T.PointLight("#ffc478", 5.5, 16, 1.5);
    heroWarmLight.position.set(0, 4.8, 3);
    scene.add(heroWarmLight);

    // Secondary accent light (shifts during Logo Emas/Ungu chapter reading!)
    const logoAccentLight = new T.PointLight("#f7c95c", 0, 14, 1.4);
    logoAccentLight.position.set(0, 3.6, -24.5);
    scene.add(logoAccentLight);

    // ------------------------------------------------------------------
    // LAYER 6 (Part A): Custom Twilight Sky Dome + Stars + Moon + Clouds
    // ------------------------------------------------------------------
    const skyGroup = new T.Group();
    scene.add(skyGroup);

    const skyMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uMoodShift: { value: 0 } // 0 = default dusk, >0 = richer violet magic
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uMoodShift;
        varying vec3 vDir;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        void main() {
          float y = clamp(vDir.y, -0.25, 1.0);
          vec3 zenith = mix(vec3(0.035, 0.015, 0.11), vec3(0.06, 0.02, 0.16), uMoodShift);
          vec3 upper = mix(vec3(0.14, 0.055, 0.31), vec3(0.24, 0.08, 0.44), uMoodShift);
          vec3 mid = mix(vec3(0.45, 0.17, 0.48), vec3(0.48, 0.20, 0.62), uMoodShift);
          vec3 horizon = mix(vec3(0.92, 0.49, 0.44), vec3(0.68, 0.34, 0.72), uMoodShift);
          vec3 below = vec3(0.09, 0.04, 0.18);

          vec3 col = horizon;
          col = mix(col, mid, smoothstep(0.0, 0.18, y));
          col = mix(col, upper, smoothstep(0.16, 0.42, y));
          col = mix(col, zenith, smoothstep(0.40, 0.88, y));
          if (y < 0.0) col = mix(horizon * 0.55, below, smoothstep(0.0, -0.18, y));

          // Soft warm sunset glow along -Z horizon
          float backGlow = max(0.0, dot(normalize(vec3(vDir.x, max(vDir.y, -0.05), vDir.z)), normalize(vec3(0.12, 0.08, -1.0))));
          col += vec3(0.75, 0.32, 0.22) * pow(backGlow, 5.0) * smoothstep(-0.08, 0.06, y);

          // Crisp anti-aliased pinpoint twinkling stars above horizon
          vec3 starScaled = vDir * 135.0;
          vec3 starCell = floor(starScaled);
          vec3 starLocal = fract(starScaled) - 0.5;
          float sr = hash(starCell);
          if (sr > 0.968 && y > 0.08) {
            vec3 jitter = vec3(hash(starCell + 1.3), hash(starCell + 2.7), hash(starCell + 4.1)) * 0.48 - 0.24;
            float d = length(starLocal - jitter);
            float pin = smoothstep(0.18, 0.02, d);
            float tw = 0.5 + 0.5 * sin(uTime * (2.2 + sr * 4.5) + sr * 110.0);
            float mask = smoothstep(0.08, 0.32, y);
            col += vec3(1.0, 0.95, 0.86) * pin * tw * mask * 1.55;
          }
          // Subtle milky lavender band
          float band = exp(-pow((vDir.x * 0.65 + vDir.y * 0.4 - 0.15) * 4.2, 2.0)) * smoothstep(0.1, 0.45, y);
          col += vec3(0.16, 0.09, 0.24) * band;

          gl_FragColor = vec4(col, 1.0);
        }`
    });
    const skyMesh = new T.Mesh(new T.SphereGeometry(230, 40, 24), skyMat);
    skyMesh.frustumCulled = false;
    skyGroup.add(skyMesh);

    // Illustrated crescent moon + soft radiant halo in the sky dome
    const moonHalo = new T.Mesh(
      new T.PlaneGeometry(54, 54),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: T.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `varying vec2 vUv; void main(){ float d = length(vUv-0.5)*2.0; float a = pow(max(0.0,1.0-d),3.2)*0.45; gl_FragColor=vec4(1.0,0.82,0.52,a); }`
      })
    );
    moonHalo.position.set(-22, 34, -155);
    skyGroup.add(moonHalo);

    const moonMesh = loadImage("aset/moon.webp", 22, 21.1, -22, 34, -154, skyGroup, null, {
      transparent: true,
      onLoaded: (_, m) => { m.fog = false; m.depthWrite = false; m.color.set(new T.Color(1.28, 1.15, 0.92)); }
    });

    // Parallax illustrated clouds drifting across the twilight horizon
    const clouds = [];
    const cloudDefs = [
      [-42, 24, -145, 36, 15, 0.22],
      [34, 29, -152, 42, 17.5, -0.18],
      [-6, 40, -162, 30, 12.5, 0.14],
      [58, 16, -138, 34, 14, -0.25],
      [-64, 14, -140, 32, 13.3, 0.20]
    ];
    for (const [cx, cy, cz, cw, ch, spd] of cloudDefs) {
      const cm = loadImage("aset/cloud.webp", cw, ch, cx, cy, cz, skyGroup, null, {
        transparent: true,
        onLoaded: (_, m) => { m.fog = false; m.depthWrite = false; m.opacity = 0.62; }
      });
      clouds.push({ mesh: cm, baseX: cx, speed: spd });
    }

    // ------------------------------------------------------------------
    // -------- Background berlapis (ilustrasi), menempel di kamera --------
    skyGroup.visible = false;
    scene.add(camera);
    const BG_D = 240;
    const bgGeo = new T.PlaneGeometry(1, 1);
    const bgVert = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
    // Kebalikan tone mapping ACES agar warna ilustrasi tetap sama seperti aslinya
    const bgUnACES = `
      vec3 unACES(vec3 c){
        mat3 mi = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
        mat3 mo = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
        vec3 y = clamp(inverse(mo) * c, 0.0, 0.96);
        vec3 a = 0.983729*y - 1.0, b = 0.432951*y - 0.0245786, k = 0.238081*y + 0.000090537;
        vec3 v = (-b - sqrt(b*b - 4.0*a*k)) / (2.0*a);
        return min(inverse(mi) * v * 0.6 / ${renderer.toneMappingExposure.toFixed(3)}, vec3(1.07));
      }`;
    const bgQuad = (material, order) => {
      const m = new T.Mesh(bgGeo, material);
      m.renderOrder = order; m.frustumCulled = false;
      camera.add(m);
      return m;
    };
    const bgSkyMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: {
        uHz: { value: 0.45 }, uT: { value: 0 }, uAsp: { value: 1 },
        c0: { value: new T.Color("#2d2556") }, c1: { value: new T.Color("#504581") }, c2: { value: new T.Color("#9373ab") },
        c3: { value: new T.Color("#d3a6bb") }, c4: { value: new T.Color("#efc6a6") }, c5: { value: new T.Color("#a57c9e") }
      },
      vertexShader: bgVert,
      fragmentShader: `
        uniform float uHz, uT, uAsp; uniform vec3 c0,c1,c2,c3,c4,c5; varying vec2 vUv;
        ${bgUnACES}
        void main(){
          float r = (1.0 - vUv.y) / uHz * 0.70;
          vec3 c = mix(c0, c1, smoothstep(0.0, 0.2, r));
          c = mix(c, c2, smoothstep(0.2, 0.4, r));
          c = mix(c, c3, smoothstep(0.4, 0.55, r));
          c = mix(c, c4, smoothstep(0.55, 0.68, r));
          c = mix(c, c5, smoothstep(0.72, 0.9, r));
          vec2 g = vec2(vUv.x * uAsp, vUv.y) * 38.0;
          float h = fract(sin(dot(floor(g), vec2(12.9898, 78.233))) * 43758.5453);
          float star = step(0.93, h) * smoothstep(0.09, 0.0, length(fract(g) - 0.5)) * (1.0 - smoothstep(0.15, 0.45, r));
          c += star * (0.5 + 0.35 * sin(uT * 2.0 + h * 90.0)) * vec3(1.0, 0.9, 0.7);
          gl_FragColor = vec4(unACES(c), 1.0);
        }`
    });
    const bgSky = bgQuad(bgSkyMat, -20);
    const bgLoader = new T.TextureLoader();
    const bgLayer = (name, order) => {
      const mat = new T.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false,
        uniforms: { map: { value: null } },
        vertexShader: bgVert,
        fragmentShader: `
          uniform sampler2D map; varying vec2 vUv;
          ${bgUnACES}
          void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.01) discard; gl_FragColor = vec4(unACES(t.rgb), t.a); }`
      });
      const mesh = bgQuad(mat, order);
      mesh.visible = false;
      bgLoader.load(`aset/bg-${name}.webp`, tex => {
        tex.colorSpace = T.SRGBColorSpace;
        mat.uniforms.map.value = tex;
        mesh.userData.ratio = tex.image.height / tex.image.width;
        mesh.visible = true;
      });
      return mesh;
    };
    // [lapisan, lebar, posisi atas (mengikuti referensi), sisi, ayunan]
    const bgItems = [
      [bgLayer("bulan", -19), 0.50, 0.071, "kiri", 0.002],
      [bgLayer("pulau-atas", -18), 0.286, 0.063, "kanan", 0.006],
      [bgLayer("kastil", -17), 0.59, 0.153, "kanan", 0.004],
      [bgLayer("pulau-kiri", -16), 0.437, 0.238, "kiri", 0.007],
      [bgLayer("pulau-kanan", -15), 0.47, 0.394, "kanan", 0.007]
    ];
    const bgGunung = bgLayer("gunung", -14);
    const updateBackdrop = (t, lookTarget) => {
      const W = innerWidth, H = Math.max(1, innerHeight);
      const halfH = BG_D * Math.tan(T.MathUtils.degToRad(camera.fov / 2)), halfW = halfH * camera.aspect;
      const dx = lookTarget.x - camera.position.x, dz = lookTarget.z - camera.position.z;
      const pitch = Math.atan2(camera.position.y - lookTarget.y, Math.hypot(dx, dz));
      const horizon = (1 - Math.tan(pitch) / Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / 2;
      const hz = T.MathUtils.clamp(horizon, 0.3, 0.6);
      const place = (m, x, y, w, h) => {
        m.scale.set(w / W * 2 * halfW, h / H * 2 * halfH, 1);
        m.position.set(((x + w / 2) / W * 2 - 1) * halfW, (1 - (y + h / 2) / H * 2) * halfH, -BG_D);
      };
      place(bgSky, 0, 0, W, H);
      bgSkyMat.uniforms.uHz.value = hz;
      bgSkyMat.uniforms.uT.value = t;
      bgSkyMat.uniforms.uAsp.value = camera.aspect;
      const unit = Math.min(W, H * 0.75);
      bgItems.forEach(([m, lebar, atas, sisi, ayun], i) => {
        const w = unit * lebar, h = w * (m.userData.ratio || 1);
        place(m, sisi === "kiri" ? 0 : W - w, atas * H * hz / 0.70 + Math.sin(t * 0.7 + i * 1.7) * ayun * H, w, h);
      });
      const gw = W * 1.06, gh = Math.min(gw * (bgGunung.userData.ratio || 0.7), H * 0.58);
      place(bgGunung, -W * 0.03, hz * H - gh * 0.39, gw, gh);
    };

    // LAYER 1: Macro FBM Noise Terrain & Chamfered Flagstone Path
    // ------------------------------------------------------------------
    onProgress?.("Membentuk kontur taman…");

    const pondCoords = [[-7.2, -20.5], [7.3, -64], [-7.2, -108]];
    const terrainGeo = new T.PlaneGeometry(88, 250, 100, 260);
    const tp = terrainGeo.attributes.position;
    const tColors = new Float32Array(tp.count * 3);
    const cLow = new T.Color("#2c6a58"), cMid = new T.Color("#4f9a68"), cHigh = new T.Color("#7a5aa8"), cPath = new T.Color("#6a5480");

    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i);
      const localY = tp.getY(i);
      const wz = -85 - localY; // after rotation.x = -PI/2, localY maps to -Z offset
      const pathClear = Math.min(1, Math.max(0, (Math.abs(x) - 3.6) / 6.5));
      let h = pathClear * (fbm(x * 0.08 + 5, wz * 0.055 + 9, 4) * 3.8 + Math.sin(x * 0.16) * 0.45);
      // Slight gentle ridges framing the horizon
      if (Math.abs(x) > 18) h += ((Math.abs(x) - 18) / 26) * 4.5 * fbm(x * 0.07, wz * 0.05, 3);
      // Carve sunken pond basins so water sits smoothly inside banks
      let pondMask = 0;
      for (const [px, pz] of pondCoords) {
        const dist = Math.hypot(x - px, wz - pz);
        if (dist < 5.2) {
          const k = 1 - dist / 5.2;
          const smooth = k * k * (3 - 2 * k);
          pondMask = Math.max(pondMask, smooth);
          h = h * (1 - smooth) - 0.55 * smooth;
        }
      }
      tp.setZ(i, h);
      const col = new T.Color();
      if (pathClear < 0.15) col.copy(cPath).lerp(cMid, pathClear / 0.15);
      else if (pondMask > 0.25) col.copy(cLow).lerp(cMid, 1 - pondMask);
      else col.copy(cMid).lerp(cHigh, Math.min(1, Math.max(0, (h - 1.1) / 3.2)));
      tColors[i * 3] = col.r;
      tColors[i * 3 + 1] = col.g;
      tColors[i * 3 + 2] = col.b;
    }
    terrainGeo.setAttribute("color", new T.BufferAttribute(tColors, 3));
    terrainGeo.computeVertexNormals();
    const terrainMat = new T.MeshStandardMaterial({
      vertexColors: true,
      map: groundMap,
      bumpMap: groundBump,
      bumpScale: 0.08,
      roughness: 0.94,
      metalness: 0.02
    });
    const terrainMesh = addMesh(terrainGeo, terrainMat, 0, 0, -85, scene, { cast: false, receive: true });
    terrainMesh.rotation.x = -Math.PI / 2;

    // Rumput, bunga, dan jamur bercahaya supaya lahan tidak kosong (instanced, ringan di HP)
    {
      const o = new T.Object3D();
      const tinggiTanah = (x, z) => {
        const clear = Math.min(1, Math.max(0, (Math.abs(x) - 3.6) / 6.5));
        let h = clear * (fbm(x * 0.08 + 5, z * 0.055 + 9, 4) * 3.8 + Math.sin(x * 0.16) * 0.45);
        if (Math.abs(x) > 18) h += ((Math.abs(x) - 18) / 26) * 4.5 * fbm(x * 0.07, z * 0.05, 3);
        return h;
      };
      const sebar = (geo, mat, jumlah, warna, y, min, max) => {
        const inst = new T.InstancedMesh(geo, mat, jumlah);
        for (let i = 0; i < jumlah; i++) {
          let x, z;
          do {
            x = (rand() < 0.5 ? -1 : 1) * (1.9 + Math.pow(rand(), 1.4) * 14);
            z = 8 - rand() * 188;
          } while (pondCoords.some(([px, pz]) => Math.hypot(x - px, z - pz) < 5));
          const k = min + rand() * (max - min);
          o.position.set(x, tinggiTanah(x, z) + y * k, z);
          o.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.25);
          o.scale.setScalar(k);
          o.updateMatrix();
          inst.setMatrixAt(i, o.matrix);
          inst.setColorAt(i, new T.Color(warna[i % warna.length]));
        }
        scene.add(inst);
      };
      const n = isMobile ? 1 : 1.6;
      sebar(new T.ConeGeometry(0.07, 0.42, 4), new T.MeshLambertMaterial({ color: "#ffffff", emissive: "#17402c" }),
        Math.round(2600 * n), ["#4fae72", "#79c98a", "#3d9470", "#8fd19a"], 0.18, 0.6, 1.5);
      sebar(new T.IcosahedronGeometry(0.08, 0), new T.MeshBasicMaterial({ color: "#ffffff" }),
        Math.round(520 * n), ["#f7c95c", "#e79ad6", "#bfa2ff", "#fff1d6"], 0.2, 0.6, 1.3);
      sebar(new T.SphereGeometry(0.17, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshBasicMaterial({ color: "#ffffff" }),
        Math.round(150 * n), ["#ff9ec4", "#8fe3e0", "#ffd27a"], 0.14, 0.7, 1.5);
    }

    // Chamfered flagstone walkway with mossy stone curbs (InstancedMesh)
    const stoneCount = 132;
    const flagGeo = new RoundedBoxGeometry(1.7, 0.14, 0.88, 2, 0.045);
    const flagMat = new T.MeshStandardMaterial({
      color: "#b79ec9",
      bumpMap: stoneBump,
      bumpScale: 0.03,
      roughness: 0.78,
      metalness: 0.06
    });
    const flagInst = new T.InstancedMesh(flagGeo, flagMat, stoneCount);
    flagInst.receiveShadow = flagInst.castShadow = true;
    const dummy = new T.Object3D();
    for (let i = 0; i < stoneCount; i++) {
      const z = 8 - i * 1.12;
      dummy.position.set((rand() - 0.5) * 0.28, 0.015 + (rand() - 0.5) * 0.02, z);
      dummy.rotation.set((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.18, (rand() - 0.5) * 0.02);
      dummy.scale.set(0.85 + rand() * 0.35, 1, 0.82 + rand() * 0.24);
      dummy.updateMatrix();
      flagInst.setMatrixAt(i, dummy.matrix);
      const tone = ["#8e73a8", "#a28ab8", "#7e6796", "#b29bc4"][i % 4];
      flagInst.setColorAt(i, new T.Color(tone));
    }
    scene.add(flagInst);

    // Subtle stone path edging curbs
    const curbGeo = new RoundedBoxGeometry(0.28, 0.16, 0.72, 2, 0.05);
    const curbInst = new T.InstancedMesh(curbGeo, matStoneTrim, 220);
    curbInst.receiveShadow = curbInst.castShadow = true;
    let ci = 0;
    for (let z = 6; z > -136 && ci < 220; z -= 1.35) {
      for (const side of [-1.45, 1.45]) {
        if (ci >= 220) break;
        dummy.position.set(side + (rand() - 0.5) * 0.14, 0.04, z + (rand() - 0.5) * 0.12);
        dummy.rotation.set(0, (rand() - 0.5) * 0.25, (rand() - 0.5) * 0.06);
        dummy.scale.set(0.85 + rand() * 0.4, 0.75 + rand() * 0.5, 0.85 + rand() * 0.35);
        dummy.updateMatrix();
        curbInst.setMatrixAt(ci++, dummy.matrix);
      }
    }
    scene.add(curbInst);

    // ------------------------------------------------------------------
    // LAYER 6 (Part B): Animated Twilight Water Shader + Shoreline Foam
    // ------------------------------------------------------------------
    const waterUniforms = {
      uTime: { value: 0 },
      uDeep: { value: new T.Color("#0b1830") },
      uShallow: { value: new T.Color("#1f4d62") },
      uSkyRefl: { value: new T.Color("#b47194") },
      uMoonCol: { value: new T.Color("#ffcf87") }
    };
    const waterMat = new T.ShaderMaterial({
      transparent: true,
      uniforms: waterUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorld;
        varying vec2 vUv;
        varying vec3 vNormalW;
        void main() {
          vUv = uv;
          vec3 p = position;
          float w1 = sin(p.x * 2.2 + uTime * 1.1) * 0.032;
          float w2 = cos(p.y * 2.8 - uTime * 1.35) * 0.026;
          float w3 = sin((p.x + p.y) * 4.2 + uTime * 1.9) * 0.012;
          p.z += w1 + w2 + w3;
          float dx = cos(p.x * 2.2 + uTime * 1.1) * 0.07 + cos((p.x + p.y) * 4.2 + uTime * 1.9) * 0.05;
          float dy = -sin(p.y * 2.8 - uTime * 1.35) * 0.07 + cos((p.x + p.y) * 4.2 + uTime * 1.9) * 0.05;
          vec3 n = normalize(vec3(-dx, -dy, 1.0));
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorld = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * n);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uSkyRefl;
        uniform vec3 uMoonCol;
        varying vec3 vWorld;
        varying vec2 vUv;
        varying vec3 vNormalW;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          vec3 V = normalize(cameraPosition - vWorld);
          vec3 N = normalize(vNormalW + vec3(
            sin(vWorld.x * 5.2 + uTime * 1.5) * 0.045,
            0.0,
            cos(vWorld.z * 5.8 - uTime * 1.2) * 0.045
          ));
          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
          vec3 baseCol = mix(uDeep, uShallow, smoothstep(0.05, 0.9, r));
          vec3 reflDir = reflect(-V, N);
          vec3 skyCol = mix(uSkyRefl, vec3(0.45, 0.25, 0.65), clamp(reflDir.y * 1.4, 0.0, 1.0));
          vec3 col = mix(baseCol, skyCol, clamp(fresnel * 0.85 + 0.14, 0.0, 1.0));
          // Specular moonlight & lantern shimmer
          vec3 L = normalize(vec3(-0.25, 0.42, -0.86));
          vec3 H = normalize(L + V);
          float spec = pow(max(0.0, dot(N, H)), 56.0);
          col += uMoonCol * spec * 1.65;
          // Shoreline foam rim
          float foamWave = 0.03 * sin(uTime * 2.1 + atan(vUv.y - 0.5, vUv.x - 0.5) * 8.0);
          float foam = smoothstep(0.84 + foamWave, 0.95 + foamWave, r);
          col = mix(col, vec3(0.88, 0.80, 0.95), foam * 0.48);
          float alpha = smoothstep(1.02, 0.90, r) * 0.94;
          gl_FragColor = vec4(col, alpha);
        }`
    });

    const pondGeo = new T.CircleGeometry(3.85, 56);
    const lilyMat = new T.MeshStandardMaterial({ color: "#2d6d4d", roughness: 0.62 });
    const lilyFlowerMat = new T.MeshStandardMaterial({ color: "#f6c9df", emissive: "#54223a", emissiveIntensity: 0.35, roughness: 0.5 });
    for (const [px, pz] of pondCoords) {
      const p = addMesh(pondGeo, waterMat, px, 0.09, pz, scene, { cast: false, receive: false });
      p.rotation.x = -Math.PI / 2;
      // Decorative ring of mossy boulders around pond bank
      for (let b = 0; b < 9; b++) {
        const ang = (b / 9) * Math.PI * 2 + rand() * 0.35;
        const br = 3.55 + rand() * 0.45;
        const rock = addMesh(
          new T.DodecahedronGeometry(0.28 + rand() * 0.25, 1),
          matStoneTrim,
          px + Math.cos(ang) * br,
          0.12,
          pz + Math.sin(ang) * br
        );
        rock.scale.set(1.2, 0.65, 0.9 + rand() * 0.4);
        rock.rotation.set(rand(), rand() * 3, rand());
      }
      // Subtle lily pads & blossoms floating
      for (let l = 0; l < 5; l++) {
        const ang = rand() * Math.PI * 2, lr = 0.7 + rand() * 2.1;
        const lx = px + Math.cos(ang) * lr, lz = pz + Math.sin(ang) * lr;
        const pad = addMesh(new T.CylinderGeometry(0.26, 0.26, 0.02, 14, 1, false, 0.3, Math.PI * 1.85), lilyMat, lx, 0.12, lz, scene, { cast: false, receive: true });
        pad.rotation.y = rand() * 6;
        if (l < 2) addMesh(new T.IcosahedronGeometry(0.09, 0), lilyFlowerMat, lx + 0.06, 0.18, lz, scene, { cast: false, receive: false });
      }
    }

    // ------------------------------------------------------------------
    // LAYER 3: GPU Instancing & Environmental Scatter (Trees, Wind Grass, Flowers, Lamps)
    // ------------------------------------------------------------------
    onProgress?.("Menumbuhkan taman mantra…");

    const windUniforms = { uTime: { value: 0 } };
    const attachWindShader = (mat, strength = 0.11, heightScale = 1.8) => {
      mat.onBeforeCompile = shader => {
        shader.uniforms.uTime = windUniforms.uTime;
        shader.vertexShader = "uniform float uTime;\n" + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           #ifdef USE_INSTANCING
             float instSeed = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.29;
           #else
             float instSeed = 0.0;
           #endif
           float swayFactor = clamp((position.y + 0.2) * ${heightScale.toFixed(2)}, 0.0, 1.0);
           transformed.x += sin(uTime * 1.55 + instSeed) * ${(strength).toFixed(3)} * swayFactor;
           transformed.z += cos(uTime * 1.25 + instSeed * 1.3) * ${(strength * 0.6).toFixed(3)} * swayFactor;`
        );
      };
      return mat;
    };

    const scatter = (geo, mat, count, placeFn, colors = null, { cast = false, receive = true } = {}) => {
      const m = new T.InstancedMesh(geo, mat, count);
      for (let i = 0; i < count; i++) {
        dummy.position.set(0, 0, 0);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.setScalar(0.75 + rand() * 0.65);
        placeFn(dummy, i);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        if (colors) m.setColorAt(i, new T.Color(colors[i % colors.length]));
      }
      m.castShadow = cast;
      m.receiveShadow = receive;
      scene.add(m);
      return m;
    };

    const sidePos = (minX, spread) => (rand() < 0.5 ? -1 : 1) * (minX + rand() * spread);
    const zRange = () => 10 - rand() * 165;
    const isNearPond = (x, z, pad = 3.9) => pondCoords.some(([px, pz]) => Math.hypot(x - px, z - pz) < pad);

    // Crossed curved grass tuft geometry + wind sway shader
    const bladeGeo = new T.ConeGeometry(0.055, 0.52, 3);
    bladeGeo.translate(0, 0.24, 0);
    const grassMat = attachWindShader(new T.MeshStandardMaterial({
      color: "#439464",
      roughness: 0.85,
      metalness: 0.02
    }), 0.09, 1.9);
    scatter(bladeGeo, grassMat, isMobile ? 1600 : 2800, (d) => {
      let x, z;
      for (let t = 0; t < 6; t++) {
        x = sidePos(1.55, 8.2);
        z = zRange();
        if (!isNearPond(x, z, 3.8)) break;
      }
      d.position.set(x, 0.02, z);
      d.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI * 2, (rand() - 0.5) * 0.28);
      d.scale.set(0.7 + rand() * 0.6, 0.55 + rand() * 1.15, 0.7 + rand() * 0.6);
    }, ["#347a52", "#479c68", "#2d6b4a", "#5f8c60"]);

    // Scattered enchanted blossoms
    scatter(
      new T.IcosahedronGeometry(0.11, 0),
      new T.MeshStandardMaterial({ color: "#ffffff", emissive: "#3a163d", emissiveIntensity: 0.42, roughness: 0.65 }),
      isMobile ? 420 : 750,
      d => {
        let x, z;
        for (let t = 0; t < 6; t++) {
          x = sidePos(1.75, 5.2);
          z = zRange();
          if (!isNearPond(x, z, 4.0)) break;
        }
        d.position.set(x, 0.24 + rand() * 0.14, z);
        d.scale.setScalar(0.65 + rand() * 0.9);
      },
      ["#f39ad0", "#fff1cf", "#c79af0", "#f7c95c"]
    );

    // Mossy small edge pebbles
    scatter(
      new T.DodecahedronGeometry(0.14, 0),
      matStoneTrim,
      190,
      d => {
        const x = sidePos(1.5, 4.0), z = zRange();
        d.position.set(x, 0.05, z);
        d.scale.set(0.7 + rand() * 0.9, 0.38 + rand() * 0.35, 0.7 + rand() * 0.8);
      },
      ["#6d5685", "#513f68", "#4d6b59"]
    );

    // Organic Multi-Crown Trees (avenue + distant silhouette ridge treeline)
    const treeList = [];
    for (let i = 0; i < 66; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (6.2 + rand() * 7.8);
      const z = 8 - i * 2.55;
      if (isNearPond(x, z, 4.4)) continue;
      treeList.push([x, z, 0.82 + rand() * 0.68]);
    }
    // Distant ridge silhouette trees
    for (let i = 0; i < 36; i++) {
      const side = i % 2 ? 1 : -1;
      treeList.push([side * (16 + rand() * 14), 12 - i * 4.8, 1.3 + rand() * 0.9]);
    }

    scatter(
      new T.CylinderGeometry(0.16, 0.34, 3.3, 8),
      matWood,
      treeList.length,
      (d, i) => {
        const [x, z, s] = treeList[i];
        d.position.set(x, 1.55 * s, z);
        d.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
        d.scale.setScalar(s);
        if (Math.abs(x) < 13 && i % 2 === 0) addContactShadow(x, z, 1.25 * s, 1.25 * s, scene, 0.04);
      },
      null,
      { cast: !isMobile, receive: true }
    );

    const canopyMat = attachWindShader(new T.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.86,
      flatShading: true
    }), 0.06, 0.6);
    scatter(
      new T.IcosahedronGeometry(1.38, 1),
      canopyMat,
      treeList.length * 4,
      (d, i) => {
        const [x, z, s] = treeList[(i / 4) | 0];
        const k = i % 4;
        const offsets = [
          [0, 3.85, 0, 1.05],
          [-0.85, 3.25, 0.45, 0.78],
          [0.82, 3.15, -0.38, 0.82],
          [0.12, 4.55, 0.25, 0.68]
        ][k];
        d.position.set(x + offsets[0] * s, offsets[1] * s, z + offsets[2] * s);
        d.scale.set(s * offsets[3] * 1.08, s * offsets[3] * 0.84, s * offsets[3]);
      },
      ["#2a6f50", "#4d2f7a", "#35805b", "#3c5e64", "#66408f"],
      { cast: !isMobile, receive: true }
    );

    // Ornate Wrought-Iron Garden Lampposts
    const makeLamppost = (x, z, parent = scene) => {
      const g = new T.Group();
      g.position.set(x, 0, z);
      parent.add(g);
      // Stepped stone plinth
      addBox(0.46, 0.22, 0.46, matStoneTrim, 0, 0.11, 0, g, 0.03);
      addMesh(new T.CylinderGeometry(0.11, 0.16, 0.36, 8), matIron, 0, 0.38, 0, g);
      // Shaft + brass collars
      addMesh(new T.CylinderGeometry(0.048, 0.075, 2.15, 10), matIron, 0, 1.55, 0, g);
      for (const y of [0.65, 1.75, 2.58]) {
        addMesh(new T.TorusGeometry(y > 2.5 ? 0.11 : 0.078, 0.022, 8, 18), matGold, 0, y, 0, g).rotation.x = Math.PI / 2;
      }
      // Lantern globe + filament core + cap + finial
      addMesh(new T.SphereGeometry(0.165, 14, 12), matLampCore, 0, 2.82, 0, g, { cast: false, receive: false });
      addMesh(new T.SphereGeometry(0.48, 14, 12), matLampHalo, 0, 2.82, 0, g, { cast: false, receive: false });
      addMesh(new T.ConeGeometry(0.28, 0.24, 6), matGold, 0, 3.06, 0, g);
      addMesh(new T.ConeGeometry(0.05, 0.2, 8), matGold, 0, 3.24, 0, g);
      addContactShadow(x, z, 0.58, 0.58, scene, 0.03);
    };
    for (let z = -6; z > -126; z -= 11) {
      makeLamppost(-3.55, z);
      makeLamppost(3.55, z);
    }

    // Taman setelah papan: pohon, semak, bangku, dan tiang lampu
    {
      const daun = ["#3f9a6a", "#6b46a8", "#4fae72", "#8a5cc2", "#c06aa8"]
        .map(c => new T.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true, emissive: c, emissiveIntensity: 0.12 }));
      const gumpal = new T.IcosahedronGeometry(1, 1);
      const titik = new T.IcosahedronGeometry(0.07, 0);
      const warnaBunga = ["#ffd27a", "#ff9ec4", "#fff1d6"].map(c => new T.MeshBasicMaterial({ color: c }));
      const bulatan = (mat, r, x, y, z, parent, pipih = 0.85) => {
        const m = addMesh(gumpal, mat, x, y, z, parent);
        m.scale.set(r, r * pipih, r);
        return m;
      };
      const semak = (x, z, k, i) => {
        const mat = daun[i % daun.length];
        bulatan(mat, 0.55 * k, x, 0.36 * k, z, scene);
        bulatan(mat, 0.4 * k, x - 0.48 * k, 0.24 * k, z + 0.14 * k, scene);
        bulatan(mat, 0.42 * k, x + 0.46 * k, 0.26 * k, z - 0.1 * k, scene);
        for (let j = 0; j < 7; j++) {
          addMesh(titik, warnaBunga[i % 3], x + (rand() - 0.5) * 1.3 * k, (0.5 + rand() * 0.3) * k, z + (0.15 + rand() * 0.35) * k, scene, { cast: false });
        }
      };
      const pohon = (x, z, k, i) => {
        addMesh(new T.CylinderGeometry(0.14 * k, 0.28 * k, 2.6 * k, 8), matWood, x, 1.3 * k, z, scene);
        const mat = daun[i % daun.length];
        bulatan(mat, 1.35 * k, x, 3.2 * k, z, scene);
        bulatan(mat, 0.95 * k, x - 0.95 * k, 2.65 * k, z + 0.35 * k, scene);
        bulatan(mat, 1.0 * k, x + 0.9 * k, 2.6 * k, z - 0.3 * k, scene);
        bulatan(mat, 0.85 * k, x + 0.1 * k, 4.15 * k, z + 0.2 * k, scene);
        addContactShadow(x, z, 1.3 * k, 1.3 * k, scene, 0.04);
      };
      const bangku = (x, z, arah) => {
        const g = new T.Group();
        g.position.set(x, 0, z);
        g.rotation.y = arah;
        g.scale.setScalar(1.15);
        scene.add(g);
        for (const dz of [-0.22, 0, 0.22]) addBox(1.7, 0.08, 0.19, matWood, 0, 0.52, dz, g, 0.02);
        for (const y of [0.82, 1.06]) addBox(1.7, 0.17, 0.07, matWood, 0, y, -0.36, g, 0.02);
        for (const sx of [-0.78, 0.78]) {
          addBox(0.09, 0.52, 0.09, matIron, sx, 0.26, 0.24, g, 0.02);
          addBox(0.09, 1.18, 0.09, matIron, sx, 0.59, -0.36, g, 0.02);
          addBox(0.1, 0.07, 0.72, matGold, sx, 0.74, -0.04, g, 0.02);
        }
        addContactShadow(x, z, 1.2, 0.8, scene, 0.03);
      };
      for (const z of [-151, -164, -176, -189]) { makeLamppost(-3.5, z); makeLamppost(3.5, z); }
      bangku(-2.7, -167, 0.5);
      bangku(2.8, -173, -0.55);
      [[-6.2, -158], [6.4, -163], [-5.4, -173], [5.6, -182], [-7, -188], [2.9, -194], [-3, -197], [8, -192]]
        .forEach(([x, z], i) => pohon(x, z, 0.85 + rand() * 0.35, i));
      [[-4.4, -148], [4.5, -150], [-4.7, -156], [4.3, -158], [-3.9, -162], [4.4, -168], [-4.2, -170], [-3.2, -181], [3.9, -178],
        [-5.2, -183], [4.2, -188], [-1.9, -190], [1.4, -186], [-6.5, -166], [6.6, -175]]
        .forEach(([x, z], i) => semak(x, z, 0.8 + rand() * 0.5, i));
    }

    // ------------------------------------------------------------------
    // LAYER 6 (Part C) & LAYER 7: Volumetric Light Shafts, Mist & Magic Rune Shader
    // ------------------------------------------------------------------
    const makeGodRay = (radiusTop, radiusBottom, height, colorHex, opacity = 0.14) => {
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: {
          uColor: { value: new T.Color(colorHex) },
          uOpacity: { value: opacity },
          uTime: { value: 0 }
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalV;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            vNormalV = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vNormalV;
          varying vec3 vViewPos;
          void main() {
            float fresnel = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.45);
            float vertFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
            float shimmer = 0.88 + 0.12 * sin(uTime * 0.9 + vUv.y * 5.0);
            float alpha = fresnel * vertFade * uOpacity * shimmer;
            gl_FragColor = vec4(uColor, alpha);
          }`
      });
      const mesh = new T.Mesh(new T.CylinderGeometry(radiusTop, radiusBottom, height, 28, 1, true), mat);
      mesh.renderOrder = 3;
      return mesh;
    };

    const makeRuneRing = (radius, colorHex = "#f7c95c") => {
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new T.Color(colorHex) },
          uBoost: { value: 1.0 }
        },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          uniform float uBoost;
          varying vec2 vUv;
          void main() {
            vec2 c = (vUv - 0.5) * 2.0;
            float r = length(c);
            float ang = atan(c.y, c.x);
            float outer = smoothstep(0.95, 0.92, r) * smoothstep(0.84, 0.87, r);
            float inner = smoothstep(0.76, 0.73, r) * smoothstep(0.67, 0.70, r);
            float dashes = smoothstep(0.15, 0.45, sin(ang * 16.0 + uTime * 0.55));
            float ticks = smoothstep(0.55, 0.85, sin(ang * 32.0 - uTime * 0.35));
            float glow = (outer * (0.45 + 0.55 * dashes) + inner * (0.25 + 0.75 * ticks));
            float soft = smoothstep(1.0, 0.3, r) * 0.14;
            float pulse = 0.82 + 0.18 * sin(uTime * 2.0);
            gl_FragColor = vec4(uColor * (1.25 * uBoost), (glow * 0.78 + soft) * pulse);
          }`
      });
      const m = new T.Mesh(new T.PlaneGeometry(radius * 2, radius * 2), mat);
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 2;
      return m;
    };

    // Soft drifting ground mist planes along garden avenue
    const mistTex = makeCanvasTex(256, 256, (g, W, H) => {
      const gr = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W / 2);
      gr.addColorStop(0, "rgba(182,135,220,0.34)");
      gr.addColorStop(0.55, "rgba(128,82,175,0.14)");
      gr.addColorStop(1, "rgba(80,40,120,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }, { srgb: true });
    const mistMat = new T.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0.32 });
    const mistPlanes = [];
    for (let z = -10; z > -135; z -= 18) {
      const mp = new T.Mesh(new T.PlaneGeometry(22, 14), mistMat);
      mp.rotation.x = -Math.PI / 2;
      mp.position.set((rand() - 0.5) * 8, 0.32 + rand() * 0.25, z);
      scene.add(mp);
      mistPlanes.push({ mesh: mp, baseX: mp.position.x, phase: rand() * 6 });
    }

    // ------------------------------------------------------------------
    // LAYER 2: Component-Based Hero Stations
    // ------------------------------------------------------------------
    onProgress?.("Membangun gerbang & panggung 3D…");

    const stations = [];
    const makeGroup = z => {
      const g = new T.Group();
      g.position.z = z;
      scene.add(g);
      stations.push(g);
      return g;
    };
    const stops = [];
    const addStop = (p, t, l, mp = p, mt = t) => stops.push({ p: new T.Vector3(...p), t: new T.Vector3(...t), mp: new T.Vector3(...mp), mt: new T.Vector3(...mt), l });
    const godRays = [];
    const runes = [];

    // -------- 1. GRAND ARCHWAY GATE (Pintu) --------
    const P = makeGroup(0);
    const gateW = 1.68, gateH = 3.45;
    // Main sculpted stone wall with arch opening
    const wallShape = new T.Shape([[-14, 0], [14, 0], [14, 13.5], [-14, 13.5]].map(a => new T.Vector2(...a)));
    const archHole = new T.Path();
    archHole.moveTo(-gateW, 0);
    archHole.lineTo(-gateW, gateH);
    archHole.absarc(0, gateH, gateW, Math.PI, 0, true);
    archHole.lineTo(gateW, 0);
    wallShape.holes.push(archHole);
    addMesh(new T.ExtrudeGeometry(wallShape, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 40 }), matStone, 0, 0, -0.72, P);

    // Molded emerald-purple pilasters & stepped plinth bases flanking gate
    for (const s of [-1, 1]) {
      addBox(0.86, 0.48, 1.16, matStoneTrim, s * (gateW + 0.42), 0.24, -0.32, P, 0.05);
      addBox(0.62, 3.65, 0.92, matEmeraldTrim, s * (gateW + 0.42), 2.22, -0.32, P, 0.05);
      addBox(0.84, 0.24, 1.1, matGold, s * (gateW + 0.42), 4.02, -0.32, P, 0.04);
      // Hanging lantern bracket beside arch
      addBox(0.45, 0.06, 0.06, matIron, s * (gateW + 0.92), 3.3, 0.25, P, 0.01);
      addMesh(new T.SphereGeometry(0.14, 12, 10), matLampCore, s * (gateW + 1.1), 3.08, 0.25, P, { cast: false });
      addMesh(new T.SphereGeometry(0.42, 12, 10), matLampHalo, s * (gateW + 1.1), 3.08, 0.25, P, { cast: false });
      addMesh(new T.ConeGeometry(0.22, 0.16, 6), matGold, s * (gateW + 1.1), 3.25, 0.25, P);
      addContactShadow(s * (gateW + 0.42), -0.25, 1.15, 0.85, P, 0.04);
    }
    // Layered gold archway & sculpted keystone
    addMesh(new T.TorusGeometry(gateW + 0.12, 0.15, 12, 56, Math.PI), matGold, 0, gateH, 0.06, P);
    addMesh(new T.TorusGeometry(gateW + 0.36, 0.06, 10, 56, Math.PI), matEmeraldTrim, 0, gateH, 0.12, P);
    addBox(0.56, 0.72, 0.34, matGold, 0, gateH + gateW + 0.16, 0.14, P, 0.06);

    // Ornate illustrated botanical root flourishes framing the arch
    loadImage("aset/roots.webp", 3.6, 1.5, -2.55, 0.82, 0.16, P, null, { transparent: true, lit: true, emissiveMix: 0.25 });
    const rootR = loadImage("aset/roots.webp", 3.6, 1.5, 2.55, 0.82, 0.16, P, null, { transparent: true, lit: true, emissiveMix: 0.25 });
    rootR.scale.x = -1;
    // Compass star emblem crest crowning the gate keystone (clear gap below signboard)
    loadImage("aset/compas.webp", 1.2, 1.02, 0, gateH + gateW + 0.18, 0.36, P, null, { transparent: true, lit: false });

    // Arched-shape wooden door leaves (matching illustration curve — zero box poke-through!)
    const doorLeaves = [["kiri", -1], ["kanan", 1]].map(([name, side]) => {
      const g = new T.Group();
      g.position.set(side * gateW, 0, -0.05);
      P.add(g);
      // Half-arch backing shape matched to hinge pivot
      const ds = new T.Shape();
      if (side < 0) {
        ds.moveTo(0, 0);
        ds.lineTo(gateW - 0.02, 0);
        ds.lineTo(gateW - 0.02, gateH + gateW - 0.02);
        ds.absarc(gateW - 0.02, gateH, gateW - 0.02, Math.PI / 2, Math.PI, false);
        ds.lineTo(0, 0);
      } else {
        ds.moveTo(0, 0);
        ds.lineTo(-(gateW - 0.02), 0);
        ds.lineTo(-(gateW - 0.02), gateH + gateW - 0.02);
        ds.absarc(-(gateW - 0.02), gateH, gateW - 0.02, Math.PI / 2, 0, true);
        ds.lineTo(0, 0);
      }
      const backing = addMesh(new T.ExtrudeGeometry(ds, { depth: 0.14, bevelEnabled: false, curveSegments: 32 }), matWood, 0, 0, -0.14, g);
      backing.castShadow = backing.receiveShadow = true;
      loadImage(`aset/pintu-${name}.webp`, gateW, gateH + gateW, -side * gateW / 2, (gateH + gateW) / 2, 0.025, g, null, {
        transparent: true,
        alphaTest: 0.35,
        lit: true,
        emissiveMix: 0.22
      });
      return g;
    });

    makePlaque([["Diantara Mantra dan Lembaran Kisah", 62], ["Ketuk Masuk atau gulir untuk membuka pintu", 34]], 4.4, 1.34, 0, 6.65, 0.24, P, { backFrame: true });
    // Threshold magic rune + diagonal god ray pouring through gate
    const gateRune = makeRuneRing(2.45, "#f7c95c");
    gateRune.position.set(0, 0.05, 1.45);
    P.add(gateRune); runes.push(gateRune);
    const gateRay = makeGodRay(1.4, 4.4, 11.5, "#ffd08a", 0.13);
    gateRay.position.set(0.6, 5.2, -1.8);
    gateRay.rotation.set(0.55, 0, -0.18);
    P.add(gateRay); godRays.push(gateRay);
    addStop([0, 3.65, 13.0], [0, 3.7, 0], "Pintu");

    // -------- 2. PROFIL: ORNATE GIANT STORYBOOK --------
    const B = makeGroup(-14);
    addMesh(new T.CylinderGeometry(2.3, 2.7, 0.32, 8), matStoneTrim, 0, 0.16, 0, B);
    addMesh(new T.TorusGeometry(2.35, 0.055, 8, 48), matGold, 0, 0.34, 0, B).rotation.x = Math.PI / 2;
    addBox(1.15, 1.18, 1.05, matWood, 0, 0.9, 0, B, 0.06);
    addBox(1.38, 0.16, 1.28, matGold, 0, 1.54, 0, B, 0.04);
    addContactShadow(0, 0, 3.2, 2.8, B, 0.04);

    // Book spine with golden ribs
    addBox(0.32, 3.12, 0.32, matGold, 0, 2.85, -0.18, B, 0.06);
    for (const y of [1.85, 2.45, 3.05, 3.65, 4.05]) {
      addBox(0.38, 0.08, 0.38, matGold, 0, y, -0.18, B, 0.02);
    }
    for (const side of [-1, 1]) {
      const h = new T.Group();
      h.position.set(0, 2.85, -0.02);
      h.rotation.y = -side * 0.24;
      B.add(h);
      addBox(2.45, 3.1, 0.15, matStoneTrim, side * 1.22, 0, -0.17, h, 0.04);
      // Brass corner clasps
      for (const cy of [-1.42, 1.42]) {
        addBox(0.28, 0.28, 0.19, matGold, side * 2.34, cy, -0.15, h, 0.02);
      }
      // Layered parchment page block
      addBox(2.26, 2.88, 0.22, matPaper, side * 1.14, 0, 0, h, 0.03);
      makePlaque(
        side < 0
          ? [["Jember Book Party", 64], ["Komunitas literasi Jember, bagian dari Indonesia Book Party sejak Januari 2024.", 35], ["Ruang untuk membaca, bercerita, berkarya, dan berkolaborasi.", 35]]
          : [["3 tahun bersama", 58], ["18 komunitas di LITERAYA", 37], ["50 peserta bahasa isyarat", 37], ["20 hari 5 AM Habit", 37]],
        2.06, 2.66, side * 1.14, 0, 0.12, h,
        { emissiveStrength: 0.28 }
      );
    }
    // Framed hero group photo floating above with brass halo
    addBox(4.05, 2.38, 0.16, matGold, 0, 5.85, -0.45, B, 0.06);
    addBox(3.86, 2.18, 0.18, matStoneTrim, 0, 5.85, -0.43, B, 0.04);
    loadImage("aset/hero.webp", 3.68, 2.04, 0, 5.85, -0.32, B, null, { lit: true, emissiveMix: 0.36 });
    const bookRay = makeGodRay(1.1, 3.6, 10, "#ffd8a0", 0.09);
    bookRay.position.set(0.3, 5.5, 0.4);
    bookRay.rotation.set(0.18, 0, -0.14);
    B.add(bookRay); godRays.push(bookRay);
    const bookRune = makeRuneRing(2.9, "#c79af0");
    bookRune.position.set(0, 0.06, 0);
    B.add(bookRune); runes.push(bookRune);
    addStop([0, 4.15, -4.4], [0, 3.85, -14], "Profil");

    // -------- 3. FILOSOFI LOGO: ASTROLABE PBR RELIEF SHRINE (1 SINGLE STOP!) --------
    const L = makeGroup(-44);
    // Two-tiered octagonal carved stone pedestal
    addMesh(new T.CylinderGeometry(2.15, 2.55, 0.42, 8), matStone, 0, 0.21, 0, L);
    addMesh(new T.CylinderGeometry(1.52, 1.82, 0.56, 8), matStoneTrim, 0, 0.68, 0, L);
    addMesh(new T.TorusGeometry(1.56, 0.075, 10, 48), matGold, 0, 0.98, 0, L).rotation.x = Math.PI / 2;
    addMesh(new T.TorusGeometry(2.2, 0.055, 10, 48), matGold, 0, 0.44, 0, L).rotation.x = Math.PI / 2;
    addContactShadow(0, 0, 3.1, 3.1, L, 0.04);

    // Magic rune ring on shrine floor (responds to active chapter Emas/Ungu!)
    const logoRune = makeRuneRing(2.85, "#f7c95c");
    logoRune.position.set(0, 0.06, 0);
    L.add(logoRune); runes.push(logoRune);

    // Counter-rotating brass astrolabe rings around the floating emblem
    const astrolabeOuter = new T.Mesh(new T.TorusGeometry(2.25, 0.042, 12, 84), matGold);
    astrolabeOuter.position.y = 3.6;
    L.add(astrolabeOuter);
    const astrolabeInner = new T.Mesh(new T.TorusGeometry(1.88, 0.032, 10, 72), matGold);
    astrolabeInner.position.y = 3.6;
    L.add(astrolabeInner);
    // Soft subtle halo disc behind emblem so silhouettes stay crisp over any backdrop
    const logoBacking = new T.Mesh(
      new T.CircleGeometry(2.1, 48),
      new T.MeshBasicMaterial({ color: "#1c0a33", transparent: true, opacity: 0.42, depthWrite: false })
    );
    logoBacking.position.set(0, 3.6, -0.52);
    L.add(logoBacking);
    const compassHalo = loadImage("aset/compas.webp", 3.55, 3.04, 0, 3.6, -0.45, L, null, {
      transparent: true,
      onLoaded: (_, m) => { m.opacity = 0.28; m.depthWrite = false; }
    });

    // Volumetric shrine spotlight cone
    const logoRay = makeGodRay(0.95, 3.2, 9.5, "#ffe09a", 0.14);
    logoRay.position.set(0, 5.1, 0.1);
    L.add(logoRay); godRays.push(logoRay);

    // 4-layer PBR relief emblem (j, b, p, 3) with proper extruded depth + NO setTimeout!
    const logoGroup = new T.Group();
    logoGroup.position.y = 3.6;
    L.add(logoGroup);

    const kepingKeys = ["j", "b", "p", "3"];
    const kepingEntries = kepingKeys.map((key, idx) => {
      const g = new T.Group();
      logoGroup.add(g);
      const isPurple = key === "3";
      const frontColor = isPurple ? "#d9b8ff" : "#ffdf82";
      const sideColor = isPurple ? "#7243a8" : "#9c6e18";
      const sideMat = new T.MeshStandardMaterial({
        color: sideColor,
        metalness: isPurple ? 0.25 : 0.9,
        roughness: isPurple ? 0.55 : 0.36,
        transparent: true,
        alphaTest: 0.35,
        opacity: 0
      });
      const frontMat = new T.MeshStandardMaterial({
        color: frontColor,
        emissive: new T.Color(isPurple ? "#7b45c7" : "#c88a1e"),
        emissiveIntensity: 0.38,
        metalness: isPurple ? 0.2 : 0.88,
        roughness: isPurple ? 0.42 : 0.26,
        transparent: true,
        alphaTest: 0.35,
        opacity: 0
      });
      const slices = [];
      const frontPlane = new T.Mesh(new T.PlaneGeometry(2.55, 3.23), frontMat);
      frontPlane.position.z = 0.22;
      g.add(frontPlane);
      for (let s = 1; s < 8; s++) {
        const sm = new T.Mesh(new T.PlaneGeometry(2.55, 3.23), sideMat);
        sm.position.z = 0.22 - s * 0.028;
        g.add(sm);
        slices.push(sm);
      }
      texLoader.load(`aset/logo-${key}.webp`, tex => {
        tex.colorSpace = T.SRGBColorSpace;
        tex.anisotropy = 4;
        frontMat.map = tex;
        frontMat.emissiveMap = tex;
        frontMat.opacity = 1;
        frontMat.needsUpdate = true;
        sideMat.map = tex;
        sideMat.opacity = 1;
        sideMat.needsUpdate = true;
      });
      return { key, idx, group: g, frontMat, sideMat, targetZ: 0, targetOpacity: 1, targetEmissive: 0.38 };
    });

    // Logo asli JBP: 4 lapisan di altar yang sama, tampil sebelum logo anniversary
    const A = L.clone();
    A.position.z = -28;
    A.remove(A.children[L.children.indexOf(logoGroup)]);
    const cincinA = [astrolabeOuter, astrolabeInner].map(c => A.children[L.children.indexOf(c)]);
    scene.add(A);
    stations.push(A);
    const asliGroup = new T.Group();
    asliGroup.position.y = 3.6;
    A.add(asliGroup);
    const asli = ["pohon", "buku", "akar", "jbp"].map((nama, i) => {
      const g = new T.Group();
      asliGroup.add(g);
      // Irisan bertumpuk = tebal 3D seperti logo anniversary (depan terang, sisi lebih gelap)
      const depan = new T.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.3, metalness: 0.25, roughness: 0.34, transparent: true, alphaTest: 0.1, visible: false });
      const sisi = new T.MeshStandardMaterial({ color: "#a8873a", emissive: "#3a2c08", emissiveIntensity: 0.25, metalness: 0.6, roughness: 0.4, transparent: true, alphaTest: 0.1, visible: false });
      const geo = new T.PlaneGeometry(3.3, 3.06);
      const muka = [0, 0.2, 0.1, 0.46][i]; // pohon paling belakang, JBP paling depan
      const tebal = i === 3 ? 10 : 4, jarak = i === 3 ? 0.03 : 0.016; // daun & akar halus: tipis saja agar tidak menggumpal
      for (let s = 0; s < tebal; s++) {
        const plane = new T.Mesh(geo, s ? sisi : depan);
        plane.position.z = muka - s * jarak;
        g.add(plane);
      }
      const mats = [depan, sisi];
      texLoader.load(`aset/asli-${nama}.webp`, tex => {
        tex.colorSpace = T.SRGBColorSpace;
        mats.forEach(m => { m.map = tex; m.visible = true; m.needsUpdate = true; });
        depan.emissiveMap = tex;
      });
      return { g, mats, z: 0, o: 1 };
    });
    const asliStopIndex = stops.length;
    addStop([-1.45, 3.65, -19.2], [0, 3.25, -28], "Logo");

    // Slight diagonal angle so the bright storybook down the path doesn't glare directly behind the emblem!
    const logoStopIndex = stops.length;
    addStop([1.45, 3.65, -35.2], [0, 3.25, -44], "Logo");

    // -------- 4. LINIMASA (13 Ornate Garden Easels) --------
    const firstJejakStopIndex = stops.length;
    jejak.forEach(([f, tgl, judul, cerita], i) => {
      const side = i % 2 ? 1 : -1;
      const z = -56 - i * 6.03;
      const g = makeGroup(z);
      g.position.x = side * 1.68;
      g.rotation.y = -side * 0.26;

      // Grounding stone bases + turned wooden easel posts
      for (const x of [-1.45, 1.45]) {
        addBox(0.38, 0.2, 0.38, matStoneTrim, x, 0.1, -0.18, g, 0.03);
        addMesh(new T.CylinderGeometry(0.085, 0.115, 4.75, 10), matWood, x, 2.45, -0.18, g);
        addMesh(new T.SphereGeometry(0.11, 10, 8), matGold, x, 4.86, -0.18, g);
      }
      addContactShadow(0, -0.15, 2.15, 0.85, g, 0.04);

      // Ornate top header bar + hanging warm mini-lantern
      addBox(3.48, 0.18, 0.26, matGold, 0, 4.68, -0.12, g, 0.04);
      addMesh(new T.SphereGeometry(0.105, 10, 8), matLampCore, side * -1.45, 4.98, 0.12, g, { cast: false });
      addMesh(new T.SphereGeometry(0.3, 10, 8), matLampHalo, side * -1.45, 4.98, 0.12, g, { cast: false });

      // Beveled gold outer frame + plum inner matte + lit photo
      addBox(3.38, 2.34, 0.18, matGold, 0, 3.4, -0.1, g, 0.05);
      addBox(3.16, 2.14, 0.19, matStoneTrim, 0, 3.4, -0.09, g, 0.03);
      loadImage(`foto/${f}.jpg`, 3.04, 2.02, 0, 3.4, 0.02, g, `aset/g${(i % 7) + 1}.webp`, { lit: true, emissiveMix: 0.34 });

      // High-DPI narrative plaque below frame
      makePlaque([[tgl, 34], [judul, 52], [cerita, 31]], 3.16, 1.46, 0, 1.44, 0.08, g, { backFrame: true });
      // Layar tegak (HP): kamera tepat di depan papan, lebih dekat dari jarak antar papan
      addStop([side * 0.25, 3.05, z + 7.4], [side * 1.42, 2.65, z], "Jejak",
        [side * 0.24, 3.0, z + 5.41], [side * 1.68, 2.85, z]);
    });

    // -------- 5. PAPAN FOTO (Memory Courtyard Board) --------
    const papanZ = -142;
    const P2 = makeGroup(papanZ);
    // Stone feet + sturdy timber posts + pitched brass cornice
    for (const x of [-3.35, 3.35]) {
      addBox(0.75, 0.28, 0.72, matStoneTrim, x, 0.14, -0.16, P2, 0.04);
      addBox(0.34, 6.9, 0.36, matWood, x, 3.55, -0.16, P2, 0.05);
    }
    addContactShadow(0, -0.15, 4.6, 1.1, P2, 0.04);
    addBox(7.55, 5.45, 0.28, matCork, 0, 3.65, -0.2, P2, 0.03);
    // Molded frame beams + brass corner brackets
    for (const [w, h, x, y] of [[8.15, 0.34, 0, 6.45], [8.15, 0.34, 0, 0.86], [0.34, 5.9, -3.92, 3.65], [0.34, 5.9, 3.92, 3.65]]) {
      addBox(w, h, 0.52, matWood, x, y, -0.1, P2, 0.08);
    }
    for (const [cx, cy] of [[-3.92, 6.45], [3.92, 6.45], [-3.92, 0.86], [3.92, 0.86]]) {
      addBox(0.46, 0.46, 0.58, matGold, cx, cy, -0.09, P2, 0.04);
    }
    // Draped catenary fairy lights across top beam
    const fairyPoints = [];
    for (let s = 0; s <= 18; s++) {
      const k = s / 18;
      const fx = -3.7 + k * 7.4;
      const fy = 6.26 - Math.sin(k * Math.PI) * 0.42;
      fairyPoints.push(new T.Vector3(fx, fy, 0.22));
      if (s > 0 && s < 18 && s % 2 === 0) {
        addMesh(new T.SphereGeometry(0.065, 8, 8), matLampCore, fx, fy - 0.07, 0.22, P2, { cast: false });
        addMesh(new T.SphereGeometry(0.22, 8, 8), matLampHalo, fx, fy - 0.07, 0.22, P2, { cast: false });
      }
    }
    addMesh(new T.TubeGeometry(new T.CatmullRomCurve3(fairyPoints), 28, 0.015, 6, false), matIron, 0, 0, 0, P2, { cast: false });
    makePlaque([["Papan Momen Kita", 62]], 3.9, 0.78, 0, 7.12, 0.05, P2, { backFrame: true });

    // Benda per-peserta dibuang bersih setiap daftar berubah (hemat memori HP)
    const bersihkan = group => {
      group.traverse(o => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        if (o.userData.sekali) {
          o.material.userData.buang = true;
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      group.clear();
    };
    const sekali = m => { m.userData.sekali = true; return m; };
    const ringkas = (txt, n) => {
      const a = [...String(txt || "").replace(/\s+/g, " ").trim()];
      return a.length > n ? a.slice(0, n - 1).join("").trimEnd() + "…" : a.join("");
    };
    // Foto diperkecil dulu sebelum jadi tekstur, supaya ringan walau pesertanya banyak
    const fotoKecil = (url, w, h, x, y, z, parent) => {
      const mat = new T.MeshStandardMaterial({ color: "#d9c6ee", roughness: 0.72 });
      const pl = sekali(addMesh(new T.PlaneGeometry(w, h), mat, x, y, z, parent, { cast: false }));
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (mat.userData.buang) return;
        const tex = makeCanvasTex(320, Math.round(320 * h / w), (g, W, H) => {
          const k = Math.max(W / img.width, H / img.height);
          g.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
        });
        mat.map = mat.emissiveMap = tex;
        mat.emissive = new T.Color("#fff0d4");
        mat.emissiveIntensity = 0.34;
        mat.color.set("#ffffff");
        mat.needsUpdate = true;
      };
      img.src = url;
      return pl;
    };

    // Label teks besar & jelas untuk kartu dan buku
    const label = (txt, w, h, x, y, z, parent, { px = 44, bg = "#fff6df", fg = "#2a0f45" } = {}) => {
      const tex = makeCanvasTex(Math.round(w * 360), Math.round(h * 360), (g, W, H) => {
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
        let ukuran = px, baris;
        const susun = () => {
          g.font = `800 ${ukuran}px Nunito, sans-serif`;
          baris = [""];
          for (const kata of String(txt).split(" ")) {
            const coba = baris.at(-1) ? baris.at(-1) + " " + kata : kata;
            if (baris.at(-1) && g.measureText(coba).width > W - 20) baris.push(kata);
            else baris[baris.length - 1] = coba;
          }
          return baris.length * ukuran * 1.2 <= H - 10 && baris.every(b => g.measureText(b).width <= W - 20);
        };
        while (!susun() && ukuran > 20) ukuran -= 2;
        baris.forEach((b, i) => g.fillText(b, W / 2, H / 2 + (i - (baris.length - 1) / 2) * ukuran * 1.2, W - 20));
      });
      const mat = new T.MeshStandardMaterial({ map: tex, emissive: new T.Color("#fff0d0"), emissiveMap: tex, emissiveIntensity: 0.28, roughness: 0.88 });
      return sekali(addMesh(new T.PlaneGeometry(w, h), mat, x, y, z, parent, { cast: false }));
    };

    const pinGroup = new T.Group();
    P2.add(pinGroup);
    const renderBoard = () => {
      bersihkan(pinGroup);
      const d = (window.DAFTAR || []).slice(0, 20);
      if (!d.length) {
        sekali(makePlaque([["Belum ada momen", 52], ["Unggah foto atau tulis pesanmu, nanti tertempel di sini.", 34]], 3.55, 1.48, 0, 3.65, 0.02, pinGroup));
        return;
      }
      d.forEach((m, i) => {
        const g = new T.Group();
        g.position.set(((i % 5) - 2) * 1.38, 5.42 - ((i / 5) | 0) * 1.24, 0.03 + (i % 3) * 0.012);
        g.rotation.z = Math.sin(i * 7.3) * 0.09;
        pinGroup.add(g);
        addBox(1.18, 1.18, 0.03, matPaper, 0, 0, 0, g, 0.012);
        if (m.src) fotoKecil(m.src, 1.06, 0.86, 0, 0.09, 0.024, g);
        else label(ringkas(m.pesan, 60), 1.06, 0.86, 0, 0.09, 0.024, g, { px: 52 });
        label("@" + ringkas(m.username, 16), 1.06, 0.22, 0, -0.46, 0.024, g, { px: 52, bg: "#f8ebd0" });
        sekali(addMesh(new T.SphereGeometry(0.068, 12, 10), new T.MeshStandardMaterial({ color: ["#d9485f", "#f7c95c", "#3f9a6a"][i % 3], roughness: 0.25, metalness: 0.35 }), 0, 0.55, 0.07, g));
      });
    };
    addEventListener("daftar", renderBoard);
    renderBoard();
    const papanStopIndex = stops.length;
    addStop([0, 4.05, papanZ + 12.2], [0, 3.55, papanZ], "Papan");
    // Kamera naik melewati atas papan, menuju perpustakaan di baliknya
    addStop([0, 10.2, papanZ + 1], [0, 5.2, -161], "Papan");

    // -------- 6. PERPUSTAKAAN TERBANG (di balik papan) --------
    const Q = makeGroup(-160);
    const judulRak = makePlaque([["Perpustakaan Terbang", 56], ["Ketuk buku yang terbang untuk membacanya", 32]], 4.6, 1.1, 0, 8.3, -0.5, Q, { backFrame: false });
    const bukuRune = makeRuneRing(3.4, "#c79af0");
    bukuRune.position.set(0, 0.07, 0);
    Q.add(bukuRune); runes.push(bukuRune);
    const sampul = ["#7b3fb0", "#b5475f", "#2f7d68", "#c28a2c", "#3f5bb5"]
      .map(c => new T.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.25, emissive: c, emissiveIntensity: 0.22 }));
    const matKena = new T.MeshBasicMaterial({ visible: false });
    // Buku peserta (mengepak, bisa diketuk) digambar sebagai lapisan di depan taman
    const perpus = buatPerpustakaan(renderer, {
      tenang,
      onStatus: s => dispatchEvent(new CustomEvent("status-buku", { detail: s }))
    });
    const muatBuku = () => perpus.isi(window.DAFTAR || []);
    addEventListener("daftar", muatBuku);
    muatBuku();
    addEventListener("ambil-acak", () => perpus.acak());
    addEventListener("lepas-buku", () => perpus.lepas());
    addEventListener("ulang-buku", () => perpus.ulang());
    addEventListener("keydown", e => { if (e.key === "Escape") perpus.lepas(); });

    // Buku-buku kecil yang mengintip dari balik papan
    const bukuIntip = Array.from({ length: 9 }, (_, i) => {
      const g = new T.Group();
      const sayap = [1, -1].map(side => {
        const a = new T.Group();
        addBox(0.56, 0.04, 0.72, sampul[i % sampul.length], side * 0.28, 0, 0, a, 0.015);
        addBox(0.5, 0.055, 0.64, matPaper, side * 0.26, 0.045, 0, a, 0.015);
        g.add(a);
        return a;
      });
      addMesh(new T.SphereGeometry(0.08, 8, 8), matLampCore, 0, 0.04, 0, g, { cast: false });
      const kena = addMesh(new T.SphereGeometry(0.75, 8, 8), matKena, 0, 0, 0, g, { cast: false, receive: false });
      g.position.z = papanZ;
      stations.push(g);
      scene.add(g);
      return { g, sayap, kena, x: (i - 4) * 1.15, y: 8.9 + (i % 3) * 0.55, z: papanZ - 3 - (i % 4) * 0.9 };
    });
    const bukuStopIndex = stops.length;
    addStop([0, 5.2, -149], [0, 5.2, -160], "Buku");

    // ------------------------------------------------------------------
    // LAYER 9: Secondary Motion — Bokeh Fireflies, Blossom Petals, Flying Books
    // ------------------------------------------------------------------
    const N_FIREFLIES = isMobile ? 420 : 760;
    const ffPositions = new Float32Array(N_FIREFLIES * 3);
    const ffPhases = new Float32Array(N_FIREFLIES);
    const ffSizes = new Float32Array(N_FIREFLIES);
    const ffColors = new Float32Array(N_FIREFLIES * 3);
    const ffOrigins = Array.from({ length: N_FIREFLIES }, (_, i) => {
      const x = rand() * 17 - 8.5, y = 0.45 + rand() * 6.4, z = 10 - rand() * 165;
      ffPhases[i] = rand() * Math.PI * 2;
      ffSizes[i] = 16 + rand() * 24;
      const col = new T.Color(rand() > 0.25 ? "#ffd470" : "#cfa8ff");
      ffColors[i * 3] = col.r; ffColors[i * 3 + 1] = col.g; ffColors[i * 3 + 2] = col.b;
      return [x, y, z];
    });
    const ffGeo = new T.BufferGeometry();
    ffGeo.setAttribute("position", new T.BufferAttribute(ffPositions, 3));
    ffGeo.setAttribute("aPhase", new T.BufferAttribute(ffPhases, 1));
    ffGeo.setAttribute("aSize", new T.BufferAttribute(ffSizes, 1));
    ffGeo.setAttribute("aColor", new T.BufferAttribute(ffColors, 3));
    const ffMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() } },
      vertexShader: `
        attribute float aPhase;
        attribute float aSize;
        attribute vec3 aColor;
        uniform float uTime;
        uniform float uPR;
        varying float vTwinkle;
        varying vec3 vColor;
        void main() {
          vColor = aColor;
          vTwinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.1 + aPhase * 3.0), 2.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPR * (10.0 / max(2.5, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vTwinkle;
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float glow = pow(max(0.0, 1.0 - d), 2.4);
          gl_FragColor = vec4(vColor * 2.2 * vTwinkle, glow * vTwinkle);
        }`
    });
    const fireflies = new T.Points(ffGeo, ffMat);
    fireflies.frustumCulled = false;
    scene.add(fireflies);

    // Drifting blossom petals
    const N_PETALS = isMobile ? 120 : 240;
    const petalGeo = new T.CircleGeometry(0.065, 5);
    const petalMat = new T.MeshBasicMaterial({ color: "#f6b2d8", side: T.DoubleSide, transparent: true, opacity: 0.78 });
    const petalData = Array.from({ length: N_PETALS }, () => ({
      x: rand() * 14 - 7, y: 0.4 + rand() * 7.5, z: 8 - rand() * 160,
      sp: 0.35 + rand() * 0.45, ph: rand() * 6.28
    }));
    const petalInst = new T.InstancedMesh(petalGeo, petalMat, N_PETALS);
    scene.add(petalInst);

    // Flying spellbooks flanking the avenue
    const books = Array.from({ length: 22 }, (_, i) => {
      const g = new T.Group();
      const wings = [1, -1].map(side => {
        const a = new T.Group();
        addBox(0.42, 0.032, 0.54, i % 2 ? matStoneTrim : matGold, side * 0.21, 0, 0, a, 0.01);
        addBox(0.37, 0.045, 0.48, matPaper, side * 0.195, 0.035, 0, a, 0.01);
        g.add(a);
        return a;
      });
      // Soft glowing spine orb
      addMesh(new T.SphereGeometry(0.06, 8, 8), matLampCore, 0, 0.03, 0, g, { cast: false });
      scene.add(g);
      return { g, wings, x: (i % 2 ? 1 : -1) * (3.1 + rand() * 2.2), y: 4.1 + rand() * 2.4, z: -5 - i * 6.4 };
    });

    // ------------------------------------------------------------------
    // LAYER 10: Resolution-Aware Bloom + Color Grading Post-Processing
    // ------------------------------------------------------------------
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), 0.36, 0.5, 1.08);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // Subtle twilight color grade, vignette & micro grain (in sRGB after OutputPass)
    const colorGradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uVignette: { value: 0.34 },
        uGrain: { value: 0.018 }
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uVignette;
        uniform float uGrain;
        varying vec2 vUv;
        float rand2(vec2 co) {
          return fract(sin(dot(co, vec2(12.9898, 78.233)) + uTime * 3.1) * 43758.5453);
        }
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          vec3 col = tex.rgb;
          // Gentle split toning: deep cool violet shadows, soft warm amber highlights
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          col += mix(vec3(0.014, 0.002, 0.028), vec3(0.024, 0.012, -0.006), smoothstep(0.18, 0.85, lum));
          // Gentle S-curve contrast
          col = mix(col, col * col * (3.0 - 2.0 * col), 0.16);
          // Soft vignette
          float d = length((vUv - 0.5) * vec2(1.05, 1.0));
          col *= smoothstep(0.95, 0.38, d) * uVignette + (1.0 - uVignette);
          // Ultra-subtle film grain
          col += (rand2(vUv * 480.0) - 0.5) * uGrain;
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
        }`
    });
    composer.addPass(colorGradePass);

    // ------------------------------------------------------------------
    // Interactive Logo Chapter Sync (called by UI: "all" or 0..5)
    // ------------------------------------------------------------------
    let activeLogoMode = "all"; // "all" | 0 | 1 | 2 | 3 | 4 (emas) | 5 (ungu)
    let moodTarget = 0;
    let asliTampil = true;
    const setLogoChapter = (mode) => {
      if (asliTampil) {
        asli.forEach((e, i) => {
          const semua = typeof mode !== "number" || mode > 3;
          const pas = i === mode || (mode === 4 && i < 3) || (mode === 5 && i === 3);
          const utuh = typeof mode !== "number";
          e.z = utuh ? 0 : pas ? 0.4 : -0.15;
          e.o = utuh || pas ? 1 : 0.18;
        });
        logoRune.material.uniforms.uColor.value.set(mode === 4 ? "#7fd36b" : "#f7c95c");
        return;
      }
      activeLogoMode = mode;
      kepingEntries.forEach((e, idx) => {
        if (mode === "all" || mode === 4 || mode === 5) {
          e.targetZ = 0;
          e.targetOpacity = 1;
          e.targetEmissive = mode === 4 && idx < 3 ? 0.92 : mode === 5 && idx === 3 ? 1.15 : 0.42;
        } else {
          const match = idx === mode;
          e.targetZ = match ? 0.65 : -0.55;
          e.targetOpacity = match ? 1 : 0.22;
          e.targetEmissive = match ? 1.05 : 0.08;
        }
      });
      if (mode === 5) {
        moodTarget = 0.85;
        logoRune.material.uniforms.uColor.value.set("#c79af0");
        logoRune.material.uniforms.uBoost.value = 1.5;
        logoAccentLight.color.set("#b98aff");
        logoAccentLight.intensity = 7.5;
      } else if (mode === 4) {
        moodTarget = 0.0;
        logoRune.material.uniforms.uColor.value.set("#ffda6e");
        logoRune.material.uniforms.uBoost.value = 1.65;
        logoAccentLight.color.set("#ffd166");
        logoAccentLight.intensity = 8.0;
      } else if (typeof mode === "number") {
        moodTarget = mode === 3 ? 0.45 : 0.05;
        logoRune.material.uniforms.uColor.value.set(mode === 3 ? "#cfa8ff" : "#f7c95c");
        logoRune.material.uniforms.uBoost.value = 1.3;
        logoAccentLight.color.set(mode === 3 ? "#c79af0" : "#ffd078");
        logoAccentLight.intensity = 5.0;
      } else {
        moodTarget = 0.0;
        logoRune.material.uniforms.uColor.value.set("#f7c95c");
        logoRune.material.uniforms.uBoost.value = 1.0;
        logoAccentLight.intensity = 1.6;
      }
    };

    // ------------------------------------------------------------------
    // Resize, Navigation & Main Animation Loop
    // ------------------------------------------------------------------
    const resize = () => {
      const w = innerWidth, h = innerHeight;
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      camera.aspect = w / Math.max(1, h);
      // Layar tegak: lebarkan sudut pandang, jangan mundurkan kamera (agar tidak tertutup papan lain)
      camera.fov = camera.aspect < 0.84
        ? Math.min(82, T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(23)) * 0.84 / camera.aspect)))
        : 46;
      camera.updateProjectionMatrix();
      ffMat.uniforms.uPR.value = Math.min(devicePixelRatio || 1, maxPR);
    };
    resize();
    addEventListener("resize", resize);

    const stopCount = stops.length - 1;
    const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const goToStop = idx => {
      const clamped = Math.max(0, Math.min(stopCount, idx));
      scrollTo({ top: (maxScroll() * clamped) / stopCount, behavior: tenang ? "auto" : "smooth" });
    };
    const goToLabel = label => {
      const found = stops.findIndex(s => s.l === label);
      if (found >= 0) goToStop(found);
    };

    let u = 0, mx = 0, lastSection = "";
    addEventListener("pointermove", e => { if (e.pointerType === "mouse") mx = e.clientX / innerWidth - 0.5; }, { passive: true });
    const pos = new T.Vector3(), target = new T.Vector3();

    const api = {
      stops,
      logoStopIndex,
      asliStopIndex,
      firstJejakStopIndex,
      papanStopIndex,
      goToStop,
      goToLabel,
      setLogoChapter,
      bukuStopIndex
    };

    // Klik / ketuk buku
    const sinar = new T.Raycaster(), titik = new T.Vector2();
    const diRak = () => Math.abs(u - bukuStopIndex) < 0.5;
    const diPapan = e => {
      if (Math.abs(u - papanStopIndex) >= 0.6) return false;
      titik.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      scene.updateMatrixWorld();
      sinar.setFromCamera(titik, camera);
      return sinar.intersectObjects(bukuIntip.map(b => b.kena), false).length > 0;
    };
    canvas.addEventListener("click", e => {
      if (diRak()) perpus.ketuk(e.clientX, e.clientY);
      else if (diPapan(e)) goToStop(bukuStopIndex);
    });
    canvas.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      canvas.style.cursor = (diRak() ? perpus.diAtasBuku(e.clientX, e.clientY) : diPapan(e)) ? "pointer" : "";
    });

    onReady?.(api);

    // layar akhir lebih tajam supaya tulisan di halaman buku mudah dibaca
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    resize();
    let lalu = 0;
    renderer.setAnimationLoop(ms => {
      const t = tenang ? 0 : ms / 1000;
      const desired = (scrollY / maxScroll()) * stopCount;
      u += (desired - u) * (tenang ? 1 : 0.088);

      const i = Math.max(0, Math.min(stopCount - 1, u | 0));
      let f = Math.max(0, Math.min(1, (u - i - 0.12) / 0.76));
      f = f * f * (3 - 2 * f);

      const tegak = camera.aspect < 0.84;
      pos.lerpVectors(stops[i][tegak ? "mp" : "p"], stops[i + 1][tegak ? "mp" : "p"], f);
      target.lerpVectors(stops[i][tegak ? "mt" : "t"], stops[i + 1][tegak ? "mt" : "t"], f);

      if (u > asliStopIndex && u < logoStopIndex + 1) {
        const f = (u - asliStopIndex) % 1, busur = Math.sin(f * Math.PI);
        pos.x += 3.4 * busur;
        pos.y += 1.1 * busur + (tenang ? 0 : Math.abs(Math.sin(f * Math.PI * 7)) * 0.09 * busur);
      }
      camera.position.copy(pos);
      if (!tenang) {
        camera.position.x += mx * 0.65 + Math.sin(t * 0.45) * 0.07;
        camera.position.y += Math.sin(t * 0.72) * 0.055;
      }
      camera.lookAt(target);
      updateBackdrop(t, target);

      // Keep sky dome anchored around camera
      skyGroup.position.set(camera.position.x, 0, camera.position.z);
      skyMat.uniforms.uTime.value = t;
      skyMat.uniforms.uMoodShift.value += (moodTarget - skyMat.uniforms.uMoodShift.value) * 0.06;

      scene.fog.density = 0.0155;

      // Smooth station visibility (keep wider rear margin so gate never pops out abruptly!)
      for (const g of stations) {
        g.visible = g.position.z < camera.position.z + 6.5 && g.position.z > camera.position.z - 95;
      }

      // Gate doors open smoothly as you approach
      const doorOpen = Math.min(1, Math.max(0, u * 1.65));
      const easeOpen = doorOpen * doorOpen * (3 - 2 * doorOpen);
      doorLeaves[0].rotation.y = easeOpen * 1.85;
      doorLeaves[1].rotation.y = -easeOpen * 1.85;

      // Logo Shrine animation & interactive chapter highlight
      asliTampil = u < asliStopIndex + 0.5;
      logoAccentLight.position.z = asliTampil ? -24.5 : -40.5;
      cincinA[0].rotation.copy(astrolabeOuter.rotation);
      cincinA[1].rotation.copy(astrolabeInner.rotation);
      asliGroup.rotation.y = Math.sin(t * 0.55) * 0.42;
      asli.forEach(e => {
        e.g.position.z += (e.z - e.g.position.z) * 0.1;
        e.mats.forEach(m => { m.opacity += (e.o - m.opacity) * 0.1; });
      });
      logoGroup.rotation.y = activeLogoMode === "all" ? Math.sin(t * 0.55) * 0.42 : Math.sin(t * 0.4) * 0.14;
      logoGroup.position.y = 3.6 + Math.sin(t * 1.1) * 0.08;
      astrolabeOuter.rotation.set(t * 0.22, t * 0.14, 0.35);
      astrolabeInner.rotation.set(-t * 0.3, 0.5, t * 0.18);
      compassHalo.rotation.z = t * 0.06;
      kepingEntries.forEach(e => {
        e.group.position.z += (e.targetZ - e.group.position.z) * 0.1;
        e.frontMat.opacity += (e.targetOpacity - e.frontMat.opacity) * 0.1;
        e.sideMat.opacity += (e.targetOpacity - e.sideMat.opacity) * 0.1;
        e.frontMat.emissiveIntensity += (e.targetEmissive - e.frontMat.emissiveIntensity) * 0.1;
      });

      // Keep crisp key shadow frustum centered near camera target
      keyLight.position.set(target.x + 7.5, 13.5, target.z + 8.5);
      keyLight.target.position.copy(target);
      heroWarmLight.position.set(target.x, 4.9, target.z + 3.4);

      // Shader time updates
      waterUniforms.uTime.value = t;
      windUniforms.uTime.value = t;
      ffMat.uniforms.uTime.value = t;
      colorGradePass.uniforms.uTime.value = t;
      for (const gr of godRays) gr.material.uniforms.uTime.value = t;
      for (const rn of runes) rn.material.uniforms.uTime.value = t;

      // Drifting clouds & mist
      for (const cl of clouds) {
        cl.mesh.position.x = cl.baseX + Math.sin(t * 0.045 + cl.baseX) * 5.0;
      }
      for (const mp of mistPlanes) {
        mp.mesh.position.x = mp.baseX + Math.sin(t * 0.22 + mp.phase) * 2.2;
      }

      // Fireflies update
      for (let j = 0; j < N_FIREFLIES; j++) {
        const [ox, oy, oz] = ffOrigins[j];
        ffPositions[j * 3] = ox + Math.sin(t * 0.48 + j) * 0.65;
        ffPositions[j * 3 + 1] = oy + Math.sin(t * 0.92 + j * 2.1) * 0.32;
        ffPositions[j * 3 + 2] = oz + Math.cos(t * 0.38 + j) * 0.35;
      }
      ffGeo.attributes.position.needsUpdate = true;

      // Blossom petals drifting softly
      for (let j = 0; j < N_PETALS; j++) {
        const pd = petalData[j];
        const py = ((pd.y - t * pd.sp) % 7.5 + 7.5) % 7.5 + 0.25;
        dummy.position.set(pd.x + Math.sin(t * 0.8 + pd.ph) * 0.9, py, pd.z + Math.cos(t * 0.55 + pd.ph) * 0.5);
        dummy.rotation.set(t * 1.4 + pd.ph, t * 0.9, pd.ph);
        dummy.scale.setScalar(0.8 + 0.35 * Math.sin(pd.ph));
        dummy.updateMatrix();
        petalInst.setMatrixAt(j, dummy.matrix);
      }
      petalInst.instanceMatrix.needsUpdate = true;

      // Flying spellbooks
      books.forEach((b, j) => {
        b.g.position.set(
          b.x + Math.sin(t * 0.42 + j) * 1.25,
          b.y + Math.sin(t * 0.95 + j) * 0.42,
          b.z + Math.cos(t * 0.36 + j) * 0.9
        );
        b.g.rotation.set(0.35, t * 0.28 + j, Math.sin(t * 0.7 + j) * 0.12);
        const flap = 0.28 + Math.sin(t * 5.6 + j) * 0.48;
        b.wings[0].rotation.z = flap;
        b.wings[1].rotation.z = -flap;
      });

      // Buku kecil di balik papan
      bukuIntip.forEach((b, j) => {
        b.g.position.set(b.x + Math.sin(t * 0.5 + j) * 0.5, b.y + Math.sin(t * 1.1 + j) * 0.25, b.z);
        b.g.rotation.set(0.6, Math.sin(t * 0.4 + j) * 0.8, Math.sin(t * 0.7 + j) * 0.15);
        const kepak = 0.25 + Math.sin(t * 5.2 + j) * 0.45;
        b.sayap[0].rotation.z = kepak;
        b.sayap[1].rotation.z = -kepak;
      });

      // Notify UI state (active section, logo proximity, photo panel visibility, progress)
      const nearestLabel = stops[Math.max(0, Math.min(stopCount, Math.round(u)))].l;
      if (nearestLabel !== lastSection) {
        lastSection = nearestLabel;
      }
      dispatchEvent(new CustomEvent("jbp-scroll", {
        detail: {
          u,
          progress: Math.max(0, Math.min(1, u / stopCount)),
          section: nearestLabel,
          nearGate: u < 0.45,
          nearLogo: u > asliStopIndex - 0.56 && u < logoStopIndex + 0.56,
          logoAsli: u < asliStopIndex + 0.5,
          nearBoard: Math.abs(u - papanStopIndex) < 0.5,
          nearBuku: Math.abs(u - bukuStopIndex) < 0.5
        }
      }));

      composer.render();
      const dt = Math.min(0.05, (ms - lalu) / 1000);
      lalu = ms;
      if (perpus.update(dt, diRak())) perpus.gambar();
    });
  } catch (e) {
    console.error(e);
    onError?.(e);
  }
}
