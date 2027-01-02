// Hard-surface (bevel + faset tegas) dan displacement geometri untuk aset 3D
import * as T from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";

const derau = (x, y, z) => Math.sin(x * 1.7 + y * 2.9 + z * 1.3) * Math.sin(y * 1.9 - z * 2.3 + x * 0.7);

export function tempa(root) {
  const cache = new Map();
  root.traverse(o => {
    const m = o.material, g = o.geometry;
    if (!o.isMesh || Array.isArray(m) || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return;
    if (/Plane|Circle/.test(g.type) || (o.isInstancedMesh && o.count > 500)) return;
    if (!cache.has(g)) {
      g.computeBoundingSphere();
      const r = g.boundingSphere.radius, p = g.parameters;
      if (r < 0.2) return;
      let h = g;
      if (g.type === "CylinderGeometry" && !p.openEnded && p.radiusTop > 0.06) {
        const t = p.height / 2, a = p.radiusTop, b = p.radiusBottom, k = Math.min(0.06, t * 0.3, a * 0.3);
        h = new T.LatheGeometry([[0, -t], [b - k, -t], [b, k - t], [a, t - k], [a - k, t], [0, t]].map(v => new T.Vector2(v[0], v[1])), p.radialSegments);
      }
      h = new TessellateModifier(Math.max(0.22, r * 0.3), 4).modify(h);
      const daun = g.type === "IcosahedronGeometry" && r > 0.8;
      const amp = daun ? r * 0.11 : Math.min(0.035, r * 0.025), f = 6 / Math.max(0.6, r);
      const pos = h.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        pos.setXYZ(i, x + amp * derau(x * f, y * f, z * f), y + amp * derau(y * f + 3, z * f, x * f), z + amp * derau(z * f + 7, x * f, y * f));
      }
      h.computeVertexNormals();
      h.computeBoundingSphere();
      cache.set(g, h);
    }
    o.geometry = cache.get(g);
  });
}
