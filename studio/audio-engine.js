/**
 * ============================================================
 * PeRit — Perfect Ritardando
 * Professional Web Audio Processing Engine
 * ============================================================
 *
 * File: audio-engine.js
 * Version: 1.0
 *
 * Features:
 * - Real-time audio processing
 * - Three-band equalizer
 * - Dedicated bass and clarity processing
 * - Wired earphone tuning
 * - Mid/side stereo width
 * - Spatial processing
 * - Stereo convolution reverb
 * - Automatic headroom compensation
 * - Dynamics compression
 * - Output peak protection
 * - Independent stereo metering
 * - Accurate playback clock
 * - Offline WAV rendering
 *
 * No external audio libraries required.
 * ============================================================
 */

"use strict";


/* ============================================================
   01. AUDIO ENGINE
   ============================================================ */

class AudioEngine {

    constructor() {

        /* ----------------------------------------------------
           Audio context
        ---------------------------------------------------- */

        this.ctx = null;

        this.buffer = null;

        this.source = null;

        this.graph = null;

        this.nodes = {};

        this.eq = [];

        this.analyser = null;

        this.peakAnalyser = null;

        this.peakLeftAnalyser = null;

        this.peakRightAnalyser = null;


        /* ----------------------------------------------------
           Playback state
        ---------------------------------------------------- */

        this.isPlaying = false;

        this.isLoading = false;

        this.isExporting = false;

        this.isInitialized = false;

        this.isDestroyed = false;

        this.startTime = 0;

        this.pauseTime = 0;

        this.playbackRate = 1;

        this.loop = false;

        this.muted = false;

        this.currentFile = null;

        this.trackGeneration = 0;

        this.sourceGeneration = 0;


        /* ----------------------------------------------------
           Application callbacks
        ---------------------------------------------------- */

        this.onEnded = null;

        this.onError = null;

        this.onStateChange = null;

        this.onPlaybackChange = null;


        /* ----------------------------------------------------
           Default audio settings
        ---------------------------------------------------- */

        this.settings = AudioEngine.getDefaultSettings();


        /* ----------------------------------------------------
           Cached analysis arrays
        ---------------------------------------------------- */

        this.frequencyData = null;

        this.waveformData = null;

        this.floatWaveformData = null;

        this.peakLeftData = null;

        this.peakRightData = null;


        /* ----------------------------------------------------
           Meter smoothing
        ---------------------------------------------------- */

        this.meterState = {

            left: 0,

            right: 0,

            leftDb: -100,

            rightDb: -100,

            lastUpdate: 0

        };


        /* ----------------------------------------------------
           Export settings
        ---------------------------------------------------- */

        this.exportCancelled = false;

        this.exportContext = null;

        this.exportGraph = null;


        /* ----------------------------------------------------
           Internal references
        ---------------------------------------------------- */

        this._initPromise = null;

        this._impulseCache = new Map();

        this._contextStateHandler = null;

        this._exportTimer = null;

        this._activeExportId = 0;


        /* ----------------------------------------------------
           Preset definitions
        ---------------------------------------------------- */

        this.presets = AudioEngine.getPresets();

    }


    /* ========================================================
       02. DEFAULT SETTINGS
       ======================================================== */

    static getDefaultSettings() {

        return {

            preset: "earphone",

            volume: 1,

            playbackRate: 1,

            muted: false,

            bypass: false,

            eq: [6, 3, 4],

            clarity: true,

            earphone: true,

            bass: true,

            spatial: false,

            reverbMix: 0,

            stereoWidth: 100,

            compressor: false,

            limiter: true,

            hpf: false,

            autoHeadroom: true,

            compressorThreshold: -20,

            compressorRatio: 2.5,

            compressorAttack: 0.012,

            compressorRelease: 0.22,

            limiterCeiling: -0.8,

            bassStrength: 1,

            clarityStrength: 1,

            spatialStrength: 1

        };

    }


    /* ========================================================
       03. SOUND PRESETS
       ======================================================== */

    static getPresets() {

        return {

            earphone: {

                name: "Wired Earphones",

                eq: [6, 3, 4],

                clarity: true,

                earphone: true,

                bass: true,

                spatial: false,

                reverbMix: 0,

                stereoWidth: 100,

                compressor: false,

                limiter: true,

                hpf: false

            },

            bass: {

                name: "Bass Boost",

                eq: [8, -1, 2],

                clarity: true,

                earphone: false,

                bass: true,

                spatial: false,

                reverbMix: 0,

                stereoWidth: 100,

                compressor: false,

                limiter: true,

                hpf: false

            },

            vocal: {

                name: "Vocal Clarity",

                eq: [-2, 4, 3],

                clarity: true,

                earphone: true,

                bass: false,

                spatial: false,

                reverbMix: 0,

                stereoWidth: 100,

                compressor: false,

                limiter: true,

                hpf: true

            },

            flat: {

                name: "Flat",

                eq: [0, 0, 0],

                clarity: false,

                earphone: false,

                bass: false,

                spatial: false,

                reverbMix: 0,

                stereoWidth: 100,

                compressor: false,

                limiter: false,

                hpf: false

            }

        };

    }


    /* ========================================================
       04. UTILITY FUNCTIONS
       ======================================================== */

    static clamp(value, min, max) {

        return Math.min(

            max,

            Math.max(min, value)

        );

    }


    static number(value, fallback = 0) {

        const result = Number(value);

        return Number.isFinite(result)

            ? result

            : fallback;

    }


    static dbToGain(db) {

        return Math.pow(10, db / 20);

    }


    static gainToDb(gain) {

        return 20 * Math.log10(

            Math.max(0.0000001, gain)

        );

    }


    static isSupported() {

        return Boolean(

            window.AudioContext ||

            window.webkitAudioContext

        );

    }


    static isOfflineRenderingSupported() {

        return Boolean(

            window.OfflineAudioContext ||

            window.webkitOfflineAudioContext

        );

    }


    static nextFrame() {

        return new Promise(resolve => {

            setTimeout(resolve, 0);

        });

    }


    static abortError() {

        return new DOMException(

            "Operation cancelled.",

            "AbortError"

        );

    }


    /* ========================================================
       05. INITIALIZATION
       ======================================================== */

    async init() {

        if (this.isDestroyed) {

            throw new Error(

                "The audio engine has been closed."

            );

        }

        if (this.ctx && this.ctx.state !== "closed") {

            return this;

        }

        if (this._initPromise) {

            return this._initPromise;

        }

        this._initPromise = this._initializeContext();

        try {

            await this._initPromise;

            return this;

        } finally {

            this._initPromise = null;

        }

    }


    async _initializeContext() {

        const AudioContextClass =

            window.AudioContext ||

            window.webkitAudioContext;

        if (!AudioContextClass) {

            throw new Error(

                "Web Audio is not supported by this browser."

            );

        }

        try {

            this.ctx = new AudioContextClass({

                latencyHint: "interactive"

            });

        } catch (error) {

            this.ctx = new AudioContextClass();

        }

        try {

            this.graph = this._createGraph(

                this.ctx,

                this.settings,

                true

            );

            this.nodes = this.graph.nodes;

            this.eq = this.graph.eq;

            this.analyser = this.graph.analyser;

            this.peakLeftAnalyser =

                this.graph.peakLeftAnalyser;

            this.peakRightAnalyser =

                this.graph.peakRightAnalyser;

            this.peakAnalyser = this.peakLeftAnalyser;

            this._allocateAnalysisBuffers();

            this._bindContextEvents();

            this.isInitialized = true;

        } catch (error) {

            const context = this.ctx;

            this.ctx = null;

            this.graph = null;

            if (context && context.state !== "closed") {

                try {

                    await context.close();

                } catch (_) {

                    // Context cleanup is best-effort.

                }

            }

            throw error;

        }

    }


    /* ========================================================
       06. AUDIO CONTEXT MANAGEMENT
       ======================================================== */

    async resume() {

        if (!this.ctx) {

            await this.init();

        }

        if (

            this.ctx.state === "suspended" ||

            this.ctx.state === "interrupted"

        ) {

            await this.ctx.resume();

        }

        return this.ctx.state === "running";

    }


    async unlock() {

        return this.resume();

    }


    async suspend() {

        if (!this.ctx) {

            return;

        }

        if (this.isPlaying) {

            return;

        }

        if (this.ctx.state === "running") {

            await this.ctx.suspend();

        }

    }


    _bindContextEvents() {

        if (!this.ctx) {

            return;

        }

        this._contextStateHandler = () => {

            if (!this.ctx) {

                return;

            }

            if (typeof this.onStateChange === "function") {

                this.onStateChange(this.ctx.state);

            }

        };

        this.ctx.addEventListener(

            "statechange",

            this._contextStateHandler

        );

    }


    /* ========================================================
       07. AUDIO PARAMETER MANAGEMENT
       ======================================================== */

    _setParam(

        param,

        value,

        context,

        immediate = false,

        smoothing = 0.025

    ) {

        if (!param || !Number.isFinite(value)) {

            return;

        }

        const now = context.currentTime;

        if (immediate) {

            param.cancelScheduledValues(now);

            param.setValueAtTime(value, now);

            return;

        }

        if (typeof param.cancelAndHoldAtTime === "function") {

            try {

                param.cancelAndHoldAtTime(now);

            } catch (_) {

                const current = param.value;

                param.cancelScheduledValues(now);

                param.setValueAtTime(current, now);

            }

        } else {

            const current = param.value;

            param.cancelScheduledValues(now);

            param.setValueAtTime(current, now);

        }

        param.setTargetAtTime(

            value,

            now,

            Math.max(0.002, smoothing)

        );

    }


