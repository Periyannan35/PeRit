/**
 * ============================================================
 * PeRit — Perfect Ritardando
 * Hear the details. Feel the music.
 * ============================================================
 *
 * File: app.js
 * Version: 1.2.0
 *
 * Main Application Controller
 *
 * Connects:
 * - index.html
 * - style.css
 * - audio-engine.js
 * - visualizer.js
 * - scene.js
 * - manifest.webmanifest
 * - sw.js
 *
 * No build tools or framework required.
 *
 * ============================================================
 */

(function () {
    "use strict";

    /* ========================================================
       APPLICATION CONFIGURATION
    ======================================================== */

    const CONFIG = Object.freeze({

        name: "PeRit",

        fullName: "Perfect Ritardando",

        version: "2.0.1",

        storageKey: "perit_studio_settings_v1",

        manifestPath: "./manifest.webmanifest",

        serviceWorkerPath: "./sw.js",

        seekStep: 5,

        volumeStep: 0.05,

        fullscreenTimeout: 3000,

        toastDuration: 3200,

        settingsSaveDelay: 350,

        maximumPlaylistSize: 200,

        maximumToasts: 4,

        exportWarningSizeMB: 400,

        uiFrameRate: 30,

        mobileUIFrameRate: 24
    });

    const PRESET_NAMES = {

        earphone: "Wired Earphones",

        bass: "Bass Boost",

        vocal: "Vocal Clarity",

        flat: "Flat",

        custom: "Custom"
    };

    const PRESET_KEYS = [
        "earphone",
        "bass",
        "vocal",
        "flat"
    ];

    const ENHANCEMENT_KEYS = [
        "clarity",
        "earphone",
        "bass",
        "spatial",
        "compressor",
        "limiter",
        "hpf"
    ];

    const EQ_KEYS = [
        "Low",
        "Mid",
        "High"
    ];

    const REPEAT_MODES = [
        "none",
        "all",
        "one"
    ];

    const AUDIO_EXTENSIONS =
        /\.(mp3|wav|wave|ogg|oga|flac|aac|m4a|mp4|opus|webm|aif|aiff|caf|amr|wma|mka|m4b|3gp)$/i;

    /* ========================================================
       UTILITY FUNCTIONS
    ======================================================== */

    function $(id) {
        return document.getElementById(id);
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function finite(value, fallback = 0) {
        return Number.isFinite(value)
            ? value
            : fallback;
    }

    function setText(element, value) {

        if (!element) {
            return;
        }

        const text = String(value);

        if (element.textContent !== text) {
            element.textContent = text;
        }
    }

    function setHidden(element, hidden) {

        if (element) {
            element.hidden = Boolean(hidden);
        }
    }

    function setDisabled(element, disabled) {

        if (!element) {
            return;
        }

        element.disabled = Boolean(disabled);

        element.setAttribute(
            "aria-disabled",
            String(Boolean(disabled))
        );
    }

    function setPressed(element, pressed) {

        if (!element) {
            return;
        }

        element.setAttribute(
            "aria-pressed",
            String(Boolean(pressed))
        );
    }

    function setLabel(element, label) {

        if (!element) {
            return;
        }

        element.setAttribute(
            "aria-label",
            label
        );

        element.title = label;
    }

    function setIcon(element, iconName) {

        if (!element) {
            return;
        }

        const use = element.querySelector("svg use");

        if (!use) {
            return;
        }

        const reference = "#icon-" + iconName;

        if (use.getAttribute("href") !== reference) {

            use.setAttribute(
                "href",
                reference
            );

            if (use.hasAttribute("xlink:href")) {

                use.setAttributeNS(
                    "http://www.w3.org/1999/xlink",
                    "xlink:href",
                    reference
                );
            }
        }
    }

    function formatTime(seconds) {

        if (
            !Number.isFinite(seconds) ||
            seconds < 0
        ) {
            return "0:00";
        }

        const total = Math.floor(seconds);

        const hours = Math.floor(total / 3600);

        const minutes = Math.floor(
            (total % 3600) / 60
        );

        const remaining = total % 60;

        if (hours > 0) {

            return (
                hours +
                ":" +
                String(minutes).padStart(2, "0") +
                ":" +
                String(remaining).padStart(2, "0")
            );
        }

        return (
            minutes +
            ":" +
            String(remaining).padStart(2, "0")
        );
    }

    function formatFileSize(bytes) {

        if (
            !Number.isFinite(bytes) ||
            bytes < 0
        ) {
            return "—";
        }

        if (bytes < 1024) {
            return bytes + " B";
        }

        if (bytes < 1024 * 1024) {

            return (
                (bytes / 1024).toFixed(1) +
                " KB"
            );
        }

        if (bytes < 1024 * 1024 * 1024) {

            return (
                (bytes / (1024 * 1024)).toFixed(2) +
                " MB"
            );
        }

        return (
            (
                bytes /
                (1024 * 1024 * 1024)
            ).toFixed(2) +
            " GB"
        );
    }

    function formatSampleRate(rate) {

        if (!Number.isFinite(rate) || rate <= 0) {
            return "—";
        }

        return (
            Number((rate / 1000).toFixed(2)) +
            " kHz"
        );
    }

    function formatGain(value) {

        const number = finite(Number(value));

        return (
            (number > 0 ? "+" : "") +
            Number(number.toFixed(1)) +
            " dB"
        );
    }

    function removeExtension(filename) {

        return String(filename || "")
            .replace(/\.[^/.]+$/, "");
    }

    function sanitizeFilename(filename) {

        const cleaned = String(filename || "audio")
            .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_")
            .replace(/\s+/g, " ")
            .replace(/[. ]+$/, "")
            .trim()
            .slice(0, 150);

        return cleaned || "audio";
    }

    function getFileExtension(filename) {

        const match = String(filename || "")
            .match(/\.([^.]+)$/);

        return match
            ? match[1].toUpperCase()
            : "AUDIO";
    }

    function isAudioFile(file) {

        if (!file || !file.name) {
            return false;
        }

        return (
            String(file.type || "")
                .toLowerCase()
                .startsWith("audio/") ||
            AUDIO_EXTENSIONS.test(file.name)
        );
    }

    function isAbortError(error) {

        return Boolean(
            error &&
            (
                error.name === "AbortError" ||
                error.code === 20
            )
        );
    }

    function isMobile() {

        return (
            window.innerWidth <= 768 ||
            Boolean(
                window.matchMedia?.(
                    "(pointer: coarse)"
                ).matches
            )
        );
    }

    function isEditableTarget(target) {

        if (!(target instanceof Element)) {
            return false;
        }

        return Boolean(
            target.closest(
                "input, textarea, select, " +
                "[contenteditable='true'], " +
                "[role='slider']"
            )
        );
    }

    function isInteractiveTarget(target) {

        if (!(target instanceof Element)) {
            return false;
        }

        return Boolean(
            target.closest(
                "button, a, input, textarea, " +
                "select, label, [role='button'], " +
                "[role='slider']"
            )
        );
    }

    function normalizeRange(input) {

        if (!input) {
            return 0;
        }

        const min = Number(input.min || 0);

        const max = Number(input.max || 100);

        const value = Number(input.value);

        if (max <= min) {
            return 0;
        }

        return clamp(
            ((value - min) / (max - min)) * 100,
            0,
            100
        );
    }

    function paintRange(input, vertical = false) {

        if (!input) {
            return;
        }

        const progress = normalizeRange(input);

        input.style.setProperty(
            vertical
                ? "--eq-progress"
                : "--range-progress",
            progress.toFixed(2) + "%"
        );
    }

    function setRangeValue(
        input,
        value,
        vertical = false
    ) {

        if (!input) {
            return;
        }

        input.value = String(value);

        paintRange(input, vertical);
    }

    function fileIdentifier(file) {

        return [
            file.name,
            file.size,
            file.lastModified || 0
        ].join("::");
    }

    /* ========================================================
       MAIN APPLICATION CLASS
    ======================================================== */

    class PeRitApp {

        constructor() {

            /* --------------------------------------------
               Application objects
            -------------------------------------------- */

            this.engine = null;

            this.visualizer = null;

            this.scene = null;

            this.el = {};

            this.initialized = false;

            this.destroyed = false;

            /* --------------------------------------------
               Playlist
            -------------------------------------------- */

            this.playlist = [];

            this.trackCounter = 0;

            this.currentTrackId = null;

            this.pendingTrackId = null;

            this.shuffleEnabled = false;

            this.repeatMode = "none";

            this.shuffleHistory = [];

            this.shuffleQueue = [];

            /* --------------------------------------------
               Loading and playback synchronization
            -------------------------------------------- */

            this.loadGeneration = 0;

            this.playGeneration = 0;

            this.loading = false;

            this.playPending = false;

            this.naturalEndPending = false;

            this.lastPlayingState = null;

            /* --------------------------------------------
               User interface
            -------------------------------------------- */

            this.theme = "dark";

            this.lightTheme = false;

            this.universeTheme = false;

            this.activePreset = "earphone";

            this.advancedOpen = false;

            this.activeModal = null;

            this.previousFocus = null;

            this.dragDepth = 0;

            this.seekDragging = false;

            this.seekPointerId = null;

            this.seekPreviewPercent = 0;

            this.lastProgress = -1;

            this.lastTimeSecond = -1;

            this.lastDurationSecond = -1;

            /* --------------------------------------------
               Fullscreen
            -------------------------------------------- */

            this.fullscreen = false;

            this.fullscreenFallback = false;

            this.fullscreenTimer = null;

            this.previousBodyOverflow = "";

            /* --------------------------------------------
               Touch gestures
            -------------------------------------------- */

            this.swipe = {

                active: false,

                pointerId: null,

                startX: 0,

                startY: 0,

                startTime: 0
            };

            /* --------------------------------------------
               Export
            -------------------------------------------- */

            this.exporting = false;

            this.exportCancelRequested = false;

            this.exportSession = 0;

            this.exportURLs = new Set();

            /* --------------------------------------------
               Animation and timers
            -------------------------------------------- */

            this.uiAnimationFrame = null;

            this.lastUIFrame = 0;

            this.settingsTimer = null;

            this.resizeTimer = null;

            this.toastTimers = new Set();

            this.listeners = [];

            /* --------------------------------------------
               Browser features
            -------------------------------------------- */

            this.storageAvailable = true;

            this.serviceWorkerRegistration = null;
        }

        /* ====================================================
           APPLICATION INITIALIZATION
        ==================================================== */

        async init() {

            if (this.initialized || this.destroyed) {
                return;
            }

            try {

                this.cacheElements();

                this.setStatus(
                    "Initializing PeRit…",
                    "processing"
                );

                if (
                    typeof window.AudioEngine !==
                    "function"
                ) {

                    throw new Error(
                        "audio-engine.js could not be loaded."
                    );
                }

                if (
                    typeof window.Visualizer !==
                    "function"
                ) {

                    throw new Error(
                        "visualizer.js could not be loaded."
                    );
                }

                /*
                 * Construct the audio engine without forcing
                 * browser audio activation before user input.
                 */

                this.engine =
                    new window.AudioEngine();

                this.restoreSettings();


                /*
                 * PERIT_AUDIO_DEFAULTS_V1_1
                 *
                 * Gravity Glass audio defaults.
                 *
                 * Apply requested settings once for this
                 * browser profile, then preserve subsequent
                 * changes made by the user.
                 */

                try {

                    const gravityDefaultsKey =
                        "perit_gravity_defaults_v1_1";

                    let gravityDefaultsApplied = false;

                    try {

                        gravityDefaultsApplied =
                            localStorage.getItem(
                                gravityDefaultsKey
                            ) === "applied";

                    } catch (storageError) {

                        gravityDefaultsApplied = false;
                    }

                    if (!gravityDefaultsApplied) {

                        this.engine.applySettings(
                            {
                                clarity: true,
                                earphone: true,
                                reverbMix: 70
                            },
                            true
                        );

                        const gravityAudioSettings =
                            this.engine.getSettings();

                        /*
                         * The requested reverb amount differs
                         * from the original factory preset.
                         */

                        this.activePreset = "custom";

                        try {

                            const oldSettings =
                                localStorage.getItem(
                                    CONFIG.storageKey
                                );

                            let storedSettings = {};

                            if (oldSettings) {

                                try {

                                    const parsed =
                                        JSON.parse(oldSettings);

                                    if (
                                        parsed &&
                                        typeof parsed === "object" &&
                                        !Array.isArray(parsed)
                                    ) {

                                        storedSettings = parsed;
                                    }

                                } catch (parseError) {

                                    storedSettings = {};
                                }
                            }

                            storedSettings.version =
                                CONFIG.version;

                            storedSettings.audio =
                                gravityAudioSettings;

                            storedSettings.preset =
                                "custom";

                            localStorage.setItem(
                                CONFIG.storageKey,
                                JSON.stringify(storedSettings)
                            );

                            localStorage.setItem(
                                gravityDefaultsKey,
                                "applied"
                            );

                        } catch (storageError) {

                            console.warn(
                                "[PeRit] Audio defaults applied " +
                                "for this session only."
                            );
                        }

                        console.info(
                            "[PeRit] Gravity Glass audio " +
                            "defaults initialized."
                        );
                    }

                } catch (gravityAudioError) {

                    console.warn(
                        "[PeRit] Unable to apply upgraded " +
                        "audio defaults:",
                        gravityAudioError
                    );
                }



                /*
                 * Initialize the shared visualizer.
                 */

                this.visualizer =
                    new window.Visualizer(
                        this.engine
                    );

                /*
                 * Attach the optional GPU liquid scene.
                 */

                this.initializeScene();

                /*
                 * Connect engine callbacks before playback.
                 */

                this.bindEngineEvents();

                this.bindEvents();

                this.applyTheme(
                    this.theme,
                    false
                );

                this.restoreVisualizerMode();

                this.syncAllControls();

                this.updatePlaylist();

                this.updateTrackInfo();

                this.updatePlaybackUI();

                this.updateProgress(true);

                this.updateMeters(true);

                this.updateControlAvailability();

                this.setAdvancedOpen(
                    this.advancedOpen,
                    false
                );

                this.initializePWA();

                this.initialized = true;

                this.finishFirstEntryLoader();

                this.setStatus(
                    "Ready — Add an audio file",
                    "ready"
                );

                document.body.classList.add(
                    "app-ready"
                );

                console.info(
                    "[PeRit] Web Studio v" +
                    CONFIG.version +
                    " initialized."
                );

            } catch (error) {

                console.error(
                    "[PeRit] Initialization failed:",
                    error
                );

                this.finishFirstEntryLoader();

                this.setStatus(
                    "Unable to initialize PeRit",
                    "error"
                );

                this.toast(
                    error.message ||
                    "Application initialization failed.",
                    "error",
                    7000
                );
            }
        }

        finishFirstEntryLoader() {

            const firstEntry =
                document.documentElement.classList.contains(
                    "pr-first-entry"
                );

            if (!firstEntry) {

                const loader = $("prFirstLoader");

                loader?.remove();

                return;
            }

            const loader = $("prFirstLoader");

            window.setTimeout(() => {

                document.body.classList.add(
                    "pr-pixel-reveal"
                );

                loader?.classList.add("closing");

                try {

                    localStorage.setItem(
                        "perit_first_entry_v1",
                        "shown"
                    );

                } catch (_) {

                    /* Storage is optional. */
                }

                document.documentElement.classList.remove(
                    "pr-first-entry"
                );

                window.setTimeout(() => {

                    loader?.remove();

                }, 800);

            }, 4200);
        }

        showActionLoader(message = "Loading") {

            const loader = $("prActionLoader");

            const text = $("prActionLoaderText");

            setText(text, message);

            if (loader) {

                loader.classList.add("active");

                loader.setAttribute(
                    "aria-hidden",
                    "false"
                );
            }
        }

        hideActionLoader() {

            const loader = $("prActionLoader");

            if (loader) {

                loader.classList.remove("active");

                loader.setAttribute(
                    "aria-hidden",
                    "true"
                );
            }
        }

        /* ====================================================
           ELEMENT REFERENCES
        ==================================================== */

        cacheElements() {

            const ids = [

                "btnThemeToggle",

                "btnShortcuts",

                "btnFullscreen",

                "visualizerSection",

                "visualizerLiveDot",

                "pillNavOverlay",

                "pillNavItems",

                "peakLeft",

                "peakRight",

                "trackArtwork",

                "nowPlayingTitle",

                "nowPlayingSubtitle",

                "btnAB",

                "abLabel",

                "currentTime",

                "duration",

                "progressContainer",

                "progressBar",

                "progressFill",

                "progressTooltip",

                "btnShuffle",

                "btnPrev",

                "btnStop",

                "btnPlay",

                "btnNext",

                "btnLoop",

                "btnMute",

                "speedSlider",

                "speedValue",

                "volumeSlider",

                "volumeValue",

                "volumeWarning",

                "processingBadge",

                "processingBadgeText",

                "activePresetName",

                "btnResetEQ",

                "eqLow",

                "eqMid",

                "eqHigh",

                "valLow",

                "valMid",

                "valHigh",

                "clarityInput",

                "earphoneInput",

                "bassInput",

                "spatialInput",

                "compressorInput",

                "limiterInput",

                "hpfInput",

                "advancedHeader",

                "advancedContent",

                "reverbMix",

                "reverbMixVal",

                "stereoWidth",

                "stereoWidthVal",

                "uploadSection",

                "btnUpload",

                "fileInput",

                "fileInfo",

                "dropOverlay",

                "playlistSection",

                "playlistCount",

                "playlist",

                "trackInfo",

                "infoName",

                "infoSize",

                "infoDuration",

                "infoSampleRate",

                "infoChannels",

                "infoBitrate",

                "btnExport",

                "btnClear",

                "status",

                "statusText",

                "toastContainer",

                "shortcutsModal",

                "btnCloseShortcuts",

                "exportModal",

                "exportSampleRate",

                "exportSize",

                "exportProgress",

                "exportBar",

                "exportStatus",

                "exportStatusText",

                "btnCloseExport",

                "btnStartExport",

                "appVersion"
            ];

            ids.forEach((id) => {

                this.el[id] = $(id);
            });

            this.el.presets = Array.from(
                document.querySelectorAll(
                    ".preset-btn[data-preset]"
                )
            );

            this.el.modeButtons = Array.from(
                document.querySelectorAll(
                    ".pill[data-mode]"
                )
            );

            if (this.el.appVersion) {

                setText(
                    this.el.appVersion,
                    "Web Studio · v" +
                    CONFIG.version
                );
            }
        }

        /* ====================================================
           OPTIONAL 3D SCENE
        ==================================================== */

        initializeScene() {

            if (
                typeof window.PeRitScene !==
                "function"
            ) {

                console.warn(
                    "[PeRit] scene.js unavailable. " +
                    "Using the 2D liquid visualizer."
                );

                return;
            }

            try {

                this.scene = new window.PeRitScene({

                    containerId: "canvas-container",

                    sectionId: "visualizerSection",

                    particles: true,

                    interaction: true

                });

                this.visualizer.attachScene(
                    this.scene
                );

            } catch (error) {

                console.warn(
                    "[PeRit] 3D scene unavailable:",
                    error
                );

                this.scene?.destroy?.();

                this.scene = null;
            }
        }

        /* ====================================================
           EVENT REGISTRATION HELPER
        ==================================================== */

        listen(target, event, handler, options) {

            if (
                !target ||
                typeof target.addEventListener !==
                "function"
            ) {
                return;
            }

            target.addEventListener(
                event,
                handler,
                options
            );

            this.listeners.push(() => {

                target.removeEventListener(
                    event,
                    handler,
                    options
                );
            });
        }

        /* ====================================================
           AUDIO ENGINE EVENTS
        ==================================================== */

        bindEngineEvents() {

            this.engine.onEnded = () => {

                this.handleNaturalEnd();
            };

            this.engine.onPlaybackChange = () => {

                if (this.destroyed) {
                    return;
                }

                this.updatePlaybackUI();

                this.updateProgress(true);

                if (this.engine.isPlaying) {

                    this.startUILoop();

                } else {

                    this.stopUILoop();

                    this.updateMeters(true);
                }
            };

            this.engine.onStateChange = (state) => {

                if (
                    this.destroyed ||
                    !this.engine
                ) {
                    return;
                }

                const currentState =
                    typeof state === "string"
                        ? state
                        : this.engine.ctx?.state;

                if (
                    currentState === "suspended" &&
                    this.engine.isPlaying
                ) {

                    this.setStatus(
                        "Audio suspended — tap Play to resume",
                        "processing"
                    );
                }

                if (
                    currentState === "running" &&
                    this.engine.isPlaying
                ) {

                    this.setStatus(
                        "Playing",
                        "ready"
                    );
                }
            };
        }

        /* ====================================================
           APPLICATION EVENT CONNECTIONS
        ==================================================== */

        bindEvents() {

            const el = this.el;

            /* --------------------------------------------
               Theme and shortcuts
            -------------------------------------------- */

            this.listen(
                el.btnThemeToggle,
                "click",
                () => this.toggleTheme()
            );

            this.listen(
                el.btnShortcuts,
                "click",
                () => this.openShortcuts()
            );

            this.listen(
                el.btnCloseShortcuts,
                "click",
                () => this.closeModal()
            );

            /* --------------------------------------------
               Playback
            -------------------------------------------- */

            this.listen(
                el.btnPlay,
                "click",
                () => this.togglePlayback()
            );

            this.listen(
                el.btnStop,
                "click",
                () => this.stopPlayback()
            );

            this.listen(
                el.btnPrev,
                "click",
                () => this.previousTrack()
            );

            this.listen(
                el.btnNext,
                "click",
                () => this.nextTrack(false)
            );

            this.listen(
                el.btnShuffle,
                "click",
                () => this.toggleShuffle()
            );

            this.listen(
                el.btnLoop,
                "click",
                () => this.cycleRepeatMode()
            );

            this.listen(
                el.btnMute,
                "click",
                () => this.toggleMute()
            );

            this.listen(
                el.btnAB,
                "click",
                () => this.toggleAB()
            );

            /* --------------------------------------------
               Volume
            -------------------------------------------- */

            this.listen(
                el.volumeSlider,
                "input",
                (event) => {

                    this.setVolume(
                        Number(event.target.value) /
                        100
                    );
                }
            );

            /* --------------------------------------------
               Playback speed
            -------------------------------------------- */

            this.listen(
                el.speedSlider,
                "input",
                (event) => {

                    this.setPlaybackRate(
                        Number(event.target.value) /
                        100
                    );
                }
            );

            this.listen(
                el.speedSlider,
                "dblclick",
                () => this.setPlaybackRate(1)
            );

            this.listen(
                el.volumeSlider,
                "dblclick",
                () => this.setVolume(1)
            );

            /* --------------------------------------------
               Equalizer
            -------------------------------------------- */

            EQ_KEYS.forEach((key, index) => {

                const slider = el["eq" + key];

                this.listen(
                    slider,
                    "input",
                    (event) => {

                        this.updateEQ(
                            index,
                            Number(event.target.value)
                        );
                    }
                );

                this.listen(
                    slider,
                    "dblclick",
                    () => this.updateEQ(index, 0)
                );
            });

            this.listen(
                el.btnResetEQ,
                "click",
                () => this.resetEQ()
            );

            /* --------------------------------------------
               Presets
            -------------------------------------------- */

            el.presets.forEach((button) => {

                this.listen(
                    button,
                    "click",
                    () => {

                        this.applyPreset(
                            button.dataset.preset
                        );
                    }
                );
            });

            /* --------------------------------------------
               Audio enhancement switches
            -------------------------------------------- */

            ENHANCEMENT_KEYS.forEach((key) => {

                const input = el[key + "Input"];

                this.listen(
                    input,
                    "change",
                    (event) => {

                        this.setEnhancement(
                            key,
                            event.target.checked
                        );
                    }
                );
            });

            /* --------------------------------------------
               Advanced processing
            -------------------------------------------- */

            this.listen(
                el.advancedHeader,
                "click",
                () => {

                    this.setAdvancedOpen(
                        !this.advancedOpen
                    );
                }
            );

            this.listen(
                el.reverbMix,
                "input",
                (event) => {

                    this.setReverbMix(
                        Number(event.target.value)
                    );
                }
            );

            this.listen(
                el.stereoWidth,
                "input",
                (event) => {

                    this.setStereoWidth(
                        Number(event.target.value)
                    );
                }
            );

            /* --------------------------------------------
               Visualizer mode buttons
            -------------------------------------------- */

            el.modeButtons.forEach((button) => {

                this.listen(
                    button,
                    "click",
                    () => {

                        this.setVisualizerMode(
                            Number(button.dataset.mode)
                        );
                    }
                );
            });

            /* --------------------------------------------
               File upload
            -------------------------------------------- */

            this.listen(
                el.btnUpload,
                "click",
                (event) => {

                    event.preventDefault();

                    event.stopPropagation();

                    this.openFilePicker();
                }
            );

            this.listen(
                el.uploadSection,
                "click",
                (event) => {

                    if (
                        event.target === el.fileInput ||
                        isInteractiveTarget(event.target)
                    ) {
                        return;
                    }

                    this.openFilePicker();
                }
            );

            this.listen(
                el.fileInput,
                "change",
                (event) => {

                    const files = Array.from(
                        event.target.files || []
                    );

                    event.target.value = "";

                    if (files.length) {
                        this.addFiles(files);
                    }
                }
            );

            /* --------------------------------------------
               Playlist
            -------------------------------------------- */

            this.listen(
                el.playlist,
                "click",
                (event) => {

                    this.handlePlaylistClick(event);
                }
            );

            this.listen(
                el.playlist,
                "keydown",
                (event) => {

                    this.handlePlaylistKeydown(event);
                }
            );

            this.listen(
                el.btnClear,
                "click",
                () => this.clearPlaylist()
            );

            /* --------------------------------------------
               Export
            -------------------------------------------- */

            this.listen(
                el.btnExport,
                "click",
                () => this.openExportModal()
            );

            this.listen(
                el.btnStartExport,
                "click",
                () => this.startExport()
            );

            this.listen(
                el.btnCloseExport,
                "click",
                () => {

                    if (this.exporting) {

                        this.cancelExport();

                    } else {

                        this.closeModal();
                    }
                }
            );

            /* --------------------------------------------
               Modal backgrounds
            -------------------------------------------- */

            [
                el.shortcutsModal,
                el.exportModal

            ].forEach((modal) => {

                this.listen(
                    modal,
                    "click",
                    (event) => {

                        if (
                            event.target === modal &&
                            !this.exporting
                        ) {

                            this.closeModal();
                        }
                    }
                );
            });

            /* --------------------------------------------
               Fullscreen
            -------------------------------------------- */

            this.listen(
                el.btnFullscreen,
                "click",
                () => this.toggleFullscreen()
            );

            this.listen(
                el.visualizerSection,
                "dblclick",
                (event) => {

                    if (
                        isInteractiveTarget(event.target)
                    ) {
                        return;
                    }

                    event.preventDefault();

                    this.toggleFullscreen();
                }
            );

            this.listen(
                document,
                "fullscreenchange",
                () => this.handleFullscreenChange()
            );

            this.listen(
                document,
                "webkitfullscreenchange",
                () => this.handleFullscreenChange()
            );

            this.listen(
                el.visualizerSection,
                "pointermove",
                () => this.showFullscreenControls(),
                { passive: true }
            );

            this.listen(
                el.visualizerSection,
                "pointerdown",
                () => this.showFullscreenControls(),
                { passive: true }
            );

            /* --------------------------------------------
               Keyboard shortcuts
            -------------------------------------------- */

            this.listen(
                document,
                "keydown",
                (event) => this.handleKeyboard(event)
            );

            /* --------------------------------------------
               Browser lifecycle
            -------------------------------------------- */

            this.listen(
                document,
                "visibilitychange",
                () => this.handleVisibilityChange()
            );

            this.listen(
                window,
                "resize",
                () => this.handleResize(),
                { passive: true }
            );

            this.listen(
                window,
                "pointermove",
                (event) => {

                    if (!this.universeTheme) {
                        return;
                    }

                    const x = clamp(
                        (event.clientX / window.innerWidth - 0.5) * 8,
                        -4,
                        4
                    );

                    const y = clamp(
                        (event.clientY / window.innerHeight - 0.5) * 8,
                        -4,
                        4
                    );

                    document.documentElement.style.setProperty(
                        "--gravity-x",
                        x.toFixed(2) + "px"
                    );

                    document.documentElement.style.setProperty(
                        "--gravity-y",
                        y.toFixed(2) + "px"
                    );
                },
                { passive: true }
            );

            this.listen(
                window,
                "blur",
                () => {

                    document.documentElement.style.setProperty(
                        "--gravity-x",
                        "0px"
                    );

                    document.documentElement.style.setProperty(
                        "--gravity-y",
                        "0px"
                    );
                }
            );

            this.listen(
                window,
                "pagehide",
                () => this.saveSettings()
            );

            this.listen(
                window,
                "blur",
                () => {

                    this.resetDragOverlay();

                    this.cancelSeekDrag();
                }
            );

            /* --------------------------------------------
               Restored WebGL context
            -------------------------------------------- */

            this.listen(
                window,
                "perit:scene-restored",
                (event) => {

                    if (
                        event.detail?.scene !==
                        this.scene
                    ) {
                        return;
                    }

                    const container =
                        $("canvas-container");

                    if (container) {

                        container.style.removeProperty(
                            "display"
                        );

                        container.style.removeProperty(
                            "visibility"
                        );
                    }

                    this.visualizer.attachScene(
                        this.scene
                    );

                    this.visualizer.renderIdle?.();
                }
            );

            /* --------------------------------------------
               Supporting interactions
            -------------------------------------------- */

            this.bindProgressEvents();

            this.bindDragAndDrop();

            this.bindSwipeGestures();
        }

        /* ====================================================
           FILE SELECTION
        ==================================================== */

        openFilePicker() {

            if (this.exporting) {

                this.toast(
                    "Finish or cancel the export first.",
                    "warning"
                );

                return;
            }

            /*
             * Attempt audio activation during user input.
             */

            this.unlockAudio();

            this.el.fileInput?.click();
        }

        async unlockAudio() {

            if (!this.engine || this.destroyed) {
                return false;
            }

            try {

                if (
                    typeof this.engine.unlock ===
                    "function"
                ) {

                    await this.engine.unlock();

                } else {

                    await this.engine.resume();
                }

                return true;

            } catch (error) {

                console.debug(
                    "[PeRit] Audio activation deferred:",
                    error
                );

                return false;
            }
        }

        /* ====================================================
           ADD AUDIO FILES
        ==================================================== */

        async addFiles(files) {

            if (
                this.destroyed ||
                this.exporting ||
                !files ||
                !files.length
            ) {
                return;
            }

            this.unlockAudio();

            const knownFiles = new Set(

                this.playlist.map(
                    (track) => track.identifier
                )
            );

            const added = [];

            let unsupported = 0;

            let duplicates = 0;

            let overLimit = 0;

            for (const file of files) {

                if (
                    !isAudioFile(file) ||
                    file.size <= 0
                ) {

                    unsupported++;

                    continue;
                }

                const identifier =
                    fileIdentifier(file);

                if (knownFiles.has(identifier)) {

                    duplicates++;

                    continue;
                }

                if (
                    this.playlist.length >=
                    CONFIG.maximumPlaylistSize
                ) {

                    overLimit++;

                    continue;
                }

                const track = {

                    id: ++this.trackCounter,

                    identifier,

                    file,

                    name: file.name,

                    title: removeExtension(
                        file.name
                    ),

                    size: file.size,

                    type: file.type || "",

                    extension: getFileExtension(
                        file.name
                    ),

                    duration: null,

                    sampleRate: null,

                    channels: null,

                    bitrate: null,

                    error: false
                };

                this.playlist.push(track);

                added.push(track);

                knownFiles.add(identifier);
            }

            if (unsupported > 0) {

                this.toast(
                    unsupported +
                    " unsupported or empty file(s) skipped.",
                    "warning"
                );
            }

            if (duplicates > 0) {

                this.toast(
                    duplicates +
                    " duplicate file(s) skipped.",
                    "info"
                );
            }

            if (overLimit > 0) {

                this.toast(
                    "Playlist limit: " +
                    CONFIG.maximumPlaylistSize +
                    " tracks.",
                    "warning"
                );
            }

            if (!added.length) {

                if (!this.playlist.length) {

                    this.setStatus(
                        "Please select a valid audio file",
                        "error"
                    );
                }

                return;
            }

            this.shuffleQueue = [];

            this.updatePlaylist();

            this.updateControlAvailability();

            if (
                this.currentTrackId === null &&
                this.pendingTrackId === null
            ) {

                /*
                 * Decode only the selected track.
                 * Other playlist entries retain File objects.
                 */

                await this.loadTrack(
                    added[0].id,
                    true
                );

            } else {

                this.toast(
                    added.length +
                    (
                        added.length === 1
                            ? " track added"
                            : " tracks added"
                    ),
                    "success"
                );
            }
        }

        /* ====================================================
           FIND TRACKS
        ==================================================== */

        getCurrentTrack() {

            return this.playlist.find(
                (track) =>
                    track.id === this.currentTrackId
            ) || null;
        }

        getTrackById(id) {

            return this.playlist.find(
                (track) => track.id === id
            ) || null;
        }

        getCurrentIndex() {

            return this.playlist.findIndex(
                (track) =>
                    track.id === this.currentTrackId
            );
        }

        /* ====================================================
           LOAD SELECTED TRACK
        ==================================================== */

        async loadTrack(
            trackId,
            autoplay = true
        ) {

            if (
                this.destroyed ||
                this.exporting
            ) {
                return false;
            }

            const track =
                this.getTrackById(trackId);

            if (!track) {
                return false;
            }

            if (
                this.pendingTrackId === trackId
            ) {
                return false;
            }

            if (
                this.currentTrackId === trackId &&
                this.engine.buffer &&
                !this.loading
            ) {

                if (autoplay) {
                    return this.play();
                }

                return true;
            }

            const generation =
                ++this.loadGeneration;

            ++this.playGeneration;

            this.playPending = false;

            this.naturalEndPending = false;

            this.engine.cancelLoad?.();

            if (this.engine.isPlaying) {

                this.engine.pause();
            }

            this.loading = true;

            this.pendingTrackId = trackId;

            this.showActionLoader(
                "Decoding audio…"
            );

            this.cancelSeekDrag();

            this.visualizer?.pause?.();

            this.stopUILoop();

            this.setStatus(
                "Loading audio…",
                "processing"
            );

            setText(
                this.el.nowPlayingTitle,
                track.title
            );

            setText(
                this.el.nowPlayingSubtitle,
                "Decoding audio…"
            );

            this.updatePlaylist();

            this.updateControlAvailability();

            try {

                await this.engine.load(
                    track.file
                );

                if (
                    this.destroyed ||
                    generation !== this.loadGeneration ||
                    !this.getTrackById(trackId)
                ) {
                    return false;
                }

                this.currentTrackId = trackId;

                this.pendingTrackId = null;

                this.loading = false;

                track.error = false;

                const info =
                    this.engine.getTrackInfo();

                if (info) {

                    track.duration =
                        finite(info.duration);

                    track.sampleRate =
                        finite(info.sampleRate);

                    track.channels =
                        finite(info.channels);

                    track.bitrate =
                        finite(info.bitrate);
                }

                this.engine.setLoopMode(
                    this.repeatMode
                );

                this.visualizer?.reset?.();

                this.scene?.reset?.();

                this.lastProgress = -1;

                this.lastTimeSecond = -1;

                this.lastDurationSecond = -1;

                this.updatePlaylist();

                this.updateTrackInfo();

                this.updateNowPlaying();

                this.updatePlaybackUI();

                this.updateProgress(true);

                this.updateMeters(true);

                this.updateControlAvailability();

                this.setStatus(
                    "Audio ready",
                    "ready"
                );

                if (autoplay) {

                    await this.play();
                }

                return true;

            } catch (error) {

                if (
                    this.destroyed ||
                    generation !== this.loadGeneration ||
                    isAbortError(error)
                ) {
                    return false;
                }

                console.error(
                    "[PeRit] Audio decoding failed:",
                    error
                );

                track.error = true;

                this.pendingTrackId = null;

                this.loading = false;

                /*
                 * Keep the previous decoded track when the
                 * replacement file could not be decoded.
                 */

                if (!this.engine.buffer) {

                    this.currentTrackId = null;
                }

                this.updatePlaylist();

                this.updateTrackInfo();

                this.updateNowPlaying();

                this.updatePlaybackUI();

                this.updateControlAvailability();

                this.setStatus(
                    "Unable to decode this audio file",
                    "error"
                );

                this.toast(
                    "Could not open " +
                    track.name +
                    ". The file may be damaged or " +
                    "unsupported by this browser.",
                    "error",
                    5500
                );

                return false;

            } finally {

                this.hideActionLoader();

                if (
                    generation === this.loadGeneration
                ) {

                    this.loading = false;

                    this.pendingTrackId = null;

                    this.updateControlAvailability();
                }
            }
        }

        /* ====================================================
           PLAYBACK
        ==================================================== */

        async play() {

            if (
                this.destroyed ||
                this.loading ||
                this.playPending ||
                this.exporting
            ) {
                return false;
            }

            if (!this.engine.buffer) {

                if (this.playlist.length) {

                    return this.loadTrack(
                        this.playlist[0].id,
                        true
                    );
                }

                this.openFilePicker();

                return false;
            }

            const generation =
                ++this.playGeneration;

            this.playPending = true;

            try {

                await this.engine.resume();

                if (
                    generation !== this.playGeneration ||
                    this.loading ||
                    this.destroyed
                ) {
                    return false;
                }

                if (this.engine.isPlaying) {

                    this.visualizer?.start?.();

                    this.startUILoop();

                    this.updatePlaybackUI();

                    return true;
                }

                /*
                 * Restart from the beginning after reaching
                 * the end of the current track.
                 */

                const duration =
                    this.engine.getDuration();

                const current =
                    this.engine.getCurrentTime();

                if (
                    duration > 0 &&
                    current >= duration - 0.001
                ) {

                    this.engine.seekTo(0);
                }

                const started =
                    await this.engine.play();

                if (
                    generation !== this.playGeneration ||
                    this.destroyed
                ) {
                    return false;
                }

                if (
                    !started ||
                    !this.engine.isPlaying
                ) {

                    this.setStatus(
                        "Tap Play to start audio",
                        "ready"
                    );

                    this.updatePlaybackUI();

                    return false;
                }

                this.visualizer?.start?.();

                this.startUILoop();

                this.updatePlaybackUI();

                this.updateProgress(true);

                this.setStatus(
                    "Playing",
                    "ready"
                );

                return true;

            } catch (error) {

                if (
                    generation !== this.playGeneration ||
                    isAbortError(error)
                ) {
                    return false;
                }

                console.error(
                    "[PeRit] Playback failed:",
                    error
                );

                this.setStatus(
                    "Playback unavailable",
                    "error"
                );

                this.toast(
                    "Audio could not start. " +
                    "Tap Play again to activate audio.",
                    "warning"
                );

                this.updatePlaybackUI();

                return false;

            } finally {

                if (
                    generation === this.playGeneration
                ) {

                    this.playPending = false;

                    this.updateControlAvailability();
                }
            }
        }

        pause() {

            if (!this.engine) {
                return;
            }

            ++this.playGeneration;

            this.playPending = false;

            this.engine.pause();

            this.visualizer?.pause?.();

            this.stopUILoop();

            this.updatePlaybackUI();

            this.updateProgress(true);

            this.updateMeters(true);

            this.setStatus(
                "Paused",
                "ready"
            );
        }

        async togglePlayback() {

            if (
                this.loading ||
                this.exporting ||
                this.destroyed
            ) {
                return;
            }

            const contextState =
                this.engine.ctx?.state;

            if (
                this.engine.isPlaying &&
                (
                    contextState === "suspended" ||
                    contextState === "interrupted"
                )
            ) {

                const resumed =
                    await this.unlockAudio();

                if (resumed) {

                    this.visualizer?.start?.();

                    this.startUILoop();

                    this.setStatus(
                        "Playing",
                        "ready"
                    );
                }

                return;
            }

            if (
                this.engine.isPlaying ||
                this.playPending
            ) {

                this.pause();

            } else {

                await this.play();
            }
        }

        stopPlayback() {

            if (
                !this.engine ||
                this.exporting
            ) {
                return;
            }

            ++this.playGeneration;

            ++this.loadGeneration;

            this.playPending = false;

            this.loading = false;

            this.pendingTrackId = null;

            this.naturalEndPending = false;

            this.engine.cancelLoad?.();

            this.engine.stop();

            this.cancelSeekDrag();

            this.stopUILoop();

            this.scene?.reset?.();

            this.visualizer?.stop?.(true);

            this.visualizer?.reset?.();

            this.updateNowPlaying();

            this.updatePlaybackUI();

            this.updatePlaylist();

            this.updateProgress(true);

            this.updateMeters(true);

            this.updateControlAvailability();

            this.setStatus(
                this.engine.buffer
                    ? "Stopped"
                    : "Ready — Add an audio file",
                "ready"
            );
        }

        /* ====================================================
           NATURAL TRACK END
        ==================================================== */

        async handleNaturalEnd() {

            if (
                this.destroyed ||
                this.loading ||
                this.naturalEndPending
            ) {
                return;
            }

            if (this.repeatMode === "one") {
                return;
            }

            this.naturalEndPending = true;

            this.stopUILoop();

            this.visualizer?.pause?.();

            this.updatePlaybackUI();

            this.updateProgress(true);

            this.updateMeters(true);

            try {

                if (this.exporting) {

                    this.setStatus(
                        "Track finished",
                        "ready"
                    );

                    return;
                }

                await this.nextTrack(true);

            } finally {

                this.naturalEndPending = false;
            }
        }

        /* ====================================================
           PLAYLIST NAVIGATION
        ==================================================== */

        async nextTrack(automatic = false) {

            if (
                !this.playlist.length ||
                this.loading ||
                this.exporting
            ) {
                return;
            }

            const currentIndex =
                this.getCurrentIndex();

            let nextId = null;

            if (this.shuffleEnabled) {

                nextId = this.getShuffleNext(
                    automatic
                );

            } else {

                const nextIndex =
                    currentIndex + 1;

                if (
                    nextIndex <
                    this.playlist.length
                ) {

                    nextId =
                        this.playlist[nextIndex].id;

                } else if (
                    this.repeatMode === "all" ||
                    !automatic
                ) {

                    nextId =
                        this.playlist[0].id;
                }
            }

            if (nextId === null) {

                this.finishPlaylist();

                return;
            }

            if (
                nextId === this.currentTrackId &&
                this.engine.buffer
            ) {

                this.engine.seekTo(0);

                await this.play();

                return;
            }

            if (
                this.shuffleEnabled &&
                this.currentTrackId !== null
            ) {

                this.shuffleHistory.push(
                    this.currentTrackId
                );

                if (
                    this.shuffleHistory.length > 500
                ) {

                    this.shuffleHistory.shift();
                }
            }

            await this.loadTrack(
                nextId,
                true
            );
        }

        async previousTrack() {

            if (
                !this.playlist.length ||
                this.loading ||
                this.exporting
            ) {
                return;
            }

            if (
                this.engine.buffer &&
                this.engine.getCurrentTime() > 3
            ) {

                this.engine.seekTo(0);

                this.updateProgress(true);

                return;
            }

            let previousId = null;

            if (
                this.shuffleEnabled &&
                this.shuffleHistory.length
            ) {

                while (
                    this.shuffleHistory.length
                ) {

                    const candidate =
                        this.shuffleHistory.pop();

                    if (
                        this.getTrackById(candidate)
                    ) {

                        previousId = candidate;

                        break;
                    }
                }

            } else {

                const index =
                    this.getCurrentIndex();

                const previousIndex =
                    index > 0
                        ? index - 1
                        : this.playlist.length - 1;

                previousId =
                    this.playlist[previousIndex]?.id;
            }

            if (previousId == null) {

                this.engine.seekTo(0);

                this.updateProgress(true);

                return;
            }

            if (
                previousId === this.currentTrackId
            ) {

                this.engine.seekTo(0);

                await this.play();

                return;
            }

            if (
                this.shuffleEnabled &&
                this.currentTrackId !== null
            ) {

                this.shuffleQueue.unshift(
                    this.currentTrackId
                );
            }

            await this.loadTrack(
                previousId,
                true
            );
        }

        finishPlaylist() {

            this.stopUILoop();

            this.visualizer?.pause?.();

            this.updatePlaybackUI();

            this.updateMeters(true);

            this.updateProgress(true);

            this.setStatus(
                "Playlist finished",
                "ready"
            );
        }

        /* ====================================================
           SHUFFLE
        ==================================================== */

        buildShuffleQueue() {

            const ids = this.playlist
                .filter(
                    (track) =>
                        track.id !==
                        this.currentTrackId
                )
                .map((track) => track.id);

            for (
                let i = ids.length - 1;
                i > 0;
                i--
            ) {

                const j = Math.floor(
                    Math.random() * (i + 1)
                );

                const temporary = ids[i];

                ids[i] = ids[j];

                ids[j] = temporary;
            }

            this.shuffleQueue = ids;
        }

        getShuffleNext(automatic) {

            if (this.playlist.length === 1) {

                return (
                    !automatic ||
                    this.repeatMode === "all"
                )
                    ? this.playlist[0].id
                    : null;
            }

            this.shuffleQueue =
                this.shuffleQueue.filter(
                    (id) =>
                        id !== this.currentTrackId &&
                        Boolean(this.getTrackById(id))
                );

            if (!this.shuffleQueue.length) {

                if (
                    automatic &&
                    this.repeatMode !== "all" &&
                    this.shuffleHistory.length > 0
                ) {

                    return null;
                }

                this.buildShuffleQueue();
            }

            return this.shuffleQueue.shift() ?? null;
        }

        toggleShuffle() {

            this.shuffleEnabled =
                !this.shuffleEnabled;

            this.shuffleHistory = [];

            this.shuffleQueue = [];

            if (this.shuffleEnabled) {
                this.buildShuffleQueue();
            }

            this.syncShuffle();

            this.scheduleSave();

            this.toast(
                this.shuffleEnabled
                    ? "Shuffle enabled"
                    : "Shuffle disabled",
                "info"
            );
        }

        syncShuffle() {

            const button =
                this.el.btnShuffle;

            button?.classList.toggle(
                "active",
                this.shuffleEnabled
            );

            setPressed(
                button,
                this.shuffleEnabled
            );

            setLabel(
                button,
                this.shuffleEnabled
                    ? "Disable shuffle"
                    : "Enable shuffle"
            );
        }

        /* ====================================================
           REPEAT
        ==================================================== */

        cycleRepeatMode() {

            const index = REPEAT_MODES.indexOf(
                this.repeatMode
            );

            this.repeatMode =
                REPEAT_MODES[
                    (index + 1) %
                    REPEAT_MODES.length
                ];

            this.engine.setLoopMode(
                this.repeatMode
            );

            this.syncRepeat();

            this.scheduleSave();

            const messages = {

                none: "Repeat off",

                all: "Repeat playlist",

                one: "Repeat current track"
            };

            this.toast(
                messages[this.repeatMode],
                "info"
            );
        }

        syncRepeat() {

            const button =
                this.el.btnLoop;

            const enabled =
                this.repeatMode !== "none";

            button?.classList.toggle(
                "active",
                enabled
            );

            setPressed(button, enabled);

            setIcon(
                button,
                this.repeatMode === "one"
                    ? "repeat-one"
                    : "repeat"
            );

            const labels = {

                none: "Repeat off",

                all: "Repeat playlist",

                one: "Repeat current track"
            };

            setLabel(
                button,
                labels[this.repeatMode]
            );

            if (button) {

                button.dataset.repeatMode =
                    this.repeatMode;
            }
        }

        /* ====================================================
           PLAYLIST DISPLAY
        ==================================================== */

        updatePlaylist() {

            const list = this.el.playlist;

            const count = this.playlist.length;

            if (this.el.playlistSection) {

                this.el.playlistSection.style.display =
                    count > 0
                        ? ""
                        : "none";

                this.el.playlistSection.hidden =
                    count === 0;
            }

            setText(
                this.el.playlistCount,
                count
            );

            if (!list) {
                return;
            }

            const fragment =
                document.createDocumentFragment();

            this.playlist.forEach((track, index) => {

                const item =
                    document.createElement("li");

                item.className = "playlist-item";

                item.dataset.trackId =
                    String(track.id);

                item.tabIndex = 0;

                item.setAttribute(
                    "aria-label",
                    "Play " + track.name
                );

                const active =
                    track.id === this.currentTrackId;

                const pending =
                    track.id === this.pendingTrackId;

                item.classList.toggle(
                    "active",
                    active
                );

                item.classList.toggle(
                    "loading",
                    pending
                );

                item.classList.toggle(
                    "error",
                    track.error
                );

                if (active) {

                    item.setAttribute(
                        "aria-current",
                        "true"
                    );
                }

                const number =
                    document.createElement("span");

                number.className = "pl-num";

                number.textContent = pending
                    ? "…"
                    : String(index + 1).padStart(
                        2,
                        "0"
                    );

                const info =
                    document.createElement("div");

                info.className = "pl-info";

                const name =
                    document.createElement("div");

                name.className = "pl-name";

                name.textContent = track.title;

                name.title = track.name;

                const meta =
                    document.createElement("div");

                meta.className = "pl-meta";

                const details = [
                    track.extension,
                    formatFileSize(track.size)
                ];

                if (
                    Number.isFinite(track.duration) &&
                    track.duration > 0
                ) {

                    details.push(
                        formatTime(track.duration)
                    );
                }

                if (track.error) {

                    details.push(
                        "Unable to decode"
                    );
                }

                if (pending) {

                    details.push(
                        "Loading…"
                    );
                }

                meta.textContent =
                    details.join(" · ");

                info.appendChild(name);

                info.appendChild(meta);

                const remove =
                    document.createElement("button");

                remove.type = "button";

                remove.className = "pl-remove";

                remove.dataset.removeId =
                    String(track.id);

                remove.textContent = "×";

                remove.disabled = this.exporting;

                setLabel(
                    remove,
                    "Remove " + track.name
                );

                item.appendChild(number);

                item.appendChild(info);

                item.appendChild(remove);

                fragment.appendChild(item);
            });

            list.replaceChildren(fragment);

            this.updateFileSummary();
        }

        updateFileSummary() {

            if (!this.el.fileInfo) {
                return;
            }

            if (!this.playlist.length) {

                setText(
                    this.el.fileInfo,
                    "Choose audio files or drag and drop"
                );

                return;
            }

            const totalSize =
                this.playlist.reduce(
                    (sum, track) =>
                        sum + track.size,
                    0
                );

            setText(
                this.el.fileInfo,
                this.playlist.length +
                (
                    this.playlist.length === 1
                        ? " track"
                        : " tracks"
                ) +
                " · " +
                formatFileSize(totalSize)
            );
        }

        handlePlaylistClick(event) {

            if (this.exporting) {
                return;
            }

            const remove =
                event.target.closest(
                    "[data-remove-id]"
                );

            if (remove) {

                event.stopPropagation();

                this.removeTrack(
                    Number(remove.dataset.removeId)
                );

                return;
            }

            const item =
                event.target.closest(
                    "[data-track-id]"
                );

            if (!item) {
                return;
            }

            const id =
                Number(item.dataset.trackId);

            if (
                id === this.currentTrackId &&
                !this.loading
            ) {

                this.togglePlayback();

                return;
            }

            if (
                this.shuffleEnabled &&
                this.currentTrackId !== null
            ) {

                this.shuffleHistory.push(
                    this.currentTrackId
                );

                this.shuffleQueue =
                    this.shuffleQueue.filter(
                        (value) => value !== id
                    );
            }

            this.loadTrack(id, true);
        }

        handlePlaylistKeydown(event) {

            if (
                event.target.closest("button") ||
                this.exporting
            ) {
                return;
            }

            const item =
                event.target.closest(
                    "[data-track-id]"
                );

            if (!item) {
                return;
            }

            const id =
                Number(item.dataset.trackId);

            if (
                event.key === "Enter" ||
                event.key === " "
            ) {

                event.preventDefault();

                event.stopPropagation();

                if (id === this.currentTrackId) {

                    this.togglePlayback();

                } else {

                    this.loadTrack(id, true);
                }
            }

            if (event.key === "Delete") {

                event.preventDefault();

                this.removeTrack(id);
            }
        }

        /* ====================================================
           REMOVE TRACK
        ==================================================== */

        async removeTrack(trackId) {

            if (this.exporting) {
                return;
            }

            const index =
                this.playlist.findIndex(
                    (track) =>
                        track.id === trackId
                );

            if (index < 0) {
                return;
            }

            const isCurrent =
                trackId === this.currentTrackId;

            const isPending =
                trackId === this.pendingTrackId;

            const wasPlaying =
                this.engine.isPlaying ||
                this.playPending;

            if (isPending || isCurrent) {

                ++this.loadGeneration;

                ++this.playGeneration;

                this.engine.cancelLoad?.();

                this.pendingTrackId = null;

                this.loading = false;

                this.playPending = false;
            }

            this.playlist.splice(index, 1);

            this.shuffleQueue =
                this.shuffleQueue.filter(
                    (id) => id !== trackId
                );

            this.shuffleHistory =
                this.shuffleHistory.filter(
                    (id) => id !== trackId
                );

            if (isCurrent) {

                this.engine.unload();

                this.currentTrackId = null;

                this.stopUILoop();

                this.visualizer?.reset?.();

                this.scene?.reset?.();
            }

            if (!this.playlist.length) {

                this.clearPlaylist(false);

                return;
            }

            this.updatePlaylist();

            this.updateNowPlaying();

            this.updateTrackInfo();

            this.updateControlAvailability();

            if (
                isCurrent ||
                (
                    isPending &&
                    !this.engine.buffer
                )
            ) {

                const replacement =
                    this.playlist[
                        Math.min(
                            index,
                            this.playlist.length - 1
                        )
                    ];

                if (replacement) {

                    await this.loadTrack(
                        replacement.id,
                        wasPlaying
                    );
                }

            } else if (isPending) {

                this.setStatus(
                    "Audio ready",
                    "ready"
                );
            }
        }

        /* ====================================================
           CLEAR PLAYLIST
        ==================================================== */

        clearPlaylist(showMessage = true) {

            if (
                this.exporting ||
                !this.engine
            ) {
                return;
            }

            ++this.loadGeneration;

            ++this.playGeneration;

            this.engine.cancelLoad?.();

            this.engine.unload();

            this.playlist = [];

            this.currentTrackId = null;

            this.pendingTrackId = null;

            this.shuffleQueue = [];

            this.shuffleHistory = [];

            this.loading = false;

            this.playPending = false;

            this.naturalEndPending = false;

            this.cancelSeekDrag();

            this.stopUILoop();

            this.scene?.reset?.();

            this.visualizer?.stop?.(true);

            this.visualizer?.reset?.();

            if (this.el.fileInput) {

                this.el.fileInput.value = "";
            }

            this.updatePlaylist();

            this.updateTrackInfo();

            this.updateNowPlaying();

            this.updatePlaybackUI();

            this.updateProgress(true);

            this.updateMeters(true);

            this.updateControlAvailability();

            this.setStatus(
                "Ready — Add an audio file",
                "ready"
            );

            if (showMessage) {

                this.toast(
                    "Playlist cleared",
                    "info"
                );
            }
        }

        /* ====================================================
           TRACK INFORMATION
        ==================================================== */

        updateNowPlaying() {

            const track =
                this.getCurrentTrack();

            if (!track || !this.engine.buffer) {

                setText(
                    this.el.nowPlayingTitle,
                    "No track selected"
                );

                setText(
                    this.el.nowPlayingSubtitle,
                    "Add music to begin"
                );

                document.title =
                    "PeRit — Perfect Ritardando";

                return;
            }

            setText(
                this.el.nowPlayingTitle,
                track.title
            );

            const details = [
                track.extension
            ];

            if (track.sampleRate) {

                details.push(
                    formatSampleRate(
                        track.sampleRate
                    )
                );
            }

            if (track.channels) {

                details.push(
                    track.channels === 1
                        ? "Mono"
                        : track.channels === 2
                            ? "Stereo"
                            : track.channels +
                              " channels"
                );
            }

            setText(
                this.el.nowPlayingSubtitle,
                details.join(" · ")
            );

            document.title =
                track.title +
                " — PeRit";
        }

        updateTrackInfo() {

            const track =
                this.getCurrentTrack();

            const info =
                this.engine?.getTrackInfo?.();

            const available =
                Boolean(track && info);

            if (this.el.trackInfo) {

                this.el.trackInfo.style.display =
                    available
                        ? ""
                        : "none";

                this.el.trackInfo.hidden =
                    !available;
            }

            if (!available) {

                [
                    "infoName",
                    "infoSize",
                    "infoDuration",
                    "infoSampleRate",
                    "infoChannels",
                    "infoBitrate"

                ].forEach((key) => {

                    setText(
                        this.el[key],
                        "—"
                    );
                });

                return;
            }

            setText(
                this.el.infoName,
                track.name
            );

            if (this.el.infoName) {

                this.el.infoName.title =
                    track.name;
            }

            setText(
                this.el.infoSize,
                formatFileSize(
                    track.size
                )
            );

            setText(
                this.el.infoDuration,
                formatTime(
                    info.duration
                )
            );

            setText(
                this.el.infoSampleRate,
                formatSampleRate(
                    info.sampleRate
                )
            );

            const channelText =
                info.channels === 1
                    ? "Mono"
                    : info.channels === 2
                        ? "Stereo"
                        : info.channels +
                          " channels";

            setText(
                this.el.infoChannels,
                channelText
            );

            /*
             * File-size-based bitrate is an estimate.
             * It also includes container overhead.
             */

            const bitrate =
                info.duration > 0
                    ? Math.round(
                        track.size *
                        8 /
                        info.duration /
                        1000
                    )
                    : 0;

            setText(
                this.el.infoBitrate,
                bitrate > 0
                    ? "≈ " + bitrate + " kbps"
                    : "—"
            );
        }

        /* ====================================================
           PLAYBACK USER INTERFACE
        ==================================================== */

        updatePlaybackUI() {

            const playing = Boolean(
                this.engine?.isPlaying
            );

            this.lastPlayingState = playing;

            setIcon(
                this.el.btnPlay,
                playing
                    ? "pause"
                    : "play"
            );

            setLabel(
                this.el.btnPlay,
                playing
                    ? "Pause"
                    : "Play"
            );

            setPressed(
                this.el.btnPlay,
                playing
            );

            this.el.btnPlay?.classList.toggle(
                "active",
                playing
            );

            this.el.trackArtwork?.classList.toggle(
                "playing",
                playing
            );

            this.el.visualizerLiveDot?.classList.toggle(
                "active",
                playing
            );

            this.el.visualizerSection?.classList.toggle(
                "is-playing",
                playing
            );

            document.body.classList.toggle(
                "is-playing",
                playing
            );

            this.updateControlAvailability();
        }

        updateControlAvailability() {

            if (!this.engine) {
                return;
            }

            const hasAudio =
                Boolean(this.engine.buffer);

            const hasPlaylist =
                this.playlist.length > 0;

            const busy =
                this.loading ||
                this.exporting;

            setDisabled(
                this.el.btnPlay,
                busy
            );

            setDisabled(
                this.el.btnStop,
                this.exporting ||
                (!hasAudio && !this.loading)
            );

            setDisabled(
                this.el.btnPrev,
                busy || !hasPlaylist
            );

            setDisabled(
                this.el.btnNext,
                busy || !hasPlaylist
            );

            setDisabled(
                this.el.btnExport,
                busy || !hasAudio
            );

            setDisabled(
                this.el.btnClear,
                this.exporting || !hasPlaylist
            );

            setDisabled(
                this.el.btnUpload,
                this.exporting
            );

            setDisabled(
                this.el.fileInput,
                this.exporting
            );

            if (this.el.progressContainer) {

                this.el.progressContainer.setAttribute(
                    "aria-disabled",
                    String(
                        !hasAudio ||
                        busy
                    )
                );
            }

            /*
             * Keep processing settings stable while an
             * offline export is being generated.
             */

            const processingControls = [

                this.el.volumeSlider,

                this.el.speedSlider,

                this.el.eqLow,

                this.el.eqMid,

                this.el.eqHigh,

                this.el.reverbMix,

                this.el.stereoWidth,

                this.el.btnResetEQ,

                this.el.btnAB,

                this.el.btnMute,

                ...this.el.presets,

                ...ENHANCEMENT_KEYS.map(
                    (key) =>
                        this.el[key + "Input"]
                )
            ];

            processingControls.forEach(
                (control) => {

                    setDisabled(
                        control,
                        this.exporting
                    );
                }
            );
        }

        /* ====================================================
           PROGRESS AND SEEKING
        ==================================================== */

        bindProgressEvents() {

            const container =
                this.el.progressContainer;

            if (!container) {
                return;
            }

            this.listen(
                container,
                "pointerdown",
                (event) => {

                    if (
                        !this.engine.buffer ||
                        this.loading ||
                        this.exporting ||
                        !event.isPrimary ||
                        (
                            event.pointerType === "mouse" &&
                            event.button !== 0
                        )
                    ) {
                        return;
                    }

                    event.preventDefault();

                    this.seekDragging = true;

                    this.seekPointerId =
                        event.pointerId;

                    container.classList.add(
                        "is-dragging"
                    );

                    try {

                        container.setPointerCapture(
                            event.pointerId
                        );

                    } catch (error) {

                        /* Pointer capture is optional. */
                    }

                    this.previewSeek(event);
                }
            );

            this.listen(
                container,
                "pointermove",
                (event) => {

                    if (
                        !this.engine.buffer ||
                        this.loading
                    ) {
                        return;
                    }

                    if (this.seekDragging) {

                        if (
                            event.pointerId !==
                            this.seekPointerId
                        ) {
                            return;
                        }

                        event.preventDefault();

                        this.previewSeek(event);

                    } else if (
                        event.pointerType === "mouse"
                    ) {

                        this.showProgressTooltip(
                            this.getPointerPercent(event)
                        );
                    }
                }
            );

            this.listen(
                container,
                "pointerup",
                (event) => {

                    if (
                        !this.seekDragging ||
                        event.pointerId !==
                            this.seekPointerId
                    ) {
                        return;
                    }

                    const percent =
                        this.getPointerPercent(event);

                    this.cancelSeekDrag();

                    this.seekToPercent(percent);
                }
            );

            this.listen(
                container,
                "pointercancel",
                () => this.cancelSeekDrag()
            );

            this.listen(
                container,
                "lostpointercapture",
                () => {

                    if (this.seekDragging) {
                        this.cancelSeekDrag();
                    }
                }
            );

            this.listen(
                container,
                "pointerleave",
                () => {

                    if (!this.seekDragging) {
                        this.hideProgressTooltip();
                    }
                }
            );

            this.listen(
                container,
                "keydown",
                (event) => {

                    if (
                        !this.engine.buffer ||
                        this.loading ||
                        this.exporting
                    ) {
                        return;
                    }

                    const key = event.key;

                    if (
                        key === "ArrowRight" ||
                        key === "ArrowUp"
                    ) {

                        event.preventDefault();

                        event.stopPropagation();

                        this.seekBy(
                            CONFIG.seekStep
                        );

                    } else if (
                        key === "ArrowLeft" ||
                        key === "ArrowDown"
                    ) {

                        event.preventDefault();

                        event.stopPropagation();

                        this.seekBy(
                            -CONFIG.seekStep
                        );

                    } else if (key === "Home") {

                        event.preventDefault();

                        this.seekToPercent(0);

                    } else if (key === "End") {

                        event.preventDefault();

                        this.seekToPercent(100);
                    }
                }
            );
        }

        getPointerPercent(event) {

            const progress =
                this.el.progressBar ||
                this.el.progressContainer;

            if (!progress) {
                return 0;
            }

            const rect =
                progress.getBoundingClientRect();

            if (rect.width <= 0) {
                return 0;
            }

            return clamp(
                (
                    (event.clientX - rect.left) /
                    rect.width
                ) * 100,
                0,
                100
            );
        }

        previewSeek(event) {

            const percent =
                this.getPointerPercent(event);

            this.seekPreviewPercent = percent;

            const duration =
                this.engine.getDuration();

            const previewTime =
                duration * percent / 100;

            if (this.el.progressFill) {

                this.el.progressFill.style.width =
                    percent + "%";
            }

            setText(
                this.el.currentTime,
                formatTime(previewTime)
            );

            this.showProgressTooltip(percent);
        }

        showProgressTooltip(percent) {

            const tooltip =
                this.el.progressTooltip;

            if (!tooltip) {
                return;
            }

            const seconds =
                this.engine.getDuration() *
                percent /
                100;

            tooltip.style.left =
                percent + "%";

            tooltip.style.opacity = "1";

            tooltip.hidden = false;

            setText(
                tooltip,
                formatTime(seconds)
            );
        }

        hideProgressTooltip() {

            if (this.el.progressTooltip) {

                this.el.progressTooltip.style.opacity =
                    "0";
            }
        }

        cancelSeekDrag() {

            const container =
                this.el.progressContainer;

            const pointerId =
                this.seekPointerId;

            this.seekDragging = false;

            this.seekPointerId = null;

            container?.classList.remove(
                "is-dragging"
            );

            if (
                container &&
                pointerId !== null
            ) {

                try {

                    if (
                        container.hasPointerCapture(
                            pointerId
                        )
                    ) {

                        container.releasePointerCapture(
                            pointerId
                        );
                    }

                } catch (error) {

                    /* Pointer may already be released. */
                }
            }

            this.hideProgressTooltip();
        }

        seekToPercent(percent) {

            if (
                !this.engine.buffer ||
                this.loading ||
                this.exporting
            ) {
                return;
            }

            this.engine.seek(
                clamp(percent, 0, 100)
            );

            this.updateProgress(true);

            if (this.engine.isPlaying) {

                this.visualizer?.start?.();

                this.startUILoop();

            } else {

                this.visualizer?.renderIdle?.();
            }
        }

        seekBy(seconds) {

            if (
                !this.engine.buffer ||
                this.loading ||
                this.exporting
            ) {
                return;
            }

            this.engine.seekBy(seconds);

            this.updateProgress(true);

            if (this.engine.isPlaying) {

                this.visualizer?.start?.();

                this.startUILoop();
            }
        }

        updateProgress(force = false) {

            if (
                !this.engine ||
                this.seekDragging
            ) {
                return;
            }

            const duration = Math.max(
                0,
                finite(
                    this.engine.getDuration()
                )
            );

            const current = clamp(
                finite(
                    this.engine.getCurrentTime()
                ),
                0,
                duration
            );

            const percent =
                duration > 0
                    ? clamp(
                        current / duration * 100,
                        0,
                        100
                    )
                    : 0;

            if (
                force ||
                Math.abs(
                    percent - this.lastProgress
                ) > 0.008
            ) {

                this.lastProgress = percent;

                if (this.el.progressFill) {

                    this.el.progressFill.style.width =
                        percent.toFixed(4) + "%";
                }

                this.el.progressContainer?.setAttribute(
                    "aria-valuenow",
                    percent.toFixed(2)
                );
            }

            const currentSecond =
                Math.floor(current);

            const durationSecond =
                Math.floor(duration);

            if (
                force ||
                currentSecond !== this.lastTimeSecond
            ) {

                this.lastTimeSecond =
                    currentSecond;

                setText(
                    this.el.currentTime,
                    formatTime(current)
                );

                this.el.progressContainer?.setAttribute(
                    "aria-valuetext",
                    formatTime(current) +
                    " of " +
                    formatTime(duration)
                );
            }

            if (
                force ||
                durationSecond !==
                    this.lastDurationSecond
            ) {

                this.lastDurationSecond =
                    durationSecond;

                setText(
                    this.el.duration,
                    formatTime(duration)
                );
            }
        }

        /* ====================================================
           USER INTERFACE UPDATE LOOP

           Only updates playback controls and meters.
           Visual animations remain controlled by Visualizer.
        ==================================================== */

        startUILoop() {

            if (
                this.uiAnimationFrame !== null ||
                document.hidden ||
                this.destroyed
            ) {
                return;
            }

            this.lastUIFrame = 0;

            const interval =
                1000 /
                (
                    isMobile()
                        ? CONFIG.mobileUIFrameRate
                        : CONFIG.uiFrameRate
                );

            const tick = (timestamp) => {

                this.uiAnimationFrame = null;

                if (
                    this.destroyed ||
                    document.hidden ||
                    !this.engine?.isPlaying
                ) {
                    return;
                }

                if (
                    timestamp -
                    this.lastUIFrame >= interval
                ) {

                    this.lastUIFrame = timestamp;

                    this.updateProgress();

                    this.updateMeters();

                    if (this.universeTheme) {

                        this.updateUniverseMotion();
                    }
                }

                this.uiAnimationFrame =
                    window.requestAnimationFrame(
                        tick
                    );
            };

            this.uiAnimationFrame =
                window.requestAnimationFrame(
                    tick
                );
        }

        stopUILoop() {

            if (
                this.uiAnimationFrame !== null
            ) {

                window.cancelAnimationFrame(
                    this.uiAnimationFrame
                );

                this.uiAnimationFrame = null;
            }
        }

        /* ====================================================
           STEREO OUTPUT METERS
        ==================================================== */

        updateMeters(reset = false) {

            let left = 0;

            let right = 0;

            if (
                !reset &&
                this.engine?.isPlaying &&
                typeof this.engine.getMeterLevels ===
                    "function"
            ) {

                const levels =
                    this.engine.getMeterLevels();

                left = clamp(
                    finite(levels?.left),
                    0,
                    1
                );

                right = clamp(
                    finite(levels?.right),
                    0,
                    1
                );
            }

            if (this.el.peakLeft) {

                this.el.peakLeft.style.width =
                    (left * 100).toFixed(1) +
                    "%";
            }

            if (this.el.peakRight) {

                this.el.peakRight.style.width =
                    (right * 100).toFixed(1) +
                    "%";
            }
        }

        updateUniverseMotion() {

            const features =
                this.engine?.isPlaying
                    ? this.visualizer?.getFeatures?.()
                    : null;

            const energy = clamp(
                finite(features?.energy),
                0,
                1
            );

            const beat = clamp(
                finite(features?.beat),
                0,
                1
            );

            const intensity = clamp(
                energy * 0.72 + beat * 0.28,
                0,
                1
            );

            const speedIncrease =
                intensity * 0.55;

            const duration =
                84 / (1 + speedIncrease);

            document.documentElement.style.setProperty(
                "--universe-star-duration",
                duration.toFixed(1) + "s"
            );

            document.documentElement.style.setProperty(
                "--universe-star-duration-slow",
                (113.4 / (1 + speedIncrease)).toFixed(1) + "s"
            );
        }

        /* ====================================================
           MASTER VOLUME
        ==================================================== */

        setVolume(value) {

            if (this.exporting) {
                return;
            }

            const volume = clamp(
                finite(value, 1),
                0,
                2
            );

            this.engine.setVolume(volume);

            if (
                volume > 0 &&
                this.engine.muted
            ) {

                this.engine.setMuted(false);
            }

            this.syncVolume();

            this.scheduleSave();
        }

        toggleMute() {

            if (this.exporting) {
                return;
            }

            this.engine.toggleMute();

            this.syncVolume();

            this.scheduleSave();
        }

        syncVolume() {

            const settings =
                this.engine.getSettings();

            const volume = clamp(
                finite(settings.volume, 1),
                0,
                2
            );

            const percent =
                Math.round(volume * 100);

            const muted =
                Boolean(settings.muted);

            setRangeValue(
                this.el.volumeSlider,
                percent
            );

            setText(
                this.el.volumeValue,
                percent + "%"
            );

            setHidden(
                this.el.volumeWarning,
                volume <= 1
            );

            setIcon(
                this.el.btnMute,
                muted || volume === 0
                    ? "mute"
                    : "volume"
            );

            setLabel(
                this.el.btnMute,
                muted
                    ? "Unmute"
                    : "Mute"
            );

            setPressed(
                this.el.btnMute,
                muted
            );

            this.el.btnMute?.classList.toggle(
                "active",
                muted
            );
        }

        /* ====================================================
           PLAYBACK RATE
        ==================================================== */

        setPlaybackRate(value) {

            if (this.exporting) {
                return;
            }

            const rate = clamp(
                finite(value, 1),
                0.5,
                2
            );

            this.engine.setPlaybackRate(rate);

            this.syncPlaybackRate();

            this.updateProgress(true);

            this.scheduleSave();
        }

        syncPlaybackRate() {

            const settings =
                this.engine.getSettings();

            const rate = clamp(
                finite(
                    settings.playbackRate,
                    1
                ),
                0.5,
                2
            );

            setRangeValue(
                this.el.speedSlider,
                Math.round(rate * 100)
            );

            setText(
                this.el.speedValue,
                rate.toFixed(2) + "×"
            );

            if (this.el.speedSlider) {

                this.el.speedSlider.title =
                    "Playback speed — also changes pitch";
            }
        }

        /* ====================================================
           EQUALIZER
        ==================================================== */

        updateEQ(index, gain) {

            if (
                this.exporting ||
                index < 0 ||
                index > 2
            ) {
                return;
            }

            const value = clamp(
                finite(gain),
                -20,
                20
            );

            this.engine.updateEQ(
                index,
                value
            );

            this.activePreset = "custom";

            this.syncEQ();

            this.syncPresets();

            this.scheduleSave();
        }

        resetEQ() {

            if (this.exporting) {
                return;
            }

            this.engine.resetEQ();

            this.activePreset = "custom";

            this.syncEQ();

            this.syncPresets();

            this.scheduleSave();

            this.toast(
                "Equalizer reset to 0 dB",
                "info"
            );
        }

        syncEQ() {

            const eq = this.engine.getEQ();

            EQ_KEYS.forEach((key, index) => {

                const value = finite(
                    Number(eq[index])
                );

                const slider =
                    this.el["eq" + key];

                const output =
                    this.el["val" + key];

                setRangeValue(
                    slider,
                    value,
                    true
                );

                setText(
                    output,
                    formatGain(value)
                );

                if (slider) {

                    slider.setAttribute(
                        "aria-valuetext",
                        formatGain(value)
                    );
                }
            });
        }

        /* ====================================================
           AUDIO PRESETS
        ==================================================== */

        applyPreset(name) {

            if (
                this.exporting ||
                !PRESET_KEYS.includes(name)
            ) {
                return;
            }

            try {

                this.engine.applyPreset(name);

                this.activePreset = name;

                this.syncAllControls();

                this.scheduleSave();

                this.toast(
                    PRESET_NAMES[name] +
                    " selected",
                    "success"
                );

            } catch (error) {

                console.error(
                    "[PeRit] Preset failed:",
                    error
                );

                this.toast(
                    "Could not apply this preset.",
                    "error"
                );
            }
        }

        syncPresets() {

            this.el.presets.forEach((button) => {

                const active =
                    button.dataset.preset ===
                    this.activePreset;

                button.classList.toggle(
                    "active",
                    active
                );

                setPressed(
                    button,
                    active
                );
            });

            setText(
                this.el.activePresetName,
                PRESET_NAMES[this.activePreset] ||
                "Custom"
            );
        }

        /* ====================================================
           AUDIO ENHANCEMENTS
        ==================================================== */

        setEnhancement(key, enabled) {

            if (
                this.exporting ||
                !ENHANCEMENT_KEYS.includes(key)
            ) {
                return;
            }

            this.engine.setEnhancement(
                key,
                Boolean(enabled)
            );

            this.activePreset = "custom";

            this.syncEnhancements();

            this.syncPresets();

            this.scheduleSave();
        }

        syncEnhancements() {

            const settings =
                this.engine.getSettings();

            ENHANCEMENT_KEYS.forEach((key) => {

                const checkbox =
                    this.el[key + "Input"];

                if (!checkbox) {
                    return;
                }

                checkbox.checked =
                    Boolean(settings[key]);

                checkbox.setAttribute(
                    "aria-checked",
                    String(checkbox.checked)
                );
            });
        }

        /* ====================================================
           ADVANCED CONTROLS
        ==================================================== */

        setAdvancedOpen(open, save = true) {

            this.advancedOpen = Boolean(open);

            this.el.advancedHeader?.classList.toggle(
                "open",
                this.advancedOpen
            );

            this.el.advancedHeader?.setAttribute(
                "aria-expanded",
                String(this.advancedOpen)
            );

            this.el.advancedContent?.classList.toggle(
                "open",
                this.advancedOpen
            );

            if (this.el.advancedContent) {

                this.el.advancedContent.setAttribute(
                    "aria-hidden",
                    String(!this.advancedOpen)
                );
            }

            if (save) {
                this.scheduleSave();
            }
        }

        setReverbMix(value) {

            if (this.exporting) {
                return;
            }

            this.engine.setReverbMix(
                clamp(
                    finite(value),
                    0,
                    100
                )
            );

            this.activePreset = "custom";

            this.syncAdvanced();

            this.syncPresets();

            this.scheduleSave();
        }

        setStereoWidth(value) {

            if (this.exporting) {
                return;
            }

            this.engine.setStereoWidth(
                clamp(
                    finite(value, 100),
                    0,
                    200
                )
            );

            this.activePreset = "custom";

            this.syncAdvanced();

            this.syncPresets();

            this.scheduleSave();
        }

        syncAdvanced() {

            const settings =
                this.engine.getSettings();

            const reverb = Math.round(
                finite(settings.reverbMix)
            );

            const width = Math.round(
                finite(
                    settings.stereoWidth,
                    100
                )
            );

            setRangeValue(
                this.el.reverbMix,
                reverb
            );

            setRangeValue(
                this.el.stereoWidth,
                width
            );

            setText(
                this.el.reverbMixVal,
                reverb + "%"
            );

            setText(
                this.el.stereoWidthVal,
                width + "%"
            );
        }

        /* ====================================================
           A/B COMPARISON
        ==================================================== */

        toggleAB() {

            if (this.exporting) {
                return;
            }

            this.engine.toggleAB();

            this.syncAB();

            this.scheduleSave();

            const bypass =
                this.engine.getSettings().bypass;

            this.toast(
                bypass
                    ? "A — Enhancement bypassed"
                    : "B — Enhancement enabled",
                "info"
            );
        }

        syncAB() {

            const bypass = Boolean(
                this.engine.getSettings().bypass
            );

            this.el.btnAB?.classList.toggle(
                "bypass-active",
                bypass
            );

            setPressed(
                this.el.btnAB,
                bypass
            );

            setLabel(
                this.el.btnAB,
                bypass
                    ? "Enable enhancements"
                    : "Bypass enhancements"
            );

            setText(
                this.el.abLabel,
                bypass
                    ? "A · Original"
                    : "B · Enhanced"
            );

            const badge =
                this.el.processingBadge;

            if (badge) {

                badge.classList.toggle(
                    "bypassed",
                    bypass
                );

                const text =
                    bypass
                        ? "Bypassed"
                        : "Enhanced";

                setText(
                    this.el.processingBadgeText ||
                        badge,
                    text
                );

                badge.title = bypass
                    ? "Enhancements bypassed. " +
                      "Master volume and enabled " +
                      "output protection remain active."
                    : "Audio enhancement enabled";
            }
        }

        /* ====================================================
           SYNCHRONIZE ALL PROCESSING CONTROLS
        ==================================================== */

        syncAllControls() {

            if (!this.engine) {
                return;
            }

            this.syncVolume();

            this.syncPlaybackRate();

            this.syncEQ();

            this.syncPresets();

            this.syncEnhancements();

            this.syncAdvanced();

            this.syncAB();

            this.syncShuffle();

            this.syncRepeat();

            this.engine.setLoopMode(
                this.repeatMode
            );
        }

        /* ====================================================
           VISUALIZER MODES
        ==================================================== */

        setVisualizerMode(mode) {

            if (!this.visualizer) {
                return;
            }

            const index = clamp(
                Math.round(
                    finite(Number(mode))
                ),
                0,
                3
            );

            this.visualizer.setMode(index);

            if (!this.engine.isPlaying) {

                this.visualizer.renderIdle?.();
            }

            this.showFullscreenControls();

            this.scheduleSave();
        }

        restoreVisualizerMode() {

            const mode = clamp(
                finite(
                    this.savedVisualizerMode,
                    0
                ),
                0,
                3
            );

            this.visualizer.setMode(
                Math.round(mode)
            );

            this.visualizer.renderIdle?.();
        }

        /* ====================================================
           TOUCH SWIPE VISUALIZER NAVIGATION
        ==================================================== */

        bindSwipeGestures() {

            const section =
                this.el.visualizerSection;

            if (!section) {
                return;
            }

            this.listen(
                section,
                "pointerdown",
                (event) => {

                    if (
                        event.pointerType !== "touch" ||
                        !event.isPrimary ||
                        isInteractiveTarget(event.target)
                    ) {
                        return;
                    }

                    this.swipe.active = true;

                    this.swipe.pointerId =
                        event.pointerId;

                    this.swipe.startX =
                        event.clientX;

                    this.swipe.startY =
                        event.clientY;

                    this.swipe.startTime =
                        performance.now();
                },
                { passive: true }
            );

            this.listen(
                section,
                "pointerup",
                (event) => {

                    if (
                        !this.swipe.active ||
                        event.pointerId !==
                            this.swipe.pointerId
                    ) {
                        return;
                    }

                    const differenceX =
                        event.clientX -
                        this.swipe.startX;

                    const differenceY =
                        event.clientY -
                        this.swipe.startY;

                    const elapsed =
                        performance.now() -
                        this.swipe.startTime;

                    this.swipe.active = false;

                    if (
                        elapsed > 700 ||
                        Math.abs(differenceX) < 55 ||
                        Math.abs(differenceX) <
                            Math.abs(differenceY) * 1.5
                    ) {
                        return;
                    }

                    const current =
                        this.visualizer.getMode();

                    const next = differenceX < 0
                        ? (current + 1) % 4
                        : (current + 3) % 4;

                    this.setVisualizerMode(next);
                },
                { passive: true }
            );

            this.listen(
                section,
                "pointercancel",
                () => {

                    this.swipe.active = false;
                },
                { passive: true }
            );
        }

        /* ====================================================
           THEME
        ==================================================== */

        toggleTheme() {

            const themes = [
                "dark",
                "light",
                "universe"
            ];

            const currentIndex = themes.indexOf(
                this.theme
            );

            this.applyTheme(
                themes[(currentIndex + 1) % themes.length]
            );
        }

        applyTheme(theme, save = true) {

            const requestedTheme =
                typeof theme === "string"
                    ? theme
                    : theme
                        ? "light"
                        : "dark";

            this.theme = [
                "dark",
                "light",
                "universe"
            ].includes(requestedTheme)
                ? requestedTheme
                : "dark";

            this.lightTheme = this.theme === "light";

            this.universeTheme =
                this.theme === "universe";

            document.body.classList.toggle(
                "light-theme",
                this.lightTheme
            );

            document.body.classList.toggle(
                "universe-theme",
                this.universeTheme
            );

            document.documentElement.style.colorScheme =
                this.lightTheme
                    ? "light"
                    : "dark";

            const themeColor =
                document.querySelector(
                    'meta[name="theme-color"]'
                );

            if (themeColor) {

                themeColor.setAttribute(
                    "content",
                    this.lightTheme
                        ? "#f0edfa"
                        : this.universeTheme
                            ? "#02040b"
                            : "#000000"
                );
            }

            setPressed(
                this.el.btnThemeToggle,
                this.theme !== "dark"
            );

            setLabel(
                this.el.btnThemeToggle,
                this.lightTheme
                    ? "Switch to Universe theme"
                    : this.universeTheme
                        ? "Switch to dark theme"
                        : "Switch to light theme"
            );

            this.visualizer?.setTheme?.(
                this.theme
            );

            this.scene?.setTheme?.(
                this.theme
            );

            this.updateUniverseMotion();

            if (!this.engine?.isPlaying) {

                this.visualizer?.renderIdle?.();
            }

            if (save) {
                this.scheduleSave();
            }
        }

        /* ====================================================
           FULLSCREEN
        ==================================================== */

        async toggleFullscreen() {

            if (this.fullscreen) {

                await this.exitFullscreen();

            } else {

                await this.enterFullscreen();
            }
        }

        async enterFullscreen() {

            const section =
                this.el.visualizerSection;

            if (
                !section ||
                this.activeModal
            ) {
                return;
            }

            const request =
                section.requestFullscreen ||
                section.webkitRequestFullscreen;

            if (request) {

                try {

                    await Promise.resolve(
                        request.call(section)
                    );

                    if (
                        document.fullscreenElement ===
                            section ||
                        document.webkitFullscreenElement ===
                            section
                    ) {

                        this.fullscreenFallback = false;

                        this.setFullscreenState(true);

                        return;
                    }

                } catch (error) {

                    console.debug(
                        "[PeRit] Using CSS fullscreen.",
                        error
                    );
                }
            }

            /*
             * CSS fullscreen fallback for browsers that
             * restrict fullscreen on ordinary elements.
             */

            this.fullscreenFallback = true;

            this.previousBodyOverflow =
                document.body.style.overflow;

            document.body.style.overflow =
                "hidden";

            this.setFullscreenState(true);
        }

        async exitFullscreen() {

            const nativeElement =
                document.fullscreenElement ||
                document.webkitFullscreenElement;

            if (nativeElement) {

                const exit =
                    document.exitFullscreen ||
                    document.webkitExitFullscreen;

                if (exit) {

                    try {

                        await Promise.resolve(
                            exit.call(document)
                        );

                    } catch (error) {

                        console.warn(
                            "[PeRit] Fullscreen exit failed:",
                            error
                        );
                    }
                }
            }

            if (this.fullscreenFallback) {

                document.body.style.overflow =
                    this.previousBodyOverflow;
            }

            this.fullscreenFallback = false;

            this.setFullscreenState(false);
        }

        handleFullscreenChange() {

            const element =
                document.fullscreenElement ||
                document.webkitFullscreenElement;

            if (
                element ===
                this.el.visualizerSection
            ) {

                this.fullscreenFallback = false;

                this.setFullscreenState(true);

            } else if (
                !this.fullscreenFallback
            ) {

                this.setFullscreenState(false);
            }
        }

        setFullscreenState(enabled) {

            this.fullscreen = Boolean(enabled);

            const section =
                this.el.visualizerSection;

            section?.classList.toggle(
                "fullscreen",
                this.fullscreen
            );

            document.body.classList.toggle(
                "visualizer-fullscreen",
                this.fullscreen
            );

            setIcon(
                this.el.btnFullscreen,
                this.fullscreen
                    ? "minimize"
                    : "fullscreen"
            );

            setLabel(
                this.el.btnFullscreen,
                this.fullscreen
                    ? "Exit fullscreen"
                    : "Enter fullscreen"
            );

            setPressed(
                this.el.btnFullscreen,
                this.fullscreen
            );

            if (this.fullscreen) {

                this.showFullscreenControls();

            } else {

                window.clearTimeout(
                    this.fullscreenTimer
                );

                section?.classList.remove(
                    "hide-cursor"
                );

                this.el.pillNavOverlay?.classList.remove(
                    "visible"
                );
            }

            window.requestAnimationFrame(() => {

                if (!this.destroyed) {

                    this.visualizer?.resize?.();

                    if (!this.engine.isPlaying) {

                        this.visualizer
                            ?.renderIdle?.();
                    }
                }
            });
        }

        showFullscreenControls() {

            if (!this.fullscreen) {
                return;
            }

            const section =
                this.el.visualizerSection;

            section?.classList.remove(
                "hide-cursor"
            );

            this.el.pillNavOverlay?.classList.add(
                "visible"
            );

            window.clearTimeout(
                this.fullscreenTimer
            );

            this.fullscreenTimer =
                window.setTimeout(() => {

                    if (!this.fullscreen) {
                        return;
                    }

                    section?.classList.add(
                        "hide-cursor"
                    );

                    this.el.pillNavOverlay
                        ?.classList.remove(
                            "visible"
                        );

                }, CONFIG.fullscreenTimeout);
        }

        /* ====================================================
           DRAG AND DROP
        ==================================================== */

        bindDragAndDrop() {

            const hasFiles = (event) => {

                const types =
                    event.dataTransfer?.types;

                return Boolean(
                    types &&
                    Array.from(types).includes(
                        "Files"
                    )
                );
            };

            this.listen(
                window,
                "dragenter",
                (event) => {

                    if (!hasFiles(event)) {
                        return;
                    }

                    event.preventDefault();

                    this.dragDepth++;

                    if (!this.exporting) {

                        this.el.dropOverlay
                            ?.classList.add(
                                "active"
                            );
                    }
                }
            );

            this.listen(
                window,
                "dragover",
                (event) => {

                    if (!hasFiles(event)) {
                        return;
                    }

                    event.preventDefault();

                    if (event.dataTransfer) {

                        event.dataTransfer.dropEffect =
                            this.exporting
                                ? "none"
                                : "copy";
                    }
                }
            );

            this.listen(
                window,
                "dragleave",
                (event) => {

                    if (
                        !hasFiles(event) &&
                        this.dragDepth === 0
                    ) {
                        return;
                    }

                    this.dragDepth = Math.max(
                        0,
                        this.dragDepth - 1
                    );

                    if (this.dragDepth === 0) {

                        this.resetDragOverlay();
                    }
                }
            );

            this.listen(
                window,
                "drop",
                (event) => {

                    const files = Array.from(
                        event.dataTransfer?.files ||
                        []
                    );

                    if (
                        !files.length &&
                        !hasFiles(event)
                    ) {
                        return;
                    }

                    event.preventDefault();

                    this.resetDragOverlay();

                    if (this.exporting) {

                        this.toast(
                            "Finish the current export first.",
                            "warning"
                        );

                        return;
                    }

                    if (files.length) {

                        this.addFiles(files);
                    }
                }
            );
        }

        resetDragOverlay() {

            this.dragDepth = 0;

            this.el.dropOverlay?.classList.remove(
                "active"
            );
        }

        /* ====================================================
           EXPORT DIALOG
        ==================================================== */

        async openExportModal() {

            if (
                !this.engine.buffer ||
                this.loading ||
                this.exporting
            ) {

                this.toast(
                    "Load an audio file before exporting.",
                    "warning"
                );

                return;
            }

            if (this.fullscreen) {

                await this.exitFullscreen();
            }

            const info =
                this.engine.getExportInfo();

            if (!info) {

                this.toast(
                    "Unable to prepare export.",
                    "error"
                );

                return;
            }

            setText(
                this.el.exportSampleRate,
                formatSampleRate(
                    info.sampleRate
                ) +
                " · " +
                info.bitDepth +
                "-bit stereo"
            );

            setText(
                this.el.exportSize,
                formatFileSize(info.bytes)
            );

            this.setExportProgress(
                0,
                "Ready to export",
                false
            );

            setDisabled(
                this.el.btnStartExport,
                false
            );

            setLabel(
                this.el.btnCloseExport,
                "Close export dialog"
            );

            this.openModal(
                this.el.exportModal
            );

            if (
                info.sizeMB >
                CONFIG.exportWarningSizeMB
            ) {

                this.toast(
                    "Large WAV export. " +
                    "Your device may need substantial " +
                    "available memory.",
                    "warning",
                    6000
                );
            }
        }

        setExportProgress(
            fraction,
            message,
            indeterminate = false
        ) {

            const progress = clamp(
                finite(fraction),
                0,
                1
            );

            const percentage =
                Math.round(progress * 100);

            if (this.el.exportBar) {

                this.el.exportBar.style.width =
                    percentage + "%";
            }

            const container =
                this.el.exportProgress;

            if (container) {

                container.classList.toggle(
                    "indeterminate",
                    indeterminate
                );

                if (indeterminate) {

                    container.removeAttribute(
                        "aria-valuenow"
                    );

                } else {

                    container.setAttribute(
                        "aria-valuenow",
                        String(percentage)
                    );
                }

                container.setAttribute(
                    "aria-valuetext",
                    message
                );
            }

            setText(
                this.el.exportStatusText ||
                    this.el.exportStatus,
                message
            );

            const exportProcessing =
                indeterminate || (
                    progress < 1 &&
                    !/ready|cancelled|failed/i.test(message)
                );

            this.el.exportStatus?.classList.toggle(
                "processing",
                exportProcessing
            );
        }

        /* ====================================================
           EXPORT PROCESSED WAV
        ==================================================== */

        async startExport() {

            if (
                this.exporting ||
                this.loading ||
                !this.engine.buffer
            ) {
                return;
            }

            const track =
                this.getCurrentTrack();

            if (!track) {
                return;
            }

            const session =
                ++this.exportSession;

            this.exporting = true;

            this.exportCancelRequested = false;

            /*
             * Pause playback to reduce simultaneous audio
             * processing and memory pressure during export.
             */

            if (
                this.engine.isPlaying ||
                this.playPending
            ) {

                this.pause();
            }

            this.updateControlAvailability();

            this.updatePlaylist();

            setDisabled(
                this.el.btnStartExport,
                true
            );

            setLabel(
                this.el.btnCloseExport,
                "Cancel export"
            );

            this.setStatus(
                "Exporting audio…",
                "processing"
            );

            this.showActionLoader(
                "Exporting audio…"
            );

            this.setExportProgress(
                0,
                "Preparing audio…",
                false
            );

            try {

                const blob =
                    await this.engine.exportToWAV(

                        (fraction, stage) => {

                            if (
                                session !==
                                    this.exportSession ||
                                this.destroyed ||
                                this.exportCancelRequested
                            ) {
                                return;
                            }

                            const progress = clamp(
                                finite(fraction),
                                0,
                                1
                            );

                            switch (stage) {

                                case "preparing":

                                    this.setExportProgress(
                                        progress,
                                        "Preparing audio…",
                                        false
                                    );

                                    break;

                                case "rendering":

                                    /*
                                     * OfflineAudioContext
                                     * does not expose reliable
                                     * incremental progress.
                                     */

                                    this.setExportProgress(
                                        progress,
                                        "Rendering enhancements…",
                                        true
                                    );

                                    break;

                                case "encoding":

                                    this.setExportProgress(
                                        progress,
                                        "Encoding WAV… " +
                                        Math.round(
                                            progress * 100
                                        ) +
                                        "%",
                                        false
                                    );

                                    break;

                                case "complete":

                                    this.setExportProgress(
                                        1,
                                        "Preparing download…",
                                        false
                                    );

                                    break;

                                default:

                                    this.setExportProgress(
                                        progress,
                                        "Processing audio…",
                                        false
                                    );
                            }
                        },

                        {
                            dither: true
                        }
                    );

                if (
                    this.destroyed ||
                    session !== this.exportSession ||
                    this.exportCancelRequested
                ) {

                    this.setExportProgress(
                        0,
                        "Export cancelled",
                        false
                    );

                    this.setStatus(
                        "Export cancelled",
                        "ready"
                    );

                    this.hideActionLoader();

                    return;
                }

                if (
                    !(blob instanceof Blob) ||
                    blob.size <= 44
                ) {

                    throw new Error(
                        "The generated WAV file is empty."
                    );
                }

                const filename =
                    sanitizeFilename(
                        track.title
                    ) +
                    " - PeRit.wav";

                this.downloadBlob(
                    blob,
                    filename
                );

                this.setExportProgress(
                    1,
                    "WAV ready · " +
                    formatFileSize(blob.size),
                    false
                );

                this.setStatus(
                    "Export complete",
                    "ready"
                );

                this.hideActionLoader();

                this.toast(
                    "WAV generated. Download requested.",
                    "success",
                    4500
                );

            } catch (error) {

                if (
                    isAbortError(error) ||
                    this.exportCancelRequested
                ) {

                    this.setExportProgress(
                        0,
                        "Export cancelled",
                        false
                    );

                    this.setStatus(
                        "Export cancelled",
                        "ready"
                    );

                    this.hideActionLoader();

                    this.toast(
                        "Export cancelled",
                        "info"
                    );

                } else {

                    console.error(
                        "[PeRit] Export failed:",
                        error
                    );

                    this.setExportProgress(
                        0,
                        "Export failed",
                        false
                    );

                    this.setStatus(
                        "Export failed",
                        "error"
                    );

                    this.hideActionLoader();

                    this.toast(
                        "Unable to export WAV. " +
                        "Try a shorter track or free " +
                        "some device memory.",
                        "error",
                        6000
                    );
                }

            } finally {

                if (
                    session === this.exportSession
                ) {

                    this.exporting = false;

                    this.exportCancelRequested = false;

                    this.updateControlAvailability();

                    this.updatePlaylist();

                    setDisabled(
                        this.el.btnStartExport,
                        false
                    );

                    setLabel(
                        this.el.btnCloseExport,
                        "Close export dialog"
                    );
                }
            }
        }

        cancelExport() {

            if (
                !this.exporting ||
                this.exportCancelRequested
            ) {
                return;
            }

            this.exportCancelRequested = true;

            this.engine.cancelExport?.();

            this.setExportProgress(
                0,
                "Cancelling… Waiting for the current " +
                "processing stage to finish.",
                true
            );

            this.setStatus(
                "Cancelling export…",
                "processing"
            );
        }

        downloadBlob(blob, filename) {

            const url =
                URL.createObjectURL(blob);

            this.exportURLs.add(url);

            const anchor =
                document.createElement("a");

            anchor.href = url;

            anchor.download = filename;

            anchor.style.display = "none";

            document.body.appendChild(
                anchor
            );

            anchor.click();

            anchor.remove();

            /*
             * Allow the browser time to consume the file
             * before releasing the temporary object URL.
             */

            window.setTimeout(() => {

                if (this.exportURLs.has(url)) {

                    URL.revokeObjectURL(url);

                    this.exportURLs.delete(url);
                }

            }, 60000);
        }

        /* ====================================================
           MODAL MANAGEMENT
        ==================================================== */

        async openShortcuts() {

            if (this.exporting) {
                return;
            }

            if (this.fullscreen) {

                await this.exitFullscreen();
            }

            this.openModal(
                this.el.shortcutsModal
            );
        }

        openModal(modal) {

            if (!modal) {
                return;
            }

            if (this.activeModal) {

                this.closeModal();
            }

            this.previousFocus =
                document.activeElement;

            this.activeModal = modal;

            modal.hidden = false;

            modal.classList.add("open");

            modal.setAttribute(
                "aria-hidden",
                "false"
            );

            document.body.classList.add(
                "modal-open"
            );

            window.requestAnimationFrame(() => {

                if (
                    this.activeModal !== modal ||
                    this.destroyed
                ) {
                    return;
                }

                const firstFocusable =
                    modal.querySelector(
                        "button:not([disabled]), " +
                        "[tabindex='0']"
                    );

                if (firstFocusable) {

                    firstFocusable.focus();

                } else {

                    modal.focus();
                }
            });
        }

        closeModal() {

            if (
                !this.activeModal ||
                this.exporting
            ) {
                return;
            }

            const modal =
                this.activeModal;

            modal.classList.remove("open");

            modal.setAttribute(
                "aria-hidden",
                "true"
            );

            document.body.classList.remove(
                "modal-open"
            );

            this.activeModal = null;

            if (
                this.previousFocus &&
                document.contains(
                    this.previousFocus
                )
            ) {

                this.previousFocus.focus?.();
            }

            this.previousFocus = null;
        }

        trapModalFocus(event) {

            if (!this.activeModal) {
                return;
            }

            const focusable = Array.from(

                this.activeModal.querySelectorAll(
                    "button:not([disabled]), " +
                    "a[href], input:not([disabled]), " +
                    "select:not([disabled]), " +
                    "textarea:not([disabled]), " +
                    "[tabindex]:not([tabindex='-1'])"
                )

            ).filter((element) => {

                return (
                    !element.hidden &&
                    element.getClientRects().length > 0
                );
            });

            if (!focusable.length) {

                event.preventDefault();

                this.activeModal.focus();

                return;
            }

            const first = focusable[0];

            const last =
                focusable[focusable.length - 1];

            if (
                event.shiftKey &&
                document.activeElement === first
            ) {

                event.preventDefault();

                last.focus();

            } else if (
                !event.shiftKey &&
                document.activeElement === last
            ) {

                event.preventDefault();

                first.focus();

            } else if (
                !this.activeModal.contains(
                    document.activeElement
                )
            ) {

                event.preventDefault();

                first.focus();
            }
        }

        /* ====================================================
           KEYBOARD SHORTCUTS
        ==================================================== */

        handleKeyboard(event) {

            if (
                event.defaultPrevented ||
                event.isComposing ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey
            ) {
                return;
            }

            const key = event.key;

            const lower = key.toLowerCase();

            if (key === "Escape") {

                if (this.exporting) {

                    event.preventDefault();

                    this.cancelExport();

                    return;
                }

                if (this.activeModal) {

                    event.preventDefault();

                    this.closeModal();

                    return;
                }

                if (this.fullscreen) {

                    event.preventDefault();

                    this.exitFullscreen();
                }

                return;
            }

            if (this.activeModal) {

                if (key === "Tab") {

                    this.trapModalFocus(event);
                }

                return;
            }

            if (
                this.exporting ||
                isEditableTarget(event.target)
            ) {
                return;
            }

            if (
                key === " " &&
                isInteractiveTarget(event.target)
            ) {
                return;
            }

            const repeatable = [
                "ArrowLeft",
                "ArrowRight",
                "ArrowUp",
                "ArrowDown"
            ];

            if (
                event.repeat &&
                !repeatable.includes(key)
            ) {
                return;
            }

            switch (lower) {

                case " ":

                case "spacebar":

                    event.preventDefault();

                    this.togglePlayback();

                    break;

                case "arrowleft":

                    event.preventDefault();

                    this.seekBy(
                        -CONFIG.seekStep
                    );

                    break;

                case "arrowright":

                    event.preventDefault();

                    this.seekBy(
                        CONFIG.seekStep
                    );

                    break;

                case "arrowup":

                    event.preventDefault();

                    this.setVolume(
                        this.engine
                            .getSettings().volume +
                        CONFIG.volumeStep
                    );

                    break;

                case "arrowdown":

                    event.preventDefault();

                    this.setVolume(
                        this.engine
                            .getSettings().volume -
                        CONFIG.volumeStep
                    );

                    break;

                case "m":

                    event.preventDefault();

                    this.toggleMute();

                    break;

                case "n":

                    event.preventDefault();

                    this.nextTrack(false);

                    break;

                case "p":

                    event.preventDefault();

                    this.previousTrack();

                    break;

                case "l":

                    event.preventDefault();

                    this.cycleRepeatMode();

                    break;

                case "s":

                    event.preventDefault();

                    this.toggleShuffle();

                    break;

                case "a":

                    event.preventDefault();

                    this.toggleAB();

                    break;

                case "1":

                case "2":

                case "3":

                case "4":

                    event.preventDefault();

                    this.applyPreset(
                        PRESET_KEYS[
                            Number(key) - 1
                        ]
                    );

                    break;

                case "f":

                    event.preventDefault();

                    this.toggleFullscreen();

                    break;

                case "?":

                    event.preventDefault();

                    this.openShortcuts();

                    break;

                default:

                    break;
            }
        }

        /* ====================================================
           SETTINGS STORAGE
        ==================================================== */

        scheduleSave() {

            if (
                !this.storageAvailable ||
                this.destroyed
            ) {
                return;
            }

            window.clearTimeout(
                this.settingsTimer
            );

            this.settingsTimer =
                window.setTimeout(() => {

                    this.saveSettings();

                }, CONFIG.settingsSaveDelay);
        }

        saveSettings() {

            if (
                !this.engine ||
                !this.storageAvailable
            ) {
                return;
            }

            try {

                const settings = {

                    version: CONFIG.version,

                    audio:
                        this.engine.getSettings(),

                    preset:
                        this.activePreset,

                    theme:
                        this.theme,

                    lightTheme:
                        this.lightTheme,

                    shuffle:
                        this.shuffleEnabled,

                    repeat:
                        this.repeatMode,

                    advancedOpen:
                        this.advancedOpen,

                    visualizerMode:
                        this.visualizer
                            ?.getMode?.() ?? 0
                };

                localStorage.setItem(
                    CONFIG.storageKey,
                    JSON.stringify(settings)
                );

            } catch (error) {

                this.storageAvailable = false;

                console.warn(
                    "[PeRit] Settings storage unavailable:",
                    error
                );
            }
        }

        restoreSettings() {

            this.savedVisualizerMode = 0;

            try {

                const raw = localStorage.getItem(
                    CONFIG.storageKey
                );

                if (!raw) {
                    return;
                }

                const saved = JSON.parse(raw);

                if (
                    !saved ||
                    typeof saved !== "object" ||
                    Array.isArray(saved)
                ) {
                    return;
                }

                if (
                    saved.audio &&
                    typeof saved.audio === "object" &&
                    !Array.isArray(saved.audio)
                ) {

                    const audio =
                        this.sanitizeSavedAudio(
                            saved.audio
                        );

                    this.engine.applySettings(
                        audio,
                        true
                    );
                }

                this.theme = [
                    "dark",
                    "light",
                    "universe"
                ].includes(saved.theme)
                    ? saved.theme
                    : saved.lightTheme === true
                        ? "light"
                        : "dark";

                this.lightTheme =
                    this.theme === "light";

                this.universeTheme =
                    this.theme === "universe";

                this.shuffleEnabled =
                    saved.shuffle === true;

                this.advancedOpen =
                    saved.advancedOpen === true;

                if (
                    REPEAT_MODES.includes(
                        saved.repeat
                    )
                ) {

                    this.repeatMode =
                        saved.repeat;
                }

                if (
                    PRESET_KEYS.includes(
                        saved.preset
                    ) ||
                    saved.preset === "custom"
                ) {

                    this.activePreset =
                        saved.preset;

                } else {

                    this.activePreset =
                        "custom";
                }

                this.savedVisualizerMode =
                    clamp(
                        finite(
                            Number(
                                saved.visualizerMode
                            )
                        ),
                        0,
                        3
                    );

            } catch (error) {

                console.warn(
                    "[PeRit] Saved settings ignored:",
                    error
                );
            }
        }

        sanitizeSavedAudio(saved) {

            const result = {};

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

            booleanKeys.forEach((key) => {

                if (
                    typeof saved[key] ===
                    "boolean"
                ) {

                    result[key] = saved[key];
                }
            });

            const numericRanges = {

                volume: [0, 2],

                playbackRate: [0.5, 2],

                reverbMix: [0, 100],

                stereoWidth: [0, 200],

                compressorThreshold: [-100, 0],

                compressorRatio: [1, 20],

                compressorAttack: [0, 1],

                compressorRelease: [0, 1],

                limiterCeiling: [-20, 0],

                bassStrength: [0, 2],

                clarityStrength: [0, 2],

                spatialStrength: [0, 2]
            };

            Object.entries(
                numericRanges
            ).forEach(([key, range]) => {

                if (
                    Number.isFinite(saved[key])
                ) {

                    result[key] = clamp(
                        saved[key],
                        range[0],
                        range[1]
                    );
                }
            });

            if (
                Array.isArray(saved.eq) &&
                saved.eq.length === 3 &&
                saved.eq.every(
                    (value) =>
                        Number.isFinite(value)
                )
            ) {

                result.eq = saved.eq.map(
                    (value) =>
                        clamp(value, -20, 20)
                );
            }

            if (
                PRESET_KEYS.includes(
                    saved.preset
                ) ||
                saved.preset === "custom"
            ) {

                result.preset =
                    saved.preset;
            }

            return result;
        }

        /* ====================================================
           STATUS DISPLAY
        ==================================================== */

        setStatus(message, type = "ready") {

            const status =
                this.el.status;

            if (!status) {
                return;
            }

            status.classList.remove(
                "ready",
                "processing",
                "error"
            );

            status.classList.add(
                ["ready", "processing", "error"]
                    .includes(type)
                    ? type
                    : "ready"
            );

            setText(
                this.el.statusText || status,
                message
            );
        }

        /* ====================================================
           TOAST NOTIFICATIONS
        ==================================================== */

        toast(
            message,
            type = "info",
            duration = CONFIG.toastDuration
        ) {

            const container =
                this.el.toastContainer;

            if (!container) {

                console.info(
                    "[PeRit] " + message
                );

                return;
            }

            while (
                container.children.length >=
                CONFIG.maximumToasts
            ) {

                container.firstElementChild
                    ?.remove();
            }

            const notification =
                document.createElement("div");

            const allowedTypes = [
                "info",
                "success",
                "warning",
                "error"
            ];

            const toastType =
                allowedTypes.includes(type)
                    ? type
                    : "info";

            notification.className =
                "toast " + toastType;

            notification.setAttribute(
                "role",
                toastType === "error"
                    ? "alert"
                    : "status"
            );

            notification.textContent =
                String(message);

            container.appendChild(
                notification
            );

            window.requestAnimationFrame(() => {

                if (
                    notification.isConnected
                ) {

                    notification.classList.add(
                        "show"
                    );
                }
            });

            const timer = window.setTimeout(() => {

                this.toastTimers.delete(timer);

                notification.classList.remove(
                    "show"
                );

                const removalTimer =
                    window.setTimeout(() => {

                        notification.remove();

                        this.toastTimers.delete(
                            removalTimer
                        );

                    }, 320);

                this.toastTimers.add(
                    removalTimer
                );

            }, duration);

            this.toastTimers.add(timer);
        }

        /* ====================================================
           BROWSER LIFECYCLE
        ==================================================== */

        handleVisibilityChange() {

            if (document.hidden) {

                this.stopUILoop();

                this.saveSettings();

                return;
            }

            this.updateProgress(true);

            this.updatePlaybackUI();

            if (this.engine?.isPlaying) {

                this.startUILoop();

                this.visualizer?.start?.();

            } else {

                this.updateMeters(true);

                this.visualizer?.renderIdle?.();
            }
        }

        handleResize() {

            window.clearTimeout(
                this.resizeTimer
            );

            this.resizeTimer =
                window.setTimeout(() => {

                    if (this.destroyed) {
                        return;
                    }

                    this.visualizer?.resize?.();

                    if (!this.engine?.isPlaying) {

                        this.visualizer
                            ?.renderIdle?.();
                    }

                }, 120);
        }

        /* ====================================================
           PROGRESSIVE WEB APP CONNECTION
        ==================================================== */

        initializePWA() {

            /*
             * Attach the manifest without requiring changes
             * to the already completed index.html file.
             */

            let manifest =
                document.querySelector(
                    'link[rel="manifest"]'
                );

            if (!manifest) {

                manifest =
                    document.createElement("link");

                manifest.rel = "manifest";

                manifest.href =
                    CONFIG.manifestPath;

                document.head.appendChild(
                    manifest
                );
            }

            if (
                !("serviceWorker" in navigator)
            ) {
                return;
            }

            /*
             * Service workers require a secure context
             * such as HTTPS or localhost.
             */

            const supportedProtocol =
                window.location.protocol === "https:" ||
                window.location.protocol === "http:";

            if (
                !supportedProtocol ||
                !window.isSecureContext
            ) {
                return;
            }

            const register = async () => {

                try {

                    const registration =
                        await navigator.serviceWorker
                            .register(
                                CONFIG.serviceWorkerPath,
                                {
                                    scope: "./"
                                }
                            );

                    this.serviceWorkerRegistration =
                        registration;

                    console.info(
                        "[PeRit] Service worker registered."
                    );

                } catch (error) {

                    /*
                     * Missing or unsupported service workers
                     * must not prevent local audio playback.
                     */

                    console.warn(
                        "[PeRit] Offline support unavailable:",
                        error
                    );
                }
            };

            if (
                document.readyState === "complete"
            ) {

                register();

            } else {

                this.listen(
                    window,
                    "load",
                    register,
                    { once: true }
                );
            }
        }

        /* ====================================================
           PUBLIC APPLICATION INFORMATION
        ==================================================== */

        getState() {

            return {

                name: CONFIG.name,

                version: CONFIG.version,

                initialized: this.initialized,

                playing:
                    Boolean(this.engine?.isPlaying),

                loading: this.loading,

                exporting: this.exporting,

                currentTrack:
                    this.getCurrentTrack()?.name ||
                    null,

                playlistLength:
                    this.playlist.length,

                currentTime:
                    this.engine?.getCurrentTime?.() ||
                    0,

                duration:
                    this.engine?.getDuration?.() ||
                    0,

                repeatMode:
                    this.repeatMode,

                shuffle:
                    this.shuffleEnabled,

                theme:
                    this.theme,

                preset:
                    this.activePreset,

                settings:
                    this.engine?.getSettings?.() ||
                    null,

                visualizerMode:
                    this.visualizer?.getMode?.() ??
                    0,

                visualizerName:
                    this.visualizer
                        ?.getModeName?.() ||
                    null,

                webGLAvailable:
                    Boolean(this.scene?.available),

                fullscreen:
                    this.fullscreen
            };
        }

        /* ====================================================
           APPLICATION CLEANUP
        ==================================================== */

        async destroy() {

            if (this.destroyed) {
                return;
            }

            this.saveSettings();

            this.destroyed = true;

            ++this.loadGeneration;

            ++this.playGeneration;

            ++this.exportSession;

            this.stopUILoop();

            window.clearTimeout(
                this.settingsTimer
            );

            window.clearTimeout(
                this.fullscreenTimer
            );

            window.clearTimeout(
                this.resizeTimer
            );

            this.toastTimers.forEach(
                (timer) => {

                    window.clearTimeout(timer);
                }
            );

            this.toastTimers.clear();

            this.listeners.forEach(
                (removeListener) => {

                    try {

                        removeListener();

                    } catch (error) {

                        /* Continue cleanup. */
                    }
                }
            );

            this.listeners = [];

            this.exportURLs.forEach(
                (url) => {

                    URL.revokeObjectURL(url);
                }
            );

            this.exportURLs.clear();

            this.engine?.cancelLoad?.();

            this.engine?.cancelExport?.();

            if (this.engine) {

                this.engine.onEnded = null;

                this.engine.onPlaybackChange =
                    null;

                this.engine.onStateChange =
                    null;
            }

            if (this.visualizer) {

                this.visualizer.destroy?.();

            } else {

                this.scene?.destroy?.();
            }

            if (this.engine) {

                try {

                    await this.engine.destroy();

                } catch (error) {

                    console.warn(
                        "[PeRit] Audio cleanup warning:",
                        error
                    );
                }
            }

            if (this.fullscreenFallback) {

                document.body.style.overflow =
                    this.previousBodyOverflow;
            }

            this.playlist = [];

            this.engine = null;

            this.visualizer = null;

            this.scene = null;

            this.initialized = false;

            document.body.classList.remove(
                "app-ready",
                "is-playing",
                "modal-open",
                "visualizer-fullscreen"
            );
        }
    }

    /* ========================================================
       GLOBAL APPLICATION EXPORT
    ======================================================== */

    window.PeRitApp = PeRitApp;

    /* ========================================================
       APPLICATION BOOTSTRAP

       Wait until all deferred scripts have loaded. This also
       allows scene.js to be loaded after app.js in index.html.
    ======================================================== */

    function bootPeRit() {

        if (
            window.app instanceof PeRitApp
        ) {
            return;
        }

        const application =
            new PeRitApp();

        window.app = application;

        application.init().catch((error) => {

            console.error(
                "[PeRit] Unexpected startup error:",
                error
            );
        });
    }

    if (document.readyState === "complete") {

        bootPeRit();

    } else {

        document.addEventListener(
            "DOMContentLoaded",
            bootPeRit,
            { once: true }
        );

        /*
         * Also supports dynamically loading this script
         * after DOMContentLoaded has already occurred.
         */

        window.addEventListener(
            "load",
            bootPeRit,
            { once: true }
        );
    }

})();

/* ============================================================
   PERIT_CELESTIAL_PLAYER_V1_2

   PeRit - Celestial Glass
   Version 1.2.0

   Features:
   - Sparse celestial particles
   - AMOLED glass surfaces
   - Document Picture-in-Picture mini player
   - Media Session controls
============================================================ */

(function () {

    "use strict";

    const MINI_PREFERENCE =
        "perit_celestial_pip_enabled";

    const SKY_ID =
        "peritCelestialSky";

    const MINI_BUTTON_ID =
        "btnMiniPlayer";

    const clamp = (
        value,
        minimum,
        maximum
    ) => Math.max(
        minimum,
        Math.min(maximum, value)
    );

    function formatTime(value) {

        const seconds = Math.max(
            0,
            Math.floor(
                Number.isFinite(value)
                    ? value
                    : 0
            )
        );

        const hours =
            Math.floor(seconds / 3600);

        const minutes =
            Math.floor(
                (seconds % 3600) / 60
            );

        const remaining =
            seconds % 60;

        if (hours) {

            return (
                hours +
                ":" +
                String(minutes)
                    .padStart(2, "0") +
                ":" +
                String(remaining)
                    .padStart(2, "0")
            );
        }

        return (
            minutes +
            ":" +
            String(remaining)
                .padStart(2, "0")
        );
    }

    function text(element, value) {

        if (
            element &&
            element.textContent !== String(value)
        ) {

            element.textContent = String(value);
        }
    }

    function listen(
        target,
        type,
        handler,
        options
    ) {

        if (!target) {
            return;
        }

        target.addEventListener(
            type,
            handler,
            options
        );
    }


    /* ========================================================
       CELESTIAL SKY
    ======================================================== */

    class CelestialSky {

        constructor() {

            this.canvas =
                document.createElement("canvas");

            this.canvas.id = SKY_ID;

            this.canvas.setAttribute(
                "aria-hidden",
                "true"
            );

            document.body.prepend(
                this.canvas
            );

            this.context =
                this.canvas.getContext(
                    "2d",
                    {
                        alpha: true
                    }
                );

            this.width = 1;

            this.height = 1;

            this.dpr = 1;

            this.particles = [];

            this.sprites = [];

            this.animation = null;

            this.lastFrame = 0;

            this.time = 0;

            this.resizeTimer = null;

            this.motionQuery =
                window.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                );

            this.tick =
                this.tick.bind(this);

            this.resize =
                this.resize.bind(this);

            this.refresh =
                this.refresh.bind(this);

            if (!this.context) {
                return;
            }

            this.createSprites();

            this.resize();

            this.observe();

            this.refresh();
        }

        isDark() {

            return !document.body
                .classList.contains(
                    "light-theme"
                );
        }

        createSprites() {

            const colors = [

                [241, 244, 255],

                [205, 218, 255],

                [221, 207, 255]
            ];

            this.sprites = colors.map(
                (color) => {

                    const sprite =
                        document.createElement(
                            "canvas"
                        );

                    sprite.width = 64;

                    sprite.height = 64;

                    const ctx =
                        sprite.getContext("2d");

                    if (!ctx) {
                        return null;
                    }

                    const gradient =
                        ctx.createRadialGradient(
                            32,
                            32,
                            0,
                            32,
                            32,
                            32
                        );

                    const rgb =
                        color.join(",");

                    gradient.addColorStop(
                        0,
                        "rgba(" + rgb + ",1)"
                    );

                    gradient.addColorStop(
                        0.09,
                        "rgba(" + rgb + ",0.95)"
                    );

                    gradient.addColorStop(
                        0.17,
                        "rgba(" + rgb + ",0.52)"
                    );

                    gradient.addColorStop(
                        0.30,
                        "rgba(" + rgb + ",0.17)"
                    );

                    gradient.addColorStop(
                        0.58,
                        "rgba(" + rgb + ",0.055)"
                    );

                    gradient.addColorStop(
                        1,
                        "rgba(" + rgb + ",0)"
                    );

                    ctx.fillStyle =
                        gradient;

                    ctx.fillRect(
                        0,
                        0,
                        64,
                        64
                    );

                    return sprite;
                }
            );
        }

        createParticle() {

            const random =
                Math.random();

            let radius;

            if (random < 0.68) {

                radius =
                    0.45 +
                    Math.random() * 0.43;

            } else if (random < 0.94) {

                radius =
                    0.88 +
                    Math.random() * 0.55;

            } else {

                radius =
                    1.4 +
                    Math.random() * 0.62;
            }

            return {

                x:
                    Math.random() *
                    this.width,

                y:
                    Math.random() *
                    this.height,

                radius,

                velocityX:
                    (Math.random() - 0.5) *
                    4.2,

                velocityY:
                    -0.55 -
                    Math.random() * 2.7,

                phase:
                    Math.random() *
                    Math.PI * 2,

                speed:
                    0.20 +
                    Math.random() * 0.47,

                brightness:
                    0.34 +
                    Math.random() * 0.46,

                sprite:
                    Math.random() < 0.65
                        ? 0
                        : Math.random() < 0.5
                            ? 1
                            : 2
            };
        }

        resize() {

            if (!this.context) {
                return;
            }

            const oldWidth =
                this.width;

            const oldHeight =
                this.height;

            this.width = Math.max(
                1,
                window.innerWidth
            );

            this.height = Math.max(
                1,
                window.innerHeight
            );

            this.dpr = Math.min(
                window.devicePixelRatio || 1,
                1.5
            );

            this.canvas.width =
                Math.round(
                    this.width *
                    this.dpr
                );

            this.canvas.height =
                Math.round(
                    this.height *
                    this.dpr
                );

            this.context.setTransform(
                this.dpr,
                0,
                0,
                this.dpr,
                0,
                0
            );

            /*
             * Scale particle count with screen area.
             * Keep the atmosphere intentionally sparse.
             */

            const mobile =
                this.width <= 768;

            const count = clamp(

                Math.round(
                    this.width *
                    this.height /
                    (mobile ? 18000 : 30000)
                ),

                mobile ? 15 : 24,

                mobile ? 28 : 66
            );

            this.particles.forEach(
                (particle) => {

                    particle.x *=
                        this.width /
                        oldWidth;

                    particle.y *=
                        this.height /
                        oldHeight;
                }
            );

            while (
                this.particles.length < count
            ) {

                this.particles.push(
                    this.createParticle()
                );
            }

            if (
                this.particles.length > count
            ) {

                this.particles.length =
                    count;
            }

            if (this.isDark()) {
                this.draw(0);
            }
        }

        observe() {

            listen(
                window,
                "resize",
                () => {

                    clearTimeout(
                        this.resizeTimer
                    );

                    this.resizeTimer =
                        setTimeout(
                            this.resize,
                            150
                        );
                },
                { passive: true }
            );

            listen(
                document,
                "visibilitychange",
                this.refresh
            );

            listen(
                document,
                "fullscreenchange",
                this.refresh
            );

            if (
                this.motionQuery.addEventListener
            ) {

                this.motionQuery.addEventListener(
                    "change",
                    this.refresh
                );
            }

            let previousDark =
                this.isDark();

            this.themeObserver =
                new MutationObserver(() => {

                    const dark =
                        this.isDark();

                    if (
                        dark !== previousDark
                    ) {

                        previousDark = dark;

                        this.refresh();
                    }
                });

            this.themeObserver.observe(
                document.body,
                {
                    attributes: true,
                    attributeFilter: [
                        "class"
                    ]
                }
            );
        }

        refresh() {

            if (!this.context) {
                return;
            }

            this.stop();

            if (
                !this.isDark() ||
                document.hidden ||
                document.fullscreenElement
            ) {

                return;
            }

            this.draw(0);

            if (
                !this.motionQuery.matches
            ) {

                this.animation =
                    requestAnimationFrame(
                        this.tick
                    );
            }
        }

        stop() {

            if (this.animation !== null) {

                cancelAnimationFrame(
                    this.animation
                );

                this.animation = null;
            }

            this.lastFrame = 0;
        }

        tick(timestamp) {

            this.animation = null;

            if (
                document.hidden ||
                !this.isDark() ||
                this.motionQuery.matches
            ) {

                return;
            }

            /*
             * Ambient particles do not need 60 FPS.
             */

            const interval =
                this.width <= 768
                    ? 1000 / 18
                    : 1000 / 24;

            if (
                !this.lastFrame ||
                timestamp -
                    this.lastFrame >= interval
            ) {

                const delta =
                    this.lastFrame
                        ? Math.min(
                            (
                                timestamp -
                                this.lastFrame
                            ) / 1000,
                            0.12
                        )
                        : 0;

                this.lastFrame =
                    timestamp;

                this.time += delta;

                this.draw(delta);
            }

            this.animation =
                requestAnimationFrame(
                    this.tick
                );
        }

        draw(delta) {

            const ctx =
                this.context;

            ctx.clearRect(
                0,
                0,
                this.width,
                this.height
            );

            for (
                let i = 0;
                i < this.particles.length;
                i++
            ) {

                const p =
                    this.particles[i];

                p.x += (

                    p.velocityX +

                    Math.sin(
                        this.time * 0.17 +
                        p.phase
                    ) * 0.5

                ) * delta;

                p.y +=
                    p.velocityY *
                    delta;

                if (p.x < -12) {

                    p.x =
                        this.width + 12;
                }

                if (
                    p.x > this.width + 12
                ) {

                    p.x = -12;
                }

                if (p.y < -12) {

                    p.y =
                        this.height + 12;

                    p.x =
                        Math.random() *
                        this.width;
                }

                const brightness =

                    p.brightness *

                    (
                        0.81 +

                        Math.sin(
                            this.time *
                            p.speed +
                            p.phase
                        ) * 0.19
                    );

                const radius =
                    p.radius;

                const sprite =
                    this.sprites[p.sprite];

                if (sprite) {

                    const size =
                        radius * 13;

                    ctx.globalAlpha =
                        brightness;

                    ctx.drawImage(
                        sprite,
                        p.x - size / 2,
                        p.y - size / 2,
                        size,
                        size
                    );

                } else {

                    ctx.globalAlpha =
                        brightness;

                    ctx.fillStyle =
                        "#e7e7ff";

                    ctx.beginPath();

                    ctx.arc(
                        p.x,
                        p.y,
                        radius,
                        0,
                        Math.PI * 2
                    );

                    ctx.fill();
                }
            }

            ctx.globalAlpha = 1;
        }
    }


    /* ========================================================
       ADD GLASS TO EXISTING CONTROL SURFACES
    ======================================================== */

    function identifyGlassPanels() {

        const references = [

            "eqLow",

            "clarityInput",

            "advancedHeader",

            "volumeSlider",

            "nowPlayingTitle",

            "btnPlay"
        ];

        references.forEach(
            (id) => {

                const element =
                    document.getElementById(id);

                if (!element) {
                    return;
                }

                const panel =
                    element.closest(

                        ".card, .panel, .glass-card, " +

                        ".studio-card, .control-panel, " +

                        ".player-card, .player-panel, " +

                        ".glass-panel, .section-card, " +

                        ".control-card, .eq-card, " +

                        ".processing-panel, " +

                        ".enhancement-card, " +

                        ".settings-card, article"
                    );

                if (
                    !panel ||
                    panel.id ===
                        "visualizerSection"
                ) {
                    return;
                }

                panel.classList.add(
                    "perit-mirror-surface"
                );
            }
        );
    }


    /* ========================================================
       MINI PLAYER ICONS
    ======================================================== */

    const ICONS = {

        mini: `

            <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >

                <rect
                    x="3"
                    y="4"
                    width="18"
                    height="16"
                    rx="3"
                />

                <rect
                    x="11"
                    y="11"
                    width="7"
                    height="6"
                    rx="1.3"
                    fill="currentColor"
                    stroke="none"
                />

                <path d="M6.5 8h4"/>

            </svg>
        `,

        play: `

            <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
            >

                <path
                    d="M7 4.5a1.5 1.5 0 0 1
                    2.3-1.27l11 7.5a1.5
                    1.5 0 0 1 0 2.54l-11
                    7.5A1.5 1.5 0 0 1
                    7 19.5z"
                />

            </svg>
        `,

        pause: `

            <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
            >

                <rect
                    x="5"
                    y="4"
                    width="5"
                    height="16"
                    rx="1.5"
                />

                <rect
                    x="14"
                    y="4"
                    width="5"
                    height="16"
                    rx="1.5"
                />

            </svg>
        `,

        previous: `

            <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
            >

                <rect
                    x="4"
                    y="5"
                    width="3"
                    height="14"
                    rx="1.5"
                />

                <path
                    d="M19 5.5a1 1 0 0
                    0-1.55-.83l-9
                    6.5a1 1 0 0 0 0
                    1.66l9 6.5A1 1
                    0 0 0 19 18.5z"
                />

            </svg>
        `,

        next: `

            <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
            >

                <rect
                    x="17"
                    y="5"
                    width="3"
                    height="14"
                    rx="1.5"
                />

                <path
                    d="M5 5.5a1 1 0 0
                    1 1.55-.83l9
                    6.5a1 1 0 0 1 0
                    1.66l-9 6.5A1 1
                    0 0 1 5 18.5z"
                />

            </svg>
        `
    };


    /* ========================================================
       MINI PLAYER STYLES
    ======================================================== */

    const MINI_CSS = `

        * {

            box-sizing: border-box;

            margin: 0;

            padding: 0;
        }

        :root {

            color-scheme: dark;

            --mini-text: #f5f5fc;

            --mini-muted: #a5a5b8;

            --mini-accent: #d1c5ff;

            --mini-panel: rgba(16,16,22,0.93);

            --mini-border: rgba(255,255,255,0.15);
        }

        html,
        body {

            width: 100%;

            height: 100%;

            overflow: hidden;

            background: #000;

            color: var(--mini-text);

            font-family:
                -apple-system,
                BlinkMacSystemFont,
                "Segoe UI",
                sans-serif;

            -webkit-font-smoothing: antialiased;
        }

        body.light {

            color-scheme: light;

            --mini-text: #282238;

            --mini-muted: #685f7c;

            --mini-accent: #7652ba;

            --mini-panel: rgba(247,245,255,0.96);

            --mini-border: rgba(93,68,145,0.18);

            background: #e9e5f6;
        }

        .mini {

            width: 100%;

            height: 100%;

            display: grid;

            grid-template-rows:
                minmax(0, 1fr)
                auto
                auto;

            gap: 10px;

            padding: 12px;

            background:

                linear-gradient(
                    145deg,
                    rgba(255,255,255,0.085),
                    transparent 36%,
                    rgba(255,255,255,0.016)
                ),

                var(--mini-panel);

            border:
                1px solid var(--mini-border);

            border-radius: 18px;

            box-shadow:

                inset 0 1px 0
                rgba(255,255,255,0.11),

                inset 0 -1px 0
                rgba(255,255,255,0.035);
        }

        .artwork {

            position: relative;

            isolation: isolate;

            min-height: 0;

            overflow: hidden;

            display: flex;

            align-items: center;

            justify-content: center;

            flex-direction: column;

            gap: 8px;

            border-radius: 15px;

            background:

                radial-gradient(
                    ellipse at 50% 43%,
                    rgba(119,95,200,0.21),
                    transparent 61%
                ),

                radial-gradient(
                    ellipse at 20% 0%,
                    rgba(255,255,255,0.07),
                    transparent 48%
                ),

                #050509;

            border:
                1px solid
                rgba(255,255,255,0.13);

            box-shadow:

                inset 0 1px 0
                rgba(255,255,255,0.10),

                inset 0 0 35px
                rgba(0,0,0,0.35);
        }

        .artwork::before {

            content: "";

            position: absolute;

            inset: 0;

            pointer-events: none;

            background:

                linear-gradient(
                    125deg,
                    rgba(255,255,255,0.055),
                    transparent 26%,
                    transparent 59%,
                    rgba(255,255,255,0.026)
                );

            z-index: 2;
        }

        .mini-stars {

            position: absolute;

            inset: 0;

            pointer-events: none;
        }

        .mini-stars i {

            position: absolute;

            display: block;

            background: #e8e6ff;

            border-radius: 50%;

            box-shadow: 0 0 6px #bcb8ff;
        }

        .orb {

            position: relative;

            display: grid;

            place-items: center;

            width: min(48vw, 34vh);

            height: min(48vw, 34vh);

            border-radius: 50%;

            background:

                radial-gradient(
                    ellipse at 28% 19%,
                    rgba(255,255,255,0.78),
                    transparent 12%
                ),

                radial-gradient(
                    ellipse at 34% 30%,
                    #b5a3ec 0%,
                    #7652bc 24%,
                    #392565 54%,
                    #160f2a 74%,
                    #090716 100%
                );

            box-shadow:

                inset 3px 3px 15px
                rgba(255,255,255,0.26),

                inset -6px -9px 22px
                rgba(3,2,12,0.75),

                inset 0 0 13px
                rgba(201,182,255,0.66),

                0 0 34px
                rgba(145,107,235,0.26);
        }

        .orb svg {

            width: 61%;

            height: 61%;

            color: #f3efff;

            filter:
                drop-shadow(
                    0 0 8px
                    rgba(255,255,255,0.28)
                );
        }

        .playing .orb {

            animation:
                miniGravity
                6s
                ease-in-out
                infinite;
        }

        @keyframes miniGravity {

            0%,
            100% {

                transform: translateY(0);
            }

            50% {

                transform: translateY(-4px);
            }
        }

        .brand {

            color: #f1edf9;

            font-weight: 750;

            letter-spacing: -0.055em;

            font-size: clamp(
                15px,
                7vw,
                25px
            );
        }

        .caption {

            color: #afa8c7;

            letter-spacing: 0.19em;

            font-size: clamp(
                6px,
                2.5vw,
                9px
            );

            text-transform: uppercase;
        }

        .information {

            min-width: 0;

            width: 100%;

            padding: 0 4px;
        }

        .song {

            overflow: hidden;

            white-space: nowrap;

            text-overflow: ellipsis;

            text-align: center;

            font-size: 13px;

            font-weight: 650;

            margin-bottom: 8px;

            letter-spacing: -0.02em;
        }

        .time-row {

            display: flex;

            align-items: center;

            gap: 8px;

            min-width: 0;
        }

        .time {

            color: var(--mini-muted);

            font-size: 10px;

            font-variant-numeric: tabular-nums;

            flex-shrink: 0;
        }

        .seek {

            appearance: none;

            -webkit-appearance: none;

            min-width: 0;

            width: 100%;

            height: 18px;

            cursor: pointer;

            background:

                linear-gradient(
                    90deg,

                    #b9acfb 0%,

                    #ddd5ff var(--progress, 0%),

                    rgba(147,137,182,0.24)
                    var(--progress, 0%),

                    rgba(147,137,182,0.24)
                    100%

                ) center / 100% 4px no-repeat;
        }

        .seek::-webkit-slider-thumb {

            appearance: none;

            width: 10px;

            height: 10px;

            border-radius: 50%;

            background: #e8e0ff;

            border: 1px solid #b7a9f5;

            box-shadow:
                0 0 7px
                rgba(188,165,255,0.35);
        }

        .seek::-moz-range-thumb {

            width: 10px;

            height: 10px;

            border-radius: 50%;

            background: #e8e0ff;

            border: 1px solid #b7a9f5;
        }

        .controls {

            display: flex;

            justify-content: center;

            align-items: center;

            gap: clamp(
                12px,
                7vw,
                28px
            );

            padding-bottom: 2px;
        }

        button {

            display: grid;

            place-items: center;

            width: 38px;

            height: 38px;

            border-radius: 50%;

            border:
                1px solid var(--mini-border);

            background:
                linear-gradient(
                    135deg,
                    rgba(255,255,255,0.13),
                    rgba(255,255,255,0.025)
                );

            color: var(--mini-text);

            cursor: pointer;

            transition:
                scale 180ms ease,
                background-color 180ms ease;
        }

        button svg {

            width: 19px;

            height: 19px;
        }

        button:hover {

            background-color:
                rgba(180,160,255,0.14);

            scale: 1.06;
        }

        button:active {

            scale: 0.93;
        }

        button:focus-visible,
        input:focus-visible {

            outline:
                2px solid var(--mini-accent);

            outline-offset: 3px;
        }

        button:disabled,
        input:disabled {

            opacity: 0.38;

            cursor: not-allowed;
        }

        #miniPlay {

            width: 51px;

            height: 51px;

            background:

                linear-gradient(
                    140deg,
                    #ffffff,
                    #d6ccff 55%,
                    #b5b9eb
                );

            color: #12111c;

            border-color:
                rgba(255,255,255,0.57);

            box-shadow:

                inset 0 2px 0
                rgba(255,255,255,0.5),

                0 5px 20px
                rgba(173,146,253,0.20);
        }

        #miniPlay svg {

            width: 23px;

            height: 23px;
        }

        .light .mini-stars {

            display: none;
        }

        .light .artwork {

            background:

                radial-gradient(
                    ellipse at center,
                    #e1d9fa,
                    #ebe7f6
                );

            border-color:
                rgba(91,70,133,0.18);
        }

        .light .brand {

            color: #3f315b;
        }

        .light .caption {

            color: #675782;
        }

        @media (max-height: 300px) {

            .mini {

                gap: 6px;

                padding: 8px;
            }

            .caption {

                display: none;
            }

            .brand {

                font-size: 14px;
            }

            .orb {

                width: min(30vw, 24vh);

                height: min(30vw, 24vh);
            }

            #miniPlay {

                width: 42px;

                height: 42px;
            }

            button {

                width: 33px;

                height: 33px;
            }
        }

        @media (max-height: 210px) {

            .mini {

                grid-template-rows:
                    auto auto;

                align-content: center;
            }

            .artwork {

                display: none;
            }
        }

        @media (prefers-reduced-motion: reduce) {

            *,
            *::before,
            *::after {

                animation: none !important;

                transition: none !important;
            }
        }
    `;


    /* ========================================================
       MINI PLAYER MARKUP
    ======================================================== */

    const MINI_HTML = `

        <main class="mini">

            <section
                class="artwork"
                aria-label="PeRit artwork"
            >

                <div
                    class="mini-stars"
                    id="miniStars"
                    aria-hidden="true"
                ></div>

                <div
                    class="orb"
                    aria-hidden="true"
                >

                    <svg
                        viewBox="0 0 120 80"
                        fill="none"
                    >

                        <path

                            d="M7 40
                               H21
                               L29 28
                               L39 53
                               L50 12
                               L62 68
                               L75 22
                               L86 49
                               L96 40
                               H113"

                            stroke="currentColor"

                            stroke-width="5"

                            stroke-linecap="round"

                            stroke-linejoin="round"
                        />

                    </svg>

                </div>

                <div class="brand">

                    PeRit

                </div>

                <div class="caption">

                    Perfect Ritardando

                </div>

            </section>

            <section class="information">

                <div
                    class="song"
                    id="miniSong"
                >

                    No track selected

                </div>

                <div class="time-row">

                    <span
                        class="time"
                        id="miniCurrent"
                    >

                        0:00

                    </span>

                    <input

                        class="seek"

                        id="miniSeek"

                        type="range"

                        min="0"

                        max="1000"

                        step="1"

                        value="0"

                        aria-label="Seek through song"
                    >

                    <span
                        class="time"
                        id="miniDuration"
                    >

                        0:00

                    </span>

                </div>

            </section>

            <section
                class="controls"
                aria-label="Playback controls"
            >

                <button

                    id="miniPrevious"

                    type="button"

                    aria-label="Previous track"

                    title="Previous track"

                >

                    ${ICONS.previous}

                </button>

                <button

                    id="miniPlay"

                    type="button"

                    aria-label="Play"

                    title="Play"

                >

                    ${ICONS.play}

                </button>

                <button

                    id="miniNext"

                    type="button"

                    aria-label="Next track"

                    title="Next track"

                >

                    ${ICONS.next}

                </button>

            </section>

        </main>
    `;


    /* ========================================================
       DOCUMENT PICTURE-IN-PICTURE CONTROLLER
    ======================================================== */

    class CelestialMiniPlayer {

        constructor(app) {

            this.app = app;

            this.engine = app.engine;

            this.window = null;

            this.button = null;

            this.elements = null;

            this.timer = null;

            this.opening = false;

            this.dragging = false;

            this.lastTrack = null;

            this.lastPlaying = null;

            this.lastTheme = null;

            this.supported = Boolean(

                window.isSecureContext &&

                window.documentPictureInPicture &&

                typeof window
                    .documentPictureInPicture
                    .requestWindow === "function" &&

                window.top === window
            );

            this.autoEnabled = false;

            try {

                this.autoEnabled =
                    localStorage.getItem(
                        MINI_PREFERENCE
                    ) === "enabled";

            } catch (error) {

                this.autoEnabled = false;
            }

            this.createButton();

            this.configureMediaSession();

            this.observePlayback();

            this.refreshMediaSession();

            if (
                this.supported &&
                this.autoEnabled
            ) {

                this.enableAutoPictureInPicture();
            }
        }

        createButton() {

            if (!this.supported) {

                console.info(
                    "[PeRit] Document Picture-in-Picture " +
                    "is unavailable on this browser."
                );

                return;
            }

            if (
                document.getElementById(
                    MINI_BUTTON_ID
                )
            ) {

                return;
            }

            const anchor =
                document.getElementById(
                    "btnShortcuts"
                ) ||

                document.getElementById(
                    "btnThemeToggle"
                );

            if (
                !anchor ||
                !anchor.parentElement
            ) {

                return;
            }

            const button =
                document.createElement(
                    "button"
                );

            button.id =
                MINI_BUTTON_ID;

            button.type =
                "button";

            button.innerHTML =
                ICONS.mini;

            button.title =
                "Open floating mini player";

            button.setAttribute(
                "aria-label",
                "Open floating mini player"
            );

            button.setAttribute(
                "aria-pressed",
                "false"
            );

            anchor.parentElement.insertBefore(
                button,
                anchor
            );

            this.button = button;

            listen(
                button,
                "click",
                () => {

                    if (
                        this.window &&
                        !this.window.closed
                    ) {

                        this.disableAutoPictureInPicture();

                        this.close();

                    } else {

                        this.open(false);
                    }
                }
            );
        }

        updateButton(open) {

            if (!this.button) {
                return;
            }

            this.button.classList.toggle(
                "active",
                open
            );

            this.button.setAttribute(
                "aria-pressed",
                String(open)
            );

            const label = open

                ? "Close floating mini player"

                : "Open floating mini player";

            this.button.title = label;

            this.button.setAttribute(
                "aria-label",
                label
            );
        }

        async open(automatic = false) {

            if (
                !this.supported ||
                this.opening ||
                this.app.destroyed
            ) {

                return;
            }

            if (
                this.window &&
                !this.window.closed
            ) {

                return;
            }

            if (
                !this.engine.buffer ||
                this.app.loading ||
                this.app.exporting
            ) {

                if (!automatic) {

                    this.app.toast(
                        "Load a song before opening " +
                        "the mini player.",
                        "info"
                    );
                }

                return;
            }

            this.opening = true;

            let pipWindow = null;

            try {

                /*
                 * Request immediately from the browser's
                 * user activation or authorized media action.
                 */

                pipWindow =
                    await window
                        .documentPictureInPicture
                        .requestWindow({

                            width: 330,

                            height: 465
                        });

                this.window = pipWindow;

                const doc =
                    pipWindow.document;

                doc.documentElement.lang =
                    "en";

                doc.title =
                    "PeRit Mini Player";

                const style =
                    doc.createElement("style");

                style.textContent =
                    MINI_CSS;

                doc.head.appendChild(
                    style
                );

                /*
                 * MINI_HTML is a static application template.
                 * Audio filenames are inserted separately
                 * with textContent.
                 */

                doc.body.innerHTML =
                    MINI_HTML;

                this.elements = {

                    song:
                        doc.getElementById(
                            "miniSong"
                        ),

                    current:
                        doc.getElementById(
                            "miniCurrent"
                        ),

                    duration:
                        doc.getElementById(
                            "miniDuration"
                        ),

                    seek:
                        doc.getElementById(
                            "miniSeek"
                        ),

                    play:
                        doc.getElementById(
                            "miniPlay"
                        ),

                    previous:
                        doc.getElementById(
                            "miniPrevious"
                        ),

                    next:
                        doc.getElementById(
                            "miniNext"
                        ),

                    stars:
                        doc.getElementById(
                            "miniStars"
                        )
                };

                this.lastPlaying = null;

                this.lastTrack = null;

                this.lastTheme = null;

                this.createMiniStars();

                this.bindMiniControls();

                this.syncMiniPlayer();

                this.updateButton(true);

                if (!automatic) {

                    this.enableAutoPictureInPicture();
                }

                listen(
                    pipWindow,
                    "pagehide",
                    () => {

                        if (
                            this.window ===
                            pipWindow
                        ) {

                            this.cleanupWindow();
                        }
                    },
                    { once: true }
                );

                /*
                 * Use the visible mini-player window's timer
                 * so the display can continue updating when
                 * the main document is in the background.
                 */

                this.timer =
                    pipWindow.setInterval(
                        () => this.syncMiniPlayer(),
                        180
                    );

            } catch (error) {

                console.warn(
                    "[PeRit] Mini player unavailable:",
                    error
                );

                if (
                    pipWindow &&
                    !pipWindow.closed
                ) {

                    pipWindow.close();
                }

                this.cleanupWindow();

                if (!automatic) {

                    this.app.toast(

                        "Unable to open the floating player. " +

                        "Try Chrome or Edge on HTTPS " +

                        "or localhost.",

                        "warning",

                        5000
                    );
                }

            } finally {

                this.opening = false;
            }
        }

        createMiniStars() {

            if (
                !this.elements ||
                !this.window
            ) {

                return;
            }

            const doc =
                this.window.document;

            const container =
                this.elements.stars;

            const fragment =
                doc.createDocumentFragment();

            for (
                let index = 0;
                index < 19;
                index++
            ) {

                const dot =
                    doc.createElement("i");

                const size =
                    0.8 +
                    Math.random() * 1.5;

                dot.style.width =
                    size + "px";

                dot.style.height =
                    size + "px";

                dot.style.left =
                    Math.random() * 98 +
                    "%";

                dot.style.top =
                    Math.random() * 98 +
                    "%";

                dot.style.opacity =
                    String(
                        0.25 +
                        Math.random() * 0.55
                    );

                fragment.appendChild(
                    dot
                );
            }

            container.appendChild(
                fragment
            );
        }

        bindMiniControls() {

            const elements =
                this.elements;

            listen(
                elements.play,
                "click",
                async () => {

                    await this.app.togglePlayback();

                    this.syncMiniPlayer();

                    this.refreshMediaSession();
                }
            );

            listen(
                elements.previous,
                "click",
                async () => {

                    await this.app.previousTrack();

                    this.syncMiniPlayer();

                    this.refreshMediaSession();
                }
            );

            listen(
                elements.next,
                "click",
                async () => {

                    await this.app.nextTrack(
                        false
                    );

                    this.syncMiniPlayer();

                    this.refreshMediaSession();
                }
            );

            listen(
                elements.seek,
                "pointerdown",
                () => {

                    this.dragging = true;
                }
            );

            listen(
                elements.seek,
                "input",
                () => {

                    this.dragging = true;

                    const fraction =
                        Number(
                            elements.seek.value
                        ) / 1000;

                    const duration =
                        this.engine.getDuration();

                    elements.seek
                        .style.setProperty(

                            "--progress",

                            fraction * 100 + "%"
                        );

                    text(
                        elements.current,
                        formatTime(
                            duration * fraction
                        )
                    );
                }
            );

            listen(
                elements.seek,
                "change",
                () => {

                    this.dragging = false;

                    this.app.seekToPercent(

                        Number(
                            elements.seek.value
                        ) / 10
                    );

                    this.syncMiniPlayer();

                    this.updateMediaPosition();
                }
            );

            listen(
                elements.seek,
                "pointercancel",
                () => {

                    this.dragging = false;

                    this.syncMiniPlayer();
                }
            );

            listen(
                elements.seek,
                "blur",
                () => {

                    this.dragging = false;
                }
            );

            listen(
                this.window,
                "pointerup",
                () => {

                    this.dragging = false;
                }
            );

            listen(
                this.window,
                "keydown",
                (event) => {

                    if (

                        event.ctrlKey ||

                        event.altKey ||

                        event.metaKey
                    ) {

                        return;
                    }

                    const tag =
                        event.target
                            ?.tagName;

                    if (

                        tag === "INPUT" ||

                        tag === "BUTTON"
                    ) {

                        return;
                    }

                    if (
                        event.code === "Space"
                    ) {

                        event.preventDefault();

                        this.app.togglePlayback();

                    } else if (
                        event.key === "ArrowRight"
                    ) {

                        event.preventDefault();

                        this.app.seekBy(5);

                    } else if (
                        event.key === "ArrowLeft"
                    ) {

                        event.preventDefault();

                        this.app.seekBy(-5);
                    }
                }
            );
        }

        syncMiniPlayer() {

            if (
                !this.window ||
                this.window.closed ||
                !this.elements ||
                !this.engine ||
                this.app.destroyed
            ) {

                return;
            }

            const el =
                this.elements;

            const doc =
                this.window.document;

            const track =
                this.app.getCurrentTrack();

            const isPlaying =
                Boolean(this.engine.isPlaying);

            const hasAudio =
                Boolean(this.engine.buffer);

            const light =
                Boolean(this.app.lightTheme);

            const busy =
                this.app.loading ||
                this.app.exporting;

            const duration = Math.max(
                0,
                this.engine.getDuration() || 0
            );

            const current = clamp(
                this.engine.getCurrentTime() || 0,
                0,
                duration
            );

            const title =
                this.app.loading

                    ? "Loading audio…"

                    : track?.title ||
                      "No track selected";

            text(el.song, title);

            el.song.title = title;

            if (this.lastTrack !== title) {

                this.lastTrack = title;

                doc.title =
                    title + " — PeRit";
            }

            if (this.lastTheme !== light) {

                this.lastTheme = light;

                doc.body.classList.toggle(
                    "light",
                    light
                );
            }

            if (
                this.lastPlaying !==
                isPlaying
            ) {

                this.lastPlaying =
                    isPlaying;

                doc.body.classList.toggle(
                    "playing",
                    isPlaying
                );

                el.play.innerHTML =
                    isPlaying
                        ? ICONS.pause
                        : ICONS.play;

                const label =
                    isPlaying
                        ? "Pause"
                        : "Play";

                el.play.title = label;

                el.play.setAttribute(
                    "aria-label",
                    label
                );
            }

            el.play.disabled =
                busy || !hasAudio;

            el.previous.disabled =
                busy ||
                !this.app.playlist.length;

            el.next.disabled =
                busy ||
                !this.app.playlist.length;

            el.seek.disabled =
                busy || !hasAudio;

            text(
                el.duration,
                formatTime(duration)
            );

            if (!this.dragging) {

                const fraction =
                    duration > 0
                        ? current / duration
                        : 0;

                text(
                    el.current,
                    formatTime(current)
                );

                el.seek.value =
                    String(
                        Math.round(
                            fraction * 1000
                        )
                    );

                el.seek.style.setProperty(
                    "--progress",
                    fraction * 100 + "%"
                );

                el.seek.setAttribute(
                    "aria-valuetext",

                    formatTime(current) +

                    " of " +

                    formatTime(duration)
                );
            }
        }

        cleanupWindow() {

            if (
                this.window &&
                this.timer !== null
            ) {

                try {

                    this.window.clearInterval(
                        this.timer
                    );

                } catch (error) {

                    /* Window is already closing. */
                }
            }

            this.timer = null;

            this.window = null;

            this.elements = null;

            this.dragging = false;

            this.lastPlaying = null;

            this.lastTrack = null;

            this.updateButton(false);
        }

        close() {

            const pip =
                this.window;

            this.cleanupWindow();

            if (
                pip &&
                !pip.closed
            ) {

                pip.close();
            }
        }

        enableAutoPictureInPicture() {

            if (
                !this.supported ||
                !("mediaSession" in navigator)
            ) {

                return;
            }

            try {

                navigator.mediaSession
                    .setActionHandler(

                        "enterpictureinpicture",

                        () => {

                            if (

                                this.engine.isPlaying &&

                                !this.app.exporting &&

                                !this.app.loading &&

                                !this.app.fullscreen
                            ) {

                                this.open(true);
                            }
                        }
                    );

                this.autoEnabled = true;

                try {

                    localStorage.setItem(
                        MINI_PREFERENCE,
                        "enabled"
                    );

                } catch (storageError) {

                    /* Preference is session-only. */
                }

            } catch (error) {

                /*
                 * Automatic PiP is optional.
                 * Manual PiP remains available.
                 */

                this.autoEnabled = false;
            }
        }

        disableAutoPictureInPicture() {

            this.autoEnabled = false;

            try {

                localStorage.removeItem(
                    MINI_PREFERENCE
                );

            } catch (error) {

                /* Storage may be unavailable. */
            }

            try {

                navigator.mediaSession
                    ?.setActionHandler(
                        "enterpictureinpicture",
                        null
                    );

            } catch (error) {

                /* Automatic PiP is unsupported. */
            }
        }


        /* ====================================================
           SYSTEM MEDIA CONTROLS
        ==================================================== */

        configureMediaSession() {

            if (
                !("mediaSession" in navigator)
            ) {

                return;
            }

            const addAction = (
                action,
                handler
            ) => {

                try {

                    navigator.mediaSession
                        .setActionHandler(
                            action,
                            handler
                        );

                } catch (error) {

                    /*
                     * Individual media actions vary
                     * between browser implementations.
                     */
                }
            };

            addAction(
                "play",
                async () => {

                    if (
                        this.engine.buffer &&
                        !this.app.exporting
                    ) {

                        await this.app.play();

                        this.refreshMediaSession();
                    }
                }
            );

            addAction(
                "pause",
                () => {

                    this.app.pause();

                    this.refreshMediaSession();
                }
            );

            addAction(
                "stop",
                () => {

                    this.app.stopPlayback();

                    this.refreshMediaSession();
                }
            );

            addAction(
                "previoustrack",
                async () => {

                    await this.app.previousTrack();

                    this.refreshMediaSession();
                }
            );

            addAction(
                "nexttrack",
                async () => {

                    await this.app.nextTrack(
                        false
                    );

                    this.refreshMediaSession();
                }
            );

            addAction(
                "seekbackward",
                (details) => {

                    this.app.seekBy(
                        -(
                            details.seekOffset ||
                            5
                        )
                    );

                    this.updateMediaPosition();
                }
            );

            addAction(
                "seekforward",
                (details) => {

                    this.app.seekBy(
                        details.seekOffset || 5
                    );

                    this.updateMediaPosition();
                }
            );

            addAction(
                "seekto",
                (details) => {

                    const duration =
                        this.engine.getDuration();

                    if (

                        duration > 0 &&

                        Number.isFinite(
                            details.seekTime
                        )
                    ) {

                        this.app.seekToPercent(

                            details.seekTime /

                            duration *

                            100
                        );

                        this.updateMediaPosition();
                    }
                }
            );
        }

        observePlayback() {

            const title =
                document.getElementById(
                    "nowPlayingTitle"
                );

            const play =
                document.getElementById(
                    "btnPlay"
                );

            this.mediaObserver =
                new MutationObserver(() => {

                    this.refreshMediaSession();

                    this.syncMiniPlayer();
                });

            if (title) {

                this.mediaObserver.observe(
                    title,
                    {
                        childList: true,
                        characterData: true,
                        subtree: true
                    }
                );
            }

            if (play) {

                this.mediaObserver.observe(
                    play,
                    {
                        attributes: true,
                        attributeFilter: [

                            "aria-pressed",

                            "disabled"
                        ]
                    }
                );
            }

            listen(
                document,
                "visibilitychange",
                () => {

                    this.refreshMediaSession();

                    this.syncMiniPlayer();
                }
            );

            listen(
                document.getElementById(
                    "speedSlider"
                ),

                "input",

                () => this.updateMediaPosition()
            );

            listen(
                document.getElementById(
                    "progressContainer"
                ),

                "pointerup",

                () => this.updateMediaPosition()
            );

            /*
             * Keep system playback position synchronized
             * without adding another frame-by-frame loop.
             */

            if (
                "mediaSession" in navigator
            ) {

                this.positionTimer =
                    window.setInterval(
                        () => {

                            if (
                                this.app.destroyed
                            ) {

                                clearInterval(
                                    this.positionTimer
                                );

                                return;
                            }

                            if (
                                this.engine.isPlaying
                            ) {

                                this.updateMediaPosition();
                            }

                        },
                        4000
                    );
            }
        }

        refreshMediaSession() {

            if (
                !("mediaSession" in navigator) ||
                this.app.destroyed
            ) {

                return;
            }

            const track =
                this.app.getCurrentTrack();

            try {

                const session =
                    navigator.mediaSession;

                if (
                    !track ||
                    !this.engine.buffer
                ) {

                    session.metadata = null;

                    session.playbackState =
                        "none";

                    this.mediaTrackId = null;

                    if (
                        session.setPositionState
                    ) {

                        session.setPositionState();
                    }

                    return;
                }

                if (

                    this.mediaTrackId !==
                        track.id &&

                    typeof MediaMetadata !==
                        "undefined"
                ) {

                    session.metadata =
                        new MediaMetadata({

                            title:
                                track.title,

                            artist:
                                "PeRit",

                            album:
                                "Perfect Ritardando"
                        });

                    this.mediaTrackId =
                        track.id;
                }

                session.playbackState =
                    this.engine.isPlaying
                        ? "playing"
                        : "paused";

                this.updateMediaPosition();

            } catch (error) {

                /*
                 * Some systems expose only a subset
                 * of Media Session functionality.
                 */
            }
        }

        updateMediaPosition() {

            if (
                !navigator.mediaSession
                    ?.setPositionState ||

                !this.engine.buffer
            ) {

                return;
            }

            const duration =
                this.engine.getDuration();

            if (
                !Number.isFinite(duration) ||
                duration <= 0
            ) {

                return;
            }

            try {

                const position = clamp(

                    this.engine.getCurrentTime() ||
                    0,

                    0,

                    duration
                );

                const playbackRate =

                    this.engine.getSettings()
                        .playbackRate || 1;

                navigator.mediaSession
                    .setPositionState({

                        duration,

                        playbackRate,

                        position
                    });

            } catch (error) {

                /* Position reporting is optional. */
            }
        }
    }


    /* ========================================================
       EXTENSION INITIALIZATION
    ======================================================== */

    function initializeCelestialGlass() {

        if (
            window.peritCelestialGlass
        ) {

            return;
        }

        const app =
            window.app;

        if (
            !app ||
            !app.engine ||
            !app.initialized
        ) {

            return;
        }

        const extension = {

            version: "1.3.0",

            sky: null,

            miniPlayer: null
        };

        window.peritCelestialGlass =
            extension;

        try {

            identifyGlassPanels();

            extension.sky =
                new CelestialSky();

        } catch (error) {

            console.warn(
                "[PeRit] Celestial sky unavailable:",
                error
            );
        }

        try {

            extension.miniPlayer =
                new CelestialMiniPlayer(
                    app
                );

        } catch (error) {

            console.warn(
                "[PeRit] Mini player unavailable:",
                error
            );
        }

        console.info(
            "[PeRit] AMOLED Celestial Glass " +
            "v1.2.0 initialized."
        );
    }

    /*
     * The original PeRit application initializes first.
     * This upgrade then attaches independent UI extensions.
     */

    if (
        document.readyState === "complete"
    ) {

        initializeCelestialGlass();

    } else {

        document.addEventListener(

            "DOMContentLoaded",

            initializeCelestialGlass,

            { once: true }
        );

        window.addEventListener(

            "load",

            initializeCelestialGlass,

            { once: true }
        );
    }

})();

