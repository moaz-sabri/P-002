import { ACESFilmicToneMapping, BackSide, BoxGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, WebGLRenderer, } from 'three';
import { floorTexture } from './textures.js';

const HORIZON = new Color('#e9dcc6');
const ZENITH = new Color('#6f9fcf');

function sky() {
    const material = new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { horizon: { value: HORIZON }, zenith: { value: ZENITH } },
        vertexShader: `varying vec3 dir; void main() { dir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 horizon; uniform vec3 zenith; varying vec3 dir;
      void main() { gl_FragColor = vec4(mix(horizon, zenith, pow(max(dir.y, 0.0), 0.6)), 1.0);
      #include <colorspace_fragment>
      }`,
    });
    return new Mesh(new SphereGeometry(400, 24, 12), material);
}

export function createView(canvas, platformSize) {
    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;

    const scene = new Scene();
    scene.fog = new Fog(HORIZON, 70, 220);
    const dome = sky();
    scene.add(dome);

    const camera = new PerspectiveCamera(75, 1, 0.05, 600);
    camera.rotation.order = 'YXZ';

    const ambient = new HemisphereLight('#dcebff', '#8a735a', 1.4);
    scene.add(ambient);
    const sun = new DirectionalLight('#fff0d6', 2.2);
    const sunOffset = { x: 18, y: 30, z: 12 };
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 3;
    sun.shadow.bias = -0.0004;
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
    scene.add(sun, sun.target);

    const floor = new Mesh(new PlaneGeometry(platformSize, platformSize), new MeshStandardMaterial({ map: floorTexture(platformSize), roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Platform slab edge, so the limits read clearly.
    const slab = new Mesh(new BoxGeometry(platformSize + 1, 2, platformSize + 1), new MeshStandardMaterial({ color: '#6b5844', roughness: 1 }));
    slab.position.y = -1.02;
    scene.add(slab);

    const resize = () => {
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', resize);
    resize();

    return {
        /** Night dims the sun and sky so lamps matter. */
        setNight(night) {
            ambient.intensity = night ? 0.22 : 1.4;
            sun.intensity = night ? 0.25 : 2.2;
            sun.color.set(night ? '#9db4ff' : '#fff0d6');
            HORIZON.set(night ? '#252b45' : '#e9dcc6');
            ZENITH.set(night ? '#090d1c' : '#6f9fcf');
            scene.fog.color.copy(HORIZON);
        },
        /** Low quality drops shadows and render resolution for weaker devices. */
        setLowQuality(low) {
            sun.castShadow = !low;
            renderer.setPixelRatio(Math.min(window.devicePixelRatio, low ? 1.25 : 2));
            resize();
        },
        renderer,
        camera,
        scene,
        /** Keeps the sky and the shadow area centred on the player, then draws. */
        render() {
            const p = camera.position;
            dome.position.copy(p);
            sun.target.position.set(Math.round(p.x), 0, Math.round(p.z));
            sun.position.set(sun.target.position.x + sunOffset.x, sunOffset.y, sun.target.position.z + sunOffset.z);
            renderer.render(scene, camera);
        },
    };
}