    /* ========================================================
       08. FILTER CREATION
       ======================================================== */

    _createFilter(

        context,

        type,

        frequency,

        gain = 0,

        q = 0.707

    ) {

        const filter = context.createBiquadFilter();

        filter.type = type;

        filter.frequency.value = AudioEngine.clamp(

            frequency,

            10,

            context.sampleRate * 0.475

        );

        filter.gain.value = gain;

        filter.Q.value = q;

        return filter;

    }


    _createGain(context, value = 1) {

        const node = context.createGain();

        node.gain.value = value;

        return node;

    }


    /* ========================================================
       09. SHARED PROCESSING GRAPH
       ======================================================== */

    _createGraph(context, settings, realtime = true) {

        const nodes = {};

        const eq = [];

        const graph = {

            context,

            realtime,

            nodes,

            eq,

            analyser: null,

            peakLeftAnalyser: null,

            peakRightAnalyser: null,

            headroomDb: 0,

            filterTargets: [],

            currentSettings: null,

            disposed: false

        };


        /* ----------------------------------------------------
           Input stage
        ---------------------------------------------------- */

        nodes.input = this._createGain(context);

        nodes.input.channelCount = 2;

        nodes.input.channelCountMode = "explicit";

        nodes.input.channelInterpretation = "speakers";


        /* ----------------------------------------------------
           Automatic headroom
        ---------------------------------------------------- */

        nodes.preGain = this._createGain(context);


        /* ----------------------------------------------------
           Original and processed signal paths
        ---------------------------------------------------- */

        nodes.dryGain = this._createGain(context, 0);

        nodes.procGain = this._createGain(context, 1);


        /* ----------------------------------------------------
           Optional high-pass filter
        ---------------------------------------------------- */

        nodes.hpf = this._createFilter(

            context,

            "highpass",

            70,

            0,

            0

        );

        nodes.hpfDry = this._createGain(context, 1);

        nodes.hpfWet = this._createGain(context, 0);

        nodes.hpfMix = this._createGain(context);


        /* ----------------------------------------------------
           Main three-band equalizer
        ---------------------------------------------------- */

        eq.push(

            this._createFilter(

                context,

                "lowshelf",

                100,

                0

            )

        );

        eq.push(

            this._createFilter(

                context,

                "peaking",

                1000,

                0,

                0.85

            )

        );

        eq.push(

            this._createFilter(

                context,

                "highshelf",

                10000,

                0

            )

        );


        /* ----------------------------------------------------
           Bass enhancement
        ---------------------------------------------------- */

        nodes.bassDepth = this._createFilter(

            context,

            "lowshelf",

            65,

            0

        );

        nodes.bassDefinition = this._createFilter(

            context,

            "peaking",

            220,

            0,

            0.9

        );


        /* ----------------------------------------------------
           Clarity enhancement
        ---------------------------------------------------- */

        nodes.clarityPresence = this._createFilter(

            context,

            "peaking",

            3200,

            0,

            0.85

        );

        nodes.clarityAir = this._createFilter(

            context,

            "highshelf",

            8500,

            0

        );

        nodes.clarityMud = this._createFilter(

            context,

            "peaking",

            350,

            0,

            0.95

        );


        /* ----------------------------------------------------
           Wired earphone tuning
        ---------------------------------------------------- */

        nodes.earphoneWarmth = this._createFilter(

            context,

            "peaking",

            160,

            0,

            0.7

        );

        nodes.earphonePresence = this._createFilter(

            context,

            "peaking",

            2100,

            0,

            0.9

        );

        nodes.earphoneSharpness = this._createFilter(

            context,

            "peaking",

            6200,

            0,

            1.5

        );


        /* ----------------------------------------------------
           Reverb
        ---------------------------------------------------- */

        nodes.convolver = context.createConvolver();

        nodes.convolver.normalize = true;

        nodes.convolverWet = this._createGain(

            context,

            0

        );

        nodes.convolverDry = this._createGain(

            context,

            1

        );

        nodes.reverbMix = this._createGain(context);


        /* ----------------------------------------------------
           Stereo processing
        ---------------------------------------------------- */

        this._createStereoProcessor(

            context,

            nodes

        );


        /* ----------------------------------------------------
           Compressor
        ---------------------------------------------------- */

        nodes.compressor = context.createDynamicsCompressor();

        nodes.compressor.threshold.value = -20;

        nodes.compressor.knee.value = 12;

        nodes.compressor.ratio.value = 2.5;

        nodes.compressor.attack.value = 0.012;

        nodes.compressor.release.value = 0.22;

        nodes.compressorDry = this._createGain(

            context,

            1

        );

        nodes.compressorWet = this._createGain(

            context,

            0

        );

        nodes.compressorMix = this._createGain(context);


        /* ----------------------------------------------------
           Master output
        ---------------------------------------------------- */

        nodes.masterGain = this._createGain(context);

        nodes.outputMix = this._createGain(context);


        /* ----------------------------------------------------
           Output limiter
        ---------------------------------------------------- */

        this._createLimiter(

            context,

            nodes,

            settings.limiterCeiling

        );


        /* ----------------------------------------------------
           Final output
        ---------------------------------------------------- */

        nodes.output = this._createGain(context);


        /* ----------------------------------------------------
           Processing connections
        ---------------------------------------------------- */

        nodes.input.connect(nodes.dryGain);

        nodes.input.connect(nodes.preGain);


        /* High-pass routing */

        nodes.preGain.connect(nodes.hpfDry);

        nodes.preGain.connect(nodes.hpf);

        nodes.hpf.connect(nodes.hpfWet);

        nodes.hpfDry.connect(nodes.hpfMix);

        nodes.hpfWet.connect(nodes.hpfMix);


        /* Equalization */

        nodes.hpfMix.connect(eq[0]);

        eq[0].connect(eq[1]);

        eq[1].connect(eq[2]);


        /* Bass */

        eq[2].connect(nodes.bassDepth);

        nodes.bassDepth.connect(nodes.bassDefinition);


        /* Clarity */

        nodes.bassDefinition.connect(

            nodes.clarityMud

        );

        nodes.clarityMud.connect(

            nodes.clarityPresence

        );

        nodes.clarityPresence.connect(

            nodes.clarityAir

        );


        /* Earphone tuning */

        nodes.clarityAir.connect(

            nodes.earphoneWarmth

        );

        nodes.earphoneWarmth.connect(

            nodes.earphonePresence

        );

        nodes.earphonePresence.connect(

            nodes.earphoneSharpness

        );


        /* Reverb routing */

        nodes.earphoneSharpness.connect(

            nodes.convolverDry

        );

        nodes.earphoneSharpness.connect(

            nodes.convolver

        );

        nodes.convolver.connect(

            nodes.convolverWet

        );

        nodes.convolverDry.connect(

            nodes.reverbMix

        );

        nodes.convolverWet.connect(

            nodes.reverbMix

        );


        /* Stereo processor */

        nodes.reverbMix.connect(

            nodes.stereoInput

        );


        /* Compression */

        nodes.stereoOutput.connect(

            nodes.compressorDry

        );

        nodes.stereoOutput.connect(

            nodes.compressor

        );

        nodes.compressor.connect(

            nodes.compressorWet

        );

        nodes.compressorWet.connect(

            nodes.compressorMix

        );

        nodes.compressorDry.connect(

            nodes.compressorMix

        );


        /* A/B comparison */

        nodes.compressorMix.connect(

            nodes.procGain

        );

        nodes.procGain.connect(

            nodes.outputMix

        );

        nodes.dryGain.connect(

            nodes.outputMix

        );


        /* Master output */

        nodes.outputMix.connect(

            nodes.masterGain

        );

        nodes.masterGain.connect(

            nodes.limiterDry

        );

        nodes.masterGain.connect(

            nodes.limiterInput

        );

        nodes.limiterInput.connect(

            nodes.limiter

        );

        nodes.limiter.connect(

            nodes.limiterWet

        );

        nodes.limiterDry.connect(

            nodes.output

        );

        nodes.limiterWet.connect(

            nodes.output

        );


        /* ----------------------------------------------------
           Real-time analysis
        ---------------------------------------------------- */

        if (realtime) {

            this._createAnalysers(

                context,

                graph

            );

        }


        /* ----------------------------------------------------
           Connect to audio destination
        ---------------------------------------------------- */

        nodes.output.connect(

            context.destination

        );


        /* ----------------------------------------------------
           Apply initial settings
        ---------------------------------------------------- */

        this._applyGraphSettings(

            graph,

            settings,

            true

        );

        return graph;

    }


    /* ========================================================
       10. MID/SIDE STEREO PROCESSING
       ======================================================== */

