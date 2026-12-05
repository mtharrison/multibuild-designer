import { useEffect, useRef } from 'react';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getPolygonBounds } from '../../domain/polygon';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';

interface CameraRigProps {
  orbitEnabled: boolean;
}

export function CameraRig({ orbitEnabled }: CameraRigProps) {
  const viewMode = useUiStore((s) => s.viewMode);
  const wallPolygon = useProjectStore((s) => s.present.wallPolygon);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const perspRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoRef = useRef<THREE.OrthographicCamera | null>(null);
  const { size } = useThree();

  const bounds = getPolygonBounds(wallPolygon);
  const cx = (bounds.minX + bounds.maxX) / 2 || 700;
  const cy = (bounds.minY + bounds.maxY) / 2 || 450;
  const span = Math.max(bounds.width || 1400, bounds.height || 900, 400);

  // Frame wall nicely whenever viewMode toggles
  useEffect(() => {
    const controls = controlsRef.current;
    if (viewMode === '2d') {
      const cam = orthoRef.current;
      if (cam) {
        const padW = Math.max(bounds.width, 400) * 1.32;
        const padH = Math.max(bounds.height, 400) * 1.32;
        const zoomX = size.width / padW;
        const zoomY = size.height / padH;
        cam.position.set(cx, cy, 2400);
        cam.zoom = Math.max(0.12, Math.min(zoomX, zoomY));
        cam.updateProjectionMatrix();
      }
      if (controls) {
        controls.target.set(cx, cy, 0);
        controls.update();
      }
    } else {
      const cam = perspRef.current;
      if (cam) {
        cam.position.set(cx + span * 0.32, cy + span * 0.16, span * 1.38);
        cam.updateProjectionMatrix();
      }
      if (controls) {
        controls.target.set(cx, cy, 30);
        controls.update();
      }
    }
    // Re-frame on viewMode switch only (do not jump while user edits vertices)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  return (
    <>
      {viewMode === '2d' ? (
        <OrthographicCamera
          ref={orthoRef}
          makeDefault
          position={[cx, cy, 2400]}
          zoom={Math.max(0.2, Math.min(size.width / (span * 1.35), size.height / (span * 1.35)))}
          near={1}
          far={20000}
        />
      ) : (
        <PerspectiveCamera
          ref={perspRef}
          makeDefault
          fov={38}
          position={[cx + span * 0.32, cy + span * 0.16, span * 1.38]}
          near={2}
          far={50000}
        />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={orbitEnabled}
        enableRotate={viewMode === '3d'}
        enableDamping
        dampingFactor={0.12}
        target={[cx, cy, viewMode === '3d' ? 30 : 0]}
        maxPolarAngle={Math.PI * 0.85}
        minPolarAngle={Math.PI * 0.12}
        minDistance={120}
        maxDistance={12000}
        mouseButtons={
          viewMode === '2d'
            ? {
                LEFT: THREE.MOUSE.PAN,
                MIDDLE: THREE.MOUSE.DOLLY,
                RIGHT: THREE.MOUSE.PAN,
              }
            : {
                LEFT: THREE.MOUSE.ROTATE,
                MIDDLE: THREE.MOUSE.DOLLY,
                RIGHT: THREE.MOUSE.PAN,
              }
        }
      />
    </>
  );
}
