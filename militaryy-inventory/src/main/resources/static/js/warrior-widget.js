/*
 * Savaşçı: her sayfanın sağ alt köşesindeki 3D muhafız ve komuta paneli.
 * Muhafız harici model ya da kütüphane kullanmaz; ağ örgüsü aşağıda üretilir ve WebGL ile çizilir (WebGL yoksa SVG).
 * Analizler /api/ai/warrior-chat uç noktasından gelir. api-client.js bu dosyadan önce yüklenmelidir.
 */
(() => {
    'use strict';

    const MODES = {
        COMPARE: {
            tab: 'Güç', icon: 'fa-scale-balanced', invite: 'Hangi ülke daha güçlü? Bana sor.',
            placeholder: 'Örn. Türkiye mi Yunanistan mı güçlü?',
            chips: ['Hangi ülke daha güçlü?', 'Türkiye ile Yunanistan', 'ABD ile Çin', 'Hindistan ile Pakistan']
        },
        NEWS_BRIEF: {
            tab: 'Haberler', icon: 'fa-bolt', invite: 'Son gelişmeleri anlatayım.',
            placeholder: 'Ülke veya konu yaz, özetleyeyim',
            chips: ['Türkiye', 'Ukrayna', 'İsrail', 'ABD']
        },
        ARMS_BRIEF: {
            tab: 'Alımlar', icon: 'fa-file-signature', invite: 'Küresel silah alımlarını özetleyeyim.',
            placeholder: 'Ülke veya sistem yaz, özetleyeyim',
            chips: ['Türkiye', 'Polonya', 'Suudi Arabistan', 'F-35']
        },
        CONFLICT: {
            tab: 'Savaşlar', icon: 'fa-crosshairs', invite: 'Savaşların son durumunu sor.',
            placeholder: 'Bu savaş hakkında ek soru sor...', chips: []
        }
    };
    const PAGE_TABS = { news: 'NEWS_BRIEF', deals: 'ARMS_BRIEF', conflicts: 'CONFLICT' };
    const ENGINES = { OPENAI: 'OpenAI', GEMINI: 'Gemini', BUILT_IN: 'Yerleşik analiz motoru' };
    const STATUSES = {
        ACTIVE: ['Aktif çatışma', 'rose'], ESCALATING: ['Tırmanıyor', 'amber'], CEASEFIRE: ['Ateşkes', 'emerald'],
        FROZEN: ['Donmuş', 'sky'], REGIONAL_TENSION: ['Gerilim', 'slate']
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const safeUrl = value => /^https?:\/\//i.test(value || '') ? value : '';
    const icon = name => `<i class="fa-solid ${name}" aria-hidden="true"></i>`;
    const formatDate = value => value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    // Sunucudaki SearchText.fold ile aynı kural
    const fold = value => String(value ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replaceAll('ı', 'i').trim();

    // =====================================================================
    // 3D muhafız
    // =====================================================================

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

    /** Sahneyi oluşturur; {@code energy} 0 (sakin) ile 1 (hover/analiz) arasındadır. */
    function createGuard(stage) {
        const canvas = document.createElement('canvas');
        canvas.className = 'wr-guard';
        canvas.setAttribute('aria-hidden', 'true');
        const useFallback = () => { stage.querySelector('.wr-guard')?.remove(); stage.insertAdjacentHTML('beforeend', FALLBACK_GUARD); };
        const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
        const state = { energy: 0, target: 0, yaw: 0, pitch: 0, pointerYaw: 0, pointerPitch: 0, clock: 0, last: 0, alive: Boolean(gl) };
        if (!gl) { useFallback(); return { setEnergy() {} }; }

        const program = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { useFallback(); return { setEnergy() {} }; }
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
        canvas.width = Math.round(104 * density);
        canvas.height = Math.round(116 * density);
        gl.viewport(0, 0, canvas.width, canvas.height);
        stage.append(canvas);

        function draw() {
            const t = state.clock;
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniform2f(uniform.uBody, Math.sin(t * .55) * .38 + state.yaw * .35, .06);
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
            if (elapsed < 30) return; // yaklaşık 30 kare/sn yeterli; sayfadaki küre ile yarışmasın
            state.last = now;
            const delta = Math.min(elapsed, 100) / 1000;
            state.clock += delta * (1 + state.energy * .8);
            const ease = Math.min(1, delta * 5);
            state.energy += (state.target - state.energy) * ease;
            state.yaw += (state.pointerYaw - state.yaw) * ease;
            state.pitch += (state.pointerPitch - state.pitch) * ease;
            draw();
        }
        canvas.addEventListener('webglcontextlost', () => { state.alive = false; useFallback(); });
        if (reducedMotion.matches) {
            state.clock = .4;
            draw();
            return { setEnergy(value) { state.energy = value; if (state.alive) draw(); } };
        }
        // Baş, işaretçiye doğru döner
        window.addEventListener('pointermove', event => {
            const box = stage.getBoundingClientRect();
            const clamp = value => Math.max(-1, Math.min(1, value));
            state.pointerYaw = clamp((event.clientX - box.left - box.width / 2) / 500) * .8;
            state.pointerPitch = clamp((event.clientY - box.top - box.height / 2) / 600) * .3;
        }, { passive: true });
        draw();
        requestAnimationFrame(frame);
        return { setEnergy(value) { state.target = value; } };
    }

    // =====================================================================
    // Arayüz iskeleti
    // =====================================================================

    const root = document.createElement('div');
    root.className = 'wr';
    root.innerHTML = `
        <div class="wr-dock">
            <div class="wr-pill">
                <button type="button" class="wr-pill-text" data-wr="open"></button>
                <button type="button" class="wr-pill-close" data-wr="hide-pill" aria-label="Davet balonunu gizle">${icon('fa-xmark')}</button>
            </div>
            <button type="button" class="wr-launch" data-wr="open" aria-haspopup="dialog" aria-expanded="false">
                <span class="wr-stage"><span class="wr-radar"><i></i><i></i><i></i><i></i></span></span>
            </button>
        </div>
        <section class="wr-panel" role="dialog" aria-labelledby="wr-title" tabindex="-1" hidden>
            <header class="wr-head">
                <div class="wr-head-text"><h2 id="wr-title" class="wr-title">Savaşçı</h2><p class="wr-status" data-ref="status">Komuta paneli hazır</p></div>
                <button type="button" class="wr-icon-button" data-wr="close" aria-label="Savaşçı panelini kapat">${icon('fa-xmark')}</button>
            </header>
            <div class="wr-modes" role="tablist" aria-label="Analiz modu">${Object.entries(MODES).map(([key, mode]) =>
                `<button type="button" role="tab" class="wr-mode" id="wr-tab-${key}" data-wr-mode="${key}" aria-controls="wr-view-${key}">${icon(mode.icon)}<span>${mode.tab}</span></button>`).join('')}</div>
            <div class="wr-body" data-ref="body">${Object.keys(MODES).map(key =>
                `<div role="tabpanel" id="wr-view-${key}" aria-labelledby="wr-tab-${key}" hidden><div data-ref="${key}-top"></div><div class="wr-thread" data-ref="${key}-thread"></div></div>`).join('')}</div>
            <form class="wr-ask" data-ref="ask">
                <input class="wr-field" data-ref="question" type="text" maxlength="500" autocomplete="off" enterkeyhint="send">
                <button type="submit" class="wr-send" aria-label="Savaşçı'ya gönder">${icon('fa-paper-plane')}</button>
            </form>
            <p class="wr-sr" role="status" data-ref="announce"></p>
        </section>`;

    const find = selector => root.querySelector(selector);
    const ref = name => find(`[data-ref="${name}"]`);
    const panel = find('.wr-panel');
    const launch = find('.wr-launch');
    const stage = find('.wr-stage');
    const body = ref('body');

    const ui = { open: false, mode: 'COMPARE', hover: false, countries: null, zones: null, zone: null, pair: '' };
    /** Her modun süren isteği, yazma animasyonu ve kopyalanacak metni ayrıdır; mod değişince kaybolmaz. */
    const views = Object.fromEntries(Object.keys(MODES).map(key => [key, { request: null, typing: null, log: [], started: false }]));
    let guard;

    function refreshActivity() {
        const { request, typing } = views[ui.mode];
        const busy = Boolean(request || typing);
        root.dataset.busy = busy;
        guard?.setEnergy(busy || ui.hover ? 1 : 0);
        ref('status').textContent = request ? 'Kayıtlar inceleniyor' : typing ? 'Rapor yazılıyor' : 'Komuta paneli hazır';
        find('.wr-send').disabled = Boolean(request);
    }

    // =====================================================================
    // Rapor çizimi
    // =====================================================================

    const LABELLED = /^([^:.\n]{2,60}): ([\s\S]+)$/;

    function labelled(text) {
        const match = LABELLED.exec(text);
        return match ? `<strong>${escapeHtml(match[1])}:</strong> ${escapeHtml(match[2])}` : escapeHtml(text);
    }

    /** Sunucunun düz metnini paragraf, madde ve (tamamı "Başlık: değer" ise) tabloya çevirir. */
    function prose(text, asTable = false) {
        const blocks = String(text ?? '').trim().split(/\n{2,}/);
        if (asTable && blocks.length > 1 && blocks.every(block => LABELLED.test(block))) {
            return `<dl class="wr-rows wr-prose">${blocks.map(block => {
                const [, label, value] = LABELLED.exec(block);
                return `<div data-block><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
            }).join('')}</dl>`;
        }
        const html = blocks.map(block => {
            let out = '', items = '';
            const flush = () => { if (items) out += `<ul>${items}</ul>`; items = ''; };
            block.split('\n').forEach(line => {
                if (line.startsWith('• ')) items += `<li data-block>${labelled(line.slice(2))}</li>`;
                else if (line.trim()) { flush(); out += `<p data-block>${labelled(line)}</p>`; }
            });
            flush();
            return out;
        }).join('');
        return `<div class="wr-prose">${html}</div>`;
    }

    function comparisonHtml({ country1, country2, rows }) {
        const flag = side => /^[a-z]{2}$/i.test(side.flagCode || '') ? `<img src="https://flagcdn.com/w40/${side.flagCode.toLowerCase()}.png" alt="">` : '';
        const side = (country, n) => `<div class="wr-side${n}">${flag(country)}<strong>${escapeHtml(country.name)}</strong><small>Sıra ${country.rank}</small></div>`;
        const value = (row, n) => `<b class="${row.leader === n ? `wr-lead${n}` : ''}">${row.unit}${row[`value${n}`].toLocaleString('tr-TR')}${row.leader === n ? '<span class="wr-sr"> (önde)</span>' : ''}</b>`;
        return `<div class="wr-versus"><div class="wr-sides">${side(country1, 1)}${side(country2, 2)}</div><ul>${rows.map(row => {
            const total = row.value1 + row.value2;
            const share = total ? row.value1 / total * 100 : 50;
            return `<li><div class="wr-row">${value(row, 1)}<span>${escapeHtml(row.label)}</span>${value(row, 2)}</div>
                <div class="wr-bar" aria-hidden="true"><i class="${row.leader === 1 ? 'wr-on' : ''}" style="width:${share}%"></i><i class="${row.leader === 2 ? 'wr-on' : ''}" style="width:${100 - share}%"></i></div></li>`;
        }).join('')}</ul></div>`;
    }

    function cardsHtml(cards) {
        return `<div class="wr-cards">${cards.map(card => {
            const url = safeUrl(card.sourceUrl);
            const source = card.source ? url
                ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Kaynak: ${escapeHtml(card.source)}</a>`
                : `<p>Kaynak: ${escapeHtml(card.source)}</p>` : '';
            return `<article class="wr-card" data-tone="${escapeHtml(card.tone)}"><div class="wr-card-top"><span class="wr-badge">${escapeHtml(card.badge)}</span><span>${formatDate(card.date)}</span></div>
                <h4>${escapeHtml(card.title)}</h4><p class="wr-card-label">${escapeHtml(card.label)}</p>${card.body ? `<p>${escapeHtml(card.body)}</p>` : ''}${source}</article>`;
        }).join('')}</div>`;
    }

    function sourcesHtml(news) {
        if (!news.length) return '';
        return `<details class="wr-sources"><summary>Yararlanılan haberler (${news.length})</summary><ul>${news.map(item => {
            const url = safeUrl(item.sourceUrl);
            const text = `${escapeHtml(item.title)} (${escapeHtml(item.sourceName || 'kaynak belirtilmemiş')}, ${formatDate(item.publishedAt)})`;
            return `<li>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${text}</a>` : text}</li>`;
        }).join('')}</ul></details>`;
    }

    function reportHtml(result) {
        const numbered = result.mode === 'CONFLICT';
        const sections = result.sections.map((section, i) => `<section class="wr-section" data-block><h4>${numbered ? `${i + 1}. ` : ''}${escapeHtml(section.title)}</h4>
            <div data-type>${prose(section.body, numbered && i === 2)}</div></section>`);
        const facts = result.facts.length ? `<dl class="wr-rows wr-facts">${result.facts.map(fact => `<div><dt>${escapeHtml(fact.label)}</dt><dd>${escapeHtml(fact.value)}</dd></div>`).join('')}</dl>` : '';
        const cards = result.cards.length ? cardsHtml(result.cards) : '';
        return `<article class="wr-report">
            <div class="wr-report-head"><div>${numbered ? '' : `<h3>${escapeHtml(result.title)}</h3>`}<small>${ENGINES[result.engine] || ''}</small></div>
                <button type="button" class="wr-button wr-skip" data-wr="skip" hidden>Yazmayı atla</button></div>
            ${facts}${result.comparison ? comparisonHtml(result.comparison) : ''}
            ${sections[0]}${cards}${sections.slice(1).join('')}${sourcesHtml(result.relatedNews)}
            <div><button type="button" class="wr-button" data-wr="copy">${icon('fa-copy')}<span>Raporu Kopyala</span></button></div>
        </article>`;
    }

    function reportText(result) {
        const rows = result.comparison?.rows.map(row => `${row.label}: ${row.unit}${row.value1.toLocaleString('tr-TR')} / ${row.unit}${row.value2.toLocaleString('tr-TR')}`);
        return [
            `SAVAŞÇI RAPORU: ${result.title}`,
            ...(result.facts.length ? [result.facts.map(fact => `${fact.label}: ${fact.value}`).join('\n')] : []),
            ...(rows ? [`${result.comparison.country1.name} / ${result.comparison.country2.name}\n${rows.join('\n')}`] : []),
            ...result.sections.map((section, i) => `${result.mode === 'CONFLICT' ? `${i + 1}. ` : ''}${section.title}\n${section.body}`),
            ...(result.cards.length ? [result.cards.map(card => `- ${card.title} (${card.label}, ${formatDate(card.date)})${card.sourceUrl ? ` ${card.sourceUrl}` : ''}`).join('\n')] : []),
            ...(result.relatedNews.length ? [`Yararlanılan haberler:\n${result.relatedNews.map(item => `- ${item.title}${item.sourceUrl ? ` (${item.sourceUrl})` : ''}`).join('\n')}`] : [])
        ].join('\n\n');
    }

    /** [data-type] altındaki metni sırayla yazar. Ekran okuyucuya yazım bitince tek duyuru yapılır. */
    function typeInto(entry, key) {
        const view = views[key];
        const skip = entry.querySelector('.wr-skip');
        const nodes = [];
        entry.querySelectorAll('[data-type]').forEach(area => {
            const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const node = walker.currentNode;
                if (node.data.trim()) nodes.push({ node, text: node.data, blocks: [] });
            }
        });
        // Blok, içindeki ilk harf yazılana kadar gizlidir
        nodes.forEach(item => {
            for (let el = item.node.parentElement; el && el !== entry; el = el.parentElement) if (el.matches('[data-block]')) item.blocks.push(el);
        });
        const total = nodes.reduce((sum, item) => sum + item.text.length, 0);
        const finish = () => {
            clearInterval(timer);
            nodes.forEach(item => { item.node.data = item.text; item.blocks.forEach(block => block.classList.remove('wr-wait', 'wr-caret')); });
            if (skip) skip.hidden = true;
            entry.removeAttribute('aria-busy');
            view.typing = null;
            ref('announce').textContent = 'Savaşçı yanıtı hazır.';
            refreshActivity();
        };
        let timer = 0;
        if (reducedMotion.matches || !total) { finish(); return; }

        nodes.forEach(item => { item.node.data = ''; item.blocks.forEach(block => block.classList.add('wr-wait')); });
        entry.setAttribute('aria-busy', 'true');
        if (skip) skip.hidden = false;
        view.typing = { finish };
        const duration = Math.min(9000, Math.max(900, total * 8));
        const started = performance.now();
        let index = 0, before = 0;
        timer = setInterval(() => {
            const target = Math.min(total, Math.ceil((performance.now() - started) / duration * total));
            while (index < nodes.length) {
                const item = nodes[index];
                item.blocks.forEach(block => block.classList.remove('wr-wait'));
                item.node.data = item.text.slice(0, target - before);
                const block = item.blocks[0];
                if (target - before < item.text.length) { block?.classList.add('wr-caret'); return; }
                block?.classList.remove('wr-caret');
                before += item.text.length;
                index++;
            }
            finish();
        }, 30);
        refreshActivity();
    }

    // =====================================================================
    // İstekler
    // =====================================================================

    function append(key, html) {
        const thread = ref(`${key}-thread`);
        const entry = document.createElement('div');
        entry.className = 'wr-thread';
        entry.innerHTML = html;
        thread.append(entry);
        return entry;
    }

    function reveal(key, entry) {
        if (ui.mode === key) body.scrollTop += entry.getBoundingClientRect().top - body.getBoundingClientRect().top - 12;
    }

    function stop(key) {
        const view = views[key];
        view.request?.abort();
        view.request = null;
        view.typing?.finish();
    }

    /** @param fresh önceki yanıtlar silinip yeni rapor mu gösterilsin */
    async function ask(key, { fresh = false, ...fields } = {}) {
        const view = views[key];
        const question = fields.userQuestion;
        stop(key);
        if (fresh) ref(`${key}-thread`).replaceChildren();
        const controller = view.request = new AbortController();
        const entry = append(key, `${question ? `<p class="wr-me">${escapeHtml(question)}</p>` : ''}
            <div class="wr-loading"><span aria-hidden="true"><i></i><i></i><i></i></span>Savaşçı kayıtları inceliyor</div>`);
        const slot = entry.querySelector('.wr-loading');
        refreshActivity();
        if (question) reveal(key, entry);
        try {
            const result = await window.WwApi.request('/api/ai/warrior-chat', {
                method: 'POST', timeout: 60000, signal: controller.signal, body: JSON.stringify({ mode: key, ...fields })
            });
            if (view.request !== controller) return;
            view.request = null;
            slot.outerHTML = resultHtml(key, result, fresh);
            typeInto(entry, key);
            if (question) reveal(key, entry); // sorusuz raporda seçiciler görünür kalır
        } catch (error) {
            if (view.request !== controller) { entry.remove(); return; }
            view.request = null;
            slot.outerHTML = `<div class="wr-error" role="alert">Analiz alınamadı. ${escapeHtml(error.message)}<br><button type="button" class="wr-button">Tekrar dene</button></div>`;
            entry.querySelector('.wr-error button').addEventListener('click', () => { entry.remove(); ask(key, { fresh, ...fields }); });
        }
        refreshActivity();
    }

    /** Ek soruda yalnızca yanıt gösterilir; rapor, konusu değiştiyse ya da henüz yoksa eklenir. */
    function resultHtml(key, result, fresh) {
        const view = views[key];
        let withReport = fresh || key === 'NEWS_BRIEF' || key === 'ARMS_BRIEF';
        if (key === 'COMPARE') {
            const pair = `${result.comparison.country1.id},${result.comparison.country2.id}`;
            withReport ||= pair !== ui.pair;
            ui.pair = pair;
            find('#wr-country1').value = result.comparison.country1.id;
            find('#wr-country2').value = result.comparison.country2.id;
        }
        const repeated = withReport && result.answer === result.sections[0].body;
        const answer = result.answer && !repeated ? `<div class="wr-answer" data-type>${prose(result.answer)}</div>` : '';
        if (withReport) view.log = [reportText(result)];
        if (answer) view.log.push(`Soru: ${result.question}\n${result.answer}`);
        return answer + (withReport ? reportHtml(result) : '');
    }

    async function copyReport(button) {
        const text = views[ui.mode].log.join('\n\n');
        let copied = true;
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {
            // HTTP üzerinden açılan sayfada Clipboard API bulunmaz
            const area = Object.assign(document.createElement('textarea'), { value: text });
            area.style.cssText = 'position:fixed;opacity:0';
            panel.append(area);
            area.select();
            copied = document.execCommand('copy');
            area.remove();
            button.focus();
        }
        const label = button.querySelector('span');
        label.textContent = copied ? 'Kopyalandı' : 'Kopyalanamadı';
        ref('announce').textContent = label.textContent;
        setTimeout(() => { label.textContent = 'Raporu Kopyala'; }, 2000);
    }

    // =====================================================================
    // Modlar
    // =====================================================================

    const chipsHtml = key => `<div class="wr-chips">${MODES[key].chips.map(text => `<button type="button" class="wr-chip" data-wr-chip>${escapeHtml(text)}</button>`).join('')}</div>`;

    function listError(key, message, retry) {
        const box = document.createElement('div');
        box.className = 'wr-error';
        box.setAttribute('role', 'alert');
        box.innerHTML = `${escapeHtml(message)}<br><button type="button" class="wr-button">Tekrar dene</button>`;
        box.querySelector('button').addEventListener('click', retry);
        ref(`${key}-top`).replaceChildren(box);
    }

    async function startCompare() {
        const select = n => `<div><label class="wr-label" for="wr-country${n}">${n === 1 ? 'Ülke A' : 'Ülke B'}</label><select id="wr-country${n}" class="wr-field" data-wr-country><option value="">Yükleniyor</option></select></div>`;
        ref('COMPARE-top').innerHTML = `<p class="wr-lead">İki ülke seç ya da sorunu yaz; envanterlerini başlık başlık karşılaştırayım.</p>
            <div class="wr-pair">${select(1)}<button type="button" class="wr-icon-button" data-wr="swap" aria-label="Ülkelerin yerini değiştir">${icon('fa-right-left')}</button>${select(2)}</div>${chipsHtml('COMPARE')}`;
        try {
            ui.countries = (await window.WwApi.getCountries()).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
        } catch (error) {
            listError('COMPARE', `Ülke listesi alınamadı. ${error.message}`, startCompare);
            return;
        }
        const options = `<option value="">Ülke seç</option>${ui.countries.map(country => `<option value="${escapeHtml(country.id)}">${escapeHtml(country.name)}</option>`).join('')}`;
        // Liste inerken gelen bir yanıt ikiliyi belirlemiş olabilir
        const pair = ui.pair.split(',');
        [1, 2].forEach(n => { find(`#wr-country${n}`).innerHTML = options; find(`#wr-country${n}`).value = pair[n - 1] || ''; });
    }

    const selectedPair = () => ({ country1Id: find('#wr-country1')?.value || null, country2Id: find('#wr-country2')?.value || null });

    function comparePair() {
        const pair = selectedPair();
        if (!pair.country1Id || !pair.country2Id) return;
        if (pair.country1Id === pair.country2Id) {
            stop('COMPARE');
            ref('COMPARE-thread').innerHTML = '<p class="wr-error" role="alert">Karşılaştırma için iki farklı ülke seç.</p>';
            ui.pair = '';
            refreshActivity();
            return;
        }
        ask('COMPARE', { fresh: true, ...pair });
    }

    function startBrief(key) {
        ref(`${key}-top`).innerHTML = chipsHtml(key);
        ask(key, { fresh: true });
    }

    async function startConflict() {
        ref('CONFLICT-top').innerHTML = `<p class="wr-lead">Bir savaş seç; başlangıcını, nedenlerini, kayıpları ve olası senaryoları anlatayım.</p>
            <label class="wr-label" for="wr-zone-search">Savaş veya bölge ara</label>
            <input id="wr-zone-search" class="wr-field" type="search" placeholder="Örn. Ukrayna, Sudan, Orta Doğu" autocomplete="off">
            <ul class="wr-zones" data-ref="zones"><li class="wr-zone">Yükleniyor</li></ul>`;
        if (!ui.zones) {
            try {
                const order = Object.keys(STATUSES);
                ui.zones = (await window.WwApi.request('/api/conflicts')).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
            } catch (error) {
                listError('CONFLICT', `Savaş listesi alınamadı. ${error.message}`, startConflict);
                return;
            }
        }
        if (!ui.zone) listZones('');
    }

    function listZones(query) {
        const needle = fold(query);
        const matches = ui.zones.filter(zone => !needle || fold(`${zone.name} ${zone.parties} ${zone.region}`).includes(needle));
        ref('zones').innerHTML = matches.map(zone => {
            const [label, tone] = STATUSES[zone.status] || [zone.status, 'slate'];
            return `<li><button type="button" class="wr-zone" data-wr-zone="${zone.id}" data-tone="${tone}"><span class="wr-dot"></span><span><strong>${escapeHtml(zone.name)}</strong><small>${escapeHtml(zone.region)}</small></span><span class="wr-zone-status">${escapeHtml(label)}</span></button></li>`;
        }).join('') || '<li class="wr-zone">Eşleşen savaş yok.</li>';
    }

    function pickZone(id) {
        ui.zone = ui.zones.find(zone => zone.id === Number(id));
        ref('CONFLICT-top').innerHTML = `<div class="wr-target" data-tone="${STATUSES[ui.zone.status]?.[1] || 'slate'}"><span class="wr-dot"></span><strong>${escapeHtml(ui.zone.name)}</strong>
            <button type="button" class="wr-button" data-wr="change-zone">Değiştir</button></div>`;
        body.scrollTop = 0;
        refreshForm();
        ask('CONFLICT', { fresh: true, conflictId: ui.zone.id });
    }

    function changeZone() {
        stop('CONFLICT');
        ui.zone = null;
        ref('CONFLICT-thread').replaceChildren();
        refreshForm();
        refreshActivity();
        startConflict();
        find('#wr-zone-search').focus();
    }

    function refreshForm() {
        ref('ask').hidden = ui.mode === 'CONFLICT' && !ui.zone;
        ref('question').placeholder = MODES[ui.mode].placeholder;
        ref('question').setAttribute('aria-label', MODES[ui.mode].placeholder);
    }

    function setMode(key) {
        ui.mode = key;
        Object.keys(MODES).forEach(mode => {
            const active = mode === key;
            const tab = find(`#wr-tab-${mode}`);
            tab.setAttribute('aria-selected', active);
            tab.tabIndex = active ? 0 : -1;
            find(`#wr-view-${mode}`).hidden = !active;
        });
        find('.wr-pill-text').textContent = MODES[key].invite;
        launch.setAttribute('aria-label', `Savaşçı'yı aç. ${MODES[key].invite}`);
        body.scrollTop = 0;
        refreshForm();
        refreshActivity();
        if (ui.open) startMode();
    }

    /** Verisi, mod ilk kez açıldığında istenir. */
    function startMode() {
        const view = views[ui.mode];
        if (view.started) return;
        view.started = true;
        if (ui.mode === 'COMPARE') startCompare();
        else if (ui.mode === 'CONFLICT') startConflict();
        else startBrief(ui.mode);
    }

    function openPanel() {
        ui.open = true;
        ui.hover = false;
        find('.wr-head').prepend(stage);
        find('.wr-dock').hidden = true;
        panel.hidden = false;
        launch.setAttribute('aria-expanded', 'true');
        document.documentElement.classList.add('wr-lock');
        panel.focus({ preventScroll: true });
        startMode();
        refreshActivity();
    }

    function closePanel() {
        ui.open = false;
        views[ui.mode].typing?.finish();
        launch.append(stage);
        panel.hidden = true;
        find('.wr-dock').hidden = false;
        launch.setAttribute('aria-expanded', 'false');
        document.documentElement.classList.remove('wr-lock');
        launch.focus({ preventScroll: true });
        refreshActivity();
    }

    // =====================================================================
    // Olaylar
    // =====================================================================

    const ACTIONS = {
        open: openPanel,
        close: closePanel,
        'hide-pill': () => { find('.wr-pill').hidden = true; launch.focus({ preventScroll: true }); },
        skip: () => views[ui.mode].typing?.finish(),
        copy: copyReport,
        'change-zone': changeZone,
        swap: () => {
            const [a, b] = [find('#wr-country1'), find('#wr-country2')];
            [a.value, b.value] = [b.value, a.value];
            comparePair();
        }
    };

    root.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        // Panelin tıklamaları sayfanın kendi belge düzeyindeki dinleyicilerine karışmasın
        event.stopPropagation();
        if (button.dataset.wr) ACTIONS[button.dataset.wr](button);
        else if (button.dataset.wrMode) setMode(button.dataset.wrMode);
        else if (button.dataset.wrZone) pickZone(button.dataset.wrZone);
        else if ('wrChip' in button.dataset) submit(button.textContent);
    });
    root.addEventListener('change', event => { if (event.target.matches('[data-wr-country]')) comparePair(); });
    root.addEventListener('input', event => { if (event.target.id === 'wr-zone-search' && ui.zones) listZones(event.target.value); });

    root.addEventListener('keydown', event => {
        if (event.key === 'Escape' && ui.open) { event.stopPropagation(); closePanel(); return; }
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (step && event.target.matches('.wr-mode')) {
            const keys = Object.keys(MODES);
            setMode(keys[(keys.indexOf(ui.mode) + step + keys.length) % keys.length]);
            find(`#wr-tab-${ui.mode}`).focus();
        }
        const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (move && event.target.matches('#wr-zone-search, .wr-zone')) {
            event.preventDefault();
            const stops = [find('#wr-zone-search'), ...root.querySelectorAll('button.wr-zone')];
            stops[stops.indexOf(event.target) + move]?.focus();
        }
    });

    function submit(text) {
        const userQuestion = text.trim();
        if (!userQuestion || views[ui.mode].request) return;
        if (ui.mode === 'COMPARE') ask('COMPARE', { userQuestion, ...distinctPair() });
        else if (ui.mode === 'CONFLICT') ask('CONFLICT', { userQuestion, conflictId: ui.zone.id });
        else ask(ui.mode, { fresh: true, userQuestion });
    }

    /** Aynı ülke iki kez seçiliyse soru yine de yanıtlansın. */
    function distinctPair() {
        const pair = selectedPair();
        return pair.country1Id === pair.country2Id ? { ...pair, country2Id: null } : pair;
    }

    ref('ask').addEventListener('submit', event => {
        event.preventDefault();
        const input = ref('question');
        if (views[ui.mode].request) return;
        submit(input.value);
        input.value = '';
    });

    launch.addEventListener('pointerenter', () => { ui.hover = true; refreshActivity(); });
    launch.addEventListener('pointerleave', () => { ui.hover = false; refreshActivity(); });

    // =====================================================================
    // Sayfa bağlamı
    // =====================================================================

    const activePageTab = () => PAGE_TABS[document.querySelector('[data-tab][aria-selected="true"]')?.dataset.tab];

    function followPage() {
        const mode = activePageTab();
        if (!mode || mode === ui.mode) return;
        find('.wr-pill').hidden = false; // davet metni değişti
        setMode(mode);
    }

    document.body.classList.add('wr-host');
    document.body.append(root);
    setMode(activePageTab() || (location.pathname.endsWith('/news.html') ? 'NEWS_BRIEF' : 'COMPARE'));
    guard = createGuard(stage);
    refreshActivity();
    // news-app.js sekmeyi aria-selected ile işaretler
    const observer = new MutationObserver(followPage);
    document.querySelectorAll('[data-tab]').forEach(tab => observer.observe(tab, { attributes: true, attributeFilter: ['aria-selected'] }));
})();