    _createStereoProcessor(context, nodes) {

        nodes.stereoInput = this._createGain(context);

        nodes.stereoInput.channelCount = 2;

        nodes.stereoInput.channelCountMode = "explicit";

        nodes.stereoInput.channelInterpretation = "speakers";


        /* ----------------------------------------------------
           Split left and right channels
        ---------------------------------------------------- */

        nodes.stereoSplitter =

            context.createChannelSplitter(2);

        nodes.stereoInput.connect(

            nodes.stereoSplitter

        );


        /* ----------------------------------------------------
           Mid = (L + R) / 2
           Side = (L - R) / 2
        ---------------------------------------------------- */

        nodes.midLeft = this._createGain(context, 0.5);

        nodes.midRight = this._createGain(context, 0.5);

        nodes.sideLeft = this._createGain(context, 0.5);

        nodes.sideRight = this._createGain(context, -0.5);

        nodes.mid = this._createGain(context);

        nodes.side = this._createGain(context);

        nodes.widthGain = this._createGain(context, 1);


        nodes.stereoSplitter.connect(

            nodes.midLeft,

            0

        );

        nodes.stereoSplitter.connect(

            nodes.midRight,

            1

        );

        nodes.stereoSplitter.connect(

            nodes.sideLeft,

            0

        );

        nodes.stereoSplitter.connect(

            nodes.sideRight,

            1

        );


        nodes.midLeft.connect(nodes.mid);

        nodes.midRight.connect(nodes.mid);

        nodes.sideLeft.connect(nodes.side);

        nodes.sideRight.connect(nodes.side);

        nodes.side.connect(nodes.widthGain);


        /* ----------------------------------------------------
           Decode mid and side

           Left = Mid + Side
           Right = Mid - Side
        ---------------------------------------------------- */

        nodes.sideInverter = this._createGain(

            context,

            -1

        );

        nodes.decodedLeft = this._createGain(context);

        nodes.decodedRight = this._createGain(context);

        nodes.mid.connect(nodes.decodedLeft);

        nodes.mid.connect(nodes.decodedRight);

        nodes.widthGain.connect(nodes.decodedLeft);

        nodes.widthGain.connect(nodes.sideInverter);

        nodes.sideInverter.connect(nodes.decodedRight);


        /* ----------------------------------------------------
           Spatial crossfeed
        ---------------------------------------------------- */

        nodes.crossfeedLeftFilter = this._createFilter(

            context,

            "lowpass",

            900,

            0,

            0

        );

        nodes.crossfeedRightFilter = this._createFilter(

            context,

            "lowpass",

            900,

            0,

            0

        );

        nodes.crossfeedLeftDelay = context.createDelay(

            0.02

        );

        nodes.crossfeedRightDelay = context.createDelay(

            0.02

        );

        nodes.crossfeedLeftDelay.delayTime.value = 0.00035;

        nodes.crossfeedRightDelay.delayTime.value = 0.00035;


        nodes.crossfeedLeftGain = this._createGain(

            context,

            0

        );

        nodes.crossfeedRightGain = this._createGain(

            context,

            0

        );

        nodes.spatialDirectGain = this._createGain(

            context,

            1

        );


        /* ----------------------------------------------------
           Process opposing channels
        ---------------------------------------------------- */

        nodes.decodedRight.connect(

            nodes.crossfeedLeftFilter

        );

        nodes.crossfeedLeftFilter.connect(

            nodes.crossfeedLeftDelay

        );

        nodes.crossfeedLeftDelay.connect(

            nodes.crossfeedLeftGain

        );

        nodes.decodedLeft.connect(

            nodes.crossfeedRightFilter

        );

        nodes.crossfeedRightFilter.connect(

            nodes.crossfeedRightDelay

        );

        nodes.crossfeedRightDelay.connect(

            nodes.crossfeedRightGain

        );


        /* ----------------------------------------------------
           Final stereo merge
        ---------------------------------------------------- */

        nodes.directLeft = this._createGain(context, 1);

        nodes.directRight = this._createGain(context, 1);

        nodes.decodedLeft.connect(nodes.directLeft);

        nodes.decodedRight.connect(nodes.directRight);

        nodes.stereoMerger =

            context.createChannelMerger(2);

        nodes.directLeft.connect(

            nodes.stereoMerger,

            0,

            0

        );

        nodes.directRight.connect(

            nodes.stereoMerger,

            0,

            1

        );

        nodes.crossfeedLeftGain.connect(

            nodes.stereoMerger,

            0,

            0

        );

        nodes.crossfeedRightGain.connect(

            nodes.stereoMerger,

            0,

            1

        );

        nodes.stereoOutput = this._createGain(context);

        nodes.stereoMerger.connect(

            nodes.spatialDirectGain

        );

        nodes.spatialDirectGain.connect(

            nodes.stereoOutput

        );

    }


    /* ========================================================
       11. OUTPUT PEAK PROTECTION
       ======================================================== */

    _createLimiter(context, nodes, ceilingDb) {

        /*
         * The waveshaper receives a scaled input so that
         * normal audio remains in the linear region.
         *
         * A smooth knee controls excessive sample peaks.
         *
         * This is sample-peak protection, not a certified
         * broadcast true-peak limiter.
         */

        nodes.limiterInput = this._createGain(

            context,

            1 / 16

        );

        nodes.limiter = context.createWaveShaper();

        nodes.limiter.curve = this._createLimiterCurve(

            ceilingDb

        );

        try {

            nodes.limiter.oversample = "2x";

        } catch (_) {

            nodes.limiter.oversample = "none";

        }

        nodes.limiterDry = this._createGain(context, 0);

        nodes.limiterWet = this._createGain(context, 1);

    }


    _createLimiterCurve(ceilingDb = -0.8) {

        const length = 65537;

        const curve = new Float32Array(length);

        const ceiling = AudioEngine.dbToGain(

            AudioEngine.clamp(

                ceilingDb,

                -12,

                -0.1

            )

        );

        const knee = ceiling * 0.88;

        const range = ceiling - knee;

        for (let i = 0; i < length; i++) {

            const normalized =

                (i / (length - 1)) * 2 - 1;

            const input = normalized * 16;

            const magnitude = Math.abs(input);

            let output;

            if (magnitude <= knee) {

                output = magnitude;

            } else {

                const excess = magnitude - knee;

                output = knee + range * Math.tanh(

                    excess / range

                );

            }

            curve[i] = Math.sign(input) * output;

        }

        return curve;

    }


    /* ========================================================
       12. STEREO REVERB IMPULSE
       ======================================================== */

    _getImpulseResponse(context) {

        const sampleRate = context.sampleRate;

        const cacheKey = String(sampleRate);

        if (this._impulseCache.has(cacheKey)) {

            return this._impulseCache.get(cacheKey);

        }

        const duration = 0.65;

        const length = Math.ceil(

            sampleRate * duration

        );

        const impulse = context.createBuffer(

            2,

            length,

            sampleRate

        );


        /*
         * Deterministic noise for consistent reverb across
         * playback, reloads and WAV exports.
         */

        let seed = 179426549;

        const random = () => {

            seed = (

                Math.imul(seed, 1664525) +

                1013904223

            ) >>> 0;

            return seed / 4294967296;

        };


        const preDelay = Math.floor(

            sampleRate * 0.012

        );

        for (let channel = 0; channel < 2; channel++) {

            const data = impulse.getChannelData(

                channel

            );

            let previous = 0;

            for (let i = preDelay; i < length; i++) {

                const time =

                    (i - preDelay) /

                    (length - preDelay);

                const envelope = Math.pow(

                    1 - time,

                    3.2

                );

                const noise = random() * 2 - 1;

                const filtered =

                    previous * 0.58 +

                    noise * 0.42;

                previous = filtered;

                data[i] = filtered * envelope;

            }

        }

        this._impulseCache.set(

            cacheKey,

            impulse

        );

        return impulse;

    }


    /* ========================================================
       13. AUDIO ANALYSERS
       ======================================================== */

    _createAnalysers(context, graph) {

        const nodes = graph.nodes;

        graph.analyser = context.createAnalyser();

        graph.analyser.fftSize = 2048;

        graph.analyser.minDecibels = -95;

        graph.analyser.maxDecibels = -18;

        graph.analyser.smoothingTimeConstant = 0.78;


        /* Independent left meter */

        graph.peakLeftAnalyser = context.createAnalyser();

        graph.peakLeftAnalyser.fftSize = 2048;

        graph.peakLeftAnalyser.smoothingTimeConstant = 0;


        /* Independent right meter */

        graph.peakRightAnalyser = context.createAnalyser();

        graph.peakRightAnalyser.fftSize = 2048;

        graph.peakRightAnalyser.smoothingTimeConstant = 0;


        /* Final output splitter */

        nodes.meterSplitter =

            context.createChannelSplitter(2);

        nodes.output.connect(graph.analyser);

        nodes.output.connect(nodes.meterSplitter);

        nodes.meterSplitter.connect(

            graph.peakLeftAnalyser,

            0

        );

        nodes.meterSplitter.connect(

            graph.peakRightAnalyser,

            1

        );

    }


    _allocateAnalysisBuffers() {

        if (!this.analyser) {

            return;

        }

        this.frequencyData = new Uint8Array(

            this.analyser.frequencyBinCount

        );

        this.waveformData = new Uint8Array(

            this.analyser.fftSize

        );

        this.floatWaveformData = new Float32Array(

            this.analyser.fftSize

        );

        this.peakLeftData = new Float32Array(

            this.peakLeftAnalyser.fftSize

        );

        this.peakRightData = new Float32Array(

            this.peakRightAnalyser.fftSize

        );

    }


    /* ========================================================
       14. SETTINGS VALIDATION
       ======================================================== */

