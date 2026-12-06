import { Html, Line } from '@react-three/drei';
import { formatLength } from '../../domain/units';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';

export function RulerOverlay() {
  const rulerPoints = useUiStore((s) => s.rulerPoints);
  const displayUnit = useProjectStore((s) => s.present.displayUnit);

  if (rulerPoints.length === 0) return null;

  const p1 = rulerPoints[0];
  const p2 = rulerPoints[1];

  const dx = p2 ? Math.abs(p2[0] - p1[0]) : 0;
  const dy = p2 ? Math.abs(p2[1] - p1[1]) : 0;
  const dz = p2 ? Math.abs(p2[2] - p1[2]) : 0;
  const total = p2 ? Math.hypot(dx, dy, dz) : 0;
  const mid: [number, number, number] = p2
    ? [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2 + 12]
    : [p1[0], p1[1], p1[2] + 12];

  return (
    <group>
      <mesh position={p1}>
        <sphereGeometry args={[7, 16, 16]} />
        <meshBasicMaterial color="#22d3ee" />
      </mesh>

      {p2 && (
        <>
          <mesh position={p2}>
            <sphereGeometry args={[7, 16, 16]} />
            <meshBasicMaterial color="#22d3ee" />
          </mesh>
          <Line
            points={[p1, p2]}
            color="#22d3ee"
            lineWidth={2.5}
          />
          <Html
            position={mid}
            center
            wrapperClass="pointer-events-none select-none"
            zIndexRange={[20, 0]}
            style={{ pointerEvents: 'none' }}
          >
            <div className="whitespace-nowrap rounded-md bg-slate-950/95 px-2.5 py-1 text-[11px] font-mono text-cyan-200 shadow-lg ring-1 ring-cyan-500/60">
              <div className="font-bold text-cyan-100">{formatLength(total, displayUnit)}</div>
              <div className="text-[10px] text-slate-300">
                ΔX {formatLength(dx, displayUnit)} · ΔY {formatLength(dy, displayUnit)} · ΔZ{' '}
                {formatLength(dz, displayUnit)}
              </div>
            </div>
          </Html>
        </>
      )}
    </group>
  );
}
