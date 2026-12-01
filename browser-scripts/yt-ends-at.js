// ==UserScript==
// @name         YouTube "Ends At" Label
// @namespace    ytsubsfilter
// @version      1.0
// @description  Mounts an "Ends at 3:45p" label in the player controls, right after the 0:15 / 3:45 time display. Anchors to wall-clock time while playing, freezes while paused. Hides for live streams and ads.
// @match        https://www.youtube.com/watch*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

// Built against the current watch-page player markup:
//  - left controls:  #movie_player .ytp-chrome-bottom .ytp-left-controls
//  - time status:    .ytp-time-display ("0:15 / 3:45"), badge goes right after it
//  - player API:     movie_player.getDuration()/getCurrentTime()/getPlaybackRate()
//                    (falls back to the <video> element)
// Behavior:
//  - end = wall clock + (duration - currentTime) / playbackRate, so the shown
//    time is the moment playback would finish at the current rate
//  - the anchor only advances while the video is actually playing, so a paused
//    video keeps showing the time it would end if you resumed right now
//  - hidden during ads, live streams/premieres, and after the video ends
// NOTE: YouTube enforces Trusted Types, so NO innerHTML anywhere.

(function () {
    'use strict';

    const DEBUG = false;
    const BADGE_ID = 'ytp-ends-at';

    function log(...a) { if (DEBUG) console.log('[ytEndsAt]', ...a); }

    function el(tag, attrs, text) {
        attrs = attrs || {};
        const n = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) {
            if (k === 'style') n.setAttribute('style', v);
            else if (k === 'class') n.className = v;
            else n.setAttribute(k, v);
        }
        if (text != null) n.textContent = text;
        return n;
    }

    const CSS = `
        #${BADGE_ID} {
            float: left;
            align-self: center;
            margin-left: 8px;
            font-family: "Roboto", Arial, sans-serif;
            font-size: 12px;
            font-weight: 500;
            letter-spacing: .2px;
            color: #eee;
            text-shadow: 0 0 2px rgba(0,0,0,.5);
            white-space: nowrap;
            cursor: default;
            -webkit-user-select: none;
            user-select: none;
        }
    `;

    const badge = el('span', { id: BADGE_ID });
    let anchorEnd = null;   // Date, last known projected end time

    /* ---------------- playback state ---------------- */

    function getPlayer() { return document.getElementById('movie_player'); }

    function getVideo() {
        return document.querySelector('#movie_player video.html5-main-video') ||
            document.querySelector('#movie_player video');
    }

    // { dur, cur, rate, playing, ended, live, ad } or null
    function getPlayback() {
        const p = getPlayer();
        const v = getVideo();
        if (!p || !v) return null;

        let dur = NaN, cur = NaN, rate = 1;
        try {
            if (typeof p.getDuration === 'function' && typeof p.getCurrentTime === 'function') {
                dur = p.getDuration();
                cur = p.getCurrentTime();
                if (typeof p.getPlaybackRate === 'function') rate = p.getPlaybackRate();
            }
        } catch (e) { /* fall through to the <video> element */ }
        if (!isFinite(dur) || dur <= 0) {
            dur = v.duration;
            cur = v.currentTime || 0;
            rate = v.playbackRate || 1;
        }

        const vd = (typeof p.getVideoData === 'function') ? p.getVideoData() : null;
        return {
            dur, cur, rate,
            playing: !v.paused && !v.ended,
            ended: !!v.ended,
            live: !!(vd && vd.isLive) || dur === Infinity,
            ad: p.classList.contains('ad-showing')
        };
    }

    /* ---------------- formatting ---------------- */

    // e.g. "3:45p" per spec: hh:mm + single a/p
    function fmt(d) {
        let h = d.getHours();
        const m = String(d.getMinutes()).padStart(2, '0');
        const ap = h < 12 ? 'a' : 'p';
        h = h % 12 || 12;
        return h + ':' + m + ap;
    }

    // " +1d" when it finishes on a later calendar day
    function daySuffix(d) {
        const now = new Date();
        const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const b = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const n = Math.round((b - a) / 864e5);
        return n > 0 ? ' +' + n + 'd' : '';
    }

    /* ---------------- mount + update ---------------- */

    function mount() {
        const td = document.querySelector('.ytp-left-controls .ytp-time-display');
        if (!td) return;
        // Keep the badge immediately after the *current* time display node;
        // YouTube can replace it on navigation / control re-renders.
        if (badge.isConnected && badge.previousElementSibling === td) return;
        td.parentNode.insertBefore(badge, td.nextSibling);
        log('mounted after time display');
    }

    function hide() { badge.style.display = 'none'; }

    function tick() {
        const pb = getPlayback();
        if (!pb || pb.ad || pb.live || pb.ended || !(pb.dur > 0)) {
            hide();
            return;
        }
        mount();
        // Anchor only advances while actually playing (or on the very first
        // read), so the display stays a fixed clock time, not a moving target
        if (pb.playing || !anchorEnd) {
            anchorEnd = new Date(Date.now() + Math.max(0, pb.dur - pb.cur) * 1000 / (pb.rate || 1));
        }
        badge.textContent = 'Ends at ' + fmt(anchorEnd) + daySuffix(anchorEnd);
        badge.title = 'Ends at ' + anchorEnd.toLocaleString() +
            ' (at current speed, if you don\'t pause)';
        badge.style.display = '';
    }

    /* ---------------- lifecycle ---------------- */

    if (!document.getElementById(BADGE_ID + '-style')) {
        const style = el('style', { id: BADGE_ID + '-style' });
        style.textContent = CSS;
        document.head.appendChild(style);
    }

    setInterval(tick, 1000);
    document.addEventListener('yt-navigate-finish', tick);
    document.addEventListener('visibilitychange', tick);
    tick();

    log('initialized');
})();
