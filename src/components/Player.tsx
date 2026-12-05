/**
 * Player.tsx - 玩家实体组件
 * 渲染玩家模型、处理移动和动画
 */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Html } from '@react-three/drei';

interface PlayerProps {
  id?: string;
  position: [number, number, number];
  username: string;
  isLocal: boolean;
  role: 'civilian' | 'custodian';
}

export function Player({ position, username, isLocal, role }: PlayerProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const groupRef = useRef<THREE.Group>(null);

  // 临时使用简单几何体（后续替换为Low-Poly模型）
  const color = role === 'civilian' ? '#3498db' : '#e74c3c';
  const height = 1.8;

  useFrame((state) => {
    if (!meshRef.current) return;

    // 简单的呼吸动画
    meshRef.current.position.y = Math.sin(state.clock.elapsedTime * 2) * 0.05 + height / 2;
  });

  return (
    <group ref={groupRef} position={position}>
      {/* 玩家胶囊体 */}
      <mesh ref={meshRef} castShadow position={[0, height / 2, 0]}>
        <capsuleGeometry args={[0.3, height - 0.6, 8, 16]} />
        <meshStandardMaterial
          color={color}
          flatShading // Low-Poly风格的平面着色
          roughness={0.7}
          metalness={0.1}
        />
      </mesh>

      {/* 头部标记 */}
      <mesh position={[0, height + 0.2, 0]}>
        <sphereGeometry args={[0.15, 8, 8]} />
        <meshStandardMaterial
          color={isLocal ? '#f39c12' : color}
          emissive={isLocal ? '#f39c12' : '#000000'}
          emissiveIntensity={isLocal ? 0.3 : 0}
        />
      </mesh>

      {/* 玩家名称标签 */}
      <Html position={[0, height + 0.6, 0]} center distanceFactor={8}>
        <div
          style={{
            background: 'rgba(0, 0, 0, 0.7)',
            color: 'white',
            padding: '4px 8px',
            borderRadius: '4px',
            fontSize: '12px',
            whiteSpace: 'nowrap',
            border: isLocal ? '2px solid #f39c12' : 'none'
          }}
        >
          {username}
        </div>
      </Html>

      {/* 地面阴影标记 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[0.5, 16]} />
        <meshBasicMaterial
          color="#000000"
          transparent
          opacity={0.3}
        />
      </mesh>
    </group>
  );
}
