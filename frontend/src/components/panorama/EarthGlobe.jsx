import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/* A real 3D Earth for the 360° page hero, in plain three.js (loaded lazily):
   day texture + bump map, a cloud shell turning a little faster, an additive atmosphere glow,
   a quiet star field, and a lime pin on India. Same textures and light setup as the SafarX globe. */

const TEX = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@master/examples/textures/planets/';
const INDIA = { lat: 22.6, lng: 79.0 };

const toVec = (lat, lng, r) => {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
};

export default function EarthGlobe({ className = '', speed = 0.0009 }) {
  const host = useRef(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch { return undefined; } // no WebGL: the hero still has its gradient
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1000);
    camera.position.set(0, 0, 3.1);

    // lights, as on the SafarX globe
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(15, 10, 8); scene.add(sun);
    const rim = new THREE.DirectionalLight(0x4fc3dc, 0.9); rim.position.set(-15, -10, -8); scene.add(rim);
    const blue = new THREE.PointLight(0x00d4ff, 0.8); blue.position.set(10, 10, 10); scene.add(blue);

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const tex = (name, color = true) => {
      const t = loader.load(TEX + name);
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return t;
    };

    const world = new THREE.Group();
    world.rotation.z = THREE.MathUtils.degToRad(-12); // a little axial tilt
    scene.add(world);

    const spin = new THREE.Group();
    world.add(spin);

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 128, 128),
      new THREE.MeshStandardMaterial({
        map: tex('earth_atmos_2048.jpg'), bumpMap: tex('earth_specular_2048.jpg', false), bumpScale: 0.08,
        metalness: 0.05, roughness: 0.85, emissive: new THREE.Color('#1c2a40'), emissiveIntensity: 0.35,
      }),
    );
    spin.add(earth);

    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.01, 96, 96),
      new THREE.MeshStandardMaterial({ map: tex('earth_clouds_1024.png'), transparent: true, opacity: 0.5, depthWrite: false }),
    );
    world.add(clouds);

    const glowMat = new THREE.ShaderMaterial({
      uniforms: { glowColor: { value: new THREE.Color('#5fc8ff') }, intensity: { value: 0.65 } },
      vertexShader: 'varying vec3 vNormal; void main(){ vNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vNormal; uniform vec3 glowColor; uniform float intensity; void main(){ float g = pow(0.72 - dot(vNormal, vec3(0.0,0.0,1.0)), 2.2); gl_FragColor = vec4(glowColor, 1.0) * g * intensity * 1.6; }',
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 64), glowMat);
    glow.scale.setScalar(1.2);
    scene.add(glow);

    // India: a lime pin with a pulsing ring, riding on the turning globe
    const pinPos = toVec(INDIA.lat, INDIA.lng, 1.012);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 16), new THREE.MeshBasicMaterial({ color: 0xd7ee4e }));
    pin.position.copy(pinPos);
    spin.add(pin);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.025, 0.034, 48),
      new THREE.MeshBasicMaterial({ color: 0xd7ee4e, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.position.copy(pinPos);
    ring.lookAt(pinPos.clone().multiplyScalar(2));
    spin.add(ring);

    // start with India facing the camera
    spin.rotation.y = -Math.atan2(pinPos.x, pinPos.z);
    clouds.rotation.y = spin.rotation.y;

    // star field (points on a far sphere)
    const N = 2400;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i += 1) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(60 + Math.random() * 60);
      pos.set([v.x, v.y, v.z], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0.75, depthWrite: false }));
    scene.add(stars);

    const resize = () => {
      const w = el.clientWidth || 1; const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const clock = new THREE.Clock();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      const t = clock.getElapsedTime();
      if (!reduce) {
        spin.rotation.y += speed;
        clouds.rotation.y += speed * 1.3;
        stars.rotation.y += speed * 0.08;
      }
      glowMat.uniforms.intensity.value = 0.62 + Math.sin(t) * 0.08;
      const pulse = 1 + ((t * 0.8) % 1) * 1.6;
      ring.scale.setScalar(pulse);
      ring.material.opacity = 0.85 * (1 - ((t * 0.8) % 1));
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        const m = o.material;
        if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.map?.dispose?.(); x.bumpMap?.dispose?.(); x.dispose?.(); });
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [speed]);

  return <div ref={host} className={className} aria-hidden="true" />;
}
