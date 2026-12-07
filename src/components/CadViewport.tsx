import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
} from 'lucide-react';
import {
  MATERIALS,
  type CameraPreset,
  type CustomStlData,
  type MaterialId,
  type MeshAnalytics,
  type ParamMap,
  type PresetId,
  type RenderMode,
} from '../cad/types';
import { buildParametricCadAssembly, extractCadTriangles } from '../cad/parametricBuilder';

interface CadViewportProps {
  presetId: PresetId;
  params: ParamMap;
  materialId: MaterialId;
  customStl: CustomStlData | null;
  analytics: MeshAnalytics;
  partLabel: string;
  onTrianglesReady: (triangles: Float32Array, partNames: string[]) => void;
  onMaterialChange: (materialId: MaterialId) => void;
}

const _tmpVec = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}

export default function CadViewport({
  presetId,
  params,
  materialId,
  customStl,
  analytics,
  partLabel,
  onTrianglesReady,
  onMaterialChange,
}: CadViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [renderMode, setRenderMode] = useState<RenderMode>('pbr');
  const [explodeRatio, setExplodeRatio] = useState(0);
  const [sectionRatio, setSectionRatio] = useState(100);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const onTrianglesReadyRef = useRef(onTrianglesReady);
  onTrianglesReadyRef.current = onTrianglesReady;

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    cadPivot: THREE.Group;
    cadContainer: THREE.Group;
    clipPlane: THREE.Plane;
    sectionMarker: THREE.Mesh;
    contactShadow: THREE.Mesh;
    isSoftwareGl: boolean;
    boundsSize: THREE.Vector3;
    boundsCenter: THREE.Vector3;
    targetExplode: number;
    currentExplode: number;
    camAnimating: boolean;
    requestRender: () => void;
  } | null>(null);

  // Initialize Three.js WebGL context once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(300, container.clientHeight);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color('#EAECEF');
    scene.background = bgColor;
    scene.fog = new THREE.Fog('#EAECEF', 260, 620);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 1200);
    camera.position.set(115, 88, 115);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 28;
    controls.maxDistance = 420;
    controls.maxPolarAngle = Math.PI * 0.92;

    // 3-Point Studio Lighting Rig (warm key, cool hemisphere fill, crisp rim)
    const hemiLight = new THREE.HemisphereLight('#e8f1ff', '#9aa3b2', 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff5e6', 1.85);
    keyLight.position.set(95, 140, 85);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 20;
      keyLight.shadow.camera.far = 360;
      keyLight.shadow.camera.left = -95;
      keyLight.shadow.camera.right = 95;
      keyLight.shadow.camera.top = 95;
      keyLight.shadow.camera.bottom = -95;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#c7dbff', 0.95);
    rimLight.position.set(-100, 75, -90);
    scene.add(rimLight);

    // Millimeter precision engineering grid (major 10mm & 50mm lines)
    const grid = new THREE.GridHelper(240, 24, '#94a3b8', '#cbd5e1');
    grid.position.y = 0;
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.65;
    scene.add(grid);

    // Subtle radial contact shadow plane under part
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.08)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(48, 32),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    scene.add(contactShadow);

    // Coordinate triad at front-left build plate corner (off camera-to-origin diagonal)
    const axes = new THREE.AxesHelper(18);
    axes.position.set(-76, 0.05, 76);
    scene.add(axes);

    // CAD Assembly Pivot (maps CAD Z-up into Three.js Y-up cleanly)
    const cadPivot = new THREE.Group();
    cadPivot.rotation.x = -Math.PI / 2;
    scene.add(cadPivot);

    const cadContainer = new THREE.Group();
    cadPivot.add(cadContainer);

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 999);

    // Subtle section cut plane guide ring
    const sectionMarker = new THREE.Mesh(
      new THREE.RingGeometry(46, 47.2, 64),
      new THREE.MeshBasicMaterial({
        color: '#1d4ed8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      })
    );
    sectionMarker.rotation.x = -Math.PI / 2;
    sectionMarker.visible = false;
    scene.add(sectionMarker);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) return;
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const state = sceneRefs.current;
        let needsAnotherFrame = false;

        if (state) {
          // Smooth exponential damping for exploded assembly
          if (Math.abs(state.currentExplode - state.targetExplode) > 0.002) {
            state.currentExplode = THREE.MathUtils.damp(
              state.currentExplode,
              state.targetExplode,
              10,
              Math.max(dt, 0.016)
            );
            state.cadContainer.traverse((obj) => {
              if (obj instanceof THREE.Mesh && obj.userData.partMeta) {
                const meta = obj.userData.partMeta;
                const dist = meta.explodeDistance * state.currentExplode;
                obj.position.set(
                  meta.explodeAxis[0] * dist,
                  meta.explodeAxis[1] * dist,
                  meta.explodeAxis[2] * dist
                );
              }
            });
            needsAnotherFrame = true;
          } else if (state.currentExplode !== state.targetExplode) {
            state.currentExplode = state.targetExplode;
          }

          // Smooth camera transition
          if (state.camAnimating) {
            const alpha = isSoftwareGl ? 1 : 1 - Math.exp(-8 * Math.max(dt, 0.016));
            camera.position.lerp(_targetCamPos, alpha);
            controls.target.lerp(_targetLookAt, alpha);
            if (
              camera.position.distanceTo(_targetCamPos) < 0.25 &&
              controls.target.distanceTo(_targetLookAt) < 0.25
            ) {
              camera.position.copy(_targetCamPos);
              controls.target.copy(_targetLookAt);
              state.camAnimating = false;
            } else {
              needsAnotherFrame = true;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsAnotherFrame) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const onControlStart = () => {
      if (sceneRefs.current) {
        sceneRefs.current.camAnimating = false;
      }
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    sceneRefs.current = {
      renderer,
      scene,
      camera,
      controls,
      cadPivot,
      cadContainer,
      clipPlane,
      sectionMarker,
      contactShadow,
      isSoftwareGl,
      boundsSize: new THREE.Vector3(60, 40, 60),
      boundsCenter: new THREE.Vector3(0, 20, 0),
      targetExplode: 0,
      currentExplode: 0,
      camAnimating: false,
      requestRender,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      disposeGroup(cadContainer);
      envTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
    };
  }, []);

  // Rebuild CAD geometry whenever preset, params, or customStl change
  useEffect(() => {
    const state = sceneRefs.current;
    if (!state) return;

    disposeGroup(state.cadContainer);
    state.cadContainer.clear();

    let builtGroup: THREE.Group;
    let triangles: Float32Array;
    const partNames: string[] = [];

    if (presetId === 'custom_stl' && customStl) {
      builtGroup = new THREE.Group();
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(customStl.positions.slice(), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(customStl.normals.slice(), 3));
      geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo);
      mesh.name = customStl.fileName;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.partMeta = {
        name: customStl.fileName,
        role: 'primary',
        explodeAxis: [0, 0, 0],
        explodeDistance: 0,
      };
      builtGroup.add(mesh);
      triangles = customStl.positions;
      partNames.push(customStl.fileName);
    } else {
      builtGroup = buildParametricCadAssembly(presetId, params);
      triangles = extractCadTriangles(builtGroup);
      builtGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.name) {
          partNames.push(obj.name);
        }
      });
    }

    // Move children into cadContainer
    while (builtGroup.children.length > 0) {
      state.cadContainer.add(builtGroup.children[0]);
    }

    // Compute world bounds in Three.js Y-up space to sit flush on Y=0 grid
    state.cadPivot.position.set(0, 0, 0);
    state.cadPivot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(state.cadContainer);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    // Ground assembly on build plate (Y=0) and center X/Z
    state.cadPivot.position.set(-center.x, -box.min.y + 0.05, -center.z);
    state.boundsSize.copy(size);
    state.boundsCenter.set(0, size.y * 0.48, 0);
    state.controls.target.copy(state.boundsCenter);

    const footprint = Math.max(size.x, size.z, 30);
    state.contactShadow.scale.setScalar(footprint / 62);
    state.sectionMarker.scale.setScalar(footprint / 68);

    // Apply current explode ratio immediately on rebuild
    state.currentExplode = state.targetExplode;
    state.cadContainer.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData.partMeta) {
        const meta = obj.userData.partMeta;
        const dist = meta.explodeDistance * state.currentExplode;
        obj.position.set(
          meta.explodeAxis[0] * dist,
          meta.explodeAxis[1] * dist,
          meta.explodeAxis[2] * dist
        );
      }
    });

    onTrianglesReadyRef.current(triangles, partNames);
    state.requestRender();
  }, [presetId, params, customStl]);

  // Apply material, render mode, and clipping plane
  useEffect(() => {
    const state = sceneRefs.current;
    if (!state) return;

    const matSpec = MATERIALS[materialId];
    const maxY = Math.max(5, state.boundsSize.y);
    const clipY = (sectionRatio / 100) * (maxY + 2);
    state.clipPlane.set(new THREE.Vector3(0, -1, 0), clipY);
    const isClipping = sectionRatio < 99;
    state.sectionMarker.visible = isClipping;
    state.sectionMarker.position.y = clipY;

    state.cadContainer.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      // Remove old edge overlay children if any
      const oldEdges = obj.children.filter((c) => c.userData.isEdgeOverlay);
      for (const e of oldEdges) {
        if (e instanceof THREE.LineSegments) e.geometry.dispose();
        obj.remove(e);
      }

      const role = obj.userData.partMeta?.role ?? 'primary';
      const oldMat = obj.material;
      if (Array.isArray(oldMat)) oldMat.forEach((m) => m.dispose());
      else oldMat?.dispose();

      const clippingPlanes = isClipping ? [state.clipPlane] : [];

      if (renderMode === 'normals') {
        obj.material = new THREE.MeshNormalMaterial({
          clippingPlanes,
          side: isClipping ? THREE.DoubleSide : THREE.FrontSide,
        });
      } else if (renderMode === 'wireframe') {
        obj.material = new THREE.MeshStandardMaterial({
          color: '#1e293b',
          wireframe: true,
          clippingPlanes,
        });
      } else if (renderMode === 'xray') {
        obj.material = new THREE.MeshPhysicalMaterial({
          color: '#3b82f6',
          transparent: true,
          opacity: 0.22,
          roughness: 0.3,
          metalness: 0.1,
          depthWrite: false,
          clippingPlanes,
        });
        const edgesGeo = new THREE.EdgesGeometry(obj.geometry, 22);
        const edges = new THREE.LineSegments(
          edgesGeo,
          new THREE.LineBasicMaterial({
            color: '#1e3a8a',
            transparent: true,
            opacity: 0.65,
            clippingPlanes,
          })
        );
        edges.userData.isEdgeOverlay = true;
        obj.add(edges);
      } else {
        // Shaded PBR with distinct contrast per part role (primary vs secondary vs fastener)
        const baseColor =
          role === 'fastener'
            ? '#334155'
            : role === 'secondary'
              ? matSpec.accentHex
              : matSpec.colorHex;
        const roughness =
          role === 'fastener'
            ? 0.48
            : role === 'secondary'
              ? Math.min(0.85, matSpec.roughness + 0.25)
              : matSpec.roughness;
        const metalness = role === 'fastener' ? 0.85 : matSpec.metalness;

        obj.material = new THREE.MeshPhysicalMaterial({
          color: baseColor,
          metalness,
          roughness,
          clearcoat: matSpec.id === 'nylon_pa12' ? 0 : 0.18,
          clearcoatRoughness: 0.25,
          clippingPlanes,
          side: isClipping ? THREE.DoubleSide : THREE.FrontSide,
        });
      }
    });

    state.requestRender();
  }, [materialId, renderMode, sectionRatio, presetId, params, customStl]);

  // Update exploded target
  useEffect(() => {
    const state = sceneRefs.current;
    if (!state) return;
    state.targetExplode = explodeRatio / 100;
    state.requestRender();
  }, [explodeRatio]);

  // Camera preset transition
  const focusCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const state = sceneRefs.current;
    if (!state) return;

    const maxSpan = Math.max(state.boundsSize.x, state.boundsSize.y, state.boundsSize.z, 45);
    const dist = maxSpan * 2.15;
    _targetLookAt.copy(state.boundsCenter);

    if (preset === 'iso') {
      _targetCamPos.set(dist * 0.78, dist * 0.62 + state.boundsCenter.y, dist * 0.78);
    } else if (preset === 'top') {
      _targetCamPos.set(0.01, dist * 1.35 + state.boundsCenter.y, 0.01);
    } else if (preset === 'front') {
      _targetCamPos.set(0, state.boundsCenter.y + 4, dist * 1.25);
    } else {
      _targetCamPos.set(dist * 1.25, state.boundsCenter.y + 4, 0);
    }

    state.camAnimating = true;
    state.requestRender();
  };

  // Keyboard shortcut H to toggle bottom dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="relative w-full h-full min-h-[480px] bg-[#EAECEF] overflow-hidden select-none">
      {/* Dedicated WebGL canvas mount */}
      <div
        ref={mountRef}
        data-testid="cad-webgl-viewport"
        className="w-full h-full"
        aria-label="Interactive 3D CAD Viewport"
      />

      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#EAECEF] text-slate-800 p-6 text-center z-20">
          <p className="text-base font-semibold">3D Graphics Context Suspended</p>
          <p className="text-sm text-slate-600 mt-1 max-w-md">
            Your browser temporarily paused WebGL rendering. Reload or switch tabs to restore the viewport.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Spec Overlay (No pills, no backdrop blur over WebGL) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 bg-white/95 border border-slate-200 rounded-lg px-3.5 py-2.5 shadow-sm">
        <div className="text-xs font-medium text-slate-500">{partLabel}</div>
        <div className="mt-0.5 flex items-center gap-3 text-xs font-mono tabular-nums text-slate-900">
          <span>
            {analytics.boundingBoxMm.x} × {analytics.boundingBoxMm.y} × {analytics.boundingBoxMm.z} mm
          </span>
          <span className="text-slate-300" aria-hidden="true">|</span>
          <span>{analytics.volumeCm3.toFixed(2)} cm³</span>
          <span className="text-slate-300" aria-hidden="true">|</span>
          <span>{analytics.massGrams.toFixed(1)} g</span>
        </div>
      </div>

      {/* Top-Right Fit Camera Button */}
      <button
        type="button"
        onClick={() => focusCamera(cameraPreset)}
        aria-label="Fit part to viewport"
        className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white/95 hover:bg-white border border-slate-200 rounded-lg shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Maximize2 className="w-3.5 h-3.5 text-slate-500" />
        Fit View
      </button>

      {/* Collapsible Bottom Control Dock (Zero Center Occlusion, No backdrop-blur) */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-10 transition-transform duration-200 ease-out w-[min(900px,95%)] ${
          dockCollapsed ? 'bottom-0 translate-y-[calc(100%-34px)]' : 'bottom-4 translate-y-0'
        }`}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            aria-expanded={!dockCollapsed}
            className="inline-flex items-center gap-1.5 px-3.5 py-1 text-xs font-medium text-slate-700 bg-white border border-b-0 border-slate-200 rounded-t-lg shadow-sm hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Show Controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Hide Controls
              </>
            )}
          </button>
        </div>

        <div className="bg-white/96 border border-slate-200 rounded-xl shadow-md px-4 py-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5">
          {/* Camera View Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg" role="group" aria-label="Camera views">
            {(
              [
                { id: 'iso', label: 'Iso' },
                { id: 'top', label: 'Top' },
                { id: 'front', label: 'Front' },
                { id: 'right', label: 'Right' },
              ] as const
            ).map((view) => (
              <button
                key={view.id}
                type="button"
                onClick={() => focusCamera(view.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cameraPreset === view.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {view.label}
              </button>
            ))}
          </div>

          {/* Render Modes */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg" role="group" aria-label="Display mode">
            {(
              [
                { id: 'pbr', label: 'Shaded' },
                { id: 'xray', label: 'X-Ray' },
                { id: 'wireframe', label: 'Wire' },
                { id: 'normals', label: 'Normals' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setRenderMode(mode.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  renderMode === mode.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Material Swatches */}
          <div className="flex items-center gap-1.5" role="group" aria-label="Material finish">
            {(Object.keys(MATERIALS) as MaterialId[]).map((id) => {
              const mat = MATERIALS[id];
              const active = materialId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onMaterialChange(id)}
                  title={mat.name}
                  aria-label={`Select material ${mat.name}`}
                  aria-pressed={active}
                  className={`w-6 h-6 rounded-md border transition-transform cursor-pointer ${
                    active
                      ? 'border-blue-700 ring-2 ring-blue-600/25 scale-105'
                      : 'border-slate-300 hover:scale-105'
                  }`}
                  style={{ background: mat.swatchCss }}
                />
              );
            })}
          </div>

          {/* Explode & Section Cut Sliders */}
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-700 whitespace-nowrap">
              <span className="font-medium">Explode</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={explodeRatio}
                onChange={(e) => setExplodeRatio(Number(e.target.value))}
                aria-label="Exploded view separation"
                className="cad-slider w-20"
              />
              <span className="font-mono tabular-nums text-slate-500 w-8 text-right">
                {explodeRatio}%
              </span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 whitespace-nowrap">
              <span className="font-medium">Section Z</span>
              <input
                type="range"
                min={15}
                max={100}
                step={1}
                value={sectionRatio}
                onChange={(e) => setSectionRatio(Number(e.target.value))}
                aria-label="Z-axis section cut plane"
                className="cad-slider w-20"
              />
              <span className="font-mono tabular-nums text-slate-500 w-9 text-right">
                {sectionRatio}%
              </span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
