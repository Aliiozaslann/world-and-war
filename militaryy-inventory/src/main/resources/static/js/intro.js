/*
 * Açılış ekranı: Savaşçı "World and War" başlığının üstüne iner. Zamanlama css/intro.css'tedir; burada sahne kurulur,
 * iniş anında muhafız canlandırılır ve bitince ekran sayfadan kaldırılır. Tıklama, Esc, Enter veya boşluk tuşu atlar.
 */
(() => {
    'use strict';

    const overlay = document.getElementById('ww-intro-overlay');
    if (!overlay) return;

    const stage = overlay.querySelector('.wr-stage');
    const drop = overlay.querySelector('.wi-squash');
    window.WwI18n.bind(overlay);

    // Düşerken kendi ekseninde dönüp yüzü bize bakarak iner
    const guard = window.WwGuard.create(stage, { size: stage.offsetWidth, turn: -Math.PI * 6, interval: 0 });

    let closed = false;
    function close() {
        if (closed) return;
        closed = true;
        clearTimeout(failsafe);
        document.removeEventListener('keydown', onKey);
        guard.destroy();
        overlay.remove();
        window.dispatchEvent(new Event('ww:introend'));
    }
    function skip() {
        overlay.classList.add('is-leaving');
        // Oynayan karartma animasyonu, geçişin opaklığını ezmesin
        overlay.style.opacity = getComputedStyle(overlay).opacity;
        overlay.classList.remove('is-playing');
        setTimeout(close, 300);
    }
    function onKey(event) {
        if (['Escape', 'Enter', ' '].includes(event.key)) { event.preventDefault(); skip(); }
    }

    overlay.addEventListener('animationend', event => {
        if (event.target === overlay) close();
        else if (event.target === drop && event.animationName === 'wi-drop') guard.setEnergy(1);
    });
    overlay.addEventListener('click', skip);
    document.addEventListener('keydown', onKey);
    // Animasyon hiç başlamasa da (ör. arka plandaki sekme) ana ekran kapalı kalmaz
    const failsafe = setTimeout(close, 6000);

    // Sayfanın betikleri çalıştıktan sonra başlat ki iniş yükleme takılmasına denk gelmesin
    const play = () => requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('is-playing')));
    document.addEventListener('DOMContentLoaded', play, { once: true });
})();
