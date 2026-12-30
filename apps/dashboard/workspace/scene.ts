import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  InstancedMesh,
  MeshStandardMaterial,
  Color,
  Group,
  DirectionalLight,
  HemisphereLight,
  Object3D,
  BoxGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export function mount(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  host: HTMLElement,
) {
  const renderer = new WebGLRenderer({
    canvas,
    context,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  const scene = new Scene();
  const camera = new OrthographicCamera(-8, 8, 3, -3, 0.1, 80);
  camera.position.set(10, 9, 13);
  camera.lookAt(0, 1, 0);
  const stage = new Group();
  scene.add(stage);
  const sun = new DirectionalLight(0xfffaff, 2.35);
  sun.position.set(6, 10, -1);
  const fill = new DirectionalLight(0x9795ff, 1.25);
  fill.position.set(-8, 3, 5);
  scene.add(sun, fill, new HemisphereLight(0xc4daff, 0x423093, 1.3));
  const coords: Array<{
    x: number;
    z: number;
    u: number;
    height: number;
    accent: boolean;
  }> = [];
  for (let x = -7; x <= 7; x++)
    for (let z = -7; z <= 7; z++) {
      const u = x * 0.79 - z * 0.61,
        v = x * 0.61 + z * 0.79;
      if (Math.abs(u) > 7.9 || Math.abs(v) > 4.6) continue;
      const height =
        0.24 +
        Math.pow(
          0.5 + 0.5 * Math.sin(x * 0.94 + Math.cos(z * 0.9) * 2 + z * 0.31),
          2,
        ) *
          1.8 +
        0.55 * Math.pow(Math.sin(x * 38.7 + z * 7), 4);
      coords.push({
        x,
        z,
        u,
        height,
        accent: Math.cos(x * 13 + z * 41) > 0.81,
      });
    }
  const block = new RoundedBoxGeometry(0.86, 1, 0.86, 2, 0.07);
  const cap = new BoxGeometry(0.71, 0.028, 0.71);
  const base = new MeshStandardMaterial({ roughness: 0.44, metalness: 0.12 });
  const top = new MeshStandardMaterial({ roughness: 0.5 });
  const bars = new InstancedMesh(block, base, coords.length);
  const lights = new InstancedMesh(cap, top, coords.length);
  bars.frustumCulled = lights.frustumCulled = false;
  stage.add(bars, lights);
  const matrix = new Object3D();
  const purple = new Color("#5146cb"),
    violet = new Color("#a58bf9");
  let frame = 0,
    start = 0,
    yaw = 0,
    target = 0,
    playing = false,
    finished = false;
  function draw(now: number) {
    frame = 0;
    if (finished) return;
    const t = Math.min(1, (now - start) / 1200);
    playing = t < 1;
    yaw += (target - yaw) * 0.12;
    stage.rotation.y = yaw;
    coords.forEach(({ x, z, u, height, accent }, i) => {
      const wave = Math.exp(-Math.pow((u + 10 - t * 21) / 1.6, 2));
      const h = height * (1 + 0.35 * wave);
      matrix.position.set(x, h / 2 - 0.22, z);
      matrix.scale.set(1, h, 1);
      matrix.updateMatrix();
      bars.setMatrixAt(i, matrix.matrix);
      bars.setColorAt(
        i,
        accent ? new Color("#159fab") : purple.clone().lerp(violet, h * 0.22),
      );
      matrix.position.y = h - 0.2;
      matrix.scale.setScalar(1);
      matrix.updateMatrix();
      lights.setMatrixAt(i, matrix.matrix);
      lights.setColorAt(
        i,
        accent
          ? new Color("#43e9d4")
          : new Color("#9682fa").lerp(new Color("#f4eeff"), wave),
      );
    });
    bars.instanceMatrix.needsUpdate = lights.instanceMatrix.needsUpdate = true;
    bars.instanceColor!.needsUpdate = lights.instanceColor!.needsUpdate = true;
    renderer.render(scene, camera);
    if (playing || Math.abs(target - yaw) > 0.001) schedule();
  }
  function schedule() {
    if (!frame && !finished) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const half = Math.max(5, (2.45 * w) / h);
    camera.left = -half;
    camera.right = half;
    camera.top = (half * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    schedule();
  }
  function move(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    target = (e.offsetX / host.clientWidth - 0.5) * 0.25;
    schedule();
  }
  function leave() {
    target = 0;
    schedule();
  }
  const obs = new ResizeObserver(resize);
  obs.observe(host);
  resize();
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerleave", leave);
  return {
    pulse() {
      start = performance.now();
      schedule();
    },
    dispose() {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      obs.disconnect();
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
      bars.dispose();
      lights.dispose();
      block.dispose();
      cap.dispose();
      base.dispose();
      top.dispose();
      renderer.dispose();
    },
  };
}