    _sanitizeSettings(input = {}) {

        const defaults = AudioEngine.getDefaultSettings();

        const source = {

            ...defaults,

            ...input

        };

        const result = {};


        /* Numeric settings */

        result.volume = AudioEngine.clamp(

            AudioEngine.number(source.volume, 1),

            0,

            2

        );

        result.playbackRate = AudioEngine.clamp(

            AudioEngine.number(source.playbackRate, 1),

            0.5,

            2

        );

        result.reverbMix = AudioEngine.clamp(

            AudioEngine.number(source.reverbMix, 0),

            0,

            100

        );

        result.stereoWidth = AudioEngine.clamp(

            AudioEngine.number(source.stereoWidth, 100),

            0,

            200

        );

        result.compressorThreshold = AudioEngine.clamp(

            AudioEngine.number(

                source.compressorThreshold,

                -20

            ),

            -60,

            0

        );

        result.compressorRatio = AudioEngine.clamp(

            AudioEngine.number(

                source.compressorRatio,

                2.5

            ),

            1,

            20

        );

        result.compressorAttack = AudioEngine.clamp(

            AudioEngine.number(

                source.compressorAttack,

                0.012

            ),

            0.001,

            1

        );

        result.compressorRelease = AudioEngine.clamp(

            AudioEngine.number(

                source.compressorRelease,

                0.22

            ),

            0.01,

            1

        );

        result.limiterCeiling = AudioEngine.clamp(

            AudioEngine.number(

                source.limiterCeiling,

                -0.8

            ),

            -12,

            -0.1

        );

        result.bassStrength = AudioEngine.clamp(

            AudioEngine.number(source.bassStrength, 1),

            0,

            2

        );

        result.clarityStrength = AudioEngine.clamp(

            AudioEngine.number(source.clarityStrength, 1),

            0,

            2

        );

        result.spatialStrength = AudioEngine.clamp(

            AudioEngine.number(source.spatialStrength, 1),

            0,

            2

        );


        /* Equalizer */

        const eq = Array.isArray(source.eq)

            ? source.eq

            : defaults.eq;

        result.eq = [0, 1, 2].map(index => {

            return AudioEngine.clamp(

                AudioEngine.number(

                    eq[index],

                    defaults.eq[index]

                ),

                -20,

                20

            );

        });


        /* Boolean settings */

        const booleanKeys = [

            "muted",

            "bypass",

            "clarity",

            "earphone",

            "bass",

            "spatial",

            "compressor",

            "limiter",

            "hpf",

            "autoHeadroom"

        ];

        for (const key of booleanKeys) {

            result[key] = typeof source[key] === "boolean"

                ? source[key]

                : defaults[key];

        }


        /* Preset */

        result.preset = [

            "earphone",

            "bass",

            "vocal",

            "flat",

            "custom"

        ].includes(source.preset)

            ? source.preset

            : "earphone";

        return result;

    }


    /* ========================================================
       15. FILTER TARGETS
       ======================================================== */

    _getFilterTargets(graph, settings) {

        const n = graph.nodes;

        const eq = graph.eq;

        const bass = settings.bass

            ? settings.bassStrength

            : 0;

        const clarity = settings.clarity

            ? settings.clarityStrength

            : 0;

        const earphone = settings.earphone

            ? 1

            : 0;

        return [

            {

                node: eq[0],

                gain: settings.eq[0]

            },

            {

                node: eq[1],

                gain: settings.eq[1]

            },

            {

                node: eq[2],

                gain: settings.eq[2]

            },

            {

                node: n.bassDepth,

                gain: 1.8 * bass

            },

            {

                node: n.bassDefinition,

                gain: -0.9 * bass

            },

            {

                node: n.clarityMud,

                gain: -0.8 * clarity

            },

            {

                node: n.clarityPresence,

                gain: 1.7 * clarity

            },

            {

                node: n.clarityAir,

                gain: 0.65 * clarity

            },

            {

                node: n.earphoneWarmth,

                gain: -0.65 * earphone

            },

            {

                node: n.earphonePresence,

                gain: 0.8 * earphone

            },

            {

                node: n.earphoneSharpness,

                gain: -1.05 * earphone

            }

        ];

    }


    /* ========================================================
       16. AUTOMATIC HEADROOM
       ======================================================== */

    _calculateHeadroom(graph, settings, targets) {

        if (!settings.autoHeadroom) {

            return 0;

        }

        const context = graph.context;

        const sampleRate = context.sampleRate;

        const binCount = 192;


        /*
         * Estimate the combined frequency response instead
         * of simply adding every positive EQ gain.
         */

        if (!graph.headroomAnalysis) {

            const frequencies = new Float32Array(binCount);

            const minFrequency = 15;

            const maxFrequency = Math.min(

                22000,

                sampleRate * 0.475

            );

            for (let i = 0; i < binCount; i++) {

                const ratio = i / (binCount - 1);

                frequencies[i] = minFrequency * Math.pow(

                    maxFrequency / minFrequency,

                    ratio

                );

            }

            graph.headroomAnalysis = {

                frequencies,

                magnitudes: new Float32Array(binCount),

                phases: new Float32Array(binCount),

                combined: new Float32Array(binCount),

                filter: context.createBiquadFilter()

            };

        }

        const analysis = graph.headroomAnalysis;

        analysis.combined.fill(1);

        let maximumBoost = 0;

        try {

            for (const target of targets) {

                if (Math.abs(target.gain) < 0.001) {

                    continue;

                }

                const reference = target.node;

                const filter = analysis.filter;

                filter.type = reference.type;

                filter.frequency.value =

                    reference.frequency.value;

                filter.Q.value = reference.Q.value;

                filter.gain.value = target.gain;

                filter.getFrequencyResponse(

                    analysis.frequencies,

                    analysis.magnitudes,

                    analysis.phases

                );

                for (let i = 0; i < binCount; i++) {

                    const magnitude =

                        analysis.magnitudes[i];

                    if (Number.isFinite(magnitude)) {

                        analysis.combined[i] *= magnitude;

                    }

                }

            }

            for (let i = 0; i < binCount; i++) {

                const boost = AudioEngine.gainToDb(

                    analysis.combined[i]

                );

                if (boost > maximumBoost) {

                    maximumBoost = boost;

                }

            }

        } catch (_) {

            maximumBoost = targets.reduce(

                (sum, target) => {

                    return sum + Math.max(

                        0,

                        target.gain

                    );

                },

                0

            );

        }


        /* Stereo expansion reserve */

        const spatialFactor = settings.spatial

            ? 1 + 0.16 * settings.spatialStrength

            : 1;

        const effectiveWidth =

            settings.stereoWidth / 100 *

            spatialFactor;

        if (effectiveWidth > 1) {

            maximumBoost += AudioEngine.gainToDb(

                effectiveWidth

            );

        }


        /* Reverb reserve */

        maximumBoost +=

            (settings.reverbMix / 100) * 2;


        /* Small extra reserve for non-flat processing */

        if (maximumBoost > 0.01) {

            maximumBoost += 0.35;

        }

        return AudioEngine.clamp(

            maximumBoost,

            0,

            72

        );

    }


    /* ========================================================
       17. APPLY PROCESSING SETTINGS
       ======================================================== */

    _applyGraphSettings(

        graph,

        settings,

        immediate = false

    ) {

        if (!graph || graph.disposed) {

            return;

        }

        const context = graph.context;

        const n = graph.nodes;

        const s = settings;

        const previous = graph.currentSettings;

        const set = (

            parameter,

            value,

            smoothing = 0.025

        ) => {

            this._setParam(

                parameter,

                value,

                context,

                immediate,

                smoothing

            );

        };


        /* ----------------------------------------------------
           Calculate filter targets
        ---------------------------------------------------- */

        const targets = this._getFilterTargets(

            graph,

            s

        );

        graph.filterTargets = targets;


        /* ----------------------------------------------------
           Headroom
        ---------------------------------------------------- */

        const headroomDb = this._calculateHeadroom(

            graph,

            s,

            targets

        );

        graph.headroomDb = headroomDb;

        set(

            n.preGain.gain,

            AudioEngine.dbToGain(-headroomDb),

            0.018

        );


        /* ----------------------------------------------------
           EQ and enhancement filters
        ---------------------------------------------------- */

        for (const target of targets) {

            set(

                target.node.gain,

                target.gain,

                0.032

            );

        }


        /* ----------------------------------------------------
           High-pass filter
        ---------------------------------------------------- */

        set(

            n.hpfDry.gain,

            s.hpf ? 0 : 1

        );

        set(

            n.hpfWet.gain,

            s.hpf ? 1 : 0

        );


        /* ----------------------------------------------------
           Reverb mix
        ---------------------------------------------------- */

        const wet = s.reverbMix / 100;

        if (wet > 0 && !n.convolver.buffer) {

            n.convolver.buffer =

                this._getImpulseResponse(context);

        }

        set(

            n.convolverWet.gain,

            Math.sin(wet * Math.PI * 0.5),

            0.045

        );

        set(

            n.convolverDry.gain,

            Math.cos(wet * Math.PI * 0.5),

            0.045

        );


        /* ----------------------------------------------------
           Stereo width and spatial processing
        ---------------------------------------------------- */

        const spatialAmount = s.spatial

            ? s.spatialStrength

            : 0;

        const width =

            (s.stereoWidth / 100) *

            (1 + 0.16 * spatialAmount);

        const crossfeed = 0.065 * spatialAmount;

        set(

            n.widthGain.gain,

            width,

            0.035

        );

        set(

            n.crossfeedLeftGain.gain,

            crossfeed,

            0.035

        );

        set(

            n.crossfeedRightGain.gain,

            crossfeed,

            0.035

        );

        set(

            n.spatialDirectGain.gain,

            1 / (1 + crossfeed),

            0.035

        );


        /* ----------------------------------------------------
           Compressor
        ---------------------------------------------------- */

        set(

            n.compressor.threshold,

            s.compressorThreshold

        );

        set(

            n.compressor.ratio,

            s.compressorRatio

        );

        set(

            n.compressor.attack,

            s.compressorAttack

        );

        set(

            n.compressor.release,

            s.compressorRelease

        );

        set(

            n.compressorDry.gain,

            s.compressor ? 0 : 1,

            0.02

        );

        set(

            n.compressorWet.gain,

            s.compressor ? 1 : 0,

            0.02

        );


        /* ----------------------------------------------------
           A/B comparison
        ---------------------------------------------------- */

        set(

            n.dryGain.gain,

            s.bypass ? 1 : 0,

            0.025

        );

        set(

            n.procGain.gain,

            s.bypass ? 0 : 1,

            0.025

        );


        /* ----------------------------------------------------
           Master volume
        ---------------------------------------------------- */

        set(

            n.masterGain.gain,

            s.muted ? 0 : s.volume,

            0.025

        );


        /* ----------------------------------------------------
           Output protection
        ---------------------------------------------------- */

        if (

            previous &&

            previous.limiterCeiling !== s.limiterCeiling

        ) {

            n.limiter.curve = this._createLimiterCurve(

                s.limiterCeiling

            );

        }

        set(

            n.limiterDry.gain,

            s.limiter ? 0 : 1,

            0.015

        );

        set(

            n.limiterWet.gain,

            s.limiter ? 1 : 0,

            0.015

        );


        /* ----------------------------------------------------
           Store a clean snapshot
        ---------------------------------------------------- */

        graph.currentSettings = {

            ...s,

            eq: [...s.eq]

        };

    }