/* ============================================================
   PERIT_CELESTIAL_DEPTH_JS_V1_3

   PeRit Web Studio — Celestial Depth
   Version 1.3.0

   Non-interactive decorative rendering system.

   Independent from:
       Audio engine
       Audio processing
       Playback controls
       Existing visualization engine
       Mini player
       Playlist management
       Saved preferences
   ============================================================ */

(function () {

    "use strict";


    // ========================================================
    // CONFIGURATION
    // ========================================================

    const DEPTH_VERSION = "1.3.0";

    const TWO_PI = Math.PI * 2;

    const CONFIG = {

        desktopFPS: 30,

        mobileFPS: 24,

        lowPowerFPS: 18,

        desktopPixelRatio: 1.5,

        mobilePixelRatio: 1.25,

        lowPowerPixelRatio: 1,

        foregroundDesktopMin: 15,

        foregroundDesktopMax: 36,

        foregroundMobileMin: 8,

        foregroundMobileMax: 15,

        visualizerDesktopMin: 9,

        visualizerDesktopMax: 22,

        visualizerMobileMin: 6,

        visualizerMobileMax: 12,

        spriteSize: 96,

        parallaxStrength: 9,

        parallaxSmoothing: 3.2,

        maximumDelta: 0.08

    };


    // ========================================================
    // PARTICLE COLORS
    // ========================================================

    const PALETTE = [

        {
            core: "255, 255, 255",
            glow: "205, 224, 255"
        },

        {
            core: "242, 246, 255",
            glow: "170, 201, 255"
        },

        {
            core: "249, 242, 255",
            glow: "202, 175, 255"
        },

        {
            core: "240, 252, 255",
            glow: "164, 232, 255"
        },

        {
            core: "255, 250, 255",
            glow: "224, 204, 255"
        }

    ];


    // ========================================================
    // UTILITIES
    // ========================================================

    function clamp(value, minimum, maximum) {

        return Math.max(
            minimum,
            Math.min(maximum, value)
        );

    }


    function random(minimum, maximum) {

        return minimum +
            Math.random() * (maximum - minimum);

    }


    function chooseColor() {

        const value = Math.random();

        if (value < 0.42) {
            return 0;
        }

        if (value < 0.64) {
            return 1;
        }

        if (value < 0.82) {
            return 2;
        }

        if (value < 0.93) {
            return 3;
        }

        return 4;

    }


    function isMobile() {

        return window.innerWidth <= 768;

    }


    function isLowPower() {

        const cores = navigator.hardwareConcurrency || 8;

        const memory = navigator.deviceMemory || 8;

        return cores <= 4 || memory <= 4;

    }


    // ========================================================
    // CACHED GLOW SPRITES
    //
    // Create glow textures once rather than calculating
    // expensive gradient lighting on every animation frame.
    // ========================================================

    class CelestialGlowAtlas {

        constructor() {

            this.sprites = [];

            this.create();

        }


        create() {

            this.sprites = PALETTE.map((color) => {

                return this.createSprite(color);

            });

        }


        createSprite(color) {

            const size = CONFIG.spriteSize;

            const canvas = document.createElement("canvas");

            canvas.width = size;
            canvas.height = size;

            const ctx = canvas.getContext("2d");

            if (!ctx) {

                throw new Error(
                    "Celestial glow canvas unavailable."
                );

            }

            const center = size / 2;

            const gradient = ctx.createRadialGradient(

                center,
                center,
                0,

                center,
                center,
                center

            );


            // Bright white center

            gradient.addColorStop(
                0,
                `rgba(${color.core}, 1)`
            );

            gradient.addColorStop(
                0.055,
                `rgba(${color.core}, 1)`
            );

            gradient.addColorStop(
                0.105,
                `rgba(${color.core}, 0.98)`
            );


            // Inner luminous glow

            gradient.addColorStop(
                0.15,
                `rgba(${color.glow}, 0.79)`
            );

            gradient.addColorStop(
                0.225,
                `rgba(${color.glow}, 0.49)`
            );


            // Atmospheric halo

            gradient.addColorStop(
                0.35,
                `rgba(${color.glow}, 0.26)`
            );

            gradient.addColorStop(
                0.50,
                `rgba(${color.glow}, 0.135)`
            );

            gradient.addColorStop(
                0.68,
                `rgba(${color.glow}, 0.055)`
            );

            gradient.addColorStop(
                0.85,
                `rgba(${color.glow}, 0.019)`
            );

            gradient.addColorStop(
                1,
                `rgba(${color.glow}, 0)`
            );


            ctx.fillStyle = gradient;

            ctx.fillRect(0, 0, size, size);

            return canvas;

        }


        get(index) {

            return this.sprites[index] ||
                this.sprites[0];

        }


        destroy() {

            this.sprites.length = 0;

        }

    }


    // ========================================================
    // PARTICLE
    // ========================================================

    class CelestialParticle {

        constructor(width, height, visualizer) {

            this.visualizer = visualizer;

            this.create(width, height);

        }


        create(width, height) {

            // Depth determines size, brightness and velocity.
            //
            // 0 = distant
            // 1 = near

            this.depth = Math.pow(
                Math.random(),
                1.45
            );


            if (this.visualizer) {

                this.depth = random(0.12, 0.92);

            }


            this.x = random(0, width);

            this.y = random(0, height);


            // Particle core sizes remain very small.

            this.radius =
                0.48 +
                this.depth * 1.28 +
                random(0, 0.23);


            if (this.visualizer) {

                this.radius *= 0.88;

            }


            // Different velocity for each depth layer.

            const velocity =
                2.2 + this.depth * 7.6;

            const angle = random(
                -Math.PI,
                Math.PI
            );


            this.vx =
                Math.cos(angle) *
                velocity *
                0.68;

            this.vy =
                Math.sin(angle) *
                velocity *
                0.52 -
                random(0.55, 1.65);


            if (this.visualizer) {

                this.vx *= 0.78;
                this.vy *= 0.78;

            }


            // Small natural drift

            this.driftPhase = random(0, TWO_PI);

            this.driftSpeed = random(0.12, 0.42);

            this.driftAmplitude = random(0.18, 0.92);


            // Gentle breathing brightness

            this.glowPhase = random(0, TWO_PI);

            this.glowSpeed = random(0.30, 0.85);


            this.brightness =
                0.50 +
                this.depth * 0.35 +
                random(0, 0.09);


            if (this.visualizer) {

                this.brightness *= 0.90;

            }


            // Soft simulated movement along the depth axis

            this.depthPhase = random(0, TWO_PI);

            this.depthSpeed = random(0.045, 0.12);


            this.color = chooseColor();

        }


        update(delta, time, width, height) {

            const horizontalDrift = Math.sin(

                time * this.driftSpeed +
                this.driftPhase

            ) * this.driftAmplitude;


            const verticalDrift = Math.cos(

                time * this.driftSpeed * 0.84 +
                this.driftPhase

            ) * this.driftAmplitude * 0.6;


            this.x += (
                this.vx + horizontalDrift
            ) * delta;

            this.y += (
                this.vy + verticalDrift
            ) * delta;


            const margin = 30;


            // Smooth movement through viewport boundaries.

            if (this.x < -margin) {

                this.x = width + margin;

            } else if (this.x > width + margin) {

                this.x = -margin;

            }


            if (this.y < -margin) {

                this.y = height + margin;

            } else if (this.y > height + margin) {

                this.y = -margin;

            }

        }


        draw(
            ctx,
            atlas,
            time,
            pointerX,
            pointerY,
            reducedMotion
        ) {

            const shimmer = reducedMotion
                ? 1
                : 0.91 + Math.sin(

                    time * this.glowSpeed +
                    this.glowPhase

                ) * 0.09;


            const perspective = reducedMotion
                ? 1
                : 1 + Math.sin(

                    time * this.depthSpeed +
                    this.depthPhase

                ) * 0.11;


            const radius =
                this.radius * perspective;


            const nearFactor =
                0.15 + this.depth * 0.85;


            const horizontalOffset = reducedMotion
                ? 0
                : pointerX * nearFactor;


            const verticalOffset = reducedMotion
                ? 0
                : pointerY * nearFactor;


            const x = this.x + horizontalOffset;

            const y = this.y + verticalOffset;


            const alpha = clamp(

                this.brightness * shimmer,

                0.15,

                1

            );


            // Wider halo with a small illuminated core.

            const haloRadius =
                radius * 7.2;


            const sprite = atlas.get(this.color);


            ctx.globalAlpha = alpha;

            ctx.drawImage(

                sprite,

                x - haloRadius,

                y - haloRadius,

                haloRadius * 2,

                haloRadius * 2

            );


            // A second small core creates a realistic
            // concentrated point of light.

            if (this.depth > 0.34) {

                const coreRadius = radius * 0.60;

                ctx.globalAlpha = alpha * 0.82;

                ctx.fillStyle =
                    "rgba(255,255,255,0.98)";

                ctx.beginPath();

                ctx.arc(

                    x,
                    y,
                    coreRadius,
                    0,
                    TWO_PI

                );

                ctx.fill();

            }

        }

    }


    // ========================================================
    // PARTICLE RENDERING LAYER
    // ========================================================

    class CelestialParticleLayer {

        constructor(options) {

            this.id = options.id;

            this.parent = options.parent;

            this.visualizer =
                Boolean(options.visualizer);

            this.atlas = options.atlas;

            this.lowPower = options.lowPower;


            this.width = 0;

            this.height = 0;

            this.pixelRatio = 1;

            this.particles = [];

            this.visible = true;


            this.canvas = document.createElement(
                "canvas"
            );

            this.canvas.id = this.id;

            this.canvas.setAttribute(
                "aria-hidden",
                "true"
            );

            this.canvas.setAttribute(
                "role",
                "presentation"
            );

            this.canvas.tabIndex = -1;


            this.ctx = this.canvas.getContext(

                "2d",

                {
                    alpha: true
                }

            );


            if (!this.ctx) {

                throw new Error(
                    "Celestial particle rendering unavailable."
                );

            }


            this.parent.appendChild(this.canvas);

            this.resize();

        }


        getParticleCount() {

            const mobile = isMobile();

            const area = this.width * this.height;

            let count = 0;


            if (this.visualizer) {

                if (mobile) {

                    count = clamp(

                        Math.round(area / 14500),

                        CONFIG.visualizerMobileMin,

                        CONFIG.visualizerMobileMax

                    );

                } else {

                    count = clamp(

                        Math.round(area / 25000),

                        CONFIG.visualizerDesktopMin,

                        CONFIG.visualizerDesktopMax

                    );

                }

            } else {

                if (mobile) {

                    count = clamp(

                        Math.round(area / 32000),

                        CONFIG.foregroundMobileMin,

                        CONFIG.foregroundMobileMax

                    );

                } else {

                    count = clamp(

                        Math.round(area / 68000),

                        CONFIG.foregroundDesktopMin,

                        CONFIG.foregroundDesktopMax

                    );

                }

            }


            if (this.lowPower) {

                count = Math.max(

                    5,

                    Math.round(count * 0.78)

                );

            }


            return count;

        }


        getPixelRatio() {

            const nativeRatio =
                window.devicePixelRatio || 1;


            if (this.lowPower) {

                return Math.min(

                    nativeRatio,

                    CONFIG.lowPowerPixelRatio

                );

            }


            const maximum = isMobile()

                ? CONFIG.mobilePixelRatio

                : CONFIG.desktopPixelRatio;


            return Math.min(
                nativeRatio,
                maximum
            );

        }


        resize() {

            let width;

            let height;


            if (this.visualizer) {

                width = this.parent.clientWidth;

                height = this.parent.clientHeight;

            } else {

                width = window.innerWidth;

                height = window.innerHeight;

            }


            width = Math.max(
                1,
                Math.round(width)
            );

            height = Math.max(
                1,
                Math.round(height)
            );


            const ratio = this.getPixelRatio();


            if (

                width === this.width &&

                height === this.height &&

                ratio === this.pixelRatio &&

                this.particles.length > 0

            ) {

                return;

            }


            const oldWidth = this.width;

            const oldHeight = this.height;


            this.width = width;

            this.height = height;

            this.pixelRatio = ratio;


            this.canvas.width = Math.max(

                1,

                Math.round(width * ratio)

            );

            this.canvas.height = Math.max(

                1,

                Math.round(height * ratio)

            );


            this.ctx.setTransform(

                ratio,
                0,

                0,
                ratio,

                0,
                0

            );


            // Preserve relative positions during resizing.

            if (oldWidth > 1 && oldHeight > 1) {

                const scaleX = width / oldWidth;

                const scaleY = height / oldHeight;


                for (const particle of this.particles) {

                    particle.x *= scaleX;

                    particle.y *= scaleY;

                }

            } else {

                this.particles.length = 0;

            }


            const requiredCount =
                this.getParticleCount();


            while (

                this.particles.length < requiredCount

            ) {

                this.particles.push(

                    new CelestialParticle(

                        width,

                        height,

                        this.visualizer

                    )

                );

            }


            if (

                this.particles.length > requiredCount

            ) {

                this.particles.length = requiredCount;

            }

        }


        render(
            delta,
            time,
            pointerX,
            pointerY,
            reducedMotion
        ) {

            if (!this.visible) {

                return;

            }


            if (this.width < 2 || this.height < 2) {

                return;

            }


            const ctx = this.ctx;


            ctx.clearRect(

                0,
                0,

                this.width,

                this.height

            );


            ctx.globalCompositeOperation =
                "source-over";


            const parallaxMultiplier =
                this.visualizer ? 0.55 : 1;


            for (let i = 0; i < this.particles.length; i++) {

                const particle = this.particles[i];


                if (!reducedMotion) {

                    particle.update(

                        delta,

                        time,

                        this.width,

                        this.height

                    );

                }


                particle.draw(

                    ctx,

                    this.atlas,

                    time,

                    pointerX * parallaxMultiplier,

                    pointerY * parallaxMultiplier,

                    reducedMotion

                );

            }


            ctx.globalAlpha = 1;

        }


        clear() {

            this.ctx.clearRect(

                0,

                0,

                this.width,

                this.height

            );

        }


        destroy() {

            this.clear();

            this.particles.length = 0;

            this.canvas.remove();

        }

    }


    // ========================================================
    // CELESTIAL DEPTH CONTROLLER
    // ========================================================

    class PeRitCelestialDepth {

        constructor() {

            this.version = DEPTH_VERSION;

            this.running = false;

            this.destroyed = false;

            this.lowPower = isLowPower();


            this.atlas = new CelestialGlowAtlas();


            this.foreground = null;

            this.visualizer = null;

            this.visualizerSection =
                document.getElementById(
                    "visualizerSection"
                );


            this.lastFrame = 0;

            this.elapsed = 0;

            this.animationId = null;

            this.resizeId = null;


            this.pointerX = 0;

            this.pointerY = 0;

            this.targetPointerX = 0;

            this.targetPointerY = 0;


            this.motionQuery = window.matchMedia(

                "(prefers-reduced-motion: reduce)"

            );


            this.pointerQuery = window.matchMedia(

                "(pointer: fine)"

            );


            this.reducedMotion =
                this.motionQuery.matches;


            this.darkTheme =
                !document.body.classList.contains(
                    "light-theme"
                );


            this.originalVisualizerPosition = null;


            this.themeObserver = null;

            this.resizeObserver = null;

            this.intersectionObserver = null;


            this.frame =
                this.frame.bind(this);

            this.handleResize =
                this.handleResize.bind(this);

            this.handleVisibility =
                this.handleVisibility.bind(this);

            this.handleTheme =
                this.handleTheme.bind(this);

            this.handleMotion =
                this.handleMotion.bind(this);

            this.handlePointer =
                this.handlePointer.bind(this);

            this.resetPointer =
                this.resetPointer.bind(this);

            this.handleFullscreen =
                this.handleFullscreen.bind(this);

            this.handlePageHide =
                this.handlePageHide.bind(this);

            this.handlePageShow =
                this.handlePageShow.bind(this);


            this.init();

        }


        init() {

            this.createLayers();

            this.observeTheme();

            this.observeVisualizer();

            this.bindEvents();

            this.syncState();

        }


        createLayers() {

            this.foreground =
                new CelestialParticleLayer({

                    id: "peritDepthForeground",

                    parent: document.body,

                    visualizer: false,

                    atlas: this.atlas,

                    lowPower: this.lowPower

                });


            if (this.visualizerSection) {

                const position = window.getComputedStyle(

                    this.visualizerSection

                ).position;


                if (position === "static") {

                    this.originalVisualizerPosition =
                        this.visualizerSection.style.position;

                    this.visualizerSection.style.position =
                        "relative";

                }


                try {

                    this.visualizer =
                        new CelestialParticleLayer({

                            id: "peritDepthVisualizer",

                            parent: this.visualizerSection,

                            visualizer: true,

                            atlas: this.atlas,

                            lowPower: this.lowPower

                        });

                } catch (error) {

                    console.warn(

                        "[PeRit] Visualizer depth unavailable.",

                        error

                    );

                }

            }

        }


        bindEvents() {

            window.addEventListener(

                "resize",

                this.handleResize,

                { passive: true }

            );


            window.addEventListener(

                "pointermove",

                this.handlePointer,

                { passive: true }

            );


            window.addEventListener(

                "blur",

                this.resetPointer

            );


            document.documentElement.addEventListener(

                "pointerleave",

                this.resetPointer

            );


            document.addEventListener(

                "visibilitychange",

                this.handleVisibility

            );


            document.addEventListener(

                "fullscreenchange",

                this.handleFullscreen

            );


            window.addEventListener(

                "pagehide",

                this.handlePageHide

            );


            window.addEventListener(

                "pageshow",

                this.handlePageShow

            );


            if (this.motionQuery.addEventListener) {

                this.motionQuery.addEventListener(

                    "change",

                    this.handleMotion

                );

            } else if (this.motionQuery.addListener) {

                this.motionQuery.addListener(

                    this.handleMotion

                );

            }

        }


        observeTheme() {

            if (typeof MutationObserver === "undefined") {

                return;

            }


            this.themeObserver =
                new MutationObserver(
                    this.handleTheme
                );


            this.themeObserver.observe(

                document.body,

                {

                    attributes: true,

                    attributeFilter: ["class"]

                }

            );

        }


        observeVisualizer() {

            if (!this.visualizerSection ||
                !this.visualizer) {

                return;

            }


            if (typeof ResizeObserver !== "undefined") {

                this.resizeObserver =
                    new ResizeObserver(() => {

                        this.handleResize();

                    });


                this.resizeObserver.observe(

                    this.visualizerSection

                );

            }


            if (

                typeof IntersectionObserver !== "undefined"

            ) {

                this.intersectionObserver =
                    new IntersectionObserver(

                        (entries) => {

                            for (const entry of entries) {

                                if (this.visualizer) {

                                    this.visualizer.visible =
                                        entry.isIntersecting;

                                }

                            }


                            if (

                                this.reducedMotion &&

                                this.darkTheme

                            ) {

                                this.renderStatic();

                            }

                        },

                        {

                            threshold: 0,

                            rootMargin: "48px"

                        }

                    );


                this.intersectionObserver.observe(

                    this.visualizerSection

                );

            }

        }


        handleTheme() {

            const darkTheme =
                !document.body.classList.contains(
                    "light-theme"
                );


            if (darkTheme === this.darkTheme) {

                return;

            }


            this.darkTheme = darkTheme;

            this.syncState();

        }


        handleVisibility() {

            if (document.hidden) {

                this.stop();

            } else {

                this.syncState();

            }

        }


        handlePageHide() {

            this.stop();

        }


        handlePageShow() {

            this.syncState();

        }


        handleMotion() {

            this.reducedMotion =
                this.motionQuery.matches;


            this.resetPointer();

            this.syncState();

        }


        handleFullscreen() {

            const fullscreen =
                document.fullscreenElement;


            if (this.foreground) {

                this.foreground.visible =

                    !fullscreen ||

                    fullscreen === document.body ||

                    fullscreen === document.documentElement;

            }


            this.handleResize();

            this.syncState();

        }


        handlePointer(event) {

            if (

                this.destroyed ||

                !this.darkTheme ||

                this.reducedMotion ||

                !this.pointerQuery.matches ||

                this.lowPower ||

                event.pointerType === "touch"

            ) {

                return;

            }


            const width =
                Math.max(1, window.innerWidth);

            const height =
                Math.max(1, window.innerHeight);


            const x = clamp(

                event.clientX / width,

                0,

                1

            );


            const y = clamp(

                event.clientY / height,

                0,

                1

            );


            // Near particles subtly respond to pointer position.

            this.targetPointerX =
                (0.5 - x) *
                CONFIG.parallaxStrength *
                2;


            this.targetPointerY =
                (0.5 - y) *
                CONFIG.parallaxStrength *
                2;

        }


        resetPointer() {

            this.targetPointerX = 0;

            this.targetPointerY = 0;

        }


        handleResize() {

            if (this.destroyed || this.resizeId !== null) {

                return;

            }


            this.resizeId =
                window.requestAnimationFrame(() => {

                    this.resizeId = null;


                    if (this.destroyed) {

                        return;

                    }


                    this.resizeLayers();


                    if (

                        this.reducedMotion &&

                        this.darkTheme &&

                        !document.hidden

                    ) {

                        this.renderStatic();

                    }

                });

        }


        resizeLayers() {

            if (this.foreground) {

                this.foreground.resize();

            }


            if (this.visualizer) {

                this.visualizer.resize();

            }

        }


        getFrameRate() {

            if (this.lowPower) {

                return CONFIG.lowPowerFPS;

            }


            return isMobile()

                ? CONFIG.mobileFPS

                : CONFIG.desktopFPS;

        }


        syncState() {

            if (this.destroyed) {

                return;

            }


            this.stop();


            if (!this.darkTheme || document.hidden) {

                this.clearLayers();

                return;

            }


            this.resizeLayers();


            if (this.reducedMotion) {

                this.renderStatic();

                return;

            }


            this.start();

        }


        clearLayers() {

            if (this.foreground) {

                this.foreground.clear();

            }


            if (this.visualizer) {

                this.visualizer.clear();

            }

        }


        renderStatic() {

            if (

                this.destroyed ||

                !this.darkTheme ||

                document.hidden

            ) {

                return;

            }


            if (this.foreground) {

                this.foreground.render(

                    0,

                    this.elapsed,

                    0,

                    0,

                    true

                );

            }


            if (this.visualizer) {

                this.visualizer.render(

                    0,

                    this.elapsed,

                    0,

                    0,

                    true

                );

            }

        }


        start() {

            if (

                this.running ||

                this.destroyed ||

                this.reducedMotion ||

                !this.darkTheme ||

                document.hidden

            ) {

                return;

            }


            this.running = true;

            this.lastFrame = 0;


            this.animationId =
                window.requestAnimationFrame(

                    this.frame

                );

        }


        stop() {

            this.running = false;

            this.lastFrame = 0;


            if (this.animationId !== null) {

                window.cancelAnimationFrame(

                    this.animationId

                );

                this.animationId = null;

            }

        }


        frame(timestamp) {

            if (

                !this.running ||

                this.destroyed ||

                !this.darkTheme ||

                document.hidden

            ) {

                return;

            }


            this.animationId =
                window.requestAnimationFrame(

                    this.frame

                );


            const interval =
                1000 / this.getFrameRate();


            if (!this.lastFrame) {

                this.lastFrame =
                    timestamp - interval;

            }


            const difference =
                timestamp - this.lastFrame;


            if (difference < interval - 0.5) {

                return;

            }


            const delta = Math.min(

                difference / 1000,

                CONFIG.maximumDelta

            );


            this.lastFrame =
                timestamp -
                Math.max(0, difference - interval) %
                interval;


            this.elapsed += delta;


            // Smooth parallax interpolation.

            const interpolation =
                1 - Math.exp(

                    -CONFIG.parallaxSmoothing *
                    delta

                );


            this.pointerX += (

                this.targetPointerX -
                this.pointerX

            ) * interpolation;


            this.pointerY += (

                this.targetPointerY -
                this.pointerY

            ) * interpolation;


            if (this.foreground) {

                this.foreground.render(

                    delta,

                    this.elapsed,

                    this.pointerX,

                    this.pointerY,

                    false

                );

            }


            if (this.visualizer) {

                this.visualizer.render(

                    delta,

                    this.elapsed,

                    this.pointerX,

                    this.pointerY,

                    false

                );

            }

        }


        getPerformanceInfo() {

            return {

                version: this.version,

                running: this.running,

                darkTheme: this.darkTheme,

                reducedMotion: this.reducedMotion,

                lowPower: this.lowPower,

                targetFPS: this.getFrameRate(),

                foregroundParticles:

                    this.foreground

                        ? this.foreground.particles.length

                        : 0,

                visualizerParticles:

                    this.visualizer

                        ? this.visualizer.particles.length

                        : 0

            };

        }


        destroy() {

            if (this.destroyed) {

                return;

            }


            this.destroyed = true;

            this.stop();


            if (this.resizeId !== null) {

                window.cancelAnimationFrame(

                    this.resizeId

                );

                this.resizeId = null;

            }


            if (this.themeObserver) {

                this.themeObserver.disconnect();

            }


            if (this.resizeObserver) {

                this.resizeObserver.disconnect();

            }


            if (this.intersectionObserver) {

                this.intersectionObserver.disconnect();

            }


            window.removeEventListener(

                "resize",

                this.handleResize

            );


            window.removeEventListener(

                "pointermove",

                this.handlePointer

            );


            window.removeEventListener(

                "blur",

                this.resetPointer

            );


            document.documentElement.removeEventListener(

                "pointerleave",

                this.resetPointer

            );


            document.removeEventListener(

                "visibilitychange",

                this.handleVisibility

            );


            document.removeEventListener(

                "fullscreenchange",

                this.handleFullscreen

            );


            window.removeEventListener(

                "pagehide",

                this.handlePageHide

            );


            window.removeEventListener(

                "pageshow",

                this.handlePageShow

            );


            if (this.motionQuery.removeEventListener) {

                this.motionQuery.removeEventListener(

                    "change",

                    this.handleMotion

                );

            } else if (this.motionQuery.removeListener) {

                this.motionQuery.removeListener(

                    this.handleMotion

                );

            }


            if (this.foreground) {

                this.foreground.destroy();

            }


            if (this.visualizer) {

                this.visualizer.destroy();

            }


            if (

                this.visualizerSection &&

                this.originalVisualizerPosition !== null

            ) {

                this.visualizerSection.style.position =
                    this.originalVisualizerPosition;

            }


            this.atlas.destroy();

        }

    }


    // ========================================================
    // INITIALIZATION
    // ========================================================

    function initializeCelestialDepth() {

        if (window.peritCelestialDepth) {

            return;

        }


        if (!document.body) {

            return;

        }


        if (

            document.getElementById(
                "peritDepthForeground"
            )

        ) {

            return;

        }


        try {

            const depth =
                new PeRitCelestialDepth();


            window.peritCelestialDepth = depth;


            console.info(

                "[PeRit] Celestial Depth v1.3.0 initialized.",

                depth.getPerformanceInfo()

            );

        } catch (error) {

            console.warn(

                "[PeRit] Celestial Depth could not initialize.",

                error

            );

        }

    }


    if (document.readyState === "loading") {

        document.addEventListener(

            "DOMContentLoaded",

            initializeCelestialDepth,

            { once: true }

        );

    } else {

        initializeCelestialDepth();

    }


    window.addEventListener(

        "load",

        initializeCelestialDepth,

        { once: true }

    );


})();


