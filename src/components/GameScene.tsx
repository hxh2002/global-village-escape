/**
 * GameScene.tsx - 主游戏场景
 * 包含3D渲染、光照、地面和玩家实体
 */
import { Canvas } from '@react-three/fiber';
import { Sky, Grid } from '@react-three/drei';


interface GameSceneProps {
  children?: React.ReactNode;
}

export function GameScene({ children }: GameSceneProps) {
  return (
    <Canvas
      camera={{ position: [15, 15, 15], fov: 45 }}
      shadows
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        touchAction: 'none' // 禁用默认触摸行为
      }}
    >
      {/* 天空盒 */}
      <Sky
        distance={450000}
        sunPosition={[10, 5, -10]}
        inclination={0.6}
        azimuth={0.25}
      />

      {/* 环境光 */}
      <ambientLight intensity={0.4} />

      {/* 主光源 - 模拟太阳 */}
      <directionalLight
        position={[20, 30, 10]}
        intensity={1.5}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-50}
        shadow-camera-right={50}
        shadow-camera-top={50}
        shadow-camera-bottom={-50}
        shadow-camera-near={0.5}
        shadow-camera-far={100}
        shadow-bias={-0.0001}
      />

      {/* 补光 */}
      <hemisphereLight
        args={['#87CEEB', '#8B7355', 0.3]}
      />

      {/* 地面网格 */}
      <Grid
        args={[100, 100]}
        cellSize={2}
        cellThickness={0.5}
        cellColor={'#555555'}
        sectionSize={10}
        sectionThickness={1}
        sectionColor={'#888888'}
        fadeDistance={80}
        fadeStrength={1}
        followCamera={false}
        infiniteGrid={false}
      />

      {/* 地面平面（接收阴影） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, -0.01, 0]}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial
          color="#4a4a4a"
          roughness={0.8}
          metalness={0.2}
        />
      </mesh>

      {/* 子组件（玩家等） */}
      {children}
    </Canvas>
  );
}
