/**
 * ============================================================
 * PeRit — Perfect Ritardando
 * Hear the details. Feel the music.
 * ============================================================
 *
 * File: scene.js
 * Version: 1.1.0
 *
 * Signature 3D Liquid Audio Visualizer
 *
 * Features:
 * - GPU-based liquid surface deformation
 * - Procedural water material
 * - Fresnel reflections
 * - Simulated internal refraction
 * - Audio-reactive surface movement
 * - Beat-responsive expansion
 * - Floating atmospheric particles
 * - Adaptive rendering resolution
 * - Mobile and fullscreen support
 * - Reduced-motion accessibility
 * - WebGL failure handling
 *
 * Requires:
 * - Three.js r128
 * - visualizer.js
 *
 * Animation is controlled by Visualizer.
 * No independent animation loop is created here.
 *
 * Exposes:
 * window.PeRitScene
 * ============================================================
 */

(function () {
    "use strict";

    /* ========================================================
       CONSTANTS
    ======================================================== */

    const LIQUID_MODE = 3;

    const MAX_PARTICLES = 150;

    const DEFAULT_QUALITY = 1;

    const TWO_PI = Math.PI * 2;

    /* ========================================================
       UTILITY FUNCTIONS
    ======================================================== */

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function finite(value, fallback = 0) {
        return Number.isFinite(value) ? value : fallback;
    }

    function normalized(value) {
        return clamp(finite(value), 0, 1);
    }

    function smooth(current, target, speed, delta) {
        if (delta <= 0) {
            return target;
        }

        return current + (target - current) *
            (1 - Math.exp(-speed * delta));
    }

    function smoothAudio(
        current,
        target,
        attack,
        release,
        delta
    ) {
        const speed = target > current ? attack : release;

        return smooth(current, target, speed, delta);
    }

    function isMobileDevice() {
        return (
            window.matchMedia?.("(pointer: coarse)").matches ||
            window.innerWidth <= 768
        );
    }

    function createRandom(seed = 92741) {
        let state = seed >>> 0;

        return function () {
            state = (
                Math.imul(1664525, state) + 1013904223
            ) >>> 0;

            return state / 4294967296;
        };
    }

    /* ========================================================
       LIQUID SPHERE — VERTEX SHADER

       Surface deformation is calculated on the GPU.

       Directional waves are combined to generate organic
       movement. Analytical gradients are used to adjust
       normals without recalculating geometry on the CPU.
    ======================================================== */

    const LIQUID_VERTEX_SHADER = `

        uniform float uTime;

        uniform float uBass;
        uniform float uSubBass;
        uniform float uMid;
        uniform float uHighMid;
        uniform float uTreble;
        uniform float uEnergy;
        uniform float uBeat;

        uniform float uMotion;
        uniform float uQuality;

        uniform vec2 uPointer;
        uniform float uPointerStrength;

        varying vec3 vWorldPosition;
        varying vec3 vWorldNormal;
        varying vec3 vSurfacePosition;

        varying float vDisplacement;
        varying float vRipple;

        void addWave(
            vec3 p,
            vec3 direction,
            float frequency,
            float phase,
            float amplitude,
            inout float displacement,
            inout vec3 gradient
        ) {
            vec3 directionNormalized = normalize(direction);

            float wavePhase =
                dot(p, directionNormalized) *
                frequency +
                phase;

            float wave = sin(wavePhase);

            displacement += wave * amplitude;

            gradient +=
                directionNormalized *
                frequency *
                cos(wavePhase) *
                amplitude;
        }

        void main() {

            vec3 p = normalize(position);

            float t = uTime;

            float displacement = 0.0;

            vec3 gradient = vec3(0.0);

            float organicStrength =
                0.018 +
                uBass * 0.032 +
                uMid * 0.037 +
                uEnergy * 0.014;

            float secondaryStrength =
                0.009 +
                uMid * 0.025 +
                uHighMid * 0.014;

            float rippleStrength =
                0.0016 +
                uTreble * 0.0065;

            /*
             * Primary liquid movement
             */

            addWave(
                p,
                vec3(1.0, 0.73, 0.38),
                3.15,
                t * 0.76,
                organicStrength,
                displacement,
                gradient
            );

            addWave(
                p,
                vec3(-0.64, 1.0, 0.53),
                4.2,
                -t * 0.91 + 1.8,
                organicStrength * 0.78,
                displacement,
                gradient
            );

            addWave(
                p,
                vec3(0.37, -0.56, 1.0),
                3.65,
                t * 0.63 + 3.4,
                organicStrength * 0.72,
                displacement,
                gradient
            );

            /*
             * Midrange and vocal movement
             */

            addWave(
                p,
                vec3(-0.81, 0.42, 0.93),
                6.8,
                t * 1.17,
                secondaryStrength,
                displacement,
                gradient
            );

            addWave(
                p,
                vec3(0.28, 1.0, -0.72),
                7.6,
                -t * 1.32 + 0.8,
                secondaryStrength * 0.74,
                displacement,
                gradient
            );

            /*
             * High-frequency water ripples
             */

            float ripple = 0.0;

            if (uQuality > 0.56) {

                float previousDisplacement = displacement;

                addWave(
                    p,
                    vec3(0.88, -0.31, 0.74),
                    15.5,
                    t * 2.05,
                    rippleStrength,
                    displacement,
                    gradient
                );

                addWave(
                    p,
                    vec3(-0.44, 0.95, 0.52),
                    18.0,
                    -t * 1.78 + 2.3,
                    rippleStrength * 0.72,
                    displacement,
                    gradient
                );

                ripple = displacement - previousDisplacement;
            }

            /*
             * Pointer interaction
             */

            vec3 pointerDirection = normalize(
                vec3(
                    uPointer.x,
                    uPointer.y,
                    0.85
                )
            );

            float pointerDot = dot(p, pointerDirection);

            float pointerField = exp(
                (pointerDot - 1.0) * 7.0
            );

            float pointerAmount =
                pointerField *
                uPointerStrength *
                0.065;

            displacement += pointerAmount;

            gradient +=
                pointerDirection *
                pointerAmount *
                7.0;

            /*
             * Reduced-motion control
             */

            float motionAmount = mix(
                0.35,
                1.0,
                uMotion
            );

            displacement *= motionAmount;

            gradient *= motionAmount;

            /*
             * Shape deformation
             */

            float radius = 1.0 + displacement;

            vec3 displacedPosition = p * radius;

            /*
             * Analytical normal correction
             */

            vec3 tangentGradient =
                gradient -
                p * dot(p, gradient);

            vec3 correctedNormal = normalize(
                p - tangentGradient / max(radius, 0.1)
            );

            vec4 worldPosition =
                modelMatrix *
                vec4(displacedPosition, 1.0);

            vWorldPosition = worldPosition.xyz;

            vWorldNormal = normalize(
                mat3(modelMatrix) *
                correctedNormal
            );

            vSurfacePosition = p;

            vDisplacement = displacement;

            vRipple = ripple;

            gl_Position =
                projectionMatrix *
                viewMatrix *
                worldPosition;
        }
    `;

    /* ========================================================
       LIQUID SPHERE — FRAGMENT SHADER

       Procedural water appearance without external textures.

       Includes:
       - Ocean depth gradient
       - Lighting
       - Fresnel edge reflections
       - Simulated internal refraction
       - Animated caustic patterns
       - Specular highlights
    ======================================================== */

    const LIQUID_FRAGMENT_SHADER = `

        uniform float uTime;

        uniform float uBass;
        uniform float uSubBass;
        uniform float uMid;
        uniform float uHighMid;
        uniform float uTreble;
        uniform float uEnergy;
        uniform float uBeat;

        uniform float uQuality;
        uniform float uLightTheme;

        uniform vec3 uDeepColor;
        uniform vec3 uOceanColor;
        uniform vec3 uWaterColor;
        uniform vec3 uRimColor;
        uniform vec3 uAccentColor;

        varying vec3 vWorldPosition;
        varying vec3 vWorldNormal;
        varying vec3 vSurfacePosition;

        varying float vDisplacement;
        varying float vRipple;

        float saturateValue(float value) {
            return clamp(value, 0.0, 1.0);
        }

        float waterCaustics(
            vec3 p,
            float time
        ) {
            float first =
                sin(p.x * 5.7 + time * 0.82) +
                sin(p.y * 6.2 - time * 0.63) +
                sin(p.z * 4.6 + time * 0.54);

            float second =
                sin(
                    (p.x + p.y) * 7.2 -
                    time * 0.72
                ) +
                cos(
                    (p.y - p.z) * 5.4 +
                    time * 0.88
                );

            float pattern =
                abs(first + second * 0.54);

            return exp(-pattern * 3.3);
        }

        float studioReflection(
            vec3 reflected,
            vec3 lightDirection,
            float sharpness
        ) {
            return pow(
                max(
                    dot(
                        reflected,
                        normalize(lightDirection)
                    ),
                    0.0
                ),
                sharpness
            );
        }

        void main() {

            vec3 normal = normalize(vWorldNormal);

            vec3 viewDirection = normalize(
                cameraPosition - vWorldPosition
            );

            vec3 reflectionDirection = reflect(
                -viewDirection,
                normal
            );

            vec3 refractionDirection = refract(
                -viewDirection,
                normal,
                0.7502
            );

            float normalView = saturateValue(
                dot(normal, viewDirection)
            );

            float fresnel = pow(
                1.0 - normalView,
                2.65
            );

            float fineRim = pow(
                1.0 - normalView,
                5.2
            );

            /*
             * Main studio lighting
             */

            vec3 keyLight = normalize(
                vec3(-0.62, 0.86, 0.72)
            );

            vec3 fillLight = normalize(
                vec3(0.78, 0.22, 0.67)
            );

            vec3 lowerLight = normalize(
                vec3(0.18, -0.85, 0.56)
            );

            float keyDiffuse = max(
                dot(normal, keyLight),
                0.0
            );

            float fillDiffuse = max(
                dot(normal, fillLight),
                0.0
            );

            float lowerDiffuse = max(
                dot(normal, lowerLight),
                0.0
            );

            /*
             * Ocean depth
             */

            float verticalDepth =
                vSurfacePosition.y * 0.5 + 0.5;

            float depthFactor = saturateValue(
                verticalDepth * 0.58 +
                normalView * 0.30 +
                vDisplacement * 1.35
            );

            vec3 color = mix(
                uDeepColor,
                uOceanColor,
                depthFactor
            );

            color = mix(
                color,
                uWaterColor,
                keyDiffuse * 0.43 +
                fillDiffuse * 0.12
            );

            /*
             * Simulated internal refraction
             */

            vec3 internalPoint =
                vSurfacePosition +
                refractionDirection *
                (0.74 + uBass * 0.11);

            float internalWave =
                sin(
                    internalPoint.x * 4.5 +
                    internalPoint.y * 3.2 +
                    uTime * 0.57
                );

            internalWave +=
                cos(
                    internalPoint.z * 5.3 -
                    internalPoint.y * 2.7 -
                    uTime * 0.48
                );

            internalWave =
                internalWave * 0.25 + 0.5;

            color +=
                uWaterColor *
                internalWave *
                (0.085 + uMid * 0.055);

            /*
             * Underwater light patterns
             */

            if (uQuality > 0.60) {

                float caustics = waterCaustics(
                    internalPoint +
                    normal * 0.17,
                    uTime
                );

                float causticStrength =
                    0.085 +
                    uEnergy * 0.055 +
                    uTreble * 0.035;

                color +=
                    uRimColor *
                    caustics *
                    causticStrength *
                    (0.45 + normalView * 0.55);
            }

            /*
             * Soft background reflections
             */

            float skyReflection = smoothstep(
                -0.45,
                0.88,
                reflectionDirection.y
            );

            color +=
                uWaterColor *
                skyReflection *
                0.13;

            float reflectionBand = exp(
                -abs(
                    reflectionDirection.y -
                    0.23 +
                    reflectionDirection.x * 0.26
                ) * 7.5
            );

            color +=
                uRimColor *
                reflectionBand *
                (0.075 + fresnel * 0.15);

            /*
             * Glossy surface highlights
             */

            float mainSpecular = studioReflection(
                reflectionDirection,
                vec3(-0.52, 0.78, 0.65),
                65.0
            );

            float softSpecular = studioReflection(
                reflectionDirection,
                vec3(-0.48, 0.72, 0.64),
                12.0
            );

            float sideSpecular = studioReflection(
                reflectionDirection,
                vec3(0.91, 0.42, 0.36),
                42.0
            );

            float lowerSpecular = studioReflection(
                reflectionDirection,
                vec3(0.24, -0.86, 0.47),
                28.0
            );

            vec3 whiteHighlight = vec3(
                0.91,
                0.98,
                1.0
            );

            color +=
                whiteHighlight *
                mainSpecular *
                (0.78 + uTreble * 0.18);

            color +=
                uRimColor *
                softSpecular *
                0.24;

            color +=
                uWaterColor *
                sideSpecular *
                0.42;

            color +=
                uAccentColor *
                lowerSpecular *
                0.29;

            /*
             * Lower internal blue illumination
             */

            color +=
                uAccentColor *
                lowerDiffuse *
                (0.085 + uSubBass * 0.055);

            /*
             * Fine surface shimmer
             */

            float shimmer = clamp(
                abs(vRipple) * 34.0,
                0.0,
                1.0
            );

            color +=
                uRimColor *
                shimmer *
                (0.035 + uTreble * 0.055);

            /*
             * Fresnel edge reflection
             */

            color = mix(
                color,
                uRimColor,
                fresnel * 0.36
            );

            color +=
                uRimColor *
                fineRim *
                (0.34 + uEnergy * 0.12);

            /*
             * Music-reactive subtle illumination
             */

            color *=
                0.96 +
                uEnergy * 0.095 +
                uBeat * 0.075;

            /*
             * Theme compensation
             */

            color *= mix(
                1.0,
                0.96,
                uLightTheme
            );

            /*
             * Gentle highlight compression
             */

            color = color / (
                vec3(1.0) + color * 0.22
            );

            color = pow(
                max(color, vec3(0.0)),
                vec3(0.92)
            );

            gl_FragColor = vec4(
                color,
                1.0
            );
        }
    `;

    /* ========================================================
       ATMOSPHERIC GLOW — VERTEX SHADER
    ======================================================== */

    const GLOW_VERTEX_SHADER = `

        varying vec2 vUv;

        void main() {

            vUv = uv;

            gl_Position =
                projectionMatrix *
                modelViewMatrix *
                vec4(position, 1.0);
        }
    `;

    /* ========================================================
       ATMOSPHERIC GLOW — FRAGMENT SHADER
    ======================================================== */

    const GLOW_FRAGMENT_SHADER = `

        uniform float uEnergy;
        uniform float uBass;
        uniform float uBeat;
        uniform float uLightTheme;

        uniform vec3 uGlowColor;

        varying vec2 vUv;

        void main() {

            vec2 centered = vUv - vec2(0.5);

            float radius = length(centered) * 2.0;

            float softGlow = exp(
                -radius * radius * 3.9
            );

            float outerGlow =
                1.0 - smoothstep(
                    0.45,
                    1.0,
                    radius
                );

            float ring = exp(
                -abs(radius - 0.48) * 7.8
            );

            float intensity =
                softGlow * 0.19 +
                ring * 0.055;

            intensity *= outerGlow;

            intensity *=
                0.90 +
                uEnergy * 0.35 +
                uBass * 0.18 +
                uBeat * 0.12;

            intensity *= mix(
                1.0,
                0.82,
                uLightTheme
            );

            gl_FragColor = vec4(
                uGlowColor,
                intensity
            );
        }
    `;

    /* ========================================================
       PARTICLES — VERTEX SHADER
    ======================================================== */

    const PARTICLE_VERTEX_SHADER = `

        uniform float uTime;
        uniform float uTreble;
        uniform float uEnergy;
        uniform float uBeat;
        uniform float uPixelRatio;
        uniform float uMotion;

        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aBrightness;

        varying float vBrightness;
        varying float vPhase;

        void main() {

            vec3 particle = position;

            float t =
                uTime * aSpeed +
                aPhase;

            float movement =
                (0.035 + uEnergy * 0.028) *
                uMotion;

            particle.x +=
                sin(t * 0.83) *
                movement;

            particle.y +=
                cos(t * 0.68) *
                movement;

            float pulse =
                1.0 +
                uBeat * 0.025;

            particle.xy *= pulse;

            vec4 viewPosition =
                modelViewMatrix *
                vec4(particle, 1.0);

            gl_Position =
                projectionMatrix *
                viewPosition;

            float sparkle =
                sin(t * 1.15) *
                0.5 + 0.5;

            vBrightness =
                aBrightness *
                (
                    0.54 +
                    sparkle * 0.35 +
                    uTreble * 0.32
                );

            vPhase = aPhase;

            gl_PointSize =
                aSize *
                uPixelRatio *
                (
                    1.0 +
                    uTreble * 0.24
                );
        }
    `;

    /* ========================================================
       PARTICLES — FRAGMENT SHADER
    ======================================================== */

    const PARTICLE_FRAGMENT_SHADER = `

        varying float vBrightness;
        varying float vPhase;

        uniform vec3 uParticleColor;
        uniform vec3 uAccentColor;

        void main() {

            vec2 point = gl_PointCoord - vec2(0.5);

            float distanceFromCenter =
                length(point) * 2.0;

            if (distanceFromCenter > 1.0) {
                discard;
            }

            float softness =
                1.0 -
                smoothstep(
                    0.0,
                    1.0,
                    distanceFromCenter
                );

            float colorMix =
                sin(vPhase) * 0.5 + 0.5;

            vec3 color = mix(
                uParticleColor,
                uAccentColor,
                colorMix * 0.48
            );

            float alpha =
                softness *
                vBrightness *
                0.58;

            gl_FragColor = vec4(
                color,
                alpha
            );
        }
    `;

    /* ========================================================
       MAIN SCENE CLASS
    ======================================================== */

    class PeRitScene {

        constructor(options = {}) {

            /* --------------------------------------------
               Configuration
            -------------------------------------------- */

            this.options = {
                containerId: "canvas-container",
                sectionId: "visualizerSection",
                quality: DEFAULT_QUALITY,
                particles: true,
                interaction: true,
                ...options
            };

            this.container = document.getElementById(
                this.options.containerId
            );

            this.section = document.getElementById(
                this.options.sectionId
            );

            this.THREE = window.THREE || null;

            /* --------------------------------------------
               Availability
            -------------------------------------------- */

            this.available = false;

            this.destroyed = false;

            this.contextLost = false;

            this.initialized = false;

            this.shaderChecked = false;

            /* --------------------------------------------
               Rendering objects
            -------------------------------------------- */

            this.renderer = null;

            this.scene = null;

            this.camera = null;

            this.root = null;

            this.sphere = null;

            this.glow = null;

            this.particles = null;

            this.sphereGeometry = null;

            this.sphereMaterial = null;

            this.glowGeometry = null;

            this.glowMaterial = null;

            this.particleGeometry = null;

            this.particleMaterial = null;

            /* --------------------------------------------
               Dimensions
            -------------------------------------------- */

            this.width = 1;

            this.height = 1;

            this.dpr = 1;

            this.renderWidth = 0;

            this.renderHeight = 0;

            this.effectiveDpr = 1;

            this.aspect = 1;

            this.worldHeight = 4;

            this.worldWidth = 4;

            this.baseScale = 1;

            /* --------------------------------------------
               Device configuration
            -------------------------------------------- */

            this.mobile = isMobileDevice();

            this.lowPower = this.detectLowPower();

            this.quality = clamp(
                finite(
                    this.options.quality,
                    DEFAULT_QUALITY
                ),
                0.55,
                1
            );

            this.geometryTier = -1;

            /* --------------------------------------------
               Visualizer state
            -------------------------------------------- */

            this.mode = 0;

            this.visible = false;

            this.playing = false;

            this.fullscreen = false;

            this.opacity = 1;

            this.reducedMotion =
                window.matchMedia?.(
                    "(prefers-reduced-motion: reduce)"
                ).matches || false;

            this.lightTheme =
                document.body.classList.contains(
                    "light-theme"
                );

            /* --------------------------------------------
               Animation state
            -------------------------------------------- */

            this.elapsed = 0;

            this.rotationX = 0;

            this.rotationY = 0;

            this.rotationZ = 0;

            this.currentScale = 1;

            this.lastFrameTime = 0;

            /* --------------------------------------------
               Audio-reactive state
            -------------------------------------------- */

            this.audio = {
                subBass: 0,
                bass: 0,
                lowMid: 0,
                mid: 0,
                highMid: 0,
                treble: 0,
                air: 0,
                energy: 0,
                beat: 0,
                loudness: 0
            };

            /* --------------------------------------------
               Pointer interaction
            -------------------------------------------- */

            this.pointer = {
                x: 0,
                y: 0,
                targetX: 0,
                targetY: 0,
                strength: 0,
                targetStrength: 0,
                active: false
            };

            /* --------------------------------------------
               Shared shader uniforms
            -------------------------------------------- */

            this.uniforms = null;

            /* --------------------------------------------
               Event handlers
            -------------------------------------------- */

            this.handlePointerMove =
                this.handlePointerMove.bind(this);

            this.handlePointerDown =
                this.handlePointerDown.bind(this);

            this.handlePointerUp =
                this.handlePointerUp.bind(this);

            this.handlePointerLeave =
                this.handlePointerLeave.bind(this);

            this.handleContextLost =
                this.handleContextLost.bind(this);

            this.handleContextRestored =
                this.handleContextRestored.bind(this);

            /* --------------------------------------------
               Initialize
            -------------------------------------------- */

            this.initialize();
        }

        /* ====================================================
           DEVICE CAPABILITY DETECTION
        ==================================================== */

        detectLowPower() {

            const memory = navigator.deviceMemory;

            const cores = navigator.hardwareConcurrency;

            const saveData =
                navigator.connection?.saveData === true;

            const limitedMemory =
                typeof memory === "number" &&
                memory <= 4;

            const limitedCPU =
                typeof cores === "number" &&
                cores <= 4;

            return Boolean(
                saveData ||
                limitedMemory ||
                limitedCPU
            );
        }

        /* ====================================================
           INITIALIZATION
        ==================================================== */

        initialize() {

            if (this.destroyed || this.initialized) {
                return;
            }

            if (!this.container) {

                console.warn(
                    "[PeRitScene] Canvas container not found."
                );

                return;
            }

            if (!this.THREE) {

                console.warn(
                    "[PeRitScene] Three.js unavailable. " +
                    "Using the 2D visualizer fallback."
                );

                return;
            }

            try {

                this.createRenderer();

                this.createScene();

                this.createUniforms();

                this.createLiquidSphere();

                this.createGlow();

                if (this.options.particles) {
                    this.createParticles();
                }

                this.bindEvents();

                this.initialized = true;

                this.available = true;

                this.setTheme(this.lightTheme);

                this.setReducedMotion(
                    this.reducedMotion
                );

                const rect =
                    this.container.getBoundingClientRect();

                this.resize(
                    rect.width || 640,
                    rect.height || 320,
                    window.devicePixelRatio || 1
                );

                this.applyVisibility();

            } catch (error) {

                console.warn(
                    "[PeRitScene] WebGL initialization failed. " +
                    "Using the 2D visualizer fallback.",
                    error
                );

                this.available = false;

                this.disposeResources();
            }
        }

        /* ====================================================
           WEBGL RENDERER
        ==================================================== */

        createRenderer() {

            const THREE = this.THREE;

            const canvas = document.createElement(
                "canvas"
            );

            const attributes = {

                alpha: true,

                antialias: !this.lowPower,

                depth: true,

                stencil: false,

                premultipliedAlpha: true,

                preserveDrawingBuffer: false,

                powerPreference: this.lowPower
                    ? "low-power"
                    : "default",

                failIfMajorPerformanceCaveat: false
            };

            let context = null;

            try {

                context = canvas.getContext(
                    "webgl2",
                    attributes
                );

                if (!context) {

                    context = canvas.getContext(
                        "webgl",
                        attributes
                    );
                }

                if (!context) {

                    context = canvas.getContext(
                        "experimental-webgl",
                        attributes
                    );
                }

            } catch (error) {

                throw new Error(
                    "Unable to create a WebGL context."
                );
            }

            if (!context) {

                throw new Error(
                    "WebGL is unsupported or disabled."
                );
            }

            this.renderer = new THREE.WebGLRenderer({

                canvas,

                context,

                alpha: true,

                antialias: attributes.antialias,

                depth: true,

                stencil: false,

                premultipliedAlpha: true,

                preserveDrawingBuffer: false,

                powerPreference:
                    attributes.powerPreference
            });

            this.renderer.setClearColor(
                0x000000,
                0
            );

            /*
             * Resolution is controlled manually in resize()
             * to avoid unnecessarily large drawing buffers.
             */

            this.renderer.setPixelRatio(1);

            this.renderer.autoClear = true;

            this.renderer.sortObjects = true;

            this.renderer.shadowMap.enabled = false;

            this.renderer.toneMapping =
                THREE.NoToneMapping;

            this.renderer.outputEncoding =
                THREE.LinearEncoding;

            const rendererCanvas =
                this.renderer.domElement;

            rendererCanvas.id = "perit-liquid-canvas";

            rendererCanvas.setAttribute(
                "aria-hidden",
                "true"
            );

            rendererCanvas.tabIndex = -1;

            rendererCanvas.style.display = "block";

            rendererCanvas.style.position = "absolute";

            rendererCanvas.style.inset = "0";

            rendererCanvas.style.width = "100%";

            rendererCanvas.style.height = "100%";

            rendererCanvas.style.pointerEvents = "none";

            rendererCanvas.style.background =
                "transparent";

            rendererCanvas.style.visibility = "hidden";

            this.container.appendChild(
                rendererCanvas
            );
        }

        /* ====================================================
           THREE.JS SCENE AND CAMERA
        ==================================================== */

        createScene() {

            const THREE = this.THREE;

            this.scene = new THREE.Scene();

            this.scene.background = null;

            this.camera = new THREE.OrthographicCamera(
                -2,
                2,
                2,
                -2,
                0.1,
                100
            );

            this.camera.position.set(
                0,
                0,
                6
            );

            this.camera.lookAt(
                0,
                0,
                0
            );

            this.root = new THREE.Group();

            this.root.name = "PeRit Liquid Group";

            this.scene.add(this.root);
        }

        /* ====================================================
           SHARED SHADER UNIFORMS
        ==================================================== */

        createUniforms() {

            const THREE = this.THREE;

            this.uniforms = {

                uTime: {
                    value: 0
                },

                uBass: {
                    value: 0
                },

                uSubBass: {
                    value: 0
                },

                uMid: {
                    value: 0
                },

                uHighMid: {
                    value: 0
                },

                uTreble: {
                    value: 0
                },

                uEnergy: {
                    value: 0
                },

                uBeat: {
                    value: 0
                },

                uMotion: {
                    value: this.reducedMotion
                        ? 0.15
                        : 1
                },

                uQuality: {
                    value: this.quality
                },

                uLightTheme: {
                    value: this.lightTheme
                        ? 1
                        : 0
                },

                uPixelRatio: {
                    value: 1
                },

                uPointer: {
                    value: new THREE.Vector2(
                        0,
                        0
                    )
                },

                uPointerStrength: {
                    value: 0
                },

                /*
                 * PeRit Cosmic Amethyst palette
                 */

                uDeepColor: {
                    value: new THREE.Color(
                        0x130a36
                    )
                },

                uOceanColor: {
                    value: new THREE.Color(
                        0x47228c
                    )
                },

                uWaterColor: {
                    value: new THREE.Color(
                        0x9764e5
                    )
                },

                uRimColor: {
                    value: new THREE.Color(
                        0xd6b6ff
                    )
                },

                uAccentColor: {
                    value: new THREE.Color(
                        0xef75df
                    )
                },

                uGlowColor: {
                    value: new THREE.Color(
                        0x8b49dd
                    )
                },

                uParticleColor: {
                    value: new THREE.Color(
                        0xd6beff
                    )
                }
            };
        }

        /* ====================================================
           GEOMETRY QUALITY
        ==================================================== */

        getGeometryTier() {

            if (
                this.lowPower ||
                this.quality < 0.68
            ) {
                return 0;
            }

            if (
                this.mobile ||
                this.quality < 0.88
            ) {
                return 1;
            }

            return 2;
        }

        createSphereGeometry() {

            const THREE = this.THREE;

            const tier = this.getGeometryTier();

            let widthSegments;

            let heightSegments;

            if (tier === 0) {

                widthSegments = 64;

                heightSegments = 40;

            } else if (tier === 1) {

                widthSegments = 96;

                heightSegments = 64;

            } else {

                widthSegments = 144;

                heightSegments = 96;
            }

            this.geometryTier = tier;

            const GeometryClass =
                THREE.SphereBufferGeometry ||
                THREE.SphereGeometry;

            const geometry = new GeometryClass(
                1,
                widthSegments,
                heightSegments
            );

            geometry.computeBoundingSphere();

            if (geometry.boundingSphere) {

                geometry.boundingSphere.radius = 1.5;
            }

            return geometry;
        }

        updateGeometryQuality() {

            if (
                !this.sphere ||
                !this.THREE
            ) {
                return;
            }

            const nextTier = this.getGeometryTier();

            if (nextTier === this.geometryTier) {
                return;
            }

            const oldGeometry =
                this.sphereGeometry;

            this.sphereGeometry =
                this.createSphereGeometry();

            this.sphere.geometry =
                this.sphereGeometry;

            if (oldGeometry) {
                oldGeometry.dispose();
            }

            this.shaderChecked = false;
        }

        /* ====================================================
           CREATE LIQUID SPHERE
        ==================================================== */

        createLiquidSphere() {

            const THREE = this.THREE;

            this.sphereGeometry =
                this.createSphereGeometry();

            this.sphereMaterial =
                new THREE.ShaderMaterial({

                    uniforms: this.uniforms,

                    vertexShader:
                        LIQUID_VERTEX_SHADER,

                    fragmentShader:
                        LIQUID_FRAGMENT_SHADER,

                    transparent: false,

                    depthTest: true,

                    depthWrite: true,

                    side: THREE.FrontSide
                });

            this.sphere = new THREE.Mesh(
                this.sphereGeometry,
                this.sphereMaterial
            );

            this.sphere.name =
                "PeRit Liquid Sphere";

            this.sphere.position.set(
                0,
                0,
                0
            );

            this.sphere.renderOrder = 1;

            this.sphere.frustumCulled = false;

            this.root.add(this.sphere);
        }

        /* ====================================================
           CREATE ATMOSPHERIC GLOW
        ==================================================== */

        createGlow() {

            const THREE = this.THREE;

            const PlaneGeometry =
                THREE.PlaneBufferGeometry ||
                THREE.PlaneGeometry;

            this.glowGeometry =
                new PlaneGeometry(
                    4.2,
                    4.2,
                    1,
                    1
                );

            this.glowMaterial =
                new THREE.ShaderMaterial({

                    uniforms: this.uniforms,

                    vertexShader:
                        GLOW_VERTEX_SHADER,

                    fragmentShader:
                        GLOW_FRAGMENT_SHADER,

                    transparent: true,

                    depthWrite: false,

                    depthTest: true,

                    blending: THREE.AdditiveBlending,

                    side: THREE.FrontSide
                });

            this.glow = new THREE.Mesh(
                this.glowGeometry,
                this.glowMaterial
            );

            this.glow.name =
                "PeRit Atmospheric Glow";

            this.glow.position.set(
                0,
                0,
                -1.85
            );

            this.glow.renderOrder = 0;

            this.glow.frustumCulled = false;

            this.root.add(this.glow);
        }

        /* ====================================================
           CREATE FLOATING PARTICLES
        ==================================================== */

        createParticles() {

            const THREE = this.THREE;

            const random = createRandom(92741);

            const positions = new Float32Array(
                MAX_PARTICLES * 3
            );

            const sizes = new Float32Array(
                MAX_PARTICLES
            );

            const phases = new Float32Array(
                MAX_PARTICLES
            );

            const speeds = new Float32Array(
                MAX_PARTICLES
            );

            const brightness = new Float32Array(
                MAX_PARTICLES
            );

            for (
                let i = 0;
                i < MAX_PARTICLES;
                i++
            ) {

                const angle =
                    random() * TWO_PI;

                const radius =
                    1.22 +
                    Math.pow(random(), 0.72) *
                    1.85;

                const index = i * 3;

                positions[index] =
                    Math.cos(angle) *
                    radius *
                    1.28;

                positions[index + 1] =
                    Math.sin(angle) *
                    radius *
                    0.86;

                positions[index + 2] =
                    -0.45 -
                    random() * 1.7;

                sizes[i] =
                    1.1 +
                    random() * 2.15;

                phases[i] =
                    random() * TWO_PI;

                speeds[i] =
                    0.24 +
                    random() * 0.72;

                brightness[i] =
                    0.26 +
                    random() * 0.58;
            }

            this.particleGeometry =
                new THREE.BufferGeometry();

            this.particleGeometry.setAttribute(
                "position",
                new THREE.BufferAttribute(
                    positions,
                    3
                )
            );

            this.particleGeometry.setAttribute(
                "aSize",
                new THREE.BufferAttribute(
                    sizes,
                    1
                )
            );

            this.particleGeometry.setAttribute(
                "aPhase",
                new THREE.BufferAttribute(
                    phases,
                    1
                )
            );

            this.particleGeometry.setAttribute(
                "aSpeed",
                new THREE.BufferAttribute(
                    speeds,
                    1
                )
            );

            this.particleGeometry.setAttribute(
                "aBrightness",
                new THREE.BufferAttribute(
                    brightness,
                    1
                )
            );

            this.particleMaterial =
                new THREE.ShaderMaterial({

                    uniforms: this.uniforms,

                    vertexShader:
                        PARTICLE_VERTEX_SHADER,

                    fragmentShader:
                        PARTICLE_FRAGMENT_SHADER,

                    transparent: true,

                    depthWrite: false,

                    depthTest: true,

                    blending:
                        THREE.AdditiveBlending
                });

            this.particles = new THREE.Points(
                this.particleGeometry,
                this.particleMaterial
            );

            this.particles.name =
                "PeRit Water Particles";

            this.particles.renderOrder = 2;

            this.particles.frustumCulled = false;

            this.root.add(this.particles);

            this.updateParticleCount();
        }

        /* ====================================================
           ADAPTIVE PARTICLE COUNT
        ==================================================== */

        updateParticleCount() {

            if (!this.particleGeometry) {
                return;
            }

            let count = MAX_PARTICLES;

            if (this.lowPower) {

                count = 44;

            } else if (this.mobile) {

                count = 76;

            } else if (this.fullscreen) {

                count = MAX_PARTICLES;

            } else {

                count = 112;
            }

            count = Math.round(
                count * this.quality
            );

            if (this.reducedMotion) {

                count = Math.round(
                    count * 0.55
                );
            }

            this.particleGeometry.setDrawRange(
                0,
                clamp(
                    count,
                    12,
                    MAX_PARTICLES
                )
            );
        }

        /* ====================================================
           EVENT MANAGEMENT
        ==================================================== */

        bindEvents() {

            if (
                this.section &&
                this.options.interaction
            ) {

                this.section.addEventListener(
                    "pointermove",
                    this.handlePointerMove,
                    { passive: true }
                );

                this.section.addEventListener(
                    "pointerdown",
                    this.handlePointerDown,
                    { passive: true }
                );

                this.section.addEventListener(
                    "pointerup",
                    this.handlePointerUp,
                    { passive: true }
                );

                this.section.addEventListener(
                    "pointercancel",
                    this.handlePointerLeave,
                    { passive: true }
                );

                this.section.addEventListener(
                    "pointerleave",
                    this.handlePointerLeave,
                    { passive: true }
                );
            }

            if (this.renderer) {

                const canvas =
                    this.renderer.domElement;

                canvas.addEventListener(
                    "webglcontextlost",
                    this.handleContextLost,
                    false
                );

                canvas.addEventListener(
                    "webglcontextrestored",
                    this.handleContextRestored,
                    false
                );
            }
        }

        unbindEvents() {

            if (this.section) {

                this.section.removeEventListener(
                    "pointermove",
                    this.handlePointerMove
                );

                this.section.removeEventListener(
                    "pointerdown",
                    this.handlePointerDown
                );

                this.section.removeEventListener(
                    "pointerup",
                    this.handlePointerUp
                );

                this.section.removeEventListener(
                    "pointercancel",
                    this.handlePointerLeave
                );

                this.section.removeEventListener(
                    "pointerleave",
                    this.handlePointerLeave
                );
            }

            if (this.renderer) {

                const canvas =
                    this.renderer.domElement;

                canvas.removeEventListener(
                    "webglcontextlost",
                    this.handleContextLost
                );

                canvas.removeEventListener(
                    "webglcontextrestored",
                    this.handleContextRestored
                );
            }
        }

        /* ====================================================
           POINTER INTERACTION
        ==================================================== */

        updatePointer(event) {

            if (
                !this.section ||
                !this.visible ||
                this.reducedMotion ||
                this.destroyed
            ) {
                return;
            }

            const target = event.target;

            if (
                target &&
                typeof target.closest === "function" &&
                target.closest(
                    "button, input, a, select, " +
                    "[role='button'], [role='slider']"
                )
            ) {

                this.pointer.targetStrength = 0;

                return;
            }

            const rect =
                this.section.getBoundingClientRect();

            if (
                rect.width <= 0 ||
                rect.height <= 0
            ) {
                return;
            }

            const normalizedX =
                (
                    (event.clientX - rect.left) /
                    rect.width
                ) * 2 - 1;

            const normalizedY =
                -(
                    (
                        (event.clientY - rect.top) /
                        rect.height
                    ) * 2 - 1
                );

            const sphereRadiusX =
                this.baseScale /
                (this.worldWidth * 0.5);

            const sphereRadiusY =
                this.baseScale /
                (this.worldHeight * 0.5);

            const sphereX =
                normalizedX /
                Math.max(
                    sphereRadiusX,
                    0.001
                );

            const sphereY =
                normalizedY /
                Math.max(
                    sphereRadiusY,
                    0.001
                );

            const distance = Math.sqrt(
                sphereX * sphereX +
                sphereY * sphereY
            );

            this.pointer.targetX = clamp(
                sphereX,
                -1.5,
                1.5
            );

            this.pointer.targetY = clamp(
                sphereY,
                -1.5,
                1.5
            );

            this.pointer.targetStrength = clamp(
                1.55 - distance,
                0,
                1
            );

            this.pointer.active = true;
        }

        handlePointerMove(event) {

            if (
                event.pointerType === "touch" &&
                !this.pointer.active
            ) {
                return;
            }

            this.updatePointer(event);
        }

        handlePointerDown(event) {

            if (
                event.isPrimary === false
            ) {
                return;
            }

            this.pointer.active = true;

            this.updatePointer(event);
        }

        handlePointerUp(event) {

            if (
                event.pointerType === "touch" ||
                event.pointerType === "pen"
            ) {

                this.handlePointerLeave();
            }
        }

        handlePointerLeave() {

            this.pointer.active = false;

            this.pointer.targetX = 0;

            this.pointer.targetY = 0;

            this.pointer.targetStrength = 0;
        }

        updatePointerSmoothing(delta) {

            const pointer = this.pointer;

            if (this.reducedMotion) {

                pointer.targetX = 0;

                pointer.targetY = 0;

                pointer.targetStrength = 0;
            }

            pointer.x = smooth(
                pointer.x,
                pointer.targetX,
                7,
                delta
            );

            pointer.y = smooth(
                pointer.y,
                pointer.targetY,
                7,
                delta
            );

            pointer.strength = smooth(
                pointer.strength,
                pointer.targetStrength,
                pointer.targetStrength >
                    pointer.strength
                    ? 10
                    : 4.5,
                delta
            );

            this.uniforms.uPointer.value.set(
                pointer.x,
                pointer.y
            );

            this.uniforms.uPointerStrength.value =
                pointer.strength;
        }

        /* ====================================================
           WEBGL CONTEXT MANAGEMENT
        ==================================================== */

        handleContextLost(event) {

            event.preventDefault();

            this.contextLost = true;

            this.available = false;

            if (this.renderer) {

                this.renderer.domElement.style.visibility =
                    "hidden";
            }

            console.warn(
                "[PeRitScene] WebGL context lost. " +
                "The 2D visualizer will be used if needed."
            );
        }

        handleContextRestored() {

            if (this.destroyed) {
                return;
            }

            this.contextLost = false;

            this.available = true;

            this.shaderChecked = false;

            this.renderWidth = 0;

            this.renderHeight = 0;

            if (this.sphereMaterial) {
                this.sphereMaterial.needsUpdate = true;
            }

            if (this.glowMaterial) {
                this.glowMaterial.needsUpdate = true;
            }

            if (this.particleMaterial) {
                this.particleMaterial.needsUpdate = true;
            }

            this.resize(
                this.width,
                this.height,
                this.dpr
            );

            this.applyVisibility();

            /*
             * Notify the controller that the WebGL context
             * is ready to be attached again.
             */

            window.dispatchEvent(
                new CustomEvent(
                    "perit:scene-restored",
                    {
                        detail: {
                            scene: this
                        }
                    }
                )
            );
        }

        /* ====================================================
           VISUALIZER MODE
        ==================================================== */

        setMode(mode) {

            const nextMode = Number(mode);

            this.mode = Number.isFinite(nextMode)
                ? nextMode
                : 0;

            const nextVisible =
                this.mode === LIQUID_MODE;

            if (
                this.visible !== nextVisible
            ) {

                this.visible = nextVisible;

                if (!nextVisible) {

                    this.handlePointerLeave();

                    this.resetAudioState();
                }
            }

            this.applyVisibility();
        }

        applyVisibility() {

            if (!this.renderer) {
                return;
            }

            const canvas =
                this.renderer.domElement;

            const shouldShow =
                this.visible &&
                this.available &&
                !this.destroyed &&
                !this.contextLost;

            canvas.style.visibility =
                shouldShow
                    ? "visible"
                    : "hidden";

            canvas.style.opacity =
                shouldShow
                    ? String(this.opacity)
                    : "0";
        }

        /* ====================================================
           THEME
        ==================================================== */

        setTheme(theme) {

            this.lightTheme =
                typeof theme === "string"
                    ? theme === "light"
                    : Boolean(theme);
            this.universeTheme = theme === "universe";

            if (!this.uniforms) {
                return;
            }

            const uniforms = this.uniforms;
            uniforms.uLightTheme.value = this.lightTheme ? 1 : 0;

            if (this.universeTheme) {
                uniforms.uDeepColor.value.setHex(0x020817);
                uniforms.uOceanColor.value.setHex(0x0b2863);
                uniforms.uWaterColor.value.setHex(0x347cff);
                uniforms.uRimColor.value.setHex(0xc5e5ff);
                uniforms.uAccentColor.value.setHex(0x69d9ff);
                uniforms.uGlowColor.value.setHex(0x347cff);
                uniforms.uParticleColor.value.setHex(0xf5f8ff);
            } else if (this.lightTheme) {
                uniforms.uDeepColor.value.setHex(0x20104e);
                uniforms.uOceanColor.value.setHex(0x5d32a8);
                uniforms.uWaterColor.value.setHex(0x9764e5);
                uniforms.uRimColor.value.setHex(0xecd5ff);
                uniforms.uAccentColor.value.setHex(0xff94de);
                uniforms.uGlowColor.value.setHex(0x965be3);
                uniforms.uParticleColor.value.setHex(0xf0dbff);
            } else {
                uniforms.uDeepColor.value.setHex(0x130a36);
                uniforms.uOceanColor.value.setHex(0x47228c);
                uniforms.uWaterColor.value.setHex(0x9764e5);
                uniforms.uRimColor.value.setHex(0xd6b6ff);
                uniforms.uAccentColor.value.setHex(0xef75df);
                uniforms.uGlowColor.value.setHex(0x8b49dd);
                uniforms.uParticleColor.value.setHex(0xd6beff);
            }
        }

        /* ====================================================
           REDUCED MOTION
        ==================================================== */

        setReducedMotion(enabled) {

            this.reducedMotion = Boolean(enabled);

            if (this.uniforms) {

                this.uniforms.uMotion.value =
                    this.reducedMotion
                        ? 0.15
                        : 1;
            }

            if (this.reducedMotion) {

                this.handlePointerLeave();

                this.pointer.x = 0;

                this.pointer.y = 0;

                this.pointer.strength = 0;
            }

            this.updateParticleCount();
        }

        /* ====================================================
           ADAPTIVE QUALITY
        ==================================================== */

        setQuality(value) {

            const nextQuality = clamp(
                finite(value, 1),
                0.55,
                1
            );

            const previousQuality = this.quality;

            this.quality = nextQuality;

            if (this.uniforms) {

                this.uniforms.uQuality.value =
                    nextQuality;
            }

            if (
                Math.abs(
                    previousQuality -
                    nextQuality
                ) < 0.001
            ) {
                return;
            }

            this.updateGeometryQuality();

            this.updateParticleCount();

            if (this.initialized) {

                this.resize(
                    this.width,
                    this.height,
                    this.dpr
                );
            }
        }

        /* ====================================================
           RESPONSIVE RESOLUTION
        ==================================================== */

        calculatePixelRatio() {

            let maximumRatio;

            if (this.lowPower) {

                maximumRatio = 1.2;

            } else if (this.mobile) {

                maximumRatio = 1.55;

            } else {

                maximumRatio = 2;
            }

            let ratio = Math.min(
                this.dpr,
                maximumRatio
            );

            ratio *= this.quality;

            ratio = clamp(
                ratio,
                0.65,
                maximumRatio
            );

            /*
             * Prevent oversized fullscreen render buffers.
             */

            let maximumPixels;

            if (this.lowPower) {

                maximumPixels = 950000;

            } else if (this.mobile) {

                maximumPixels = 1600000;

            } else {

                maximumPixels = 3200000;
            }

            const totalPixels =
                this.width *
                this.height *
                ratio *
                ratio;

            if (totalPixels > maximumPixels) {

                ratio *= Math.sqrt(
                    maximumPixels /
                    totalPixels
                );
            }

            const maximumDimension =
                this.renderer?.capabilities
                    ?.maxTextureSize || 4096;

            ratio = Math.min(
                ratio,
                maximumDimension / this.width,
                maximumDimension / this.height
            );

            return Math.max(
                0.01,
                ratio
            );
        }

        resize(width, height, dpr = 1) {

            if (
                this.destroyed ||
                !this.renderer ||
                !this.camera
            ) {
                return;
            }

            this.width = Math.max(
                1,
                Math.round(
                    finite(width, 1)
                )
            );

            this.height = Math.max(
                1,
                Math.round(
                    finite(height, 1)
                )
            );

            this.dpr = clamp(
                finite(dpr, 1),
                0.5,
                3
            );

            this.aspect =
                this.width /
                this.height;

            /*
             * Orthographic camera keeps the liquid sphere
             * circular at every screen aspect ratio.
             */

            this.worldHeight = 4;

            this.worldWidth =
                this.worldHeight *
                this.aspect;

            const halfWidth =
                this.worldWidth * 0.5;

            const halfHeight =
                this.worldHeight * 0.5;

            this.camera.left = -halfWidth;

            this.camera.right = halfWidth;

            this.camera.top = halfHeight;

            this.camera.bottom = -halfHeight;

            this.camera.updateProjectionMatrix();

            /*
             * Keep enough room for bass expansion,
             * navigation controls and visualizer edges.
             */

            let verticalCoverage =
                this.fullscreen
                    ? 0.60
                    : 0.57;

            let horizontalCoverage =
                this.fullscreen
                    ? 0.70
                    : 0.72;

            if (
                this.mobile &&
                !this.fullscreen
            ) {

                verticalCoverage = 0.54;

                horizontalCoverage = 0.68;
            }

            if (
                this.fullscreen &&
                this.aspect < 0.8
            ) {

                verticalCoverage = 0.49;

                horizontalCoverage = 0.72;
            }

            this.baseScale = Math.min(
                halfHeight * verticalCoverage,
                halfWidth * horizontalCoverage
            );

            if (this.root) {

                this.root.scale.setScalar(
                    this.baseScale
                );

                /*
                 * Leave a little room for the mode controls
                 * below the liquid visualizer.
                 */

                this.root.position.y =
                    this.fullscreen
                        ? 0.025
                        : 0.075;
            }

            this.effectiveDpr =
                this.calculatePixelRatio();

            const renderWidth = Math.max(
                1,
                Math.round(
                    this.width *
                    this.effectiveDpr
                )
            );

            const renderHeight = Math.max(
                1,
                Math.round(
                    this.height *
                    this.effectiveDpr
                )
            );

            if (
                renderWidth !== this.renderWidth ||
                renderHeight !== this.renderHeight
            ) {

                this.renderWidth = renderWidth;

                this.renderHeight = renderHeight;

                this.renderer.setSize(
                    renderWidth,
                    renderHeight,
                    false
                );
            }

            if (this.uniforms) {

                this.uniforms.uPixelRatio.value =
                    this.effectiveDpr;
            }
        }

        /* ====================================================
           AUDIO FEATURE SMOOTHING
        ==================================================== */

        updateAudio(features, delta) {

            const source = features || {};

            const audio = this.audio;

            const motionMultiplier =
                this.reducedMotion
                    ? 0.60
                    : 1;

            /*
             * Faster attack and slower release produce
             * responsive motion without excessive jitter.
             */

            audio.subBass = smoothAudio(
                audio.subBass,
                normalized(source.subBass),
                16,
                5.2,
                delta
            );

            audio.bass = smoothAudio(
                audio.bass,
                normalized(source.bass),
                21,
                6.5,
                delta
            );

            audio.lowMid = smoothAudio(
                audio.lowMid,
                normalized(source.lowMid),
                14,
                5.8,
                delta
            );

            audio.mid = smoothAudio(
                audio.mid,
                normalized(source.mid),
                14,
                6.2,
                delta
            );

            audio.highMid = smoothAudio(
                audio.highMid,
                normalized(source.highMid),
                16,
                7.5,
                delta
            );

            audio.treble = smoothAudio(
                audio.treble,
                normalized(source.treble),
                19,
                8,
                delta
            );

            audio.air = smoothAudio(
                audio.air,
                normalized(source.air),
                14,
                7,
                delta
            );

            audio.energy = smoothAudio(
                audio.energy,
                normalized(source.energy),
                12,
                4.8,
                delta
            );

            audio.beat = smoothAudio(
                audio.beat,
                normalized(source.beat),
                32,
                8,
                delta
            );

            audio.loudness = smoothAudio(
                audio.loudness,
                normalized(source.loudness),
                13,
                5,
                delta
            );

            /*
             * Send audio values directly to GPU uniforms.
             */

            const uniforms = this.uniforms;

            uniforms.uSubBass.value =
                audio.subBass *
                motionMultiplier;

            uniforms.uBass.value =
                audio.bass *
                motionMultiplier;

            uniforms.uMid.value =
                (
                    audio.mid * 0.72 +
                    audio.lowMid * 0.28
                ) * motionMultiplier;

            uniforms.uHighMid.value =
                audio.highMid *
                motionMultiplier;

            uniforms.uTreble.value =
                (
                    audio.treble * 0.82 +
                    audio.air * 0.18
                ) * motionMultiplier;

            uniforms.uEnergy.value =
                (
                    audio.energy * 0.78 +
                    audio.loudness * 0.22
                ) * motionMultiplier;

            uniforms.uBeat.value =
                audio.beat *
                motionMultiplier;
        }

        /* ====================================================
           RESET AUDIO STATE
        ==================================================== */

        resetAudioState() {

            const audio = this.audio;

            audio.subBass = 0;

            audio.bass = 0;

            audio.lowMid = 0;

            audio.mid = 0;

            audio.highMid = 0;

            audio.treble = 0;

            audio.air = 0;

            audio.energy = 0;

            audio.beat = 0;

            audio.loudness = 0;

            this.currentScale = 1;

            if (this.sphere) {
                this.sphere.scale.setScalar(1);
            }

            if (!this.uniforms) {
                return;
            }

            this.uniforms.uBass.value = 0;

            this.uniforms.uSubBass.value = 0;

            this.uniforms.uMid.value = 0;

            this.uniforms.uHighMid.value = 0;

            this.uniforms.uTreble.value = 0;

            this.uniforms.uEnergy.value = 0;

            this.uniforms.uBeat.value = 0;
        }

        /* ====================================================
           LIQUID SURFACE ANIMATION
        ==================================================== */

        updateLiquid(delta) {

            if (
                !this.sphere ||
                !this.uniforms
            ) {
                return;
            }

            const audio = this.audio;

            const reducedFactor =
                this.reducedMotion
                    ? 0.22
                    : 1;

            /*
             * Beat and bass expansion
             */

            const expansion =
                audio.subBass * 0.045 +
                audio.bass * 0.065 +
                audio.beat * 0.054 +
                audio.energy * 0.016;

            const targetScale =
                1 +
                expansion * reducedFactor;

            this.currentScale = smoothAudio(
                this.currentScale,
                targetScale,
                20,
                6.2,
                delta
            );

            this.sphere.scale.setScalar(
                this.currentScale
            );

            /*
             * Gentle organic rotation
             */

            const rotationSpeed =
                (
                    0.075 +
                    audio.energy * 0.085 +
                    audio.mid * 0.046
                ) * reducedFactor;

            this.rotationY +=
                delta *
                rotationSpeed;

            this.rotationX +=
                delta *
                rotationSpeed *
                0.31;

            this.rotationZ +=
                delta *
                rotationSpeed *
                0.13;

            if (this.rotationY >= TWO_PI) {
                this.rotationY -= TWO_PI;
            }

            if (this.rotationX >= TWO_PI) {
                this.rotationX -= TWO_PI;
            }

            if (this.rotationZ >= TWO_PI) {
                this.rotationZ -= TWO_PI;
            }

            /*
             * Subtle pointer-directed movement
             */

            const pointerX =
                this.pointer.x *
                this.pointer.strength;

            const pointerY =
                this.pointer.y *
                this.pointer.strength;

            this.sphere.rotation.x =
                this.rotationX -
                pointerY * 0.085;

            this.sphere.rotation.y =
                this.rotationY +
                pointerX * 0.11;

            this.sphere.rotation.z =
                this.rotationZ;

            /*
             * Keep surrounding glow synchronized
             * with the liquid sphere.
             */

            if (this.glow) {

                const glowScale =
                    1 +
                    (
                        this.currentScale - 1
                    ) * 0.74;

                this.glow.scale.setScalar(
                    glowScale
                );
            }

            /*
             * Particle movement is intentionally subtle.
             */

            if (
                this.particles &&
                !this.reducedMotion
            ) {

                this.particles.rotation.z +=
                    delta *
                    (
                        0.008 +
                        audio.energy * 0.009
                    );

                if (
                    this.particles.rotation.z >= TWO_PI
                ) {

                    this.particles.rotation.z -=
                        TWO_PI;
                }
            }
        }

        /* ====================================================
           SHADER VALIDATION
        ==================================================== */

        validatePrograms() {

            if (
                this.shaderChecked ||
                !this.renderer
            ) {
                return;
            }

            const programs =
                this.renderer.info?.programs;

            if (
                Array.isArray(programs) &&
                programs.length > 0
            ) {

                for (
                    let i = 0;
                    i < programs.length;
                    i++
                ) {

                    const program = programs[i];

                    const diagnostics =
                        program.diagnostics;

                    if (
                        diagnostics &&
                        diagnostics.runnable === false
                    ) {

                        throw new Error(
                            "Liquid shader compilation failed."
                        );
                    }
                }
            }

            this.shaderChecked = true;
        }

        /* ====================================================
           MAIN RENDER FUNCTION

           Called exclusively by visualizer.js.

           Frame structure:
           {
               time,
               delta,
               mode,
               playing,
               features,
               width,
               height,
               dpr,
               fullscreen,
               reducedMotion,
               mobile,
               quality,
               opacity
           }
        ==================================================== */

        render(frame = {}) {

            if (this.destroyed) {
                return;
            }

            if (this.contextLost) {

                throw new Error(
                    "PeRit WebGL context is unavailable."
                );
            }

            if (
                !this.available ||
                !this.renderer ||
                !this.scene ||
                !this.camera ||
                !this.uniforms
            ) {

                throw new Error(
                    "PeRit WebGL scene is unavailable."
                );
            }

            /* --------------------------------------------
               Synchronize visualizer mode
            -------------------------------------------- */

            if (
                Number.isFinite(frame.mode) &&
                frame.mode !== this.mode
            ) {

                this.setMode(frame.mode);
            }

            /*
             * No 3D rendering in Bars, Wave or Circle mode.
             */

            if (
                this.mode !== LIQUID_MODE ||
                !this.visible
            ) {
                return;
            }

            /* --------------------------------------------
               Synchronize playback state
            -------------------------------------------- */

            this.playing = Boolean(frame.playing);

            /* --------------------------------------------
               Synchronize accessibility settings
            -------------------------------------------- */

            if (
                typeof frame.reducedMotion === "boolean" &&
                frame.reducedMotion !== this.reducedMotion
            ) {

                this.setReducedMotion(
                    frame.reducedMotion
                );
            }

            /* --------------------------------------------
               Synchronize device and fullscreen state
            -------------------------------------------- */

            let needsResize = false;

            if (
                typeof frame.mobile === "boolean" &&
                frame.mobile !== this.mobile
            ) {

                this.mobile = frame.mobile;

                this.updateGeometryQuality();

                this.updateParticleCount();

                needsResize = true;
            }

            if (
                typeof frame.fullscreen === "boolean" &&
                frame.fullscreen !== this.fullscreen
            ) {

                this.fullscreen = frame.fullscreen;

                this.updateParticleCount();

                needsResize = true;
            }

            /* --------------------------------------------
               Synchronize adaptive quality
            -------------------------------------------- */

            if (
                Number.isFinite(frame.quality) &&
                Math.abs(
                    frame.quality - this.quality
                ) > 0.015
            ) {

                this.setQuality(frame.quality);
            }

            /* --------------------------------------------
               Synchronize dimensions
            -------------------------------------------- */

            const nextWidth = Math.max(
                1,
                Math.round(
                    finite(
                        frame.width,
                        this.width
                    )
                )
            );

            const nextHeight = Math.max(
                1,
                Math.round(
                    finite(
                        frame.height,
                        this.height
                    )
                )
            );

            const nextDpr = clamp(
                finite(
                    frame.dpr,
                    this.dpr
                ),
                0.5,
                3
            );

            if (
                needsResize ||
                nextWidth !== this.width ||
                nextHeight !== this.height ||
                Math.abs(
                    nextDpr - this.dpr
                ) > 0.01
            ) {

                this.resize(
                    nextWidth,
                    nextHeight,
                    nextDpr
                );
            }

            /* --------------------------------------------
               Synchronize transition opacity
            -------------------------------------------- */

            const nextOpacity = clamp(
                finite(frame.opacity, 1),
                0,
                1
            );

            if (
                Math.abs(
                    nextOpacity - this.opacity
                ) > 0.001
            ) {

                this.opacity = nextOpacity;

                this.renderer.domElement.style.opacity =
                    String(nextOpacity);
            }

            /* --------------------------------------------
               Frame timing
            -------------------------------------------- */

            const delta = clamp(
                finite(frame.delta, 0),
                0,
                0.085
            );

            this.lastFrameTime = finite(
                frame.time,
                this.lastFrameTime
            );

            /*
             * Advance simulation only when Visualizer
             * supplies an animation frame.
             */

            const animationSpeed =
                this.reducedMotion
                    ? 0.18
                    : 1;

            const audioSpeed =
                0.8 +
                this.audio.energy * 1.25 +
                this.audio.mid * 0.3 +
                this.audio.beat * 0.85;

            this.elapsed +=
                delta *
                animationSpeed *
                audioSpeed;

            this.uniforms.uTime.value =
                this.elapsed;

            /* --------------------------------------------
               Update audio-driven animation
            -------------------------------------------- */

            this.updateAudio(
                frame.features,
                delta
            );

            this.updatePointerSmoothing(
                delta
            );

            this.updateLiquid(
                delta
            );

            /* --------------------------------------------
               Render WebGL scene
            -------------------------------------------- */

            try {

                this.renderer.render(
                    this.scene,
                    this.camera
                );

                this.validatePrograms();

                const context =
                    this.renderer.getContext();

                if (
                    context &&
                    context.isContextLost()
                ) {

                    this.contextLost = true;

                    throw new Error(
                        "WebGL context lost during rendering."
                    );
                }

            } catch (error) {

                this.available = false;

                this.renderer.domElement.style.visibility =
                    "hidden";

                /*
                 * The Visualizer catches this failure and
                 * switches to its built-in 2D liquid mode.
                 */

                throw error;
            }
        }

        /* ====================================================
           PERFORMANCE INFORMATION
        ==================================================== */

        getPerformanceInfo() {

            const renderInfo =
                this.renderer?.info?.render;

            const memoryInfo =
                this.renderer?.info?.memory;

            return {

                available: this.available,

                initialized: this.initialized,

                visible: this.visible,

                contextLost: this.contextLost,

                mobile: this.mobile,

                lowPower: this.lowPower,

                fullscreen: this.fullscreen,

                reducedMotion: this.reducedMotion,

                quality: this.quality,

                geometryTier: this.geometryTier,

                width: this.width,

                height: this.height,

                renderWidth: this.renderWidth,

                renderHeight: this.renderHeight,

                pixelRatio: this.effectiveDpr,

                particles:
                    this.particleGeometry
                        ?.drawRange?.count || 0,

                triangles:
                    renderInfo?.triangles || 0,

                drawCalls:
                    renderInfo?.calls || 0,

                geometries:
                    memoryInfo?.geometries || 0,

                textures:
                    memoryInfo?.textures || 0
            };
        }

        /* ====================================================
           RESET SCENE
        ==================================================== */

        reset() {

            if (this.destroyed) {
                return;
            }

            this.elapsed = 0;

            this.rotationX = 0;

            this.rotationY = 0;

            this.rotationZ = 0;

            this.lastFrameTime = 0;

            this.handlePointerLeave();

            this.pointer.x = 0;

            this.pointer.y = 0;

            this.pointer.strength = 0;

            this.resetAudioState();

            if (this.uniforms) {

                this.uniforms.uTime.value = 0;

                this.uniforms.uPointer.value.set(
                    0,
                    0
                );

                this.uniforms.uPointerStrength.value =
                    0;
            }

            if (this.sphere) {

                this.sphere.rotation.set(
                    0,
                    0,
                    0
                );

                this.sphere.scale.setScalar(1);
            }

            if (this.glow) {

                this.glow.scale.setScalar(1);
            }

            if (this.particles) {

                this.particles.rotation.set(
                    0,
                    0,
                    0
                );
            }
        }

        /* ====================================================
           RESOURCE CLEANUP
        ==================================================== */

        disposeResources() {

            this.unbindEvents();

            /*
             * Remove objects from the scene graph.
             */

            if (this.root) {

                if (this.sphere) {
                    this.root.remove(this.sphere);
                }

                if (this.glow) {
                    this.root.remove(this.glow);
                }

                if (this.particles) {
                    this.root.remove(this.particles);
                }
            }

            if (this.scene && this.root) {
                this.scene.remove(this.root);
            }

            /*
             * Release GPU geometry resources.
             */

            if (this.sphereGeometry) {

                this.sphereGeometry.dispose();

                this.sphereGeometry = null;
            }

            if (this.glowGeometry) {

                this.glowGeometry.dispose();

                this.glowGeometry = null;
            }

            if (this.particleGeometry) {

                this.particleGeometry.dispose();

                this.particleGeometry = null;
            }

            /*
             * Release shader materials.
             */

            if (this.sphereMaterial) {

                this.sphereMaterial.dispose();

                this.sphereMaterial = null;
            }

            if (this.glowMaterial) {

                this.glowMaterial.dispose();

                this.glowMaterial = null;
            }

            if (this.particleMaterial) {

                this.particleMaterial.dispose();

                this.particleMaterial = null;
            }

            /*
             * Release renderer resources.
             */

            if (this.renderer) {

                const canvas =
                    this.renderer.domElement;

                try {

                    if (this.renderer.renderLists) {

                        this.renderer.renderLists.dispose();
                    }

                    this.renderer.dispose();

                    if (
                        typeof this.renderer
                            .forceContextLoss === "function"
                    ) {

                        this.renderer.forceContextLoss();
                    }

                } catch (error) {

                    console.warn(
                        "[PeRitScene] Renderer cleanup warning:",
                        error
                    );
                }

                if (
                    canvas &&
                    canvas.parentNode
                ) {

                    canvas.parentNode.removeChild(
                        canvas
                    );
                }

                this.renderer = null;
            }

            /*
             * Release references.
             */

            this.sphere = null;

            this.glow = null;

            this.particles = null;

            this.root = null;

            this.camera = null;

            this.scene = null;

            this.uniforms = null;

            this.initialized = false;

            this.available = false;

            this.visible = false;
        }

        /* ====================================================
           DESTROY
        ==================================================== */

        destroy() {

            if (this.destroyed) {
                return;
            }

            this.destroyed = true;

            this.disposeResources();

            this.container = null;

            this.section = null;

            this.THREE = null;
        }
    }

    /* ========================================================
       GLOBAL EXPORT

       app.js will connect this scene to the Visualizer:

       const scene = new PeRitScene();
       visualizer.attachScene(scene);
    ======================================================== */

    window.PeRitScene = PeRitScene;

})();