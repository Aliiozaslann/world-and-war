/*
 * Savaşçı'nın 3D muhafızı. Harici model ya da kütüphane kullanmaz; ağ örgüsü aşağıda üretilir ve WebGL ile
 * çizilir (WebGL yoksa SVG). Köşedeki panel (warrior-widget.js) ve açılış ekranı (intro.js) ortak kullanır.
 */
(() => {
    'use strict';

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    /** Düz gölgeli üçgenler: konum(3) normal(3) renk(3) ışıma(1) baş(1). */
    function buildGuardMesh() {
        const data = [];
        const STEEL = [.12, .17, .27], PLATE = [.25, .33, .46], DARK = [.07, .10, .16], AMBER = [1, .62, .06], SKY = [.25, .76, 1];

        function face(points, center, { color, glow = 0, head = 0 }) {
            const [a, b, c] = points;
            const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
            let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
            const length = Math.hypot(...n);
            if (!length) return;
            // Parçalar dışbükeydir; normal her zaman parçanın merkezinden dışarı bakar
            const outward = a.reduce((sum, v, i) => sum + (v - center[i]) * n[i], 0) < 0 ? -1 : 1;
            n = n.map(v => v / length * outward);
            for (let i = 1; i < points.length - 1; i++) {
                for (const p of [points[0], points[i], points[i + 1]]) data.push(...p, ...n, ...color, glow, head);
            }
        }
        const ring = (sides, y, rx, rz, cx = 0, cz = 0) => Array.from({ length: sides }, (_, i) => {
            const angle = (i + .5) / sides * Math.PI * 2;
            return [cx + Math.sin(angle) * rx, y, cz + Math.cos(angle) * rz];
        });
        function loft(rings, material) {
            const all = rings.flat();
            const center = [0, 1, 2].map(axis => all.reduce((sum, p) => sum + p[axis], 0) / all.length);
            for (let r = 0; r < rings.length - 1; r++) {
                rings[r].forEach((p, i) => {
                    const next = (i + 1) % rings[r].length;
                    face([p, rings[r][next], rings[r + 1][next], rings[r + 1][i]], center, material);
                });
            }
            face(rings[0], center, material);
            face(rings[rings.length - 1], center, material);
        }
        /** Alt yüzü {@code taper} oranında daralan kutu. */
        function box([x, y, z], [w, h, d], material, taper = 1) {
            const level = (dy, k) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [x + sx * w / 2 * k, y + dy, z + sz * d / 2 * k]);
            loft([level(-h / 2, taper), level(h / 2, 1)], material);
        }
        /** Miğferin önünü saran, ortada aşağı inen şerit. */
        function visor(spread, top, bottom, dip, rx, rz, material) {
            const steps = 12;
            const at = (i, low) => {
                const t = i / steps * 2 - 1;
                const angle = t * spread;
                const y = low ? bottom - dip * Math.max(0, 1 - Math.abs(t) * 2.4) : top - .03 * t * t;
                return [Math.sin(angle) * rx, y, Math.cos(angle) * rz];
            };
            for (let i = 0; i < steps; i++) face([at(i), at(i + 1), at(i + 1, true), at(i, true)], [0, .5, 0], material);
        }

        const head = 1;
        loft([ring(14, .16, .23, .26), ring(14, .32, .32, .35), ring(14, .55, .355, .395), ring(14, .75, .31, .35), ring(14, .89, .19, .22), ring(14, .95, .06, .08)], { color: STEEL, head });
        box([0, .9, -.03], [.075, .2, .52], { color: AMBER, glow: .25, head }, .8);
        box([0, .73, .33], [.09, .14, .12], { color: PLATE, head });
        visor(1.25, .67, .44, .16, .365, .405, { color: DARK, head });
        visor(1.12, .625, .5, .12, .385, .425, { color: AMBER, glow: 1, head });
        box([0, .2, .27], [.3, .2, .2], { color: PLATE, head }, .7);
        box([0, .2, .375], [.13, .022, .03], { color: SKY, glow: .9, head });
        for (const side of [-1, 1]) {
            box([side * .355, .5, -.02], [.09, .27, .25], { color: PLATE, head }, .75);
            box([side * .405, .5, -.02], [.02, .14, .07], { color: SKY, glow: .9, head });
            box([side * .2, .2, .2], [.12, .2, .2], { color: STEEL, head }, .7);
            // Omuz zırhı, kol ve göğüs plakası
            loft([ring(10, -.36, .21, .25, side * .63), ring(10, -.14, .27, .3, side * .63), ring(10, .03, .22, .25, side * .61), ring(10, .12, .1, .12, side * .58)], { color: PLATE });
            loft([ring(10, -.41, .215, .255, side * .63), ring(10, -.35, .225, .265, side * .63)], { color: AMBER, glow: .35 });
            loft([ring(8, -1, .12, .14, side * .66), ring(8, -.38, .16, .18, side * .63)], { color: DARK });
            box([side * .2, -.22, .25], [.32, .34, .14], { color: PLATE }, .78);
        }
        loft([ring(8, -.02, .18, .18), ring(8, .22, .17, .17)], { color: DARK });
        loft([ring(8, -1, .3, .2), ring(8, -.55, .4, .26), ring(8, -.15, .52, .3), ring(8, 0, .42, .25), ring(8, .08, .2, .17)], { color: STEEL });
        box([0, -.24, .33], [.07, .2, .06], { color: AMBER, glow: .9 }, .4);
        box([0, -.62, .23], [.3, .16, .08], { color: PLATE }, .85);
        box([0, -.84, .2], [.26, .16, .08], { color: PLATE }, .85);
        return new Float32Array(data);
    }

    const VERTEX_SHADER = `
        attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor; attribute vec2 aInfo;
        uniform vec2 uBody; uniform vec2 uHead; uniform float uBreath;
        varying vec3 vNormal; varying vec3 vColor; varying float vGlow; varying float vY;
        vec3 turn(vec3 p, vec2 a) {
            float c = cos(a.y), s = sin(a.y);
            p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
            c = cos(a.x); s = sin(a.x);
            return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
        }
        void main() {
            vec3 p = aPos; vec3 n = aNormal;
            if (aInfo.y > .5) {
                vec3 neck = vec3(0., .15, 0.);
                p = turn(p - neck, uHead) + neck + vec3(0., uBreath * .02, 0.);
                n = turn(n, uHead);
            } else {
                p.xz *= 1. + uBreath * .022;
                p.y += uBreath * .014;
            }
            p = turn(p, uBody); n = turn(n, uBody);
            vNormal = n; vColor = aColor; vGlow = aInfo.x; vY = aPos.y;
            float z = p.z - 4.6;
            gl_Position = vec4(p.x * 4.35, (p.y + .06) * 4.35 / 1.115, -1.02 * z - 2.02, -z);
        }`;
    const FRAGMENT_SHADER = `
        precision mediump float;
        uniform float uTime; uniform float uEnergy;
        varying vec3 vNormal; varying vec3 vColor; varying float vGlow; varying float vY;
        void main() {
            vec3 n = normalize(vNormal);
            float key = max(dot(n, normalize(vec3(-.55, .75, .75))), 0.);
            float rim = max(dot(n, normalize(vec3(.9, .15, -.05))), 0.);
            float edge = pow(1. - abs(n.z), 2.);
            float spec = pow(max(dot(n, normalize(vec3(-.3, .45, .9))), 0.), 18.);
            vec3 lit = vColor * (.32 + 1.4 * key) + vec3(.13, .45, .65) * rim * .8 + vec3(.55, .32, .04) * edge * (.35 + .3 * uEnergy) + spec * .22;
            float pulse = .92 + .08 * sin(uTime * 2.2) + .45 * uEnergy;
            vec3 color = mix(lit, vColor * pulse + vec3(.3, .22, .1) * uEnergy, clamp(vGlow, 0., 1.));
            float band = fract(uTime * (.16 + .5 * uEnergy));
            color += vec3(.1, .45, .6) * smoothstep(.09, 0., abs(vY - (1.1 - band * 2.3))) * (.35 + .65 * uEnergy);
            color *= .95 + .05 * sin(vY * 95. + uTime * 3.);
            float alpha = smoothstep(-.98, -.55, vY);
            gl_FragColor = vec4(color * alpha, alpha);
        }`;

    const FALLBACK_GUARD = `<svg class="wr-guard" viewBox="0 0 104 116" aria-hidden="true">
        <path d="M14 106c0-26 12-36 38-36s38 10 38 36z" fill="#2b3a52"/><path d="M30 104l6-28h32l6 28z" fill="#445775"/>
        <path d="M28 40C28 20 38 10 52 10s24 10 24 30v16L64 72H40L28 56z" fill="#33445f"/><path d="M49 6h6v18h-6z" fill="#f59e0b"/>
        <path d="M30 38h44l-3 11H60l-8 6-8-6H33z" fill="#fbbf24"/><path d="M49 82h6l-3 12z" fill="#f59e0b"/></svg>`;

    /**
     * Muhafızı {@code stage} içine çizer; enerji 0 (sakin) ile 1 (hover/analiz) arasındadır.
     * @param size çizim genişliği (px)
     * @param turn başlangıçta gövdenin dönük olduğu açı (radyan); kendiliğinden sıfıra iner
     * @param interval iki kare arasındaki en kısa süre (ms)
     */
    function createGuard(stage, { size = 104, turn = 0, interval = 30 } = {}) {
        const canvas = document.createElement('canvas');
        canvas.className = 'wr-guard';
        canvas.setAttribute('aria-hidden', 'true');
        const useFallback = () => { stage.querySelector('.wr-guard')?.remove(); stage.insertAdjacentHTML('beforeend', FALLBACK_GUARD); };
        const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
        const state = { energy: 0, target: 0, turn, yaw: 0, pitch: 0, pointerYaw: 0, pointerPitch: 0, clock: 0, last: 0, alive: Boolean(gl) };
        if (!gl) { useFallback(); return { setEnergy() {}, destroy() {} }; }

        const program = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { useFallback(); return { setEnergy() {}, destroy() {} }; }
        gl.useProgram(program);

        const mesh = buildGuardMesh();
        const STRIDE = 11;
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
        [['aPos', 3, 0], ['aNormal', 3, 3], ['aColor', 3, 6], ['aInfo', 2, 9]].forEach(([name, size, offset]) => {
            const location = gl.getAttribLocation(program, name);
            gl.enableVertexAttribArray(location);
            gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
        });
        gl.enable(gl.DEPTH_TEST);
        gl.clearColor(0, 0, 0, 0);
        const uniform = Object.fromEntries(['uBody', 'uHead', 'uBreath', 'uTime', 'uEnergy'].map(name => [name, gl.getUniformLocation(program, name)]));
        const density = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
        canvas.width = Math.round(size * density);
        canvas.height = Math.round(size * 116 / 104 * density);
        gl.viewport(0, 0, canvas.width, canvas.height);
        stage.append(canvas);

        function draw() {
            const t = state.clock;
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniform2f(uniform.uBody, Math.sin(t * .55) * .38 + state.yaw * .35 + state.turn, .06);
            gl.uniform2f(uniform.uHead, Math.sin(t * .55 + .7) * .22 + state.yaw * .6, state.pitch);
            gl.uniform1f(uniform.uBreath, Math.sin(t * 1.5));
            gl.uniform1f(uniform.uTime, t);
            gl.uniform1f(uniform.uEnergy, state.energy);
            gl.drawArrays(gl.TRIANGLES, 0, mesh.length / STRIDE);
        }
        function frame(now) {
            if (!state.alive) return;
            requestAnimationFrame(frame);
            const elapsed = now - state.last;
            if (elapsed < interval) return; // köşede yaklaşık 30 kare/sn yeterli; sayfadaki küre ile yarışmasın
            state.last = now;
            const delta = Math.min(elapsed, 100) / 1000;
            state.clock += delta * (1 + state.energy * .8);
            const ease = Math.min(1, delta * 5);
            state.energy += (state.target - state.energy) * ease;
            state.turn += (0 - state.turn) * ease;
            state.yaw += (state.pointerYaw - state.yaw) * ease;
            state.pitch += (state.pointerPitch - state.pitch) * ease;
            draw();
        }
        canvas.addEventListener('webglcontextlost', () => { if (state.alive) { state.alive = false; useFallback(); } });
        if (reducedMotion.matches) {
            state.clock = .4;
            state.turn = 0;
            draw();
            return { setEnergy(value) { state.energy = value; if (state.alive) draw(); }, destroy };
        }
        // Baş, işaretçiye doğru döner
        window.addEventListener('pointermove', follow, { passive: true });
        draw();
        requestAnimationFrame(frame);
        return { setEnergy(value) { state.target = value; }, destroy };

        function follow(event) {
            const box = stage.getBoundingClientRect();
            const clamp = value => Math.max(-1, Math.min(1, value));
            state.pointerYaw = clamp((event.clientX - box.left - box.width / 2) / 500) * .8;
            state.pointerPitch = clamp((event.clientY - box.top - box.height / 2) / 600) * .3;
        }
        /** Geçici sahnelerde (açılış ekranı) WebGL bağlamını geri verir. */
        function destroy() {
            state.alive = false;
            window.removeEventListener('pointermove', follow);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
    }

    window.WwGuard = Object.freeze({ create: createGuard });
})();
