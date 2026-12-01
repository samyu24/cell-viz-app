import React, { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { WellData } from '../types/index.js';
import { getHeatmapColor, HeatmapTheme } from '../shared/HeatmapColors.ts';
import { Box, Layers } from 'lucide-react';

interface Plate3DViewerProps {
  wells: WellData[];
  plateFormat: 96 | 384;
  theme: HeatmapTheme;
}

const WellCylinder: React.FC<{
  position: [number, number, number];
  height: number;
  color: string;
  wellName: string;
}> = ({ position, height, color, wellName }) => {
  const meshRef = useRef<THREE.Mesh>(null);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        roughness: 0.3,
        metalness: 0.1,
      }),
    [color]
  );

  return (
    <mesh
      ref={meshRef}
      position={[position[0], height / 2, position[2]]}
      material={material}
      castShadow
      receiveShadow
    >
      <cylinderGeometry args={[0.32, 0.32, Math.max(0.08, height), 24]} />
    </mesh>
  );
};

function PlateBase({ rows, cols }: { rows: number; cols: number }) {
  const width = cols * 0.8;
  const depth = rows * 0.8;

  return (
    <mesh position={[width / 2 - 0.4, -0.1, depth / 2 - 0.4]} receiveShadow>
      <boxGeometry args={[width + 0.6, 0.2, depth + 0.6]} />
      <meshStandardMaterial color="#0d1f13" roughness={0.5} />
    </mesh>
  );
}

export const Plate3DViewer: React.FC<Plate3DViewerProps> = ({
  wells,
  plateFormat,
  theme,
}) => {
  const rows = plateFormat === 96 ? 8 : 16;
  const cols = plateFormat === 96 ? 12 : 24;

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Box className="w-5 h-5 text-emerald-700" />
          <h3 className="text-base font-bold text-slate-900">
            Interactive 3D Plate Topography
          </h3>
        </div>
        <span className="text-xs text-slate-500 font-mono">
          Drag to rotate • Scroll to zoom
        </span>
      </div>

      <div className="h-96 w-full rounded-xl bg-slate-950 overflow-hidden relative">
        <Canvas
          shadows
          camera={{ position: [cols * 0.4, rows * 0.8, cols * 0.8], fov: 45 }}
        >
          <ambientLight intensity={0.7} />
          <directionalLight position={[10, 20, 15]} intensity={1.2} castShadow />
          <pointLight position={[-10, 10, -10]} intensity={0.5} />

          <group position={[0, 0, 0]}>
            <PlateBase rows={rows} cols={cols} />

            {wells.map((w, idx) => {
              const r = w.row;
              const c = w.col;
              const posX = c * 0.8;
              const posZ = r * 0.8;

              const viability = w.viabilityPercent ?? 100;
              // Height corresponds to Absorbance / Viability %
              const height = (w.rawAbsorbance || 0.1) * 2.5;
              const color = getHeatmapColor(viability, theme);

              return (
                <WellCylinder
                  key={idx}
                  position={[posX, 0, posZ]}
                  height={height}
                  color={color}
                  wellName={w.wellName}
                />
              );
            })}
          </group>

          <OrbitControls makeDefault enablePan enableZoom enableRotate />
        </Canvas>

        {/* 3D View HUD */}
        <div className="absolute bottom-3 right-3 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg text-white font-mono text-xs border border-slate-700/50">
          Z-Axis: Raw OD Absorbance
        </div>
      </div>
    </div>
  );
};
