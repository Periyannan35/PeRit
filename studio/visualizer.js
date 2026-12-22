/**
 * ============================================================
 * PeRit — Perfect Ritardando
 * Audio Visualization Engine
 * ============================================================
 *
 * File: visualizer.js
 * Version: 1.0
 *
 * Modes:
 *
 * 0 — Frequency Bars
 * 1 — Waveform
 * 2 — Circular Spectrum
 * 3 — Liquid 3D
 *
 * Compatible with the PeRit AudioEngine.
 * ============================================================
 */

"use strict";


class Visualizer {

    /* ========================================================
       01. INITIALIZATION
       ======================================================== */

    constructor(engine, options = {}) {

        if (!engine) {

            throw new Error(

                "Visualizer requires an AudioEngine."

            );

        }

        this.engine = engine;

        this.canvas = document.getElementById(

            "visualizer"

        );

        this.container = document.getElementById(

            "visualizerSection"

        );

        if (!this.canvas || !this.container) {

            throw new Error(

                "PeRit visualizer elements are missing."

            );

        }

        this.ctx = this.canvas.getContext(

            "2d",

            {

                alpha: true,

                desynchronized: true

            }

        );

        if (!this.ctx) {

            throw new Error(

                "Canvas rendering is not supported."

            );

        }


        /* ----------------------------------------------------
           General configuration
        ---------------------------------------------------- */

        this.options = {

            maxFPS: 60,

            mobileFPS: 40,

            lowPowerFPS: 30,

            idleFPS: 15,

            maxPixelRatio: 2,

            mobilePixelRatio: 1.5,

            enableGlow: true,

            enableReflections: true,

            enableBackground: true,

            enablePeakCaps: true,

            ...options

        };


        /* ----------------------------------------------------
           Rendering state
        ---------------------------------------------------- */

        this.mode = 0;

        this.modeCount = 4;

        this.modeNames = [

            "Frequency Bars",

            "Waveform",

            "Circular Spectrum",

            "Liquid"

        ];

        this.running = false;

        this.destroyed = false;

        this.visible = true;

        this.intersecting = true;

        this.isFullscreen = false;

        this.raf = null;

        this.resizeRaf = null;

        this.lastFrame = 0;

        this.lastTimestamp = 0;

        this.elapsedTime = 0;

        this.lastActiveTime = 0;

        this.idleStartTime = 0;


        /* ----------------------------------------------------
           Canvas dimensions
        ---------------------------------------------------- */

        this.width = 0;

        this.height = 0;

        this.w = 0;

        this.h = 0;

        this.dpr = 1;

        this.centerX = 0;

        this.centerY = 0;


        /* ----------------------------------------------------
           Future 3D scene integration
        ---------------------------------------------------- */

        this.scene = null;

        this.sceneAvailable = false;


        /* ----------------------------------------------------
           Device capabilities
        ---------------------------------------------------- */

        this.mobileQuery = window.matchMedia(

            "(max-width: 768px), (pointer: coarse)"

        );

        this.motionQuery = window.matchMedia(

            "(prefers-reduced-motion: reduce)"

        );

        this.isMobile = this.mobileQuery.matches;

        this.reducedMotion = this.motionQuery.matches;

        this.lowPower = this._detectLowPowerDevice();


        /* ----------------------------------------------------
           Performance monitoring
        ---------------------------------------------------- */

        this.performanceState = {

            frameCount: 0,

            lastCheck: 0,

            currentFPS: 0,

            slowFrames: 0,

            quality: this.lowPower ? 0.72 : 1,

            targetFPS: 60

        };


        /* ----------------------------------------------------
           Audio data
        ---------------------------------------------------- */

        this.frequencyData = null;

        this.waveformData = null;

        this.frequencyMap = [];

        this.frequencyMapKey = "";

        this.circularMap = [];

        this.circularMapKey = "";


        /* ----------------------------------------------------
           Frequency bars
        ---------------------------------------------------- */

        this.barCount = 96;

        this.barValues = new Float32Array(

            this.barCount

        );

        this.barPeaks = new Float32Array(

            this.barCount

        );

        this.barPeakVelocity = new Float32Array(

            this.barCount

        );


        /* ----------------------------------------------------
           Circular spectrum
        ---------------------------------------------------- */

        this.circularCount = 120;

        this.circularValues = new Float32Array(

            this.circularCount

        );

        this.circularAngles = [];


        /* ----------------------------------------------------
           Waveform
        ---------------------------------------------------- */

        this.wavePointCount = 360;

        this.waveValues = new Float32Array(

            this.wavePointCount

        );

        this.wavePoints = new Float32Array(

            this.wavePointCount * 2

        );


        /* ----------------------------------------------------
           Audio features
        ---------------------------------------------------- */

        this.features = {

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

        this.silentFeatures = {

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


        /* ----------------------------------------------------
           Beat detection
        ---------------------------------------------------- */

        this.beatState = {

            previousBass: 0,

            averageBass: 0,

            lastBeat: 0,

            intensity: 0,

            minimumInterval: 180

        };


        /* ----------------------------------------------------
           Mode transitions
        ---------------------------------------------------- */

        this.transition = {

            active: false,

            start: 0,

            duration: 350,

            opacity: 1

        };


        /* ----------------------------------------------------
           Brand colors
        ---------------------------------------------------- */

        this.colors = {

            mint: "#52f5ce",

            mintLight: "#a4ffe9",

            mintDark: "#14b8a6",

            violet: "#a78bfa",

            violetLight: "#d0bfff",

            blue: "#65b8ff",

            cyan: "#43e8ff",

            pink: "#ee8ad0",

            white: "#ffffff"

        };


        /* ----------------------------------------------------
           Cached graphics
        ---------------------------------------------------- */

        this.gradients = {};

        this.orbitParticles = [];

        this._frameData = {};

        this._settled = false;


        /* ----------------------------------------------------
           Event bindings
        ---------------------------------------------------- */

        this._boundFrame = this._renderFrame.bind(this);

        this._boundResize = this._scheduleResize.bind(this);

        this._boundVisibility =

            this._handleVisibility.bind(this);

        this._boundFullscreen =

            this._handleFullscreen.bind(this);

        this._boundDeviceChange =

            this._handleDeviceChange.bind(this);

        this._boundMotionChange =

            this._handleMotionChange.bind(this);


        /* ----------------------------------------------------
           Start configuration
        ---------------------------------------------------- */

        this._bindEvents();

        this._updatePerformanceTarget();

        this.resize();

        this._createOrbitParticles();

        this.renderIdle();

    }


    /* ========================================================
       02. DEVICE DETECTION
       ======================================================== */

    _detectLowPowerDevice() {

        const cores = navigator.hardwareConcurrency || 4;

        const memory = navigator.deviceMemory || 0;

        if (memory > 0 && memory <= 3) {

            return true;

        }

        if (cores <= 2) {

            return true;

        }

        if (this.isMobile && cores <= 4) {

            return true;

        }

        return false;

    }


    _updatePerformanceTarget() {

        let targetFPS = this.options.maxFPS;

        if (this.isMobile) {

            targetFPS = this.options.mobileFPS;

        }

        if (this.lowPower) {

            targetFPS = this.options.lowPowerFPS;

        }

        if (this.reducedMotion) {

            targetFPS = Math.min(targetFPS, 24);

        }

        this.performanceState.targetFPS = Math.max(

            15,

            Math.min(60, targetFPS)

        );

    }


    _getPixelRatio() {

        const actualRatio = window.devicePixelRatio || 1;

        let maximum = this.isMobile

            ? this.options.mobilePixelRatio

            : this.options.maxPixelRatio;

        if (this.lowPower) {

            maximum = Math.min(maximum, 1.25);

        }

        if (this.isFullscreen && this.isMobile) {

            maximum = Math.min(maximum, 1.5);

        }

        return Math.max(

            1,

            Math.min(actualRatio, maximum)

        );

    }


    /* ========================================================
       03. EVENT MANAGEMENT
       ======================================================== */

    _bindEvents() {

        window.addEventListener(

            "resize",

            this._boundResize,

            {

                passive: true

            }

        );

        document.addEventListener(

            "visibilitychange",

            this._boundVisibility

        );

        document.addEventListener(

            "fullscreenchange",

            this._boundFullscreen

        );

        document.addEventListener(

            "webkitfullscreenchange",

            this._boundFullscreen

        );

        if (window.visualViewport) {

            window.visualViewport.addEventListener(

                "resize",

                this._boundResize,

                {

                    passive: true

                }

            );

        }

        if (this.mobileQuery.addEventListener) {

            this.mobileQuery.addEventListener(

                "change",

                this._boundDeviceChange

            );

        } else {

            this.mobileQuery.addListener(

                this._boundDeviceChange

            );

        }

        if (this.motionQuery.addEventListener) {

            this.motionQuery.addEventListener(

                "change",

                this._boundMotionChange

            );

        } else {

            this.motionQuery.addListener(

                this._boundMotionChange

            );

        }


        /* ----------------------------------------------------
           Observe container dimensions
        ---------------------------------------------------- */

        if ("ResizeObserver" in window) {

            this.resizeObserver = new ResizeObserver(() => {

                this._scheduleResize();

            });

            this.resizeObserver.observe(

                this.container

            );

        }


        /* ----------------------------------------------------
           Stop expensive drawing when offscreen
        ---------------------------------------------------- */

        if ("IntersectionObserver" in window) {

            this.intersectionObserver =

                new IntersectionObserver(

                    entries => {

                        for (const entry of entries) {

                            if (entry.target !== this.container) {

                                continue;

                            }

                            this.intersecting =

                                entry.isIntersecting;

                            if (this.intersecting) {

                                this._resumeRendering();

                            } else {

                                this._pauseRendering();

                            }

                        }

                    },

                    {

                        rootMargin: "80px",

                        threshold: 0

                    }

                );

            this.intersectionObserver.observe(

                this.container

            );

        }

    }


    _handleVisibility() {

        this.visible = !document.hidden;

        if (!this.visible) {

            this._pauseRendering();

            return;

        }

        this._resumeRendering();

    }


    _handleFullscreen() {

        const fullscreenElement =

            document.fullscreenElement ||

            document.webkitFullscreenElement;

        this.isFullscreen =

            fullscreenElement === this.container ||

            this.container.classList.contains(

                "fullscreen"

            );

        this._scheduleResize();

        this._resumeRendering();

    }


    _handleDeviceChange(event) {

        this.isMobile = event.matches;

        this.lowPower = this._detectLowPowerDevice();

        this._updatePerformanceTarget();

        this._scheduleResize();

    }


    _handleMotionChange(event) {

        this.reducedMotion = event.matches;

        this._updatePerformanceTarget();

        if (this.scene && this.scene.setReducedMotion) {

            this.scene.setReducedMotion(

                this.reducedMotion

            );

        }

        this._scheduleResize();

    }


    /* ========================================================
       04. CANVAS RESIZING
       ======================================================== */

    _scheduleResize() {

        if (this.destroyed) {

            return;

        }

        if (this.resizeRaf !== null) {

            cancelAnimationFrame(this.resizeRaf);

        }

        this.resizeRaf = requestAnimationFrame(() => {

            this.resizeRaf = null;

            this.resize();

        });

    }


    resize() {

        if (this.destroyed) {

            return;

        }

        const rect = this.container.getBoundingClientRect();

        const width = Math.max(

            1,

            Math.round(rect.width)

        );

        const height = Math.max(

            1,

            Math.round(rect.height)

        );

        this.isFullscreen =

            document.fullscreenElement === this.container ||

            document.webkitFullscreenElement === this.container ||

            this.container.classList.contains(

                "fullscreen"

            );

        this.dpr = this._getPixelRatio();

        this.width = width;

        this.height = height;

        this.w = width;

        this.h = height;

        this.centerX = width / 2;

        this.centerY = height / 2;

        const pixelWidth = Math.round(

            width * this.dpr

        );

        const pixelHeight = Math.round(

            height * this.dpr

        );

        if (

            this.canvas.width !== pixelWidth ||

            this.canvas.height !== pixelHeight

        ) {

            this.canvas.width = pixelWidth;

            this.canvas.height = pixelHeight;

        }

        this.ctx.setTransform(

            this.dpr,

            0,

            0,

            this.dpr,

            0,

            0

        );

        this.ctx.imageSmoothingEnabled = true;

        this.ctx.lineCap = "round";

        this.ctx.lineJoin = "round";

        this._configureResolution();

        this._createGradients();

        this._createOrbitParticles();

        if (this.scene && this.scene.resize) {

            this.scene.resize(

                this.width,

                this.height,

                this.dpr

            );

        }

        if (!this.running) {

            this.renderIdle();

        }

    }


    _configureResolution() {

        const width = this.width;

        const quality = this.performanceState.quality;

        const desiredBars = Math.round(

            Math.max(

                32,

                Math.min(

                    144,

                    width / 9

                )

            ) * quality

        );

        const desiredCircular = Math.round(

            Math.max(

                64,

                Math.min(

                    180,

                    Math.min(

                        this.width,

                        this.height

                    ) * 0.42

                )

            ) * quality

        );

        const desiredWavePoints = Math.round(

            Math.max(

                150,

                Math.min(

                    640,

                    width * 0.55

                )

            ) * quality

        );

        if (desiredBars !== this.barCount) {

            this.barCount = desiredBars;

            this.barValues = new Float32Array(

                this.barCount

            );

            this.barPeaks = new Float32Array(

                this.barCount

            );

            this.barPeakVelocity = new Float32Array(

                this.barCount

            );

            this.frequencyMapKey = "";

        }

        if (

            desiredCircular !== this.circularCount ||

            this.circularAngles.length === 0

        ) {

            this.circularCount = desiredCircular;

            this.circularValues = new Float32Array(

                this.circularCount

            );

            this.circularAngles = [];

            for (let i = 0; i < this.circularCount; i++) {

                const angle =

                    (i / this.circularCount) *

                    Math.PI *

                    2 -

                    Math.PI / 2;

                this.circularAngles.push({

                    angle,

                    cos: Math.cos(angle),

                    sin: Math.sin(angle)

                });

            }

            this.circularMapKey = "";

        }

        if (desiredWavePoints !== this.wavePointCount) {

            this.wavePointCount = desiredWavePoints;

            this.waveValues = new Float32Array(

                this.wavePointCount

            );

            this.wavePoints = new Float32Array(

                this.wavePointCount * 2

            );

        }

    }


    /* ========================================================
       05. COLOR GRADIENTS
       ======================================================== */

    _createGradients() {

        const ctx = this.ctx;

        const w = this.width;

        const h = this.height;


        /* Frequency bars */

        const bars = ctx.createLinearGradient(

            0,

            h * 0.86,

            0,

            h * 0.12

        );

        bars.addColorStop(0, "#14b8a6");

        bars.addColorStop(0.32, "#52f5ce");

        bars.addColorStop(0.68, "#65b8ff");

        bars.addColorStop(1, "#b59aff");

        this.gradients.bars = bars;


        /* Waveform */

        const wave = ctx.createLinearGradient(

            0,

            0,

            w,

            0

        );

        wave.addColorStop(0, "#a78bfa");

        wave.addColorStop(0.27, "#65b8ff");

        wave.addColorStop(0.5, "#52f5ce");

        wave.addColorStop(0.73, "#43e8ff");

        wave.addColorStop(1, "#a78bfa");

        this.gradients.wave = wave;


        /* Waveform fill */

        const waveFill = ctx.createLinearGradient(

            0,

            h * 0.22,

            0,

            h * 0.78

        );

        waveFill.addColorStop(

            0,

            "rgba(82,245,206,0.01)"

        );

        waveFill.addColorStop(

            0.5,

            "rgba(82,245,206,0.16)"

        );

        waveFill.addColorStop(

            1,

            "rgba(167,139,250,0.01)"

        );

        this.gradients.waveFill = waveFill;


        /* Circular spectrum */

        const circular = ctx.createLinearGradient(

            this.centerX - h * 0.4,

            this.centerY - h * 0.4,

            this.centerX + h * 0.4,

            this.centerY + h * 0.4

        );

        if (this.universeTheme) {

                circular.addColorStop(0, "#347cff");

            circular.addColorStop(0.33, "#69d9ff");

            circular.addColorStop(0.65, "#84edff");

            circular.addColorStop(1, "#c5e5ff");

        } else {

            circular.addColorStop(0, "#b59aff");

            circular.addColorStop(0.33, "#65b8ff");

            circular.addColorStop(0.65, "#52f5ce");

            circular.addColorStop(1, "#43e8ff");
        }

        this.gradients.circular = circular;


        /* Bottom reflection */

        const reflection = ctx.createLinearGradient(

            0,

            h * 0.74,

            0,

            h

        );

        reflection.addColorStop(

            0,

            "rgba(82,245,206,0.22)"

        );

        reflection.addColorStop(

            1,

            "rgba(82,245,206,0)"

        );

        this.gradients.reflection = reflection;


        /* Ambient light */

        const ambient = ctx.createRadialGradient(

            this.centerX,

            this.centerY,

            0,

            this.centerX,

            this.centerY,

            Math.max(w, h) * 0.55

        );

        ambient.addColorStop(

            0,

            "rgba(82,245,206,0.12)"

        );

        ambient.addColorStop(

            0.5,

            "rgba(76,131,227,0.055)"

        );

        ambient.addColorStop(

            1,

            "rgba(167,139,250,0)"

        );

        this.gradients.ambient = ambient;


        /* Circular center glow */

        const ringGlow = ctx.createRadialGradient(

            this.centerX,

            this.centerY,

            0,

            this.centerX,

            this.centerY,

            Math.min(w, h) * 0.43

        );

        ringGlow.addColorStop(

            0,

            "rgba(82,245,206,0.18)"

        );

        ringGlow.addColorStop(

            0.45,

            "rgba(101,184,255,0.08)"

        );

        ringGlow.addColorStop(

            1,

            "rgba(167,139,250,0)"

        );

        this.gradients.ringGlow = ringGlow;

    }


    /* ========================================================
       06. FREQUENCY MAPPING
       ======================================================== */

    _createFrequencyMap(

        count,

        minimumHz = 28,

        maximumHz = 17500

    ) {

        if (!this.engine.analyser || !this.engine.ctx) {

            return [];

        }

        const analyser = this.engine.analyser;

        const sampleRate = this.engine.ctx.sampleRate;

        const binCount = analyser.frequencyBinCount;

        const binWidth = sampleRate / analyser.fftSize;

        const maximum = Math.min(

            maximumHz,

            sampleRate / 2 - binWidth

        );

        const minimum = Math.max(

            minimumHz,

            binWidth

        );

        const map = [];

        for (let i = 0; i < count; i++) {

            const t1 = i / count;

            const t2 = (i + 1) / count;

            const frequencyStart = minimum * Math.pow(

                maximum / minimum,

                t1

            );

            const frequencyEnd = minimum * Math.pow(

                maximum / minimum,

                t2

            );

            const start = Math.max(

                1,

                Math.min(

                    binCount - 1,

                    Math.floor(frequencyStart / binWidth)

                )

            );

            const end = Math.max(

                start + 1,

                Math.min(

                    binCount,

                    Math.ceil(frequencyEnd / binWidth)

                )

            );

            const centerHz = Math.sqrt(

                frequencyStart * frequencyEnd

            );

            const centerBin = Math.min(

                binCount - 1,

                centerHz / binWidth

            );

            /*
             * Slight visual compensation for natural
             * high-frequency roll-off.
             */

            const weighting =

                0.91 +

                Math.pow(t1, 1.4) * 0.48;

            map.push({

                start,

                end,

                centerHz,

                centerBin,

                weighting

            });

        }

        return map;

    }


    _ensureFrequencyMaps() {

        if (!this.engine.ctx || !this.engine.analyser) {

            return;

        }

        const sampleRate = this.engine.ctx.sampleRate;

        const fftSize = this.engine.analyser.fftSize;

        const barKey =

            `${sampleRate}:${fftSize}:${this.barCount}`;

        if (this.frequencyMapKey !== barKey) {

            this.frequencyMap = this._createFrequencyMap(

                this.barCount

            );

            this.frequencyMapKey = barKey;

        }

        const halfCircle = Math.ceil(

            this.circularCount / 2

        );

        const circleKey =

            `${sampleRate}:${fftSize}:${halfCircle}`;

        if (this.circularMapKey !== circleKey) {

            this.circularMap = this._createFrequencyMap(

                halfCircle,

                35,

                16000

            );

            this.circularMapKey = circleKey;

        }

    }


    _readFrequencyBand(data, range) {

        if (!data || !range) {

            return 0;

        }

        let result = 0;

        if (range.end - range.start <= 2) {

            const lower = Math.floor(

                range.centerBin

            );

            const upper = Math.min(

                data.length - 1,

                lower + 1

            );

            const fraction =

                range.centerBin - lower;

            result = (

                data[lower] * (1 - fraction) +

                data[upper] * fraction

            ) / 255;

        } else {

            let maximum = 0;

            let sum = 0;

            let count = 0;

            for (

                let i = range.start;

                i < range.end;

                i++

            ) {

                const value = data[i] / 255;

                sum += value * value;

                maximum = Math.max(maximum, value);

                count++;

            }

            const average = count > 0

                ? Math.sqrt(sum / count)

                : 0;

            result = average * 0.73 + maximum * 0.27;

        }

        result *= range.weighting;

        result = Math.max(0, result - 0.025);

        return Math.min(

            1,

            Math.pow(result, 1.24)

        );

    }


    /* ========================================================
       07. AUDIO FEATURES
       ======================================================== */

    _updateAudioFeatures(delta, timestamp, playing) {

        let incoming = this.silentFeatures;

        if (playing && this.engine.analyser) {

            this.frequencyData =

                this.engine.getFrequencyData();

            incoming = this.engine.getAudioFeatures(

                this.frequencyData

            );

            if (this.mode === 1) {

                this.waveformData =

                    this.engine.getFloatWaveformData();

            }

        }

        const keys = Visualizer.FEATURE_KEYS;

        for (let i = 0; i < keys.length; i++) {

            const key = keys[i];

            const current = this.features[key];

            const target = incoming[key] || 0;

            const speed = target > current

                ? 18

                : 6.2;

            const blend = 1 - Math.exp(

                -speed * delta

            );

            this.features[key] +=

                (target - current) * blend;

        }

        const bassEnergy =

            this.features.subBass * 0.38 +

            this.features.bass * 0.62;

        this._detectBeat(

            bassEnergy,

            delta,

            timestamp,

            playing

        );

        this.features.loudness =

            this.features.energy * 0.7 +

            bassEnergy * 0.3;

    }


    _detectBeat(

        bassEnergy,

        delta,

        timestamp,

        playing

    ) {

        const state = this.beatState;

        const averageBlend =

            1 - Math.exp(-2.3 * delta);

        state.averageBass += (

            bassEnergy - state.averageBass

        ) * averageBlend;

        const rise = bassEnergy - state.previousBass;

        const threshold = Math.max(

            0.14,

            state.averageBass * 1.13

        );

        const canTrigger =

            timestamp - state.lastBeat >

            state.minimumInterval;

        if (

            playing &&

            canTrigger &&

            bassEnergy > threshold &&

            rise > 0.008

        ) {

            state.intensity = Math.min(

                1,

                0.4 +

                (bassEnergy - threshold) * 3 +

                rise * 4

            );

            state.lastBeat = timestamp;

        }

        state.intensity *= Math.exp(

            -5.2 * delta

        );

        state.previousBass = bassEnergy;

        this.features.beat = this.reducedMotion

            ? state.intensity * 0.18

            : state.intensity;

    }


    /* ========================================================
       08. RENDERING LIFECYCLE
       ======================================================== */

    start() {

        if (this.destroyed) {

            return;

        }

        this.running = true;

        this._settled = false;

        this.idleStartTime = 0;

        this.lastActiveTime = performance.now();

        this.lastFrame = 0;

        this.lastTimestamp = 0;

        this.container.classList.add(

            "is-playing"

        );

        this._requestFrame();

    }


    stop(immediate = false) {

        if (this.destroyed) {

            return;

        }

        this.running = false;

        this.container.classList.remove(

            "is-playing"

        );

        if (immediate || this.reducedMotion) {

            this._pauseRendering();

            this._resetAudioState();

            this.renderIdle();

            return;

        }

        this.idleStartTime = performance.now();

        this._settled = false;

        this._requestFrame();

    }


    pause() {

        this.stop();

    }


    _requestFrame() {

        if (this.destroyed) {

            return;

        }

        if (document.hidden || !this.visible) {

            return;

        }

        if (!this.intersecting && !this.isFullscreen) {

            return;

        }

        if (this.raf !== null) {

            return;

        }

        this.raf = requestAnimationFrame(

            this._boundFrame

        );

    }


    _pauseRendering() {

        if (this.raf !== null) {

            cancelAnimationFrame(this.raf);

            this.raf = null;

        }

        this.lastFrame = 0;

        this.lastTimestamp = 0;

    }


    _resumeRendering() {

        if (this.destroyed || document.hidden) {

            return;

        }

        this.lastFrame = 0;

        this.lastTimestamp = 0;

        if (this.running || this.transition.active) {

            this._requestFrame();

        } else {

            this.renderIdle();

        }

    }


    _renderFrame(timestamp) {

        this.raf = null;

        if (

            this.destroyed ||

            document.hidden ||

            !this.visible

        ) {

            return;

        }

        if (!this.intersecting && !this.isFullscreen) {

            return;

        }

        const playing = Boolean(

            this.running &&

            this.engine.isPlaying &&

            this.engine.analyser

        );

        const targetFPS = playing || this.transition.active

            ? this.performanceState.targetFPS

            : this.options.idleFPS;

        const minimumFrameTime = 1000 / targetFPS;

        const passed = timestamp - this.lastFrame;

        if (

            this.lastFrame > 0 &&

            passed < minimumFrameTime - 1

        ) {

            this._requestFrame();

            return;

        }

        if (this.lastFrame > 0) {

            this.lastFrame = timestamp - Math.max(

                0,

                passed % minimumFrameTime

            );

        } else {

            this.lastFrame = timestamp;

        }

        const delta = this.lastTimestamp > 0

            ? Math.min(

                0.08,

                Math.max(

                    0.001,

                    (timestamp - this.lastTimestamp) / 1000

                )

            )

            : 1 / targetFPS;

        this.lastTimestamp = timestamp;

        this.elapsedTime += delta;

        if (playing) {

            this.lastActiveTime = timestamp;

            this.idleStartTime = 0;

            this._settled = false;

        } else if (!this.idleStartTime) {

            this.idleStartTime = timestamp;

        }

        this._updatePerformance(

            timestamp,

            playing

        );

        this._ensureFrequencyMaps();

        this._updateAudioFeatures(

            delta,

            timestamp,

            playing

        );

        this._updateTransition(timestamp);

        this._drawCurrentMode(

            delta,

            playing

        );

        this._renderScene(

            delta,

            playing

        );

        const idleDuration = timestamp - this.idleStartTime;

        if (

            !playing &&

            !this.transition.active &&

            idleDuration > 850

        ) {

            this._settled = true;

            this._resetAudioState();

            this.renderIdle();

            return;

        }

        this._requestFrame();

    }


    /* ========================================================
       09. PERFORMANCE MANAGEMENT
       ======================================================== */

    _updatePerformance(timestamp, playing) {

        if (!playing) {

            this.performanceState.lastCheck = timestamp;

            this.performanceState.frameCount = 0;

            return;

        }

        const state = this.performanceState;

        if (!state.lastCheck) {

            state.lastCheck = timestamp;

            return;

        }

        state.frameCount++;

        const elapsed = timestamp - state.lastCheck;

        if (elapsed < 2500) {

            return;

        }

        const fps = state.frameCount * 1000 / elapsed;

        state.currentFPS = Math.round(fps);

        state.lastCheck = timestamp;

        state.frameCount = 0;

        if (fps < state.targetFPS * 0.62) {

            state.slowFrames++;

        } else {

            state.slowFrames = Math.max(

                0,

                state.slowFrames - 1

            );

        }

        if (

            state.slowFrames >= 2 &&

            state.quality > 0.60

        ) {

            state.quality = Math.max(

                0.60,

                state.quality - 0.12

            );

            state.slowFrames = 0;

            this._configureResolution();

            this._createOrbitParticles();

            if (this.scene && this.scene.setQuality) {

                this.scene.setQuality(

                    state.quality

                );

            }

        }

    }


    /* ========================================================
       10. MODE MANAGEMENT
       ======================================================== */

    setMode(index) {

        const numeric = Number(index);

        if (!Number.isFinite(numeric)) {

            return this.mode;

        }

        const nextMode = (

            Math.trunc(numeric) % this.modeCount +

            this.modeCount

        ) % this.modeCount;

        const changed = nextMode !== this.mode;

        this.mode = nextMode;

        this.container.dataset.visualizerMode =

            String(this.mode);

        if (changed) {

            this.transition.active = !this.reducedMotion;

            this.transition.start = performance.now();

            this.transition.opacity =

                this.reducedMotion ? 1 : 0;

            this._clearCanvas();

        }

        if (this.scene && this.scene.setMode) {

            this.scene.setMode(this.mode);

        }

        this._updateModeButtons();

        if (this.running || this.transition.active) {

            this._requestFrame();

        } else {

            this.renderIdle();

        }

        return this.mode;

    }


    getMode() {

        return this.mode;

    }


    getModeName() {

        return this.modeNames[this.mode];

    }


    nextMode() {

        return this.setMode(this.mode + 1);

    }


    previousMode() {

        return this.setMode(this.mode - 1);

    }


    _updateModeButtons() {

        const buttons = document.querySelectorAll(

            ".pill[data-mode]"

        );

        buttons.forEach(button => {

            const selected =

                Number(button.dataset.mode) === this.mode;

            button.classList.toggle(

                "is-active",

                selected

            );

            button.setAttribute(

                "aria-pressed",

                String(selected)

            );

        });

    }


    _updateTransition(timestamp) {

        if (!this.transition.active) {

            this.transition.opacity = 1;

            return;

        }

        const progress = Math.min(

            1,

            Math.max(

                0,

                (timestamp - this.transition.start) /

                this.transition.duration

            )

        );

        this.transition.opacity =

            1 - Math.pow(1 - progress, 3);

        if (progress >= 1) {

            this.transition.active = false;

            this.transition.opacity = 1;

        }

    }


    /* ========================================================
       11. MAIN DRAWING
       ======================================================== */

    _drawCurrentMode(delta, playing) {

        this._clearCanvas();

        const ctx = this.ctx;

        ctx.save();

        ctx.globalAlpha = this.transition.opacity;

        if (

            this.options.enableBackground &&

            this.mode !== 3

        ) {

            this._drawAmbientBackground();

        }

        switch (this.mode) {

            case 0:

                this.drawFreq(delta, playing);

                break;

            case 1:

                this.drawWave(delta, playing);

                break;

            case 2:

                this.drawCircular(delta, playing);

                break;

            case 3:

                if (!this.sceneAvailable) {

                    this._drawLiquidFallback(

                        delta,

                        playing

                    );

                }

                break;

            default:

                this.drawFreq(delta, playing);

                break;

        }

        ctx.restore();

    }


    _clearCanvas() {

        if (!this.ctx) {

            return;

        }

        this.ctx.save();

        this.ctx.setTransform(

            1,

            0,

            0,

            1,

            0,

            0

        );

        this.ctx.clearRect(

            0,

            0,

            this.canvas.width,

            this.canvas.height

        );

        this.ctx.restore();

    }


    clear() {

        this._clearCanvas();

    }


    _drawAmbientBackground() {

        const ctx = this.ctx;

        const energy = this.features.energy;

        const beat = this.features.beat;

        ctx.save();

        ctx.globalAlpha *= Math.min(

            0.95,

            0.32 + energy * 0.55 + beat * 0.08

        );

        ctx.fillStyle = this.gradients.ambient;

        ctx.fillRect(

            0,

            0,

            this.width,

            this.height

        );

        ctx.restore();

    }


    /* ========================================================
       12. FREQUENCY BARS
       ======================================================== */

    drawFreq(delta = 0.016, playing = false) {

        const ctx = this.ctx;

        const w = this.width;

        const h = this.height;

        const count = this.barCount;

        const padding = this.isMobile

            ? Math.max(14, w * 0.045)

            : Math.max(24, w * 0.045);

        const usableWidth = w - padding * 2;

        const slot = usableWidth / count;

        const barWidth = Math.max(

            1.4,

            slot * 0.61

        );

        const baseline = h * 0.775;

        const maximumHeight = h * 0.585;

        const attack = 1 - Math.exp(

            -26 * delta

        );

        const release = 1 - Math.exp(

            -7.3 * delta

        );

        const data = this.frequencyData;

        const minimumHeight = this.isMobile

            ? 2.5

            : 3.5;


        /* ----------------------------------------------------
           Smooth frequency response
        ---------------------------------------------------- */

        for (let i = 0; i < count; i++) {

            let target = 0;

            if (playing && data) {

                target = this._readFrequencyBand(

                    data,

                    this.frequencyMap[i]

                );

            }

            const current = this.barValues[i];

            const smoothing = target > current

                ? attack

                : release;

            this.barValues[i] += (

                target - current

            ) * smoothing;

            if (this.barValues[i] > this.barPeaks[i]) {

                this.barPeaks[i] = this.barValues[i];

                this.barPeakVelocity[i] = 0;

            } else {

                this.barPeakVelocity[i] +=

                    delta * 1.5;

                this.barPeaks[i] = Math.max(

                    this.barValues[i],

                    this.barPeaks[i] -

                    this.barPeakVelocity[i] * delta

                );

            }

        }


        /* ----------------------------------------------------
           Baseline
        ---------------------------------------------------- */

        ctx.save();

        ctx.strokeStyle = "rgba(160,190,220,0.11)";

        ctx.lineWidth = 1;

        ctx.beginPath();

        ctx.moveTo(

            padding,

            baseline + 0.5

        );

        ctx.lineTo(

            w - padding,

            baseline + 0.5

        );

        ctx.stroke();

        ctx.restore();


        /* ----------------------------------------------------
           Frequency bars
        ---------------------------------------------------- */

        ctx.save();

        ctx.strokeStyle = this.gradients.bars;

        ctx.lineWidth = barWidth;

        ctx.lineCap = "round";

        if (

            this.options.enableGlow &&

            !this.lowPower &&

            this.performanceState.quality > 0.8

        ) {

            ctx.shadowColor =

                "rgba(82,245,206,0.24)";

            ctx.shadowBlur = 7;

        }

        ctx.beginPath();

        for (let i = 0; i < count; i++) {

            const x = padding + (i + 0.5) * slot;

            const value = this.barValues[i];

            const barHeight = Math.max(

                minimumHeight,

                value * maximumHeight

            );

            const y = baseline - barHeight;

            ctx.moveTo(x, baseline);

            ctx.lineTo(x, y);

        }

        ctx.stroke();

        ctx.restore();


        /* ----------------------------------------------------
           Reflected bars
        ---------------------------------------------------- */

        if (

            this.options.enableReflections &&

            this.performanceState.quality >= 0.7

        ) {

            ctx.save();

            ctx.globalAlpha *= 0.65;

            ctx.strokeStyle = this.gradients.reflection;

            ctx.lineWidth = barWidth * 0.86;

            ctx.lineCap = "round";

            ctx.beginPath();

            for (let i = 0; i < count; i++) {

                const value = this.barValues[i];

                if (value < 0.025) {

                    continue;

                }

                const x = padding + (i + 0.5) * slot;

                const length = value * h * 0.135;

                ctx.moveTo(

                    x,

                    baseline + 9

                );

                ctx.lineTo(

                    x,

                    baseline + 9 + length

                );

            }

            ctx.stroke();

            ctx.restore();

        }


        /* ----------------------------------------------------
           Floating peak markers
        ---------------------------------------------------- */

        if (

            this.options.enablePeakCaps &&

            !this.lowPower

        ) {

            ctx.save();

            ctx.globalAlpha *= 0.68;

            ctx.strokeStyle = "#c2fff0";

            ctx.lineWidth = 1.5;

            ctx.lineCap = "round";

            ctx.beginPath();

            for (let i = 0; i < count; i++) {

                const peak = this.barPeaks[i];

                if (peak < 0.07) {

                    continue;

                }

                const x = padding + (i + 0.5) * slot;

                const y =

                    baseline -

                    peak * maximumHeight -

                    6;

                ctx.moveTo(

                    x - barWidth * 0.3,

                    y

                );

                ctx.lineTo(

                    x + barWidth * 0.3,

                    y

                );

            }

            ctx.stroke();

            ctx.restore();

        }

    }


    /* ========================================================
       13. WAVEFORM VISUALIZER
       ======================================================== */

    drawWave(delta = 0.016, playing = false) {

        const ctx = this.ctx;

        const w = this.width;

        const h = this.height;

        const centerY = h * 0.52;

        const count = this.wavePointCount;

        const data = this.waveformData;

        const padding = w * 0.035;

        const amplitude = h * 0.3;

        const smoothing =

            1 - Math.exp(-24 * delta);

        const release =

            1 - Math.exp(-8 * delta);


        /* ----------------------------------------------------
           Resample the audio waveform
        ---------------------------------------------------- */

        for (let i = 0; i < count; i++) {

            const t = i / (count - 1);

            let value = 0;

            if (playing && data && data.length > 1) {

                const index = t * (data.length - 1);

                const lower = Math.floor(index);

                const upper = Math.min(

                    data.length - 1,

                    lower + 1

                );

                const fraction = index - lower;

                value =

                    data[lower] * (1 - fraction) +

                    data[upper] * fraction;

            }

            value = Math.max(

                -1.25,

                Math.min(1.25, value)

            );

            const edge = Math.pow(

                Math.sin(t * Math.PI),

                0.35

            );

            const target = value * edge;

            this.waveValues[i] += (

                target - this.waveValues[i]

            ) * (

                playing ? smoothing : release

            );

            this.wavePoints[i * 2] =

                padding + t * (w - padding * 2);

            this.wavePoints[i * 2 + 1] =

                centerY -

                this.waveValues[i] * amplitude;

        }


        /* ----------------------------------------------------
           Baseline
        ---------------------------------------------------- */

        ctx.save();

        ctx.strokeStyle =

            "rgba(176,210,240,0.12)";

        ctx.lineWidth = 1;

        ctx.beginPath();

        ctx.moveTo(padding, centerY);

        ctx.lineTo(w - padding, centerY);

        ctx.stroke();

        ctx.restore();


        /* ----------------------------------------------------
           Energy fill
        ---------------------------------------------------- */

        ctx.save();

        ctx.beginPath();

        this._traceWavePath(

            ctx,

            centerY,

            1

        );

        ctx.lineTo(

            this.wavePoints[(count - 1) * 2],

            centerY

        );

        ctx.lineTo(

            this.wavePoints[0],

            centerY

        );

        ctx.closePath();

        ctx.fillStyle = this.gradients.waveFill;

        ctx.fill();

        ctx.restore();


        /* ----------------------------------------------------
           Secondary waveform
        ---------------------------------------------------- */

        ctx.save();

        ctx.globalAlpha *= 0.34;

        ctx.strokeStyle = this.colors.violet;

        ctx.lineWidth = 1.5;

        ctx.beginPath();

        this._traceWavePath(

            ctx,

            centerY,

            -0.72

        );

        ctx.stroke();

        ctx.restore();


        /* ----------------------------------------------------
           Additional soft waveform
        ---------------------------------------------------- */

        if (!this.lowPower) {

            ctx.save();

            ctx.globalAlpha *= 0.17;

            ctx.strokeStyle = this.colors.blue;

            ctx.lineWidth = 1.3;

            ctx.beginPath();

            this._traceWavePath(

                ctx,

                centerY,

                1.28

            );

            ctx.stroke();

            ctx.restore();

        }


        /* ----------------------------------------------------
           Main luminous waveform
        ---------------------------------------------------- */

        ctx.save();

        ctx.strokeStyle = this.gradients.wave;

        ctx.lineWidth = this.isMobile ? 1.8 : 2.25;

        ctx.lineCap = "round";

        ctx.lineJoin = "round";

        if (

            this.options.enableGlow &&

            !this.lowPower

        ) {

            ctx.shadowColor =

                "rgba(82,245,206,0.48)";

            ctx.shadowBlur =

                7 + this.features.energy * 7;

        }

        ctx.beginPath();

        this._traceWavePath(

            ctx,

            centerY,

            1

        );

        ctx.stroke();

        ctx.restore();

    }


    _traceWavePath(ctx, centerY, scale) {

        const count = this.wavePointCount;

        const points = this.wavePoints;

        const firstY = centerY + (

            points[1] - centerY

        ) * scale;

        ctx.moveTo(

            points[0],

            firstY

        );

        for (let i = 1; i < count - 1; i++) {

            const x = points[i * 2];

            const y = centerY + (

                points[i * 2 + 1] - centerY

            ) * scale;

            const nextX = points[(i + 1) * 2];

            const nextY = centerY + (

                points[(i + 1) * 2 + 1] - centerY

            ) * scale;

            const midX = (x + nextX) * 0.5;

            const midY = (y + nextY) * 0.5;

            ctx.quadraticCurveTo(

                x,

                y,

                midX,

                midY

            );

        }

        const finalX = points[(count - 1) * 2];

        const finalY = centerY + (

            points[(count - 1) * 2 + 1] - centerY

        ) * scale;

        ctx.lineTo(

            finalX,

            finalY

        );

    }


    /* ========================================================
       14. CIRCULAR SPECTRUM
       ======================================================== */

    drawCircular(delta = 0.016, playing = false) {

        const ctx = this.ctx;

        const cx = this.centerX;

        const cy = this.centerY;

        const size = Math.min(

            this.width,

            this.height

        );

        const bass = this.features.bass;

        const beat = this.features.beat;

        const energy = this.features.energy;

        const motionScale = this.reducedMotion

            ? 0.2

            : 1;

        const radius = size * (

            0.185 +

            bass * 0.025 * motionScale +

            beat * 0.014 * motionScale

        );

        const maxLength = size * 0.19;

        const count = this.circularCount;

        const half = Math.ceil(count / 2);

        const data = this.frequencyData;

        const attack =

            1 - Math.exp(-21 * delta);

        const release =

            1 - Math.exp(-6.5 * delta);


        /* ----------------------------------------------------
           Radial spectrum response
        ---------------------------------------------------- */

        for (let i = 0; i < count; i++) {

            const mappedIndex = i < half

                ? i

                : count - 1 - i;

            let target = 0;

            if (playing && data) {

                target = this._readFrequencyBand(

                    data,

                    this.circularMap[mappedIndex]

                );

            }

            const current = this.circularValues[i];

            const blend = target > current

                ? attack

                : release;

            this.circularValues[i] += (

                target - current

            ) * blend;

        }


        /* ----------------------------------------------------
           Ambient center glow
        ---------------------------------------------------- */

        ctx.save();

        ctx.globalAlpha *= 0.45 + energy * 0.45;

        ctx.fillStyle = this.gradients.ringGlow;

        ctx.fillRect(

            0,

            0,

            this.width,

            this.height

        );

        ctx.restore();


        /* ----------------------------------------------------
           Orbit particles
        ---------------------------------------------------- */

        if (!this.lowPower) {

            this._drawOrbitParticles(

                cx,

                cy,

                radius,

                energy

            );

        }


        /* ----------------------------------------------------
           Background rings
        ---------------------------------------------------- */

        ctx.save();

        ctx.strokeStyle =

            "rgba(150,190,235,0.10)";

        ctx.lineWidth = 1;

        ctx.beginPath();

        ctx.arc(

            cx,

            cy,

            radius + size * 0.08,

            0,

            Math.PI * 2

        );

        ctx.stroke();

        ctx.beginPath();

        ctx.arc(

            cx,

            cy,

            radius + size * 0.155,

            0,

            Math.PI * 2

        );

        ctx.stroke();

        ctx.restore();


        /* ----------------------------------------------------
           Radial bars
        ---------------------------------------------------- */

        ctx.save();

        ctx.translate(cx, cy);

        if (!this.reducedMotion) {

            ctx.rotate(

                Math.sin(

                    this.elapsedTime * 0.28

                ) * 0.05

            );

        }

        ctx.lineCap = "round";

        ctx.lineWidth = Math.max(

            1.25,

            Math.min(

                3.2,

                size * 0.008

            )

        );

        ctx.strokeStyle = this.gradients.circular;

        if (

            this.options.enableGlow &&

            !this.lowPower

        ) {

            ctx.shadowColor =

                "rgba(82,245,206,0.26)";

            ctx.shadowBlur = 6;

        }

        ctx.beginPath();

        for (let i = 0; i < count; i++) {

            const direction = this.circularAngles[i];

            const value = this.circularValues[i];

            const start = radius + 5;

            const length =

                Math.max(2.5, value * maxLength);

            const end = start + length;

            ctx.moveTo(

                direction.cos * start,

                direction.sin * start

            );

            ctx.lineTo(

                direction.cos * end,

                direction.sin * end

            );

        }

        ctx.stroke();

        ctx.restore();


        /* ----------------------------------------------------
           Inner spectrum ring
        ---------------------------------------------------- */

        ctx.save();

        ctx.strokeStyle = this.gradients.circular;

        ctx.globalAlpha *= 0.74;

        ctx.lineWidth = 1.6;

        ctx.beginPath();

        ctx.arc(

            cx,

            cy,

            radius,

            0,

            Math.PI * 2

        );

        ctx.stroke();

        ctx.restore();


        /* ----------------------------------------------------
           Inner secondary ring
        ---------------------------------------------------- */

        ctx.save();

        ctx.strokeStyle =

            "rgba(175,225,255,0.18)";

        ctx.lineWidth = 1;

        ctx.beginPath();

        ctx.arc(

            cx,

            cy,

            Math.max(1, radius - 9),

            0,

            Math.PI * 2

        );

        ctx.stroke();

        ctx.restore();


        /* ----------------------------------------------------
           Central PeRit audio emblem
        ---------------------------------------------------- */

        this._drawCenterEmblem(

            cx,

            cy,

            radius,

            energy

        );

    }


    /* ========================================================
       15. CENTER EMBLEM
       ======================================================== */

    _drawCenterEmblem(cx, cy, radius, energy) {

        const ctx = this.ctx;

        const scale =
            radius *
            0.82;

        const time =
            this.reducedMotion
                ? 0
                : this.elapsedTime;

        const primary =
            this.universeTheme
                ? "#347cff"
                : this.colors.mint;

        const light =
            this.universeTheme
                ? "#69d9ff"
                : this.colors.mintLight;

        ctx.save();

        ctx.translate(cx, cy);

        ctx.scale(scale / 170, scale / 170);

        ctx.translate(-460, -150);

        ctx.lineCap = "round";

        ctx.lineJoin = "round";

        ctx.globalAlpha *=
            0.92 + energy * 0.08;

        if (
            this.options.enableGlow &&
            !this.lowPower
        ) {

            ctx.shadowColor =
                this.universeTheme
                    ? "rgba(52,124,255,0.72)"
                    : "rgba(82,245,206,0.52)";

            ctx.shadowBlur =
                8 + energy * 7;
        }

        ctx.strokeStyle = primary;

        ctx.lineWidth = 11;

        ctx.beginPath();

        ctx.moveTo(396, 118);

        ctx.bezierCurveTo(396, 106, 408, 100, 424, 102);

        ctx.bezierCurveTo(442, 104, 456, 114, 460, 124);

        ctx.bezierCurveTo(472, 102, 502, 96, 520, 112);

        ctx.bezierCurveTo(538, 128, 534, 158, 508, 168);

        ctx.bezierCurveTo(494, 174, 480, 170, 474, 166);

        ctx.lineTo(522, 204);

        ctx.stroke();

        ctx.strokeStyle = light;

        ctx.beginPath();

        ctx.moveTo(460, 124);

        ctx.bezierCurveTo(464, 148, 444, 168, 418, 164);

        ctx.stroke();

        ctx.fillStyle = light;

        ctx.shadowColor = primary;

        ctx.shadowBlur = 8;

        const pixels = [
            [396, 118],
            [460, 124],
            [522, 204]
        ];

        pixels.forEach(([x, y], index) => {

            const pulse =
                2.2 +
                Math.sin(time * 2.2 + index) * 1.1;

            ctx.beginPath();

            ctx.arc(x, y, pulse, 0, Math.PI * 2);

            ctx.fill();
        });

        ctx.restore();

    }


    /* ========================================================
       16. ORBIT PARTICLES
       ======================================================== */

    _createOrbitParticles() {

        this.orbitParticles = [];

        if (this.lowPower) {

            return;

        }

        const total = Math.round(

            (this.isMobile ? 20 : 42) *

            this.performanceState.quality

        );

        for (let i = 0; i < total; i++) {

            const seed = i * 137.508;

            const angle = (

                seed % 360

            ) * Math.PI / 180;

            this.orbitParticles.push({

                angle,

                distance:

                    1.23 +

                    ((i * 31) % 100) / 100 * 0.72,

                size:

                    0.55 +

                    ((i * 17) % 100) / 100 * 1.15,

                speed:

                    0.025 +

                    ((i * 13) % 100) / 100 * 0.12,

                phase:

                    i * 1.47,

                direction:

                    i % 2 === 0 ? 1 : -1

            });

        }

    }


    _drawOrbitParticles(

        cx,

        cy,

        radius,

        energy

    ) {

        const ctx = this.ctx;

        const time = this.reducedMotion

            ? 0

            : this.elapsedTime;

        ctx.save();

        ctx.fillStyle = this.colors.mintLight;

        for (const particle of this.orbitParticles) {

            const angle =

                particle.angle +

                time *

                particle.speed *

                particle.direction;

            const pulse = Math.sin(

                time * 1.5 +

                particle.phase

            );

            const distance =

                radius *

                particle.distance +

                pulse * 3 +

                energy * 8;

            const x = cx + Math.cos(angle) * distance;

            const y = cy + Math.sin(angle) * distance;

            ctx.globalAlpha =

                this.transition.opacity *

                Math.max(

                    0.05,

                    0.20 +

                    pulse * 0.09 +

                    energy * 0.25

                );

            ctx.beginPath();

            ctx.arc(

                x,

                y,

                particle.size,

                0,

                Math.PI * 2

            );

            ctx.fill();

        }

        ctx.restore();

    }


    /* ========================================================
       17. LIQUID FALLBACK RENDERER
       ======================================================== */

    _drawLiquidFallback(

        delta = 0.016,

        playing = false

    ) {

        /*
         * Canvas-based fallback for devices where the
         * Three.js/WebGL renderer is unavailable.
         */

        const ctx = this.ctx;

        const cx = this.centerX;

        const cy = this.centerY;

        const size = Math.min(

            this.width,

            this.height

        );

        const bass = this.features.bass;

        const mid = this.features.mid;

        const treble = this.features.treble;

        const beat = this.features.beat;

        const time = this.reducedMotion

            ? 0

            : this.elapsedTime;

        const radius = size * (

            0.225 +

            bass * 0.045 +

            beat * 0.018

        );

        const points = this.lowPower ? 90 : 160;

        const gradient = ctx.createRadialGradient(

            cx - radius * 0.36,

            cy - radius * 0.42,

            radius * 0.04,

            cx,

            cy,

            radius * 1.15

        );

        gradient.addColorStop(

            0,

            "rgba(230,255,255,0.95)"

        );

        gradient.addColorStop(

            0.17,

            "rgba(100,238,255,0.88)"

        );

        gradient.addColorStop(

            0.45,

            "rgba(25,157,211,0.82)"

        );

        gradient.addColorStop(

            0.78,

            "rgba(28,74,164,0.87)"

        );

        gradient.addColorStop(

            1,

            "rgba(9,30,80,0.94)"

        );

        ctx.save();

        ctx.beginPath();

        for (let i = 0; i <= points; i++) {

            const angle =

                (i / points) *

                Math.PI *

                2;

            const primary = Math.sin(

                angle * 3 +

                time * 1.3

            ) * (

                0.045 +

                bass * 0.09

            );

            const secondary = Math.cos(

                angle * 5 -

                time * 1.1

            ) * (

                0.02 +

                mid * 0.055

            );

            const detail = Math.sin(

                angle * 8 +

                time * 2.2

            ) * (

                0.008 +

                treble * 0.025

            );

            const displacement =

                radius *

                (1 + primary + secondary + detail);

            const x =

                cx + Math.cos(angle) * displacement;

            const y =

                cy + Math.sin(angle) * displacement;

            if (i === 0) {

                ctx.moveTo(x, y);

            } else {

                ctx.lineTo(x, y);

            }

        }

        ctx.closePath();

        ctx.fillStyle = gradient;

        if (!this.lowPower) {

            ctx.shadowColor =

                "rgba(35,180,255,0.42)";

            ctx.shadowBlur =

                20 + bass * 24;

        }

        ctx.fill();

        ctx.shadowBlur = 0;

        ctx.strokeStyle =

            "rgba(159,248,255,0.65)";

        ctx.lineWidth = 1.2;

        ctx.stroke();

        ctx.clip();


        /* Surface highlight */

        ctx.globalAlpha *= 0.33;

        ctx.fillStyle = "#e6ffff";

        ctx.beginPath();

        ctx.ellipse(

            cx - radius * 0.34,

            cy - radius * 0.46,

            radius * 0.28,

            radius * 0.085,

            -0.56,

            0,

            Math.PI * 2

        );

        ctx.fill();


        /* Secondary highlight */

        ctx.globalAlpha *= 0.6;

        ctx.beginPath();

        ctx.ellipse(

            cx + radius * 0.31,

            cy + radius * 0.46,

            radius * 0.35,

            radius * 0.055,

            -0.69,

            0,

            Math.PI * 2

        );

        ctx.fill();

        ctx.restore();

    }


    /* ========================================================
       18. THREE.JS SCENE INTEGRATION
       ======================================================== */

    attachScene(scene) {

        this.scene = scene || null;

        this.sceneAvailable = Boolean(

            this.scene &&

            this.scene.available !== false &&

            typeof this.scene.render === "function"

        );

        if (!this.sceneAvailable) {

            this.renderIdle();

            return false;

        }

        if (this.scene.setMode) {

            this.scene.setMode(this.mode);

        }

        if (this.scene.setQuality) {

            this.scene.setQuality(

                this.performanceState.quality

            );

        }

        if (this.scene.setReducedMotion) {

            this.scene.setReducedMotion(

                this.reducedMotion

            );

        }

        if (this.scene.resize) {

            this.scene.resize(

                this.width,

                this.height,

                this.dpr

            );

        }

        this._renderScene(

            1 / 60,

            false

        );

        if (this.running) {

            this._requestFrame();

        } else {

            this.renderIdle();

        }

        return true;

    }


    detachScene() {

        this.scene = null;

        this.sceneAvailable = false;

        this.renderIdle();

    }


    _renderScene(delta, playing) {

        if (!this.sceneAvailable || !this.scene) {

            return;

        }

        if (this.scene.available === false) {

            this.sceneAvailable = false;

            return;

        }

        const frame = this._frameData;

        frame.time = this.elapsedTime;

        frame.delta = delta;

        frame.mode = this.mode;

        frame.playing = playing;

        frame.features = this.features;

        frame.frequencyData = this.frequencyData;

        frame.width = this.width;

        frame.height = this.height;

        frame.dpr = this.dpr;

        frame.fullscreen = this.isFullscreen;

        frame.reducedMotion = this.reducedMotion;

        frame.mobile = this.isMobile;

        frame.quality = this.performanceState.quality;

        frame.opacity = this.transition.opacity;

        try {

            this.scene.render(frame);

        } catch (error) {

            console.warn(

                "PeRit 3D rendering unavailable:",

                error

            );

            this.sceneAvailable = false;

            const container = document.getElementById(

                "canvas-container"

            );

            if (container) {

                container.style.visibility = "hidden";

            }

            if (this.mode === 3) {

                this._clearCanvas();

                this._drawLiquidFallback(

                    delta,

                    playing

                );

            }

        }

    }


    /* ========================================================
       19. IDLE DISPLAY
       ======================================================== */

    renderIdle() {

        if (

            this.destroyed ||

            !this.ctx ||

            !this.width ||

            !this.height

        ) {

            return;

        }

        this._clearCanvas();

        const ctx = this.ctx;

        ctx.save();

        if (

            this.options.enableBackground &&

            this.mode !== 3

        ) {

            this._drawAmbientBackground();

        }

        switch (this.mode) {

            case 0:

                this._drawIdleBars();

                break;

            case 1:

                this._drawIdleWave();

                break;

            case 2:

                this.drawCircular(

                    0.016,

                    false

                );

                break;

            case 3:

                if (!this.sceneAvailable) {

                    this._drawLiquidFallback(

                        0.016,

                        false

                    );

                }

                break;

        }

        ctx.restore();

        this._renderScene(

            0,

            false

        );

    }


    _drawIdleBars() {

        const ctx = this.ctx;

        const w = this.width;

        const h = this.height;

        const count = this.barCount;

        const padding = Math.max(

            16,

            w * 0.055

        );

        const slot = (

            w - padding * 2

        ) / count;

        const centerY = h * 0.52;

        const width = Math.max(

            1.5,

            slot * 0.5

        );

        ctx.save();

        ctx.strokeStyle = this.gradients.wave;

        ctx.globalAlpha *= 0.32;

        ctx.lineWidth = width;

        ctx.lineCap = "round";

        ctx.beginPath();

        for (let i = 0; i < count; i++) {

            const x = padding + (i + 0.5) * slot;

            const t = i / Math.max(

                1,

                count - 1

            );

            const envelope = Math.pow(

                Math.sin(t * Math.PI),

                1.4

            );

            const pattern =

                0.45 +

                Math.sin(i * 0.38) * 0.22 +

                Math.sin(i * 0.87) * 0.18 +

                Math.sin(i * 1.93) * 0.1;

            const barHeight =

                2 +

                Math.max(0, pattern) *

                envelope *

                h *

                0.17;

            ctx.moveTo(

                x,

                centerY - barHeight

            );

            ctx.lineTo(

                x,

                centerY + barHeight

            );

        }

        ctx.stroke();

        ctx.restore();

    }


    _drawIdleWave() {

        const ctx = this.ctx;

        const w = this.width;

        const h = this.height;

        const centerY = h * 0.52;

        const padding = w * 0.045;

        const points = 160;

        ctx.save();

        ctx.strokeStyle = this.gradients.wave;

        ctx.globalAlpha *= 0.42;

        ctx.lineWidth = 1.8;

        ctx.beginPath();

        for (let i = 0; i <= points; i++) {

            const t = i / points;

            const x =

                padding +

                t * (w - padding * 2);

            const envelope = Math.pow(

                Math.sin(t * Math.PI),

                2

            );

            const y =

                centerY +

                Math.sin(t * Math.PI * 6) *

                h *

                0.045 *

                envelope;

            if (i === 0) {

                ctx.moveTo(x, y);

            } else {

                ctx.lineTo(x, y);

            }

        }

        ctx.stroke();

        ctx.restore();

    }


    /* ========================================================
       20. STATE RESET
       ======================================================== */

    _resetAudioState() {

        this.barValues.fill(0);

        this.barPeaks.fill(0);

        this.barPeakVelocity.fill(0);

        this.circularValues.fill(0);

        this.waveValues.fill(0);

        this.wavePoints.fill(0);

        const keys = Object.keys(this.features);

        for (const key of keys) {

            this.features[key] = 0;

        }

        this.beatState.previousBass = 0;

        this.beatState.averageBass = 0;

        this.beatState.intensity = 0;

        this.beatState.lastBeat = 0;

        this.frequencyData = null;

        this.waveformData = null;

        this.transition.active = false;

        this.transition.opacity = 1;

    }


    reset() {

        this._resetAudioState();

        this._clearCanvas();

        if (this.running) {

            this._requestFrame();

        } else {

            this.renderIdle();

        }

    }


    /* ========================================================
       21. PUBLIC API
       ======================================================== */

    getFeatures() {

        return {

            ...this.features

        };

    }


    getPerformanceInfo() {

        return {

            mode: this.mode,

            modeName: this.getModeName(),

            fps: this.performanceState.currentFPS,

            targetFPS: this.performanceState.targetFPS,

            quality: this.performanceState.quality,

            width: this.width,

            height: this.height,

            pixelRatio: this.dpr,

            mobile: this.isMobile,

            lowPower: this.lowPower,

            reducedMotion: this.reducedMotion,

            sceneAvailable: this.sceneAvailable,

            running: this.running

        };

    }


    setQuality(value) {

        const numeric = Number(value);

        if (!Number.isFinite(numeric)) {

            return;

        }

        this.performanceState.quality = Math.max(

            0.55,

            Math.min(1, numeric)

        );

        this._configureResolution();

        this._createOrbitParticles();

        if (this.scene && this.scene.setQuality) {

            this.scene.setQuality(

                this.performanceState.quality

            );

        }

        if (!this.running) {

            this.renderIdle();

        }

    }


    setTheme(theme) {

        this.universeTheme = theme === "universe";

        this.colors = this.universeTheme
            ? {
                mint: "#347cff",
                mintLight: "#c5e5ff",
                mintDark: "#1b58c9",
                violet: "#71aaff",
                violetLight: "#c5e5ff",
                blue: "#69d9ff",
                cyan: "#84edff",
                pink: "#69d9ff",
                white: "#f5f8ff"
            }
            : {
                mint: "#52f5ce",
                mintLight: "#a4ffe9",
                mintDark: "#14b8a6",
                violet: "#a78bfa",
                violetLight: "#d0bfff",
                blue: "#65b8ff",
                cyan: "#43e8ff",
                pink: "#ee8ad0",
                white: "#ffffff"
            };

        this.canvas.style.removeProperty("filter");

        this._createGradients();

        this._clearCanvas();

        this.renderIdle();

        if (this.scene && this.scene.setTheme) {
            this.scene.setTheme(theme);
        }

        if (!this.running) {

            this.renderIdle();

        }

    }


    setOptions(options = {}) {

        this.options = {

            ...this.options,

            ...options

        };

        this._updatePerformanceTarget();

        this.resize();

    }


    /* ========================================================
       22. CLEANUP
       ======================================================== */

    destroy() {

        if (this.destroyed) {

            return;

        }

        this.running = false;

        this.destroyed = true;

        this._pauseRendering();

        if (this.resizeRaf !== null) {

            cancelAnimationFrame(this.resizeRaf);

            this.resizeRaf = null;

        }

        window.removeEventListener(

            "resize",

            this._boundResize

        );

        document.removeEventListener(

            "visibilitychange",

            this._boundVisibility

        );

        document.removeEventListener(

            "fullscreenchange",

            this._boundFullscreen

        );

        document.removeEventListener(

            "webkitfullscreenchange",

            this._boundFullscreen

        );

        if (window.visualViewport) {

            window.visualViewport.removeEventListener(

                "resize",

                this._boundResize

            );

        }

        if (this.mobileQuery.removeEventListener) {

            this.mobileQuery.removeEventListener(

                "change",

                this._boundDeviceChange

            );

        } else {

            this.mobileQuery.removeListener(

                this._boundDeviceChange

            );

        }

        if (this.motionQuery.removeEventListener) {

            this.motionQuery.removeEventListener(

                "change",

                this._boundMotionChange

            );

        } else {

            this.motionQuery.removeListener(

                this._boundMotionChange

            );

        }

        if (this.resizeObserver) {

            this.resizeObserver.disconnect();

            this.resizeObserver = null;

        }

        if (this.intersectionObserver) {

            this.intersectionObserver.disconnect();

            this.intersectionObserver = null;

        }

        if (this.scene && this.scene.destroy) {

            try {

                this.scene.destroy();

            } catch (error) {

                console.warn(

                    "PeRit scene cleanup failed:",

                    error

                );

            }

        }

        this.scene = null;

        this.sceneAvailable = false;

        this._clearCanvas();

        this.frequencyData = null;

        this.waveformData = null;

        this.barValues = null;

        this.barPeaks = null;

        this.barPeakVelocity = null;

        this.circularValues = null;

        this.waveValues = null;

        this.wavePoints = null;

        this.frequencyMap = [];

        this.circularMap = [];

        this.circularAngles = [];

        this.orbitParticles = [];

        this.gradients = {};

        this.engine = null;

        this.ctx = null;



        this.canvas = null;

        this.container = null;

    }

}


/* ============================================================
   23. STATIC FEATURE DEFINITIONS
   ============================================================ */

Visualizer.FEATURE_KEYS = Object.freeze([

    "subBass",

    "bass",

    "lowMid",

    "mid",

    "highMid",

    "treble",

    "air",

    "energy"

]);


/* ============================================================
   24. GLOBAL REGISTRATION
   ============================================================ */

window.Visualizer = Visualizer;


/* ============================================================
   END OF FILE

   PeRit — Perfect Ritardando
   Hear the details. Feel the music.
   ============================================================ */