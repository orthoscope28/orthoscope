"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Info, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { clsx } from "clsx";
import type { VolumeDef, VolumeStructure } from "@/lib/volumes";

/**
 * Small dependency-free WebGL viewer for simplified surface meshes.
 *
 * The meshes are derived from the CT label masks at build time (marching cubes
 * + vertex-cluster decimation). They are teaching aids, not measured anatomy,
 * and they come from automatic segmentations that are not medically reviewed.
 */

interface MeshData {
  positions: number[];
  normals: number[];
  indices: number[];
}

interface MeshFile {
  version: number;
  unit: string;
  meshes: Record<string, MeshData>;
}

type Mat4 = Float32Array;

function perspective(fovRad: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}

function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

/** Rotation matrix: first turn around the vertical axis (yaw), then around screen-x (pitch). */
function rotation(yaw: number, pitch: number): Mat4 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return new Float32Array([cy, 0, -sy, 0, sy * sp, cp, cy * sp, 0, sy * cp, -sp, cy * cp, 0, 0, 0, 0, 1]);
}

const VERT = `
attribute vec3 aPos;
attribute vec3 aNorm;
uniform mat4 uMVP;
uniform mat3 uNM;
varying vec3 vN;
void main() {
  gl_Position = uMVP * vec4(aPos, 1.0);
  vN = uNM * aNorm;
}`;

const FRAG = `
precision mediump float;
varying vec3 vN;
uniform vec4 uColor;
void main() {
  vec3 n = normalize(vN);
  vec3 l1 = normalize(vec3(0.35, 0.65, 0.75));
  vec3 l2 = normalize(vec3(-0.6, -0.25, 0.35));
  float d = 0.30 + 0.78 * abs(dot(n, l1)) + 0.22 * abs(dot(n, l2));
  gl_FragColor = vec4(uColor.rgb * d, uColor.a);
}`;

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [parseInt(value.slice(0, 2), 16) / 255, parseInt(value.slice(2, 4), 16) / 255, parseInt(value.slice(4, 6), 16) / 255];
}

interface GpuMesh {
  id: number;
  count: number;
  pos: WebGLBuffer;
  norm: WebGLBuffer;
  index: WebGLBuffer;
}

interface Volume3DProps {
  vol: VolumeDef;
  focusId: number | null;
  onFocus: (id: number | null) => void;
}