    /* ========================================================
       18. SETTINGS API
       ======================================================== */

    getSettings() {

        return {

            ...this.settings,

            eq: [...this.settings.eq]

        };

    }


    applySettings(settings = {}, immediate = false) {

        const previousRate = this.playbackRate;

        this.settings = this._sanitizeSettings({

            ...this.settings,

            ...settings

        });

        this.muted = this.settings.muted;

        if (previousRate !== this.settings.playbackRate) {

            this._changePlaybackRate(

                this.settings.playbackRate

            );

        }

        if (this.graph) {

            this._applyGraphSettings(

                this.graph,

                this.settings,

                immediate

            );

        }

        return this.getSettings();

    }


    resetSettings() {

        const defaults = AudioEngine.getDefaultSettings();

        return this.applySettings(defaults);

    }


    applyPreset(name) {

        if (!Object.prototype.hasOwnProperty.call(

            this.presets,

            name

        )) {

            throw new Error("Unknown audio preset.");

        }

        const preset = this.presets[name];

        return this.applySettings({

            preset: name,

            eq: [...preset.eq],

            clarity: preset.clarity,

            earphone: preset.earphone,

            bass: preset.bass,

            spatial: preset.spatial,

            reverbMix: preset.reverbMix,

            stereoWidth: preset.stereoWidth,

            compressor: preset.compressor,

            limiter: preset.limiter,

            hpf: preset.hpf

        });

    }


    /* ========================================================
       19. EQUALIZER CONTROLS
       ======================================================== */

    updateEQ(index, gain) {

        if (!Number.isInteger(index)) {

            return;

        }

        if (index < 0 || index > 2) {

            return;

        }

        const eq = [...this.settings.eq];

        eq[index] = AudioEngine.clamp(

            AudioEngine.number(gain, 0),

            -20,

            20

        );

        this.applySettings({

            eq,

            preset: "custom"

        });

    }


    setEQ(low, mid, high) {

        this.applySettings({

            eq: [low, mid, high],

            preset: "custom"

        });

    }


    resetEQ() {

        this.applySettings({

            eq: [0, 0, 0],

            preset: "custom"

        });

    }


    getEQ() {

        return [...this.settings.eq];

    }


    /* ========================================================
       20. ENHANCEMENT CONTROLS
       ======================================================== */

    setClarity(enabled) {

        this.applySettings({

            clarity: Boolean(enabled),

            preset: "custom"

        });

    }


    setEarphone(enabled) {

        this.applySettings({

            earphone: Boolean(enabled),

            preset: "custom"

        });

    }


    setEarphoneOptimization(enabled) {

        this.setEarphone(enabled);

    }


    setBass(enabled) {

        this.applySettings({

            bass: Boolean(enabled),

            preset: "custom"

        });

    }


    setBassEnhancement(enabled) {

        this.setBass(enabled);

    }


    setSpatial(enabled) {

        this.applySettings({

            spatial: Boolean(enabled),

            preset: "custom"

        });

    }


    setSpatialAudio(enabled) {

        this.setSpatial(enabled);

    }


    setBassStrength(amount) {

        this.applySettings({

            bassStrength: amount,

            preset: "custom"

        });

    }


    setClarityStrength(amount) {

        this.applySettings({

            clarityStrength: amount,

            preset: "custom"

        });

    }


    setSpatialStrength(amount) {

        this.applySettings({

            spatialStrength: amount,

            preset: "custom"

        });

    }


    setReverbMix(percent) {

        this.applySettings({

            reverbMix: percent,

            preset: "custom"

        });

    }


    setStereoWidth(percent) {

        this.applySettings({

            stereoWidth: percent,

            preset: "custom"

        });

    }


    setCompressor(enabled) {

        this.applySettings({

            compressor: Boolean(enabled),

            preset: "custom"

        });

    }


    setLimiter(enabled) {

        this.applySettings({

            limiter: Boolean(enabled),

            preset: "custom"

        });

    }


    setHPF(enabled) {

        this.applySettings({

            hpf: Boolean(enabled),

            preset: "custom"

        });

    }


    setAutoHeadroom(enabled) {

        this.applySettings({

            autoHeadroom: Boolean(enabled)

        });

    }


    setEnhancement(name, enabled) {

        const supported = [

            "clarity",

            "earphone",

            "bass",

            "spatial",

            "compressor",

            "limiter",

            "hpf"

        ];

        if (!supported.includes(name)) {

            return;

        }

        this.applySettings({

            [name]: Boolean(enabled),

            preset: "custom"

        });

    }


    /* ========================================================
       21. VOLUME AND MUTE
       ======================================================== */

    setVolume(value) {

        const volume = AudioEngine.clamp(

            AudioEngine.number(value, 1),

            0,

            2

        );

        this.settings.volume = volume;

        if (this.graph) {

            this._setParam(

                this.nodes.masterGain.gain,

                this.muted ? 0 : volume,

                this.ctx,

                false,

                0.025

            );

            if (this.graph.currentSettings) {

                this.graph.currentSettings.volume = volume;

            }

        }

        return volume;

    }


    getVolume() {

        return this.settings.volume;

    }


    setMuted(enabled) {

        this.muted = Boolean(enabled);

        this.settings.muted = this.muted;

        if (this.graph) {

            this._setParam(

                this.nodes.masterGain.gain,

                this.muted

                    ? 0

                    : this.settings.volume,

                this.ctx,

                false,

                0.018

            );

        }

        return this.muted;

    }


    toggleMute() {

        return this.setMuted(!this.muted);

    }


    /* ========================================================
       22. ORIGINAL / ENHANCED COMPARISON
       ======================================================== */

    setAB(bypass) {

        this.settings.bypass = Boolean(bypass);

        if (!this.graph) {

            return this.settings.bypass;

        }

        this._setParam(

            this.nodes.dryGain.gain,

            this.settings.bypass ? 1 : 0,

            this.ctx,

            false,

            0.025

        );

        this._setParam(

            this.nodes.procGain.gain,

            this.settings.bypass ? 0 : 1,

            this.ctx,

            false,

            0.025

        );

        return this.settings.bypass;

    }


    toggleAB() {

        return this.setAB(!this.settings.bypass);

    }


    /* ========================================================
       23. AUDIO FILE DECODING
       ======================================================== */

    async decodeFile(file) {

        if (!file || typeof file.arrayBuffer !== "function") {

            throw new Error(

                "Please select a valid audio file."

            );

        }

        if (file.size === 0) {

            throw new Error(

                "The selected audio file is empty."

            );

        }

        if (!this.ctx) {

            await this.init();

        }

        const context = this.ctx;

        let arrayBuffer;

        try {

            arrayBuffer = await file.arrayBuffer();

        } catch (_) {

            throw new Error(

                "Unable to read the selected audio file."

            );

        }

        if (this.isDestroyed) {

            throw AudioEngine.abortError();

        }

        let decodedAudio;

        try {

            decodedAudio = await context.decodeAudioData(

                arrayBuffer

            );

        } catch (_) {

            throw new Error(

                "This audio file is unsupported or damaged."

            );

        }

        if (

            !decodedAudio ||

            !decodedAudio.length ||

            !Number.isFinite(decodedAudio.duration)

        ) {

            throw new Error(

                "The audio file contains no playable samples."

            );

        }

        return decodedAudio;

    }


    async load(file) {

        const generation = ++this.trackGeneration;

        this.isLoading = true;

        try {

            const decoded = await this.decodeFile(file);

            if (

                generation !== this.trackGeneration ||

                this.isDestroyed

            ) {

                throw AudioEngine.abortError();

            }

            this.setBuffer(decoded, file);

            return decoded;

        } finally {

            if (generation === this.trackGeneration) {

                this.isLoading = false;

            }

        }

    }


    setBuffer(buffer, file = null) {

        if (

            !buffer ||

            typeof buffer.getChannelData !== "function"

        ) {

            throw new Error("Invalid decoded audio buffer.");

        }

        this.stop();

        this.buffer = buffer;

        this.currentFile = file;

        this.pauseTime = 0;

        this.startTime = 0;

        this._resetMeters();

        return this.buffer;

    }


    cancelLoad() {

        this.trackGeneration++;

        this.isLoading = false;

    }


    unload() {

        this.cancelLoad();

        this.stop();

        this.buffer = null;

        this.currentFile = null;

        this.pauseTime = 0;

        this.startTime = 0;

        this._resetMeters();

    }


    /* ========================================================
       24. AUDIO FILE INFORMATION
       ======================================================== */

