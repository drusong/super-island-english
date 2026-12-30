import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { SceneSignal, ScopeKey } from '../types'

interface AdventureIslandProps {
  enabled: boolean
  viewMode: 'home' | 'playing' | 'victory'
  scope: ScopeKey
  level: number
  unlockedCount: number
  signal: SceneSignal | null
  onRobotTap?: () => void
}

interface BurstParticle {
  mesh: THREE.Mesh
  velocity: THREE.Vector3
  rotSpeed: THREE.Vector3
  life: number
  maxLife: number
}

export function AdventureIsland({
  enabled,
  viewMode,
  scope,
  level,
  unlockedCount,
  signal,
  onRobotTap,
}: AdventureIslandProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  // Latest props synced to animation loop via refs (avoids rebuilding WebGL context)
  const propsRef = useRef({ viewMode, scope, level, unlockedCount, onRobotTap })
  propsRef.current = { viewMode, scope, level, unlockedCount, onRobotTap }

  const triggerRef = useRef<((type: SceneSignal['type'], combo?: number) => void) | null>(null)

  useEffect(() => {
    if (!signal || !triggerRef.current) return
    triggerRef.current(signal.type, signal.combo)
  }, [signal])

  useEffect(() => {
    if (!enabled) return
    const container = containerRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglFailed(true)
      return
    }

    const width = container.clientWidth || window.innerWidth
    const height = container.clientHeight || window.innerHeight
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0xb8ebff, 0.014)

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100)
    camera.position.set(0, 5.2, 11.4)
    camera.lookAt(0, 0.65, 0)

    // ==================== Lighting ====================
    const hemiLight = new THREE.HemisphereLight(0xfffdf5, 0x52b69a, 1.15)
    scene.add(hemiLight)

    const sunLight = new THREE.DirectionalLight(0xfff5db, 1.65)
    sunLight.position.set(8, 14, 9)
    sunLight.castShadow = true
    sunLight.shadow.mapSize.width = 1024
    sunLight.shadow.mapSize.height = 1024
    sunLight.shadow.camera.near = 2
    sunLight.shadow.camera.far = 34
    const d = 8.5
    sunLight.shadow.camera.left = -d
    sunLight.shadow.camera.right = d
    sunLight.shadow.camera.top = d
    sunLight.shadow.camera.bottom = -d
    sunLight.shadow.bias = -0.0005
    scene.add(sunLight)

    const rimLight = new THREE.DirectionalLight(0x74c0fc, 0.55)
    rimLight.position.set(-9, 6, -8)
    scene.add(rimLight)

    // ==================== Helpers ====================
    const stdMat = (color: number, roughness = 0.55, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive,
        emissiveIntensity,
        flatShading: true,
      })

    const smoothMat = (color: number, roughness = 0.35, metalness = 0.1, emissive = 0x000000, emissiveIntensity = 0) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive,
        emissiveIntensity,
      })

    // ==================== Main Floating Island ====================
    const worldGroup = new THREE.Group()
    scene.add(worldGroup)

    const islandGroup = new THREE.Group()
    worldGroup.add(islandGroup)

    // Earth underside cone
    const rockGeo = new THREE.ConeGeometry(4.45, 3.2, 9)
    const rockMesh = new THREE.Mesh(rockGeo, stdMat(0xc98a5b, 0.85))
    rockMesh.rotation.x = Math.PI
    rockMesh.position.y = -1.6
    rockMesh.receiveShadow = true
    islandGroup.add(rockMesh)

    // Lower tip rock
    const tipMesh = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.9, 7), stdMat(0xa96f48, 0.9))
    tipMesh.rotation.x = Math.PI
    tipMesh.position.set(0.15, -3.15, -0.1)
    islandGroup.add(tipMesh)

    // Lush emerald grass cap
    const grassGeo = new THREE.CylinderGeometry(4.65, 4.42, 0.72, 18)
    const grassMesh = new THREE.Mesh(grassGeo, stdMat(0x55d878, 0.72))
    grassMesh.position.y = 0
    grassMesh.receiveShadow = true
    islandGroup.add(grassMesh)

    // Inner bright meadow lawn
    const innerLawn = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.85, 0.14, 18), stdMat(0x7be882, 0.75))
    innerLawn.position.y = 0.36
    innerLawn.receiveShadow = true
    islandGroup.add(innerLawn)

    // Decorative stepping stones
    const stonePositions: [number, number][] = [
      [0, 1.9],
      [-0.85, 1.55],
      [0.85, 1.55],
      [-1.5, 0.45],
      [1.5, 0.45],
      [0, -0.35],
    ]
    stonePositions.forEach(([sx, sz]) => {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 7), stdMat(0xf4efe6, 0.8))
      st.position.set(sx, 0.43, sz)
      st.receiveShadow = true
      islandGroup.add(st)
    })

    // Small rim pebbles & flowers
    const flowerColors = [0xff6b8a, 0xffd166, 0xffffff, 0x9b89ff]
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + 0.22
      const radius = 3.9 + (i % 3) * 0.18
      const flower = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.11, 0),
        smoothMat(flowerColors[i % flowerColors.length], 0.4)
      )
      flower.position.set(Math.cos(angle) * radius, 0.42, Math.sin(angle) * radius)
      islandGroup.add(flower)
    }

    // ==================== Central Achievement Beacon (Star Tower) ====================
    const beaconGroup = new THREE.Group()
    beaconGroup.position.set(0, 0.42, -2.25)
    islandGroup.add(beaconGroup)

    const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.28, 8), stdMat(0xfff9ee, 0.5))
    ped1.position.y = 0.14
    ped1.castShadow = true
    ped1.receiveShadow = true
    beaconGroup.add(ped1)

    const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.78, 0.36, 8), stdMat(0xe8f4ff, 0.45))
    ped2.position.y = 0.46
    ped2.castShadow = true
    beaconGroup.add(ped2)

    const crystalMat = smoothMat(0x45caff, 0.2, 0.3, 0x38bdf8, 0.45)
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), crystalMat)
    crystal.position.y = 1.45
    crystal.castShadow = true
    beaconGroup.add(crystal)

    // Tier 1 upgrade: orbiting golden ring (unlockedCount >= 3)
    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.065, 10, 28),
      smoothMat(0xffcc33, 0.22, 0.65, 0xffaa00, 0.25)
    )
    goldRing.position.y = 1.45
    goldRing.rotation.x = Math.PI / 3
    beaconGroup.add(goldRing)

    // Tier 2 upgrade: orbiting rainbow gems (unlockedCount >= 6)
    const gemOrbitGroup = new THREE.Group()
    gemOrbitGroup.position.y = 1.45
    const gemColors = [0xff6b8a, 0xffd166, 0x2ecc71, 0xa55eea]
    gemColors.forEach((col, i) => {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        smoothMat(col, 0.2, 0.2, col, 0.35)
      )
      const a = (i / 4) * Math.PI * 2
      gem.position.set(Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25)
      gemOrbitGroup.add(gem)
    })
    beaconGroup.add(gemOrbitGroup)

    // Tier 3 upgrade: Floating Golden Crown atop the beacon (unlockedCount >= 10)
    const beaconCrown = new THREE.Group()
    beaconCrown.position.y = 2.45
    const crownBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.32, 0.22, 6),
      smoothMat(0xffd700, 0.22, 0.75, 0xffaa00, 0.3)
    )
    beaconCrown.add(crownBase)
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.1, 0.24, 4),
        smoothMat(0xffe066, 0.2, 0.75, 0xffaa00, 0.3)
      )
      const a = (i / 6) * Math.PI * 2
      spike.position.set(Math.cos(a) * 0.32, 0.2, Math.sin(a) * 0.32)
      beaconCrown.add(spike)
    }
    beaconGroup.add(beaconCrown)

    // ==================== U0 Landmark: Balloon Friends Plaza ====================
    const balloonGroup = new THREE.Group()
    balloonGroup.position.set(-2.95, 0.42, 0.85)
    islandGroup.add(balloonGroup)

    const balloonPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.4, 8), stdMat(0xffffff))
    balloonPost.position.y = 0.2
    balloonPost.castShadow = true
    balloonGroup.add(balloonPost)

    const balloonSpecs = [
      { color: 0xff6b8a, x: -0.35, y: 1.85, z: 0.12, s: 0.36 },
      { color: 0xfeca57, x: 0.28, y: 2.15, z: -0.1, s: 0.34 },
      { color: 0x4da6ff, x: 0.0, y: 2.45, z: 0.2, s: 0.38 },
      { color: 0xa55eea, x: -0.12, y: 1.65, z: -0.32, s: 0.3 },
    ]
    const balloons: { mesh: THREE.Mesh; baseY: number; phase: number }[] = []
    balloonSpecs.forEach((b, idx) => {
      const bMesh = new THREE.Mesh(
        new THREE.SphereGeometry(b.s, 14, 14),
        smoothMat(b.color, 0.25, 0.08)
      )
      bMesh.scale.set(0.92, 1.12, 0.92)
      bMesh.position.set(b.x, b.y, b.z)
      bMesh.castShadow = true
      balloonGroup.add(bMesh)
      balloons.push({ mesh: bMesh, baseY: b.y, phase: idx * 1.4 })

      const strGeo = new THREE.CylinderGeometry(0.015, 0.015, b.y - 0.3, 4)
      const strMesh = new THREE.Mesh(strGeo, smoothMat(0xffffff, 0.9))
      strMesh.position.set(b.x * 0.55, b.y * 0.52, b.z * 0.55)
      strMesh.rotation.z = -b.x * 0.22
      strMesh.rotation.x = b.z * 0.22
      balloonGroup.add(strMesh)
    })

    // ==================== U1 Landmark: Sunny School Desk & Giant Pencil ====================
    const schoolGroup = new THREE.Group()
    schoolGroup.position.set(-2.35, 0.42, -1.55)
    schoolGroup.rotation.y = 0.45
    islandGroup.add(schoolGroup)

    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.78), stdMat(0xe8a864))
    deskTop.position.y = 0.62
    deskTop.castShadow = true
    deskTop.receiveShadow = true
    schoolGroup.add(deskTop)
    ;[
      [-0.48, -0.3],
      [0.48, -0.3],
      [-0.48, 0.3],
      [0.48, 0.3],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), stdMat(0xb5743c))
      leg.position.set(lx, 0.3, lz)
      leg.castShadow = true
      schoolGroup.add(leg)
    })

    const bookBlue = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.11, 0.34), stdMat(0x4da6ff))
    bookBlue.position.set(-0.22, 0.74, 0.05)
    bookBlue.rotation.y = 0.18
    bookBlue.castShadow = true
    schoolGroup.add(bookBlue)

    const bookPink = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.28), stdMat(0xff6b8a))
    bookPink.position.set(-0.2, 0.84, 0.02)
    bookPink.rotation.y = -0.15
    bookPink.castShadow = true
    schoolGroup.add(bookPink)

    // Giant standing pencil
    const pencilGroup = new THREE.Group()
    pencilGroup.position.set(0.42, 1.02, -0.1)
    pencilGroup.rotation.z = -0.22
    const pencilBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 6), stdMat(0xffd166))
    pencilBody.castShadow = true
    pencilGroup.add(pencilBody)
    const pencilTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), stdMat(0xf5d0a9))
    pencilTip.position.y = 0.58
    pencilGroup.add(pencilTip)
    const pencilLead = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), stdMat(0x2d3436))
    pencilLead.position.y = 0.68
    pencilGroup.add(pencilLead)
    const pencilEraser = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 6), stdMat(0xff78a9))
    pencilEraser.position.y = -0.52
    pencilGroup.add(pencilEraser)
    schoolGroup.add(pencilGroup)

    // ==================== U2 Landmark: Kite & Spinning Pinwheel Park ====================
    const playGroup = new THREE.Group()
    playGroup.position.set(2.9, 0.42, 0.9)
    islandGroup.add(playGroup)

    const wheelPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.6, 8), stdMat(0xffffff))
    wheelPole.position.y = 0.8
    wheelPole.castShadow = true
    playGroup.add(wheelPole)

    const pinwheel = new THREE.Group()
    pinwheel.position.set(0, 1.55, 0.08)
    const bladeColors = [0xff6b8a, 0xffd166, 0x4da6ff, 0x2ecc71]
    bladeColors.forEach((col, i) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.05), smoothMat(col, 0.35))
      const pivot = new THREE.Group()
      pivot.rotation.z = (i * Math.PI) / 2
      blade.position.x = 0.28
      blade.rotation.x = 0.28
      pivot.add(blade)
      pinwheel.add(pivot)
    })
    const pinHub = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), smoothMat(0xffffff))
    pinwheel.add(pinHub)
    playGroup.add(pinwheel)

    // Cute toy ball near pinwheel
    const toyBall = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), smoothMat(0xff9f43, 0.3))
    toyBall.position.set(-0.48, 0.28, 0.35)
    toyBall.castShadow = true
    playGroup.add(toyBall)

    // ==================== U3 Landmark: Pet Forest & Frog Pond ====================
    const petGroup = new THREE.Group()
    petGroup.position.set(2.35, 0.42, -1.55)
    islandGroup.add(petGroup)

    // Low-poly pine tree helper
    const addPineTree = (tx: number, tz: number, scale: number) => {
      const tree = new THREE.Group()
      tree.position.set(tx, 0, tz)
      tree.scale.setScalar(scale)
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.55, 6), stdMat(0x8b5a2b))
      trunk.position.y = 0.27
      trunk.castShadow = true
      tree.add(trunk)
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.95, 7), stdMat(0x2ecc71))
      cone1.position.y = 0.85
      cone1.castShadow = true
      tree.add(cone1)
      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.82, 7), stdMat(0x3ce07f))
      cone2.position.y = 1.42
      cone2.castShadow = true
      tree.add(cone2)
      petGroup.add(tree)
    }
    addPineTree(0.45, -0.45, 1.05)
    addPineTree(-0.52, -0.58, 0.78)

    // Turquoise pond
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.06, 14), smoothMat(0x48dbfb, 0.15, 0.2))
    pond.position.set(-0.08, 0.03, 0.28)
    petGroup.add(pond)

    // Lily pad + cute green frog
    const lilyPad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 10), stdMat(0x1dd1a1))
    lilyPad.position.set(-0.06, 0.08, 0.3)
    petGroup.add(lilyPad)

    const frogGroup = new THREE.Group()
    frogGroup.position.set(-0.06, 0.22, 0.3)
    const frogBody = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), smoothMat(0x2ecc71, 0.35))
    frogBody.scale.set(1.1, 0.85, 1)
    frogBody.castShadow = true
    frogGroup.add(frogBody)
    ;[-0.09, 0.09].forEach((ex) => {
      const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), smoothMat(0xffffff))
      eyeW.position.set(ex, 0.14, 0.11)
      frogGroup.add(eyeW)
      const eyeP = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), smoothMat(0x1e272e))
      eyeP.position.set(ex, 0.15, 0.16)
      frogGroup.add(eyeP)
    })
    petGroup.add(frogGroup)

    // ==================== U4 Landmark: Lunchtime Picnic Umbrella & Pizza ====================
    const lunchGroup = new THREE.Group()
    lunchGroup.position.set(-1.75, 0.42, 2.35)
    islandGroup.add(lunchGroup)

    const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.45, 8), stdMat(0xf5f6fa))
    tableLeg.position.y = 0.22
    lunchGroup.add(tableLeg)

    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 12), stdMat(0xffffff))
    tableTop.position.y = 0.48
    tableTop.castShadow = true
    tableTop.receiveShadow = true
    lunchGroup.add(tableTop)

    // Golden pizza on the table
    const pizza = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 12), stdMat(0xffbe3d))
    pizza.position.set(-0.08, 0.55, 0.02)
    lunchGroup.add(pizza)

    // Shiny red apple
    const apple = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), smoothMat(0xff4757, 0.25))
    apple.position.set(0.28, 0.62, 0.14)
    lunchGroup.add(apple)

    // Cute sun umbrella
    const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.35, 6), stdMat(0xeccc68))
    umbPole.position.set(0.32, 0.72, -0.22)
    umbPole.rotation.z = -0.14
    lunchGroup.add(umbPole)

    const umbTop = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.32, 8), stdMat(0xff6b81))
    umbTop.position.set(0.41, 1.36, -0.22)
    umbTop.rotation.z = -0.14
    umbTop.castShadow = true
    lunchGroup.add(umbTop)

    // ==================== Bonus U5-U9 Satellite Beach Island ====================
    const bonusIsland = new THREE.Group()
    bonusIsland.position.set(6.1, 0.6, -2.5)
    worldGroup.add(bonusIsland)

    const bonusRock = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.5, 7), stdMat(0xd4956a))
    bonusRock.rotation.x = Math.PI
    bonusRock.position.y = -0.75
    bonusIsland.add(bonusRock)

    const bonusSand = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.45, 0.32, 12), stdMat(0xffe08a))
    bonusIsland.add(bonusSand)

    const bonusLighthouse = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.15, 8), stdMat(0xffffff))
    bonusLighthouse.position.set(0, 0.7, 0)
    bonusIsland.add(bonusLighthouse)

    const bonusRoof = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.36, 8), stdMat(0xff6b6b))
    bonusRoof.position.set(0, 1.45, 0)
    bonusIsland.add(bonusRoof)

    const bonusOrbMat = smoothMat(0xffe66d, 0.2, 0.1, 0xffcc00, 0.8)
    const bonusOrb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), bonusOrbMat)
    bonusOrb.position.set(0, 1.22, 0)
    bonusIsland.add(bonusOrb)

    // ==================== 3D Companion Robot: Sparky ====================
    const robotGroup = new THREE.Group()
    robotGroup.position.set(0, 0.42, 1.15)
    islandGroup.add(robotGroup)

    const robotClickableMeshes: THREE.Object3D[] = []
    const registerRobotPart = (m: THREE.Object3D) => {
      robotClickableMeshes.push(m)
      return m
    }

    // Feet
    const footMat = smoothMat(0x3a7bd5, 0.35, 0.15)
    const leftFoot = registerRobotPart(new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.16, 6, 10), footMat))
    leftFoot.position.set(-0.22, 0.18, 0.04)
    leftFoot.rotation.x = Math.PI / 2
    leftFoot.castShadow = true
    robotGroup.add(leftFoot)

    const rightFoot = registerRobotPart(new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.16, 6, 10), footMat))
    rightFoot.position.set(0.22, 0.18, 0.04)
    rightFoot.rotation.x = Math.PI / 2
    rightFoot.castShadow = true
    robotGroup.add(rightFoot)

    // Body
    const torso = registerRobotPart(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.36, 10, 16), smoothMat(0x4facfe, 0.28, 0.12))
    )
    torso.position.y = 0.72
    torso.castShadow = true
    robotGroup.add(torso)

    // Belly heart/star emblem
    const bellyScreen = registerRobotPart(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.23, 0.23, 0.08, 16),
        smoothMat(0xfff5c0, 0.2, 0.1, 0xffd166, 0.45)
      )
    )
    bellyScreen.rotation.x = Math.PI / 2
    bellyScreen.position.set(0, 0.72, 0.39)
    robotGroup.add(bellyScreen)

    // Head Group
    const headGroup = new THREE.Group()
    headGroup.position.set(0, 1.46, 0)
    robotGroup.add(headGroup)

    const headMesh = registerRobotPart(
      new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 16), smoothMat(0xffffff, 0.22, 0.08))
    )
    headMesh.scale.set(1.12, 0.96, 1.0)
    headMesh.castShadow = true
    headGroup.add(headMesh)

    // Visor
    const visor = registerRobotPart(
      new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.34, 0.24), smoothMat(0x1b264f, 0.18, 0.35))
    )
    visor.position.set(0, 0.02, 0.36)
    headGroup.add(visor)

    // Glowing Cyan Eyes
    const eyeMat = smoothMat(0x5efce8, 0.1, 0.1, 0x38f9d7, 0.95)
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), eyeMat)
    leftEye.position.set(-0.17, 0.04, 0.47)
    headGroup.add(leftEye)

    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), eyeMat)
    rightEye.position.set(0.17, 0.04, 0.47)
    headGroup.add(rightEye)

    // Rosy cheeks
    const cheekMat = smoothMat(0xff8fab, 0.4)
    ;[-0.3, 0.3].forEach((cx) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), cheekMat)
      cheek.position.set(cx, -0.09, 0.43)
      headGroup.add(cheek)
    })

    // Ear pods
    const earMat = smoothMat(0xff9f43, 0.3)
    ;[-0.54, 0.54].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12), earMat)
      ear.rotation.z = Math.PI / 2
      ear.position.set(ex, 0.02, 0)
      headGroup.add(ear)
    })

    // Antenna
    const antennaStem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 8), smoothMat(0xcbd5e1))
    antennaStem.position.set(0, 0.56, 0)
    headGroup.add(antennaStem)

    const antennaOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      smoothMat(0xffd166, 0.15, 0.2, 0xffaa00, 0.7)
    )
    antennaOrb.position.set(0, 0.76, 0)
    headGroup.add(antennaOrb)

    // Sparky Crown (appears when level >= 3)
    const sparkyCrown = new THREE.Group()
    sparkyCrown.position.set(0, 0.49, 0)
    const sCrownRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.2, 0.14, 6),
      smoothMat(0xffd700, 0.2, 0.7, 0xffaa00, 0.3)
    )
    sparkyCrown.add(sCrownRing)
    headGroup.add(sparkyCrown)

    // Arms
    const armMat = smoothMat(0x74c0fc, 0.3)
    const leftArm = new THREE.Group()
    leftArm.position.set(-0.52, 0.9, 0)
    const leftArmMesh = registerRobotPart(new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.26, 6, 10), armMat))
    leftArmMesh.position.y = -0.14
    leftArmMesh.castShadow = true
    leftArm.add(leftArmMesh)
    robotGroup.add(leftArm)

    const rightArm = new THREE.Group()
    rightArm.position.set(0.52, 0.9, 0)
    const rightArmMesh = registerRobotPart(new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.26, 6, 10), armMat))
    rightArmMesh.position.y = -0.14
    rightArmMesh.castShadow = true
    rightArm.add(rightArmMesh)
    robotGroup.add(rightArm)

    // ==================== Floating Fluffy Clouds ====================
    const clouds: { group: THREE.Group; speed: number; baseY: number; phase: number }[] = []
    const cloudMat = smoothMat(0xffffff, 0.92)
    const cloudConfigs = [
      { x: -7.5, y: 4.2, z: -6.5, s: 1.15, speed: 0.14 },
      { x: 6.8, y: 4.8, z: -8.2, s: 1.35, speed: 0.1 },
      { x: -3.2, y: 5.5, z: -10.5, s: 1.0, speed: 0.12 },
      { x: 9.2, y: 2.8, z: -5.5, s: 0.85, speed: 0.16 },
    ]
    cloudConfigs.forEach((cfg, idx) => {
      const cg = new THREE.Group()
      const puffs: [number, number, number, number][] = [
        [0, 0, 0, 0.72],
        [-0.62, -0.12, 0.08, 0.52],
        [0.64, -0.14, -0.05, 0.55],
        [0.15, 0.22, -0.1, 0.5],
      ]
      puffs.forEach(([px, py, pz, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), cloudMat)
        puff.position.set(px, py, pz)
        cg.add(puff)
      })
      cg.scale.setScalar(cfg.s)
      cg.position.set(cfg.x, cfg.y, cfg.z)
      scene.add(cg)
      clouds.push({ group: cg, speed: cfg.speed, baseY: cfg.y, phase: idx * 2.1 })
    })

    // ==================== Burst Particle System ====================
    const particles: BurstParticle[] = []
    const particleGeo = new THREE.OctahedronGeometry(0.14, 0)
    const confettiPalette = [0xff6b8a, 0xffd166, 0x4da6ff, 0x2ecc71, 0xa55eea, 0xff9f43, 0x5efce8]

    const spawnBurst = (origin: THREE.Vector3, count: number, power = 1) => {
      for (let i = 0; i < count; i++) {
        const color = confettiPalette[Math.floor(Math.random() * confettiPalette.length)]
        const mesh = new THREE.Mesh(
          particleGeo,
          smoothMat(color, 0.2, 0.2, color, 0.45)
        )
        mesh.position.copy(origin)
        const theta = Math.random() * Math.PI * 2
        const speed = (1.6 + Math.random() * 2.8) * power
        const velocity = new THREE.Vector3(
          Math.cos(theta) * speed * 0.75,
          (2.8 + Math.random() * 3.4) * power,
          Math.sin(theta) * speed * 0.75
        )
        const rotSpeed = new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9
        )
        scene.add(mesh)
        particles.push({
          mesh,
          velocity,
          rotSpeed,
          life: 0,
          maxLife: 1.0 + Math.random() * 0.75,
        })
      }
    }

    // ==================== Animation State ====================
    let celebrateTimer = 0
    let superCelebrate = false
    let encourageTimer = 0
    let victoryTimer = 0
    let orbitYaw = 0
    let targetYaw = 0
    let userHasDragged = false
    let isDragging = false
    let dragMoved = false
    let lastPointerX = 0

    const triggerReaction = (type: SceneSignal['type'], combo = 1) => {
      if (type === 'celebrate' || type === 'super-celebrate') {
        celebrateTimer = type === 'super-celebrate' || combo >= 3 ? 1.35 : 0.95
        superCelebrate = type === 'super-celebrate' || combo >= 3
        const origin = new THREE.Vector3()
        robotGroup.getWorldPosition(origin)
        origin.y += 1.4
        spawnBurst(origin, superCelebrate ? 38 : 20, superCelebrate ? 1.25 : 0.95)
      } else if (type === 'encourage') {
        encourageTimer = 0.7
      } else if (type === 'victory') {
        victoryTimer = 3.2
        const center = new THREE.Vector3(0, 2.2, 0)
        spawnBurst(center, 55, 1.45)
        setTimeout(() => {
          spawnBurst(new THREE.Vector3(-2.1, 2.6, 0.5), 30, 1.25)
          spawnBurst(new THREE.Vector3(2.1, 2.6, 0.5), 30, 1.25)
        }, 420)
      }
    }
    triggerRef.current = triggerReaction

    // ==================== Pointer Orbit + Click Robot ====================
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true
      dragMoved = false
      lastPointerX = e.clientX
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return
      const dx = e.clientX - lastPointerX
      if (Math.abs(dx) > 3) {
        dragMoved = true
        userHasDragged = true
      }
      lastPointerX = e.clientX
      targetYaw += dx * 0.0085
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return
      isDragging = false
      if (!dragMoved) {
        const rect = renderer.domElement.getBoundingClientRect()
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
        raycaster.setFromCamera(pointer, camera)
        const hits = raycaster.intersectObjects(robotClickableMeshes, false)
        if (hits.length > 0) {
          triggerReaction('celebrate', 1)
          propsRef.current.onRobotTap?.()
        }
      }
    }

    const domEl = renderer.domElement
    domEl.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

    // ==================== Resize Handler ====================
    const onResize = () => {
      if (!container) return
      const w = container.clientWidth || window.innerWidth
      const h = container.clientHeight || window.innerHeight
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)

    // ==================== Render Loop ====================
    const clock = new THREE.Clock()
    let rafId = 0
    const desiredCamPos = new THREE.Vector3()
    const desiredLookAt = new THREE.Vector3()
    const currentLookAt = new THREE.Vector3(0, 0.65, 0)

    const animate = () => {
      rafId = requestAnimationFrame(animate)
      const dt = Math.min(clock.getDelta(), 0.05)
      const elapsed = clock.getElapsedTime()
      const { viewMode: vm, scope: sc, level: lv, unlockedCount: uc } = propsRef.current

      // Gentle scenic hero sway in home mode (until user drags 360° manually)
      if (!isDragging && vm === 'home') {
        if (!userHasDragged) {
          targetYaw = Math.sin(elapsed * 0.35) * 0.28
        }
      } else if (vm === 'playing') {
        // Face forward calmly during quiz
        userHasDragged = false
        targetYaw += (0 - targetYaw) * Math.min(1, dt * 2.5)
      }
      orbitYaw += (targetYaw - orbitYaw) * Math.min(1, dt * 6)
      worldGroup.rotation.y = orbitYaw

      // Floating island breathing
      islandGroup.position.y = Math.sin(elapsed * 0.9) * 0.14

      // Bonus U5-U9 satellite island position & glow
      const isBonusActive = sc === 'u5-u9' || sc === 'all' || ['u5', 'u6', 'u7', 'u8', 'u9'].includes(sc)
      const targetBonusX = isBonusActive ? 5.15 : 6.45
      bonusIsland.position.x += (targetBonusX - bonusIsland.position.x) * Math.min(1, dt * 3)
      bonusIsland.position.y = 0.75 + Math.sin(elapsed * 1.15 + 1.2) * 0.22
      bonusIsland.rotation.y = elapsed * 0.2
      bonusOrbMat.emissiveIntensity = isBonusActive ? 1.1 + Math.sin(elapsed * 4) * 0.35 : 0.35

      // Achievement beacon upgrades
      crystal.rotation.y = elapsed * 0.9
      crystal.position.y = 1.45 + Math.sin(elapsed * 2.2) * 0.12
      crystalMat.emissiveIntensity = 0.35 + Math.min(uc, 12) * 0.05 + Math.sin(elapsed * 3) * 0.12

      goldRing.visible = uc >= 3
      goldRing.rotation.z = elapsed * 0.8
      goldRing.rotation.y = elapsed * 0.5

      gemOrbitGroup.visible = uc >= 6
      gemOrbitGroup.rotation.y = -elapsed * 1.1

      beaconCrown.visible = uc >= 10
      beaconCrown.rotation.y = elapsed * 1.2
      beaconCrown.position.y = 2.45 + Math.sin(elapsed * 2.4) * 0.1

      // Sparky crown at level >= 3
      sparkyCrown.visible = lv >= 3

      // Landmark idle animations
      balloons.forEach((b) => {
        b.mesh.position.y = b.baseY + Math.sin(elapsed * 1.7 + b.phase) * 0.12
      })
      pinwheel.rotation.z = -elapsed * 2.4
      frogGroup.position.y = 0.22 + Math.max(0, Math.sin(elapsed * 2.6)) * 0.12

      // Drifting clouds
      clouds.forEach((c) => {
        c.group.position.x += c.speed * dt
        c.group.position.y = c.baseY + Math.sin(elapsed * 0.6 + c.phase) * 0.18
        if (c.group.position.x > 13) c.group.position.x = -13
      })

      // Sparky animations
      let robotJumpY = 0
      let robotSpinY = 0
      let headTiltZ = Math.sin(elapsed * 1.5) * 0.06
      let leftArmRot = Math.sin(elapsed * 2.4) * 0.28
      let rightArmRot = -Math.sin(elapsed * 2.4) * 0.28

      if (victoryTimer > 0) {
        victoryTimer = Math.max(0, victoryTimer - dt)
        robotJumpY = Math.abs(Math.sin(elapsed * 8.5)) * 0.95
        robotSpinY = elapsed * 4.2
        leftArmRot = -2.4 + Math.sin(elapsed * 12) * 0.35
        rightArmRot = 2.4 - Math.sin(elapsed * 12) * 0.35
      } else if (celebrateTimer > 0) {
        celebrateTimer = Math.max(0, celebrateTimer - dt)
        const dur = superCelebrate ? 1.35 : 0.95
        const t = 1 - celebrateTimer / dur
        robotJumpY = Math.sin(t * Math.PI) * (superCelebrate ? 1.35 : 0.85)
        robotSpinY = t * Math.PI * (superCelebrate ? 4 : 2)
        leftArmRot = -2.5
        rightArmRot = 2.5
      } else if (encourageTimer > 0) {
        encourageTimer = Math.max(0, encourageTimer - dt)
        headTiltZ = Math.sin(encourageTimer * 24) * 0.32
      }

      robotGroup.position.y = 0.42 + robotJumpY
      robotGroup.rotation.y = robotSpinY
      headGroup.rotation.z = headTiltZ
      leftArm.rotation.z = leftArmRot
      rightArm.rotation.z = rightArmRot

      // Periodic eye blink
      const blinkCycle = elapsed % 3.8
      const eyeScaleY = blinkCycle > 3.65 ? 0.15 : 1.0
      leftEye.scale.y = eyeScaleY
      rightEye.scale.y = eyeScaleY

      // Update burst particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.life += dt
        if (p.life >= p.maxLife) {
          scene.remove(p.mesh)
          ;(p.mesh.material as THREE.Material).dispose()
          particles.splice(i, 1)
          continue
        }
        p.velocity.y -= 7.2 * dt
        p.mesh.position.addScaledVector(p.velocity, dt)
        p.mesh.rotation.x += p.rotSpeed.x * dt
        p.mesh.rotation.y += p.rotSpeed.y * dt
        const fade = 1 - p.life / p.maxLife
        p.mesh.scale.setScalar(Math.max(0.01, fade))
      }

      // Smooth camera framing per viewMode
      if (vm === 'home') {
        desiredCamPos.set(0, 5.0, 12.0)
        desiredLookAt.set(0, 0.25, 0)
      } else if (vm === 'playing') {
        desiredCamPos.set(0, 5.8, 12.6)
        desiredLookAt.set(0, 0.15, 0)
      } else {
        desiredCamPos.set(0, 4.4, 9.8)
        desiredLookAt.set(0, 0.75, 0)
      }
      camera.position.lerp(desiredCamPos, Math.min(1, dt * 3.2))
      currentLookAt.lerp(desiredLookAt, Math.min(1, dt * 3.2))
      camera.lookAt(currentLookAt)

      renderer.render(scene, camera)
    }

    animate()

    return () => {
      cancelAnimationFrame(rafId)
      triggerRef.current = null
      domEl.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('resize', onResize)
      particles.forEach((p) => {
        scene.remove(p.mesh)
        ;(p.mesh.material as THREE.Material).dispose()
      })
      particleGeo.dispose()
      renderer.dispose()
      if (domEl.parentNode === container) {
        container.removeChild(domEl)
      }
    }
  }, [enabled])

  if (!enabled || webglFailed) {
    return (
      <div
        className="fixed inset-0 -z-10 overflow-hidden"
        style={{
          background: 'linear-gradient(180deg, #56c2ff 0%, #98ddff 55%, #dff6ff 100%)',
        }}
      >
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-white/30 blur-3xl" />
        <div className="pointer-events-none absolute top-28 right-10 h-64 w-64 rounded-full bg-yellow-200/35 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/2 h-48 w-[120%] -translate-x-1/2 rounded-t-[100%] bg-gradient-to-t from-emerald-300/60 to-emerald-200/20" />
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-0 ${viewMode === 'home' ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
      aria-label="3D 英语冒险岛互动舞台"
    />
  )
}