/* ============================================================
   END — PeRit Celestial Depth v1.3.0
   ============================================================ */

/* ============================================================
   PERIT_BLUE_UNIVERSE_MOTION_V2

   Smooth sound-responsive ambient particle movement.
   No changes to the audio-processing graph.
   ============================================================ */

(function () {

    "use strict";

    let installed = false;


    function clamp(value,min,max) {

        return Math.max(min,Math.min(max,value));

    }


    function feature(value) {

        return Number.isFinite(value)

            ? clamp(value,0,1)

            : 0;

    }


    function findSharedParent(elements) {

        if (!elements.length) {

            return null;

        }

        let parent = elements[0].parentElement;

        while (

            parent &&

            parent !== document.body

        ) {

            if (elements.every(el=>parent.contains(el))) {

                return parent;

            }

            parent = parent.parentElement;

        }

        return null;

    }


    function refineHeader() {

        const buttons = [

            "btnThemeToggle",

            "btnMiniPlayer",

            "btnShortcuts",

            "btnFullscreen"

        ]

        .map(id=>document.getElementById(id))

        .filter(Boolean);


        if (buttons.length<2) {

            return null;

        }


        let header = buttons[0].closest(

            "header,.app-header,.studio-header,.top-header,.main-header,.top-bar,.navbar"

        );


        const shared = findSharedParent(buttons);


        if (!header && shared) {

            const possible = shared.parentElement;

            if (

                possible &&

                possible !== document.body &&

                !possible.querySelector("#visualizerSection") &&

                possible.getBoundingClientRect().height < 200

            ) {

                header = possible;

            }

        }


        if (header) {

            header.classList.add("perit-v2-header");

        }


        if (

            shared &&

            shared !== header &&

            !shared.querySelector("#visualizerSection")

        ) {

            shared.classList.add("perit-v2-actions");

        }


        return header;

    }


    function initialize() {

        if (installed) return;

        const depth = window.peritCelestialDepth;

        const app = window.app;

        if (

            !app ||

            !depth ||

            !depth.foreground ||

            depth.destroyed

        ) {

            return;

        }


        installed = true;


        const header = refineHeader();

        const selector = document.getElementById(

            "pillNavItems"

        );

        const visualizerSection = document.getElementById(

            "visualizerSection"

        );


        const state = {

            version: "2.0.1",

            energy: 0,

            speed: .94,

            target: .94,

            musicPlaying: false,

            headerFound: Boolean(header),

            selectorFound: Boolean(selector)

        };


        window.peritBlueUniverse = state;


        let regions = [];

        let boundsDirty = true;

        let refreshFrame = 0;


        const protectedElements = [

            header,

            selector,

            document.getElementById("btnThemeToggle"),

            document.getElementById("btnMiniPlayer"),

            document.getElementById("btnShortcuts"),

            document.getElementById("btnFullscreen")

        ].filter(Boolean);


        function updateBounds() {

            boundsDirty = false;

            regions = [];


            for (const element of protectedElements) {

                const rect = element.getBoundingClientRect();

                if (

                    rect.width<=0 ||

                    rect.height<=0 ||

                    rect.bottom<0 ||

                    rect.top>window.innerHeight

                ) {

                    continue;

                }


                const padding = element===header ? 5 : 8;


                regions.push({

                    x: rect.left-padding,

                    y: rect.top-padding,

                    width: rect.width+padding*2,

                    height: rect.height+padding*2

                });

            }


            if (visualizerSection) {

                const rect = visualizerSection.getBoundingClientRect();

                state.visualizerLeft = rect.left;

                state.visualizerTop = rect.top;

            }

        }


        function invalidateBounds() {

            boundsDirty = true;


            if (

                depth.reducedMotion &&

                !refreshFrame

            ) {

                refreshFrame = requestAnimationFrame(()=>{

                    refreshFrame = 0;

                    updateBounds();

                    depth.renderStatic();

                });

            }

        }


        window.addEventListener(

            "resize",

            invalidateBounds,

            {passive:true}

        );


        window.addEventListener(

            "scroll",

            invalidateBounds,

            {passive:true,capture:true}

        );


        document.addEventListener(

            "fullscreenchange",

            invalidateBounds

        );


        if ("ResizeObserver" in window) {

            const observer = new ResizeObserver(

                invalidateBounds

            );


            for (const el of protectedElements) {

                observer.observe(el);

            }


            if (visualizerSection) {

                observer.observe(visualizerSection);

            }


            state.resizeObserver = observer;

        }


        function readMusicEnergy() {

            let playing = false;

            let energy = 0;


            try {

                playing = Boolean(

                    app.engine &&

                    app.engine.isPlaying

                );


                if (

                    playing &&

                    app.visualizer &&

                    typeof app.visualizer.getFeatures === "function"

                ) {

                    const data =

                        app.visualizer.getFeatures() || {};


                    const bass = feature(data.bass);

                    const mid = feature(data.mid);

                    const broad = feature(data.energy);

                    const loudness = feature(data.loudness);

                    const beat = feature(data.beat);


                    energy = clamp(

                        broad*.38+

                        bass*.26+

                        mid*.13+

                        loudness*.16+

                        beat*.07,

                        0,

                        1

                    );

                }

            } catch (error) {

                energy = 0;

            }


            state.musicPlaying = playing;

            state.rawEnergy = energy;


            return energy;

        }


        function updateSpeed(delta) {

            const measured = readMusicEnergy();

            const dt = clamp(delta,0,.1);


            const energySmoothing =

                1-Math.exp(-dt*1.5);


            state.energy += (

                measured-state.energy

            ) * energySmoothing;


            // Paused:
            //     Very slow ambient drifting.
            //
            // Music:
            //     Gradual acceleration without sudden jumps.
            //
            // Maximum:
            //     Limited to maintain a calm atmosphere.


            state.target = state.musicPlaying

                ? 1.28+Math.sqrt(state.energy)*1.06

                : .94;


            const smoothRate =

                state.target>state.speed ? 1.15 : .72;


            state.speed += (

                state.target-state.speed

            ) * (

                1-Math.exp(-dt*smoothRate)

            );


            state.speed = clamp(

                state.speed,

                .9,

                2.34

            );

        }


        function maskControls(layer,isVisualizer) {

            if (!layer || !layer.ctx) {

                return;

            }


            const ctx = layer.ctx;


            const offsetX = isVisualizer

                ? state.visualizerLeft || 0

                : 0;


            const offsetY = isVisualizer

                ? state.visualizerTop || 0

                : 0;


            for (const region of regions) {

                ctx.clearRect(

                    region.x-offsetX,

                    region.y-offsetY,

                    region.width,

                    region.height

                );

            }

        }


        function connectLayer(layer,isVisualizer) {

            if (

                !layer ||

                typeof layer.render!=="function"

            ) {

                return;

            }


            const originalRender = layer.render.bind(layer);


            layer.render = function (

                delta,

                time,

                pointerX,

                pointerY,

                reducedMotion

            ) {

                if (boundsDirty) {

                    updateBounds();

                }


                if (!isVisualizer && !reducedMotion) {

                    updateSpeed(delta);

                }


                const multiplier = reducedMotion

                    ? 0

                    : state.speed;


                // Move particles more quickly without
                // increasing shimmer frequency.


                const adjustedDelta =

                    Math.max(0,delta)*multiplier;


                originalRender(

                    adjustedDelta,

                    time,

                    pointerX,

                    pointerY,

                    reducedMotion

                );


                maskControls(

                    layer,

                    isVisualizer

                );

            };

        }


        connectLayer(depth.foreground,false);

        connectLayer(depth.visualizer,true);


        updateBounds();


        if (depth.reducedMotion) {

            depth.renderStatic();

        }


        if (document.fonts && document.fonts.ready) {

            document.fonts.ready.then(invalidateBounds);

        }


        console.info(

            "[PeRit] Blue Universe ambient motion enabled.",

            state

        );

    }


    function boot() {

        initialize();


        if (!installed) {

            setTimeout(initialize,350);

            setTimeout(initialize,1200);

        }

    }


    if (document.readyState==="loading") {

        document.addEventListener(

            "DOMContentLoaded",

            boot,

            {once:true}

        );

    } else {

        boot();

    }


    window.addEventListener(

        "load",

        boot,

        {once:true}

    );

})();