    getTrackInfo() {

        if (!this.buffer) {

            return null;

        }

        const file = this.currentFile;

        const duration = this.buffer.duration;

        return {

            name: file

                ? file.name

                : "Audio Track",

            size: file

                ? file.size

                : 0,

            type: file

                ? file.type

                : "",

            duration,

            sampleRate: this.buffer.sampleRate,

            channels: this.buffer.numberOfChannels,

            bitrate: file && duration > 0

                ? Math.round(

                    file.size * 8 /

                    duration /

                    1000

                )

                : 0,

            decodedBytes:

                this.buffer.length *

                this.buffer.numberOfChannels *

                4

        };

    }


    async probeFile(file) {

        if (!file) {

            throw new Error("No file selected.");

        }

        const url = URL.createObjectURL(file);

        const audio = new Audio();

        audio.preload = "metadata";

        return new Promise((resolve, reject) => {

            let finished = false;

            const cleanup = () => {

                audio.onloadedmetadata = null;

                audio.onerror = null;

                clearTimeout(timeout);

                audio.removeAttribute("src");

                audio.load();

                URL.revokeObjectURL(url);

            };

            const complete = (error = null) => {

                if (finished) {

                    return;

                }

                finished = true;

                const duration = Number.isFinite(

                    audio.duration

                )

                    ? audio.duration

                    : 0;

                cleanup();

                if (error) {

                    reject(error);

                    return;

                }

                resolve({

                    name: file.name,

                    size: file.size,

                    type: file.type,

                    duration,

                    bitrate: duration > 0

                        ? Math.round(

                            file.size * 8 /

                            duration /

                            1000

                        )

                        : 0

                });

            };

            const timeout = setTimeout(() => {

                complete(

                    new Error("Audio metadata timed out.")

                );

            }, 12000);

            audio.onloadedmetadata = () => {

                complete();

            };

            audio.onerror = () => {

                complete(

                    new Error(

                        "Audio metadata is unavailable."

                    )

                );

            };

            audio.src = url;

        });

    }


    /* ========================================================
       25. PLAYBACK
       ======================================================== */

    async play() {

        if (this.isDestroyed) {

            return false;

        }

        if (!this.buffer) {

            return false;

        }

        if (this.isPlaying) {

            return true;

        }

        const generation = this.sourceGeneration;

        const buffer = this.buffer;

        await this.resume();

        if (

            this.isDestroyed ||

            this.isPlaying ||

            this.sourceGeneration !== generation ||

            this.buffer !== buffer

        ) {

            return this.isPlaying;

        }

        if (this.ctx.state !== "running") {

            throw new Error(

                "Tap play to enable audio playback."

            );

        }

        this._startSource(this.pauseTime);

        return true;

    }


    _startSource(offset = 0) {

        if (!this.ctx || !this.buffer || !this.graph) {

            return;

        }

        this._releaseSource();

        const source = this.ctx.createBufferSource();

        const generation = ++this.sourceGeneration;

        const duration = this.buffer.duration;

        let startOffset = AudioEngine.clamp(

            AudioEngine.number(offset, 0),

            0,

            duration

        );

        if (startOffset >= duration) {

            startOffset = 0;

        }

        source.buffer = this.buffer;

        source.playbackRate.value = this.playbackRate;

        source.loop = this.loop;

        source.loopStart = 0;

        source.loopEnd = duration;

        source.connect(this.nodes.input);

        this.source = source;

        this.pauseTime = startOffset;

        this.startTime = this.ctx.currentTime;

        source.onended = () => {

            if (

                this.source !== source ||

                this.sourceGeneration !== generation

            ) {

                return;

            }

            source.onended = null;

            try {

                source.disconnect();

            } catch (_) {

                // Already disconnected.

            }

            this.source = null;

            this.isPlaying = false;

            this.pauseTime = 0;

            this.startTime = 0;

            this._notifyPlaybackChange();

            if (typeof this.onEnded === "function") {

                this.onEnded();

            }

        };

        try {

            source.start(

                this.startTime,

                startOffset

            );

            this.isPlaying = true;

            this._notifyPlaybackChange();

        } catch (error) {

            this._releaseSource();

            this.isPlaying = false;

            throw error;

        }

    }


    _releaseSource() {

        this.sourceGeneration++;

        if (!this.source) {

            return;

        }

        const source = this.source;

        this.source = null;

        source.onended = null;

        try {

            source.stop();

        } catch (_) {

            // Source may already be stopped.

        }

        try {

            source.disconnect();

        } catch (_) {

            // Source may already be disconnected.

        }

    }


    pause() {

        if (!this.isPlaying) {

            /*
             * Also invalidate a pending asynchronous play.
             */

            this.sourceGeneration++;

            return;

        }

        const currentTime = this.getCurrentTime();

        this._releaseSource();

        this.pauseTime = currentTime;

        this.startTime = 0;

        this.isPlaying = false;

        this._notifyPlaybackChange();

    }


    stop() {

        this._releaseSource();

        this.isPlaying = false;

        this.pauseTime = 0;

        this.startTime = 0;

        this._resetMeters();

        this._notifyPlaybackChange();

    }


    async togglePlay() {

        if (this.isPlaying) {

            this.pause();

            return false;

        }

        return this.play();

    }


    _notifyPlaybackChange() {

        if (typeof this.onPlaybackChange === "function") {

            this.onPlaybackChange({

                isPlaying: this.isPlaying,

                currentTime: this.getCurrentTime(),

                duration: this.getDuration()

            });

        }

    }


    /* ========================================================
       26. PLAYBACK CLOCK
       ======================================================== */

    getCurrentTime() {

        if (!this.buffer) {

            return 0;

        }

        const duration = this.buffer.duration;

        if (!this.isPlaying || !this.ctx) {

            return AudioEngine.clamp(

                this.pauseTime,

                0,

                duration

            );

        }

        const elapsed = Math.max(

            0,

            this.ctx.currentTime - this.startTime

        );

        const position =

            this.pauseTime +

            elapsed * this.playbackRate;

        if (this.loop && duration > 0) {

            return position % duration;

        }

        return AudioEngine.clamp(

            position,

            0,

            duration

        );

    }


    getDuration() {

        return this.buffer

            ? this.buffer.duration

            : 0;

    }


    getRemainingTime() {

        return Math.max(

            0,

            this.getDuration() -

            this.getCurrentTime()

        );

    }


    getProgress() {

        const duration = this.getDuration();

        if (duration <= 0) {

            return 0;

        }

        return AudioEngine.clamp(

            this.getCurrentTime() /

            duration *

            100,

            0,

            100

        );

    }


    /* ========================================================
       27. SEEKING
       ======================================================== */

    seek(percent) {

        if (!this.buffer) {

            return 0;

        }

        const normalized = AudioEngine.clamp(

            AudioEngine.number(percent, 0),

            0,

            100

        );

        return this.seekTo(

            normalized /

            100 *

            this.buffer.duration

        );

    }


    seekTo(seconds) {

        if (!this.buffer) {

            return 0;

        }

        const duration = this.buffer.duration;

        const target = AudioEngine.clamp(

            AudioEngine.number(seconds, 0),

            0,

            duration

        );

        const wasPlaying = this.isPlaying;

        this._releaseSource();

        this.isPlaying = false;

        this.pauseTime = target;

        this.startTime = 0;

        if (wasPlaying) {

            if (target >= duration && !this.loop) {

                this.pauseTime = duration;

                this._notifyPlaybackChange();

                if (typeof this.onEnded === "function") {

                    this.onEnded();

                }

            } else {

                this._startSource(

                    target >= duration

                        ? 0

                        : target

                );

            }

        } else {

            this._notifyPlaybackChange();

        }

        return target;

    }


    seekBy(seconds) {

        return this.seekTo(

            this.getCurrentTime() +

            AudioEngine.number(seconds, 0)

        );

    }


    /* ========================================================
       28. PLAYBACK SPEED
       ======================================================== */

    setPlaybackRate(value) {

        const rate = AudioEngine.clamp(

            AudioEngine.number(value, 1),

            0.5,

            2

        );

        this._changePlaybackRate(rate);

        this.settings.playbackRate = rate;

        return rate;

    }


    _changePlaybackRate(rate) {

        if (this.isPlaying && this.source && this.ctx) {

            const currentTime = this.getCurrentTime();

            const now = this.ctx.currentTime;

            this.pauseTime = currentTime;

            this.startTime = now;

            this.source.playbackRate.cancelScheduledValues(

                now

            );

            this.source.playbackRate.setValueAtTime(

                rate,

                now

            );

        }

        this.playbackRate = rate;

    }


    getPlaybackRate() {

        return this.playbackRate;

    }


    /* ========================================================
       29. LOOP CONTROL
       ======================================================== */

    setLoop(enabled) {

        const nextLoop = Boolean(enabled);

        if (this.loop === nextLoop) {

            return this.loop;

        }

        if (this.isPlaying && this.source) {

            const position = this.getCurrentTime();

            this.loop = nextLoop;

            this._startSource(position);

        } else {

            this.loop = nextLoop;

        }

        return this.loop;

    }


    setLoopMode(mode) {

        return this.setLoop(mode === "one");

    }


    /* ========================================================
       30. FREQUENCY ANALYSIS
       ======================================================== */

    getFrequencyData() {

        if (!this.analyser || !this.frequencyData) {

            return null;

        }

        this.analyser.getByteFrequencyData(

            this.frequencyData

        );

        return this.frequencyData;

    }


    getWaveformData() {

        if (!this.analyser || !this.waveformData) {

            return null;

        }

        this.analyser.getByteTimeDomainData(

            this.waveformData

        );

        return this.waveformData;

    }


    getFloatWaveformData() {

        if (!this.analyser || !this.floatWaveformData) {

            return null;

        }

        this.analyser.getFloatTimeDomainData(

            this.floatWaveformData

        );

        return this.floatWaveformData;

    }