export function Volume3D({ vol, focusId, onFocus }: Volume3DProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const programRef = useRef<WebGLProgram | null>(null);
  const meshesRef = useRef<GpuMesh[]>([]);
  const viewRef = useRef({ yaw: -0.55, pitch: 0.22, dist: 800 });
  const focusRef = useRef<number | null>(focusId);
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [data, setData] = useState<MeshFile | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [nonce, setNonce] = useState(0);
  const [webglMissing, setWebglMissing] = useState(false);

  const meshStructures = useMemo<VolumeStructure[]>(() => {
    if (!vol.meshLabels) return [];
    return vol.meshLabels.map((id) => vol.structures.find((s) => s.id === id)).filter((s): s is VolumeStructure => Boolean(s));
  }, [vol]);

  const radius = useMemo(() => {
    const [dx, dy, dz] = vol.dims;
    const [sx, sy, sz] = vol.spacingMm;
    return 0.5 * Math.sqrt((dx * sx) ** 2 + (dy * sy) ** 2 + (dz * sz) ** 2);
  }, [vol]);

  useEffect(() => {
    if (!vol.meshes) return;
    let cancelled = false;
    setStatus("loading");
    fetch(vol.meshes)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<MeshFile>;
      })
      .then((file) => {
        if (cancelled) return;
        setData(file);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [vol.meshes, nonce]);

  const draw = useCallback(() => {
    const gl = glRef.current;
    const program = programRef.current;
    const canvas = canvasRef.current;
    if (!gl || !program || !canvas) return;
    const { yaw, pitch, dist } = viewRef.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(1, canvas.clientWidth);
    const cssH = Math.max(1, canvas.clientHeight);
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.02, 0.03, 0.035, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(program);

    const proj = perspective((34 * Math.PI) / 180, w / h, Math.max(1, dist - radius * 1.8), dist + radius * 1.8);
    const modelView = multiply(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -dist, 1]), rotation(yaw, pitch));
    const mvp = multiply(proj, modelView);
    const nm = rotation(yaw, pitch);

    const uMVP = gl.getUniformLocation(program, "uMVP");
    const uNM = gl.getUniformLocation(program, "uNM");
    const uColor = gl.getUniformLocation(program, "uColor");
    const aPos = gl.getAttribLocation(program, "aPos");
    const aNorm = gl.getAttribLocation(program, "aNorm");
    gl.uniformMatrix4fv(uMVP, false, mvp);
    gl.uniformMatrix3fv(uNM, false, new Float32Array([nm[0], nm[1], nm[2], nm[4], nm[5], nm[6], nm[8], nm[9], nm[10]]));

    const focus = focusRef.current;
    const ordered = [...meshesRef.current].sort((a, b) => Number(a.id === focus) - Number(b.id === focus));
    for (const mesh of ordered) {
      const st = vol.structures.find((s) => s.id === mesh.id);
      if (!st) continue;
      const [r, g, b] = hexToRgb(st.color);
      const alpha = focus ? (mesh.id === focus ? 1 : 0.2) : 1;
      gl.uniform4f(uColor, r, g, b, alpha);
      gl.depthMask(alpha > 0.95);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.norm);
      gl.enableVertexAttribArray(aNorm);
      gl.vertexAttribPointer(aNorm, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.index);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.depthMask(true);
  }, [radius, vol.structures]);

  // Initialise WebGL and upload the meshes once the data and canvas exist.
  useEffect(() => {
    if (!data || status !== "ready") return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const gl = (canvas.getContext("webgl", { antialias: true, alpha: false }) || canvas.getContext("experimental-webgl", { antialias: true })) as WebGLRenderingContext | null;
    if (!gl) {
      setWebglMissing(true);
      return;
    }
    const compile = (type: number, src: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
      return shader;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) {
      setWebglMissing(true);
      return;
    }
    const program = gl.createProgram();
    if (!program) {
      setWebglMissing(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglMissing(true);
      return;
    }
    glRef.current = gl;
    programRef.current = program;

    // Free old buffers if this effect runs again.
    for (const old of meshesRef.current) {
      gl.deleteBuffer(old.pos);
      gl.deleteBuffer(old.norm);
      gl.deleteBuffer(old.index);
    }
    const gpu: GpuMesh[] = [];
    for (const [key, mesh] of Object.entries(data.meshes)) {
      // Model coordinates -> display coordinates: X = x (patient right), Y = z (up = superior), Z = -y (towards the front).
      const n = mesh.positions.length / 3;
      const pos = new Float32Array(n * 3);
      const norm = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 1) {
        const px = mesh.positions[i * 3];
        const py = mesh.positions[i * 3 + 1];
        const pz = mesh.positions[i * 3 + 2];
        pos[i * 3] = px;
        pos[i * 3 + 1] = pz;
        pos[i * 3 + 2] = -py;
        const nx = mesh.normals[i * 3];
        const ny = mesh.normals[i * 3 + 1];
        const nz = mesh.normals[i * 3 + 2];
        norm[i * 3] = nx;
        norm[i * 3 + 1] = nz;
        norm[i * 3 + 2] = -ny;
      }
      const indices = new Uint16Array(mesh.indices);
      const posBuf = gl.createBuffer();
      const normBuf = gl.createBuffer();
      const idxBuf = gl.createBuffer();
      if (!posBuf || !normBuf || !idxBuf) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, norm, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      gpu.push({ id: Number(key), count: indices.length, pos: posBuf, norm: normBuf, index: idxBuf });
    }
    meshesRef.current = gpu;
    viewRef.current = { yaw: -0.55, pitch: 0.22, dist: radius * 2.7 };
    draw();

    const observer = new ResizeObserver(() => draw());
    observer.observe(wrap);
    return () => {
      observer.disconnect();
    };
  }, [data, status, radius, draw]);

  useEffect(() => {
    focusRef.current = focusId;
    draw();
  }, [focusId, draw]);

  const zoom = (factor: number) => {
    viewRef.current.dist = Math.max(radius * 1.15, Math.min(radius * 7, viewRef.current.dist * factor));
    draw();
  };

  const reset = () => {
    viewRef.current = { yaw: -0.55, pitch: 0.22, dist: radius * 2.7 };
    draw();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    dragRef.current = { ...drag, x: e.clientX, y: e.clientY };
    viewRef.current.yaw += dx * 0.008;
    viewRef.current.pitch = Math.max(-1.45, Math.min(1.45, viewRef.current.pitch + dy * 0.008));
    draw();
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.id === e.pointerId) dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const view = viewRef.current;
    if (e.key === "ArrowLeft") view.yaw -= 0.12;
    else if (e.key === "ArrowRight") view.yaw += 0.12;
    else if (e.key === "ArrowUp") view.pitch = Math.min(1.45, view.pitch + 0.1);
    else if (e.key === "ArrowDown") view.pitch = Math.max(-1.45, view.pitch - 0.1);
    else if (e.key === "+" || e.key === "=") zoom(0.88);
    else if (e.key === "-" || e.key === "_") zoom(1.14);
    else if (e.key === "0") reset();
    else return;
    e.preventDefault();
    draw();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(e.deltaY > 0 ? 1.1 : 0.9);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw, radius]);

  return (
    <div className="p-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose surfaces to show">
        <button
          type="button"
          aria-pressed={focusId === null}
          onClick={() => onFocus(null)}
          className={clsx("inline-flex min-h-9 items-center rounded border px-2.5 text-[11.5px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]", focusId === null ? "border-[#5eead4]/60 bg-[#5eead4]/15 text-white" : "border-white/15 text-white/70 hover:bg-white/10")}
        >
          All {meshStructures.length} surfaces
        </button>
        {meshStructures.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={focusId === s.id}
            onClick={() => onFocus(focusId === s.id ? null : s.id)}
            className={clsx("inline-flex min-h-9 items-center gap-1.5 rounded border px-2.5 text-[11.5px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]", focusId === s.id ? "border-white/50 bg-white/15 text-white" : "border-white/15 text-white/70 hover:bg-white/10")}
          >
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden />
            {s.name}
          </button>
        ))}
      </div>

      <div ref={wrapRef} className="relative mt-2.5 h-[340px] overflow-hidden rounded-md border border-white/10 bg-[#05080a] sm:h-[440px]">
        {status === "loading" ? (
          <div className="flex h-full items-center justify-center text-[13px] text-white/70">Loading the 3D surfaces…</div>
        ) : status === "error" ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-[13px] text-white/70">
            <span>The 3D surfaces could not be loaded.</span>
            <button type="button" onClick={() => setNonce((n) => n + 1)} className="inline-flex min-h-9 items-center gap-1.5 rounded border border-white/25 px-3 text-[12px] font-medium hover:bg-white/10">
              <RotateCcw size={12} aria-hidden /> Try again
            </button>
          </div>
        ) : webglMissing ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-[13px] text-white/70">
            This browser or device cannot show WebGL 3D models. The 2D planes tab still shows the same volume.
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label={`3D surface model of ${vol.shortTitle}. Drag or use arrow keys to rotate. Plus and minus zoom. Zero resets the view.${focusId ? ` Showing ${vol.structures.find((s) => s.id === focusId)?.name ?? "one structure"} highlighted.` : ""}`}
            className="block h-full w-full cursor-grab touch-none active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#5eead4]"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
          />
        )}
        {status === "ready" && !webglMissing ? (
          <div className="pointer-events-none absolute bottom-2 left-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/45">
            Drag to rotate · superior is up · model derived from CT labels
          </div>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => zoom(0.85)} aria-label="Zoom in" className="inline-flex h-9 w-9 items-center justify-center rounded border border-white/20 text-white/80 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]">
            <ZoomIn size={15} aria-hidden />
          </button>
          <button type="button" onClick={() => zoom(1.18)} aria-label="Zoom out" className="inline-flex h-9 w-9 items-center justify-center rounded border border-white/20 text-white/80 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]">
            <ZoomOut size={15} aria-hidden />
          </button>
          <button type="button" onClick={reset} className="inline-flex min-h-9 items-center gap-1.5 rounded border border-white/20 px-2.5 text-[12px] font-medium text-white/80 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]">
            <RotateCcw size={13} aria-hidden /> Reset view
          </button>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/50">{meshStructures.length} simplified surfaces · not medically reviewed</span>
      </div>

      <p className="mt-2.5 flex items-start gap-2 rounded border border-white/10 bg-white/5 px-2.5 py-2 text-[11.5px] leading-relaxed text-white/70">
        <Info size={13} className="mt-0.5 shrink-0 text-[#7dd3c7]" aria-hidden />
        <span>
          These surfaces are simplified from the dataset&apos;s automatic CT segmentations (marching cubes, then decimated). They show organ and bone outlines for orientation only:
          they do not show fine structure, they are not measurements, and they are not medically reviewed.
        </span>
      </p>
    </div>
  );
}