    getFrequencyRange(

        minimumHz,

        maximumHz,

        data = null

    ) {

        if (!this.analyser || !this.ctx) {

            return 0;

        }

        const frequencies = data || this.getFrequencyData();

        if (!frequencies) {

            return 0;

        }

        const hzPerBin =

            this.ctx.sampleRate /

            this.analyser.fftSize;

        const start = AudioEngine.clamp(

            Math.floor(minimumHz / hzPerBin),

            0,

            frequencies.length - 1

        );

        const end = AudioEngine.clamp(

            Math.ceil(maximumHz / hzPerBin),

            start + 1,

            frequencies.length

        );

        let sum = 0;

        let count = 0;

        for (let i = start; i < end; i++) {

            const value = frequencies[i] / 255;

            sum += value * value;

            count++;

        }

        return count > 0

            ? Math.sqrt(sum / count)

            : 0;

    }


    getAudioFeatures(data = null) {

        const frequencies = data || this.getFrequencyData();

        if (!frequencies || !this.isPlaying) {

            return {

                subBass: 0,

                bass: 0,

                lowMid: 0,

                mid: 0,

                highMid: 0,

                treble: 0,

                air: 0,

                energy: 0

            };

        }

        const subBass = this.getFrequencyRange(

            20,

            60,

            frequencies

        );

        const bass = this.getFrequencyRange(

            60,

            180,

            frequencies

        );

        const lowMid = this.getFrequencyRange(

            180,

            500,

            frequencies

        );

        const mid = this.getFrequencyRange(

            500,

            2000,

            frequencies

        );

        const highMid = this.getFrequencyRange(

            2000,

            5000,

            frequencies

        );

        const treble = this.getFrequencyRange(

            5000,

            10000,

            frequencies

        );

        const air = this.getFrequencyRange(

            10000,

            18000,

            frequencies

        );

        const energy = (

            subBass * 0.13 +

            bass * 0.24 +

            lowMid * 0.18 +

            mid * 0.2 +

            highMid * 0.13 +

            treble * 0.08 +

            air * 0.04

        );

        return {

            subBass,

            bass,

            lowMid,

            mid,

            highMid,

            treble,

            air,

            energy

        };

    }


    /* ========================================================
       31. INDEPENDENT STEREO PEAK METERS
       ======================================================== */

    getPeaks() {

        if (

            !this.peakLeftAnalyser ||

            !this.peakRightAnalyser ||

            !this.peakLeftData ||

            !this.peakRightData

        ) {

            return {

                l: 0,

                r: 0,

                leftDb: -100,

                rightDb: -100

            };

        }

        this.peakLeftAnalyser.getFloatTimeDomainData(

            this.peakLeftData

        );

        this.peakRightAnalyser.getFloatTimeDomainData(

            this.peakRightData

        );

        let left = 0;

        let right = 0;

        for (let i = 0; i < this.peakLeftData.length; i++) {

            const l = Math.abs(this.peakLeftData[i]);

            const r = Math.abs(this.peakRightData[i]);

            if (l > left) {

                left = l;

            }

            if (r > right) {

                right = r;

            }

        }

        const now = performance.now();

        const elapsed = this.meterState.lastUpdate

            ? Math.min(

                0.25,

                (now - this.meterState.lastUpdate) / 1000

            )

            : 0.016;

        this.meterState.lastUpdate = now;

        const release = Math.exp(

            -elapsed / 0.18

        );

        this.meterState.left = Math.max(

            left,

            this.meterState.left * release

        );

        this.meterState.right = Math.max(

            right,

            this.meterState.right * release

        );

        this.meterState.leftDb = Math.max(

            -100,

            AudioEngine.gainToDb(

                this.meterState.left

            )

        );

        this.meterState.rightDb = Math.max(

            -100,

            AudioEngine.gainToDb(

                this.meterState.right

            )

        );

        return {

            l: this.meterState.left,

            r: this.meterState.right,

            leftDb: this.meterState.leftDb,

            rightDb: this.meterState.rightDb

        };

    }


    getMeterLevels() {

        const peaks = this.getPeaks();

        return {

            left: AudioEngine.clamp(

                (peaks.leftDb + 60) / 60,

                0,

                1

            ),

            right: AudioEngine.clamp(

                (peaks.rightDb + 60) / 60,

                0,

                1

            ),

            leftDb: peaks.leftDb,

            rightDb: peaks.rightDb

        };

    }


    _resetMeters() {

        this.meterState.left = 0;

        this.meterState.right = 0;

        this.meterState.leftDb = -100;

        this.meterState.rightDb = -100;

        this.meterState.lastUpdate = 0;

        if (this.frequencyData) {

            this.frequencyData.fill(0);

        }

        if (this.waveformData) {

            this.waveformData.fill(128);

        }

    }


    /* ========================================================
       32. ENGINE INFORMATION
       ======================================================== */

    getHeadroom() {

        return this.graph

            ? this.graph.headroomDb

            : 0;

    }


    getCompressorReduction() {

        if (

            !this.nodes.compressor ||

            !this.settings.compressor

        ) {

            return 0;

        }

        return this.nodes.compressor.reduction;

    }


    getEngineInfo() {

        return {

            initialized: this.isInitialized,

            supported: AudioEngine.isSupported(),

            offlineRendering:

                AudioEngine.isOfflineRenderingSupported(),

            contextState: this.ctx

                ? this.ctx.state

                : "uninitialized",

            sampleRate: this.ctx

                ? this.ctx.sampleRate

                : 0,

            baseLatency: this.ctx

                ? this.ctx.baseLatency || 0

                : 0,

            outputLatency: this.ctx

                ? this.ctx.outputLatency || 0

                : 0,

            headroomDb: this.getHeadroom(),

            compressorReduction:

                this.getCompressorReduction(),

            playbackRate: this.playbackRate,

            volume: this.settings.volume,

            muted: this.muted,

            isPlaying: this.isPlaying,

            isLoading: this.isLoading,

            isExporting: this.isExporting,

            bypass: this.settings.bypass,

            preset: this.settings.preset,

            fftSize: this.analyser

                ? this.analyser.fftSize

                : 0

        };

    }


    /* ========================================================
       33. EXPORT INFORMATION
       ======================================================== */

    getExportInfo(options = {}) {

        if (!this.buffer) {

            return null;

        }

        const s = this._sanitizeSettings({

            ...this.getSettings(),

            ...(options.settings || {})

        });

        const sampleRate = this.buffer.sampleRate;

        const playbackRate = s.playbackRate;

        const channels = 2;

        const tail = this._getExportTail(s);

        const duration =

            this.buffer.duration /

            playbackRate +

            tail;

        const frames = Math.ceil(

            duration * sampleRate

        );

        const bytes = 44 + frames * channels * 2;

        return {

            sampleRate,

            channels,

            bitDepth: 16,

            format: "WAV",

            encoding: "PCM",

            duration,

            frames,

            bytes,

            sizeMB: bytes / 1024 / 1024

        };

    }


    _getExportTail(settings) {

        let tail = 0;

        if (!settings.bypass) {

            if (settings.reverbMix > 0) {

                tail += 0.65;

            }

            if (settings.spatial) {

                tail += 0.015;

            }

            if (settings.compressor) {

                tail += 0.02;

            }

            const activeFilters =

                settings.eq.some(gain => gain !== 0) ||

                settings.bass ||

                settings.clarity ||

                settings.earphone ||

                settings.hpf;

            if (activeFilters) {

                tail += 0.05;

            }

        }

        if (settings.limiter) {

            tail += 0.005;

        }

        return tail;

    }


    /* ========================================================
       34. OFFLINE WAV EXPORT
       ======================================================== */

    async exportToWAV(

        progressCallback = null,

        options = {}

    ) {

        if (!this.buffer) {

            throw new Error(

                "Load an audio file before exporting."

            );

        }

        if (this.isExporting) {

            throw new Error(

                "An export is already in progress."

            );

        }

        const OfflineContext =

            window.OfflineAudioContext ||

            window.webkitOfflineAudioContext;

        if (!OfflineContext) {

            throw new Error(

                "Offline audio rendering is unsupported."

            );

        }

        const buffer = this.buffer;

        const settings = this._sanitizeSettings({

            ...this.getSettings(),

            ...(options.settings || {})

        });


        /*
         * Mute is treated as a listening control.
         * Export normally uses the selected volume,
         * not the temporary mute state.
         */

        if (!options.includeMute) {

            settings.muted = false;

        }

        const sampleRate = buffer.sampleRate;

        const channels = 2;

        const tail = this._getExportTail(settings);

        const duration =

            buffer.duration /

            settings.playbackRate +

            tail;

        const frames = Math.ceil(

            duration * sampleRate

        );

        const wavBytes = frames * channels * 2 + 44;


        /* Classic RIFF/WAV size limit */

        if (wavBytes > 4294967295) {

            throw new Error(

                "This track is too large for standard WAV export."

            );

        }


        /*
         * Protect mobile devices from very large offline
         * allocations. Rendering requires additional memory
         * beyond the final WAV file.
         */

        const deviceMemory = typeof navigator !== "undefined"

            ? navigator.deviceMemory || 0

            : 0;

        const estimatedWorkingBytes =

            frames * channels * 4 +

            wavBytes * 2;

        const maxWorkingBytes = deviceMemory && deviceMemory <= 4

            ? 300 * 1024 * 1024

            : 850 * 1024 * 1024;

        if (estimatedWorkingBytes > maxWorkingBytes) {

            throw new Error(

                "This export may exceed available memory. " +

                "Try a shorter track or a device with more memory."

            );

        }

        this.isExporting = true;

        this.exportCancelled = false;

        const exportId = ++this._activeExportId;

        let offline = null;

        let graph = null;

        let source = null;

        let previousProgress = 0;

        const report = (

            value,

            stage = "rendering"

        ) => {

            if (typeof progressCallback !== "function") {

                return;

            }

            const normalized = AudioEngine.clamp(

                value,

                0,

                1

            );

            previousProgress = Math.max(

                previousProgress,

                normalized

            );

            try {

                progressCallback(

                    previousProgress,

                    stage

                );

            } catch (error) {

                console.warn(

                    "Export progress callback failed:",

                    error

                );

            }

        };

        const checkCancellation = () => {

            if (

                this.exportCancelled ||

                exportId !== this._activeExportId ||

                this.isDestroyed

            ) {

                throw AudioEngine.abortError();

            }

        };

        try {

            report(0, "preparing");

            await AudioEngine.nextFrame();

            checkCancellation();


            /* ------------------------------------------------
               Create isolated offline context
            ------------------------------------------------ */

            offline = new OfflineContext(

                channels,

                frames,

                sampleRate

            );

            this.exportContext = offline;

            graph = this._createGraph(

                offline,

                settings,

                false

            );

            this.exportGraph = graph;


            /* ------------------------------------------------
               Create export source
            ------------------------------------------------ */

            source = offline.createBufferSource();

            source.buffer = buffer;

            source.playbackRate.value =

                settings.playbackRate;

            source.loop = false;

            source.connect(graph.nodes.input);

            source.start(0);

            report(0.02, "rendering");


            /* ------------------------------------------------
               Report actual offline rendering position when
               exposed by the browser.
            ------------------------------------------------ */

            this._exportTimer = setInterval(() => {

                if (

                    !offline ||

                    this.exportCancelled

                ) {

                    return;

                }

                const renderedSeconds =

                    offline.currentTime;

                if (

                    Number.isFinite(renderedSeconds) &&

                    duration > 0

                ) {

                    const fraction = AudioEngine.clamp(

                        renderedSeconds / duration,

                        0,

                        1

                    );

                    report(

                        0.02 + fraction * 0.8,

                        "rendering"

                    );

                }

            }, 160);


            /* ------------------------------------------------
               Render audio
            ------------------------------------------------ */

            const rendered = await offline.startRendering();

            clearInterval(this._exportTimer);

            this._exportTimer = null;

            checkCancellation();

            report(0.83, "encoding");


            /* ------------------------------------------------
               Convert rendered buffer to PCM WAV
            ------------------------------------------------ */

            const blob = await this._encodeWAV(

                rendered,

                progress => {

                    report(

                        0.83 + progress * 0.17,

                        "encoding"

                    );

                },

                checkCancellation,

                Boolean(options.dither)

            );

            checkCancellation();

            report(1, "complete");

            return blob;

        } catch (error) {

            if (error && error.name === "AbortError") {

                throw error;

            }

            if (error instanceof RangeError) {

                throw new Error(

                    "Not enough memory to export this track."

                );

            }

            throw error;

        } finally {

            if (this._exportTimer) {

                clearInterval(this._exportTimer);

                this._exportTimer = null;

            }

            if (source) {

                try {

                    source.disconnect();

                } catch (_) {

                    // Already disconnected.

                }

            }

            if (graph) {

                this._disposeGraph(graph);

            }

            this.exportContext = null;

            this.exportGraph = null;

            this.isExporting = false;

            this.exportCancelled = false;

        }

    }


    /* ========================================================
       35. WAV ENCODER
       ======================================================== */

    async _encodeWAV(

        buffer,

        onProgress,

        checkCancellation,

        useDither = false

    ) {

        const channels = buffer.numberOfChannels;

        const sampleRate = buffer.sampleRate;

        const length = buffer.length;

        const bytesPerSample = 2;

        const blockAlign = channels * bytesPerSample;

        const byteRate = sampleRate * blockAlign;

        const dataSize = length * blockAlign;

        const headerSize = 44;

        const totalBytes = headerSize + dataSize;

        const wavBuffer = new ArrayBuffer(totalBytes);

        const view = new DataView(wavBuffer);


        /* ----------------------------------------------------
           WAV header
        ---------------------------------------------------- */

        const writeString = (offset, text) => {

            for (let i = 0; i < text.length; i++) {

                view.setUint8(

                    offset + i,

                    text.charCodeAt(i)

                );

            }

        };

        writeString(0, "RIFF");

        view.setUint32(

            4,

            36 + dataSize,

            true

        );

        writeString(8, "WAVE");

        writeString(12, "fmt ");

        view.setUint32(

            16,

            16,

            true

        );

        view.setUint16(

            20,

            1,

            true

        );

        view.setUint16(

            22,

            channels,

            true

        );

        view.setUint32(

            24,

            sampleRate,

            true

        );

        view.setUint32(

            28,

            byteRate,

            true

        );

        view.setUint16(

            32,

            blockAlign,

            true

        );

        view.setUint16(

            34,

            16,

            true

        );

        writeString(36, "data");

        view.setUint32(

            40,

            dataSize,

            true

        );


        /* ----------------------------------------------------
           Cache channel arrays
        ---------------------------------------------------- */

        const channelData = [];

        for (let c = 0; c < channels; c++) {

            channelData.push(

                buffer.getChannelData(c)

            );

        }


        /* ----------------------------------------------------
           Chunked PCM encoding
        ---------------------------------------------------- */

        const chunkFrames = 65536;

        let offset = headerSize;

        for (

            let start = 0;

            start < length;

            start += chunkFrames

        ) {

            checkCancellation();

            const end = Math.min(

                start + chunkFrames,

                length

            );

            for (let frame = start; frame < end; frame++) {

                for (

                    let channel = 0;

                    channel < channels;

                    channel++

                ) {

                    let sample = channelData[channel][frame];

                    if (!Number.isFinite(sample)) {

                        sample = 0;

                    }

                    if (useDither) {

                        /*
                         * Optional triangular PDF dither.
                         */

                        sample += (

                            Math.random() -

                            Math.random()

                        ) / 32768;

                    }

                    sample = Math.max(

                        -1,

                        Math.min(1, sample)

                    );

                    const integerSample = Math.round(

                        sample < 0

                            ? sample * 32768

                            : sample * 32767

                    );

                    view.setInt16(

                        offset,

                        integerSample,

                        true

                    );

                    offset += bytesPerSample;

                }

            }

            if (typeof onProgress === "function") {

                onProgress(end / length);

            }

            /*
             * Yield periodically so the browser can update
             * the interface and handle cancellation.
             */

            if (end < length) {

                await AudioEngine.nextFrame();

            }

        }

        return new Blob(

            [wavBuffer],

            {

                type: "audio/wav"

            }

        );

    }


    /* ========================================================
       36. EXPORT CANCELLATION
       ======================================================== */

    cancelExport() {

        if (!this.isExporting) {

            return false;

        }

        this.exportCancelled = true;

        /*
         * OfflineAudioContext has no universal immediate
         * cancellation API.
         *
         * The result is discarded once rendering finishes,
         * and PCM encoding stops at the next chunk.
         */

        return true;

    }


    /* ========================================================
       37. PROCESSING GRAPH CLEANUP
       ======================================================== */

    _disposeGraph(graph) {

        if (!graph || graph.disposed) {

            return;

        }

        graph.disposed = true;

        const disconnect = node => {

            if (!node || typeof node.disconnect !== "function") {

                return;

            }

            try {

                node.disconnect();

            } catch (_) {

                // Connection already released.

            }

        };

        for (const node of Object.values(graph.nodes)) {

            disconnect(node);

        }

        for (const filter of graph.eq) {

            disconnect(filter);

        }

        disconnect(graph.analyser);

        disconnect(graph.peakLeftAnalyser);

        disconnect(graph.peakRightAnalyser);

        if (graph.headroomAnalysis) {

            disconnect(graph.headroomAnalysis.filter);

        }

        graph.filterTargets = [];

        graph.headroomAnalysis = null;

        graph.currentSettings = null;

    }


    /* ========================================================
       38. ENGINE CLEANUP
       ======================================================== */

    async destroy() {

        if (this.isDestroyed) {

            return;

        }

        this.isDestroyed = true;

        this.cancelExport();

        this.cancelLoad();

        this.stop();

        if (this._exportTimer) {

            clearInterval(this._exportTimer);

            this._exportTimer = null;

        }

        if (this.ctx && this._contextStateHandler) {

            this.ctx.removeEventListener(

                "statechange",

                this._contextStateHandler

            );

        }

        if (this.graph) {

            this._disposeGraph(this.graph);

        }

        this.buffer = null;

        this.currentFile = null;

        this.source = null;

        this.graph = null;

        this.nodes = {};

        this.eq = [];

        this.analyser = null;

        this.peakAnalyser = null;

        this.peakLeftAnalyser = null;

        this.peakRightAnalyser = null;

        this.frequencyData = null;

        this.waveformData = null;

        this.floatWaveformData = null;

        this.peakLeftData = null;

        this.peakRightData = null;

        this._impulseCache.clear();

        this.onEnded = null;

        this.onError = null;

        this.onStateChange = null;

        this.onPlaybackChange = null;

        if (this.ctx && this.ctx.state !== "closed") {

            try {

                await this.ctx.close();

            } catch (_) {

                // Audio context already closed.

            }

        }

        this.ctx = null;

        this.isInitialized = false;

    }

}


/* ============================================================
   39. GLOBAL APPLICATION REGISTRATION
   ============================================================ */

window.AudioEngine = AudioEngine;


/* ============================================================
   END OF FILE

   PeRit — Perfect Ritardando
   Hear the details. Feel the music.
   ============================================================ */