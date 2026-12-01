// ==UserScript==
// @name         YouTube Subscriptions Filter
// @namespace    ytsubsfilter
// @version      2.3
// @description  Client-side filter for the Subscriptions feed: channel + watched/unwatched. Removes shelves ("Most relevant" etc). Persists in localStorage.
// @match        https://www.youtube.com/feed/subscriptions*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

// Built against the current (lockup view-model) subscriptions feed markup:
//  - video items:  ytd-rich-grid-renderer > #contents > ytd-rich-item-renderer
//  - channel:      a[href^="/@"] inside yt-content-metadata-view-model / avatar
//  - watched:      yt-thumbnail-overlay-progress-bar-view-model segment width (100% = fully watched)
//  - shelves:      ytd-rich-section-renderer ("Most relevant", Shorts, etc) -> removed
// NOTE: YouTube enforces Trusted Types, so NO innerHTML anywhere.

(function () {
    'use strict';

    const LS_KEY = 'ytSubsFilterState_v1';
    const DEBUG = false;

    const DEFAULT_STATE = {
        channels: [],      // channel names to show (empty = all)
        watched: 'all',    // 'all' | 'watched' | 'unwatched'
        removeShelves: true
    };

    let state = loadState();

    function log(...a) { if (DEBUG) console.log('[ytSubsFilter]', ...a); }

    function loadState() {
        try {
            return Object.assign({}, DEFAULT_STATE, JSON.parse(localStorage.getItem(LS_KEY) || '{}'));
        } catch (e) {
            return { ...DEFAULT_STATE };
        }
    }
    function saveState() {
        try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    }

    /* ---------------- helpers ---------------- */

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

    /* ---------------- Feed parsing ---------------- */

    // Video items only (exclude shelf items, which are scoped to ytd-rich-shelf-renderer)
    function getItems() {
        return Array.from(document.querySelectorAll(
            'ytd-rich-grid-renderer #contents > ytd-rich-item-renderer:not([class*="ytd-rich-shelf-renderer"])'
        ));
    }

    // Channel name(s) for an item. Collab videos (byline "A and B", no link)
    // return BOTH individual channel names so they match when either is filtered for.
    function getChannelNames(item) {
        const single = getChannelName(item);
        if (single !== null) return [single];

        // Collab fallback: read plain-text byline spans (see getChannelName)
        const vm = item.querySelector('yt-content-metadata-view-model');
        if (vm) {
            const parts = [];
            for (const sp of vm.querySelectorAll('span[class*="ytContentMetadataViewModelMetadataText"]')) {
                const prev = sp.previousElementSibling;
                if (prev && /LeadingIcon/.test(prev.className)) break;
                const t = sp.textContent.trim();
                if (!t) continue;
                if (/\bviews?\b|\bwatching\b|ago$/i.test(t) && !/^(and|&|\+|\u2022)/i.test(t)) break;
                parts.push(t);
                if (parts.join(' ').length > 150) break; // sanity cap
            }
            if (parts.length) {
                // Split "A" + "and B" (+ "and C"...) into individual channels
                const names = [parts[0].replace(/\s*$/, '')];
                for (let i = 1; i < parts.length; i++) {
                    const t = parts[i].replace(/^(and|&|\+|\u2022)\s+/i, '').trim();
                    if (t) names.push(t);
                }
                return names;
            }
        }
        return ['(unknown)'];
    }

    function getChannelName(item) {
        const elx =
            item.querySelector('yt-content-metadata-view-model a[href^="/@"]') ||
            item.querySelector('yt-decorated-avatar-view-model a[href^="/@"]') ||
            item.querySelector('a[href^="/@"]') ||
            item.querySelector('a[href^="/channel/"]') ||
            item.querySelector('ytd-channel-name a') ||
            item.querySelector('#byline a');
        return elx ? elx.textContent.trim() : null;
    }

    // Display/matching key: joined byline (kept for backwards compat with saved state)
    function getChannel(item) {
        const names = getChannelNames(item);
        return names.length > 1 ? names.join(' and ') : names[0];
    }

    // 'watched' | 'partial' | 'unwatched'
    function getWatchState(item) {
        const seg = item.querySelector(
            'yt-thumbnail-overlay-progress-bar-view-model .ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment'
        );
        if (seg) {
            const w = parseFloat(seg.style.width);
            if (!isNaN(w)) return w >= 99 ? 'watched' : 'partial';
        }
        // Fully watched videos can instead show a "Watched" badge
        for (const b of item.querySelectorAll('badge-shape span, yt-thumbnail-badge-view-model span')) {
            if (/^watched$/i.test(b.textContent.trim())) return 'watched';
        }
        return 'unwatched';
    }

    // Remove shelves ("Most relevant", Shorts, posts, etc.)
    function removeShelves() {
        if (!state.removeShelves) return;
        document.querySelectorAll(
            'ytd-rich-grid-renderer ytd-rich-section-renderer'
        ).forEach(s => { s.style.display = 'none'; });
    }

    function applyFilters() {
        removeShelves();
        const channelSet = new Set(state.channels);
        let shown = 0, total = 0;
        for (const item of getItems()) {
            total++;
            const names = getChannelNames(item);
            const ws = getWatchState(item);
            let show = true;
            if (state.channels.length > 0 && !names.some(n => channelSet.has(n))) show = false;
            if (state.watched === 'watched' && ws === 'unwatched') show = false;
            if (state.watched === 'unwatched' && ws !== 'unwatched') show = false;
            item.style.display = show ? '' : 'none';
            if (show) shown++;
        }
        lastCounts = { shown, total };
        updateStatus();
        log('filtered:', shown, '/', total);
    }

    /* ---------------- new-content observer ----------------
       YouTube loads more videos as you scroll; re-apply filters whenever
       items are added to the grid. */

    function installObserver() {
        if (observedGrid && observedGrid.isConnected) return;
        const grid = document.querySelector('ytd-rich-grid-renderer #contents');
        if (!grid) return;
        observedGrid = grid;
        const mo = new MutationObserver(() => {
            // Debounce: YouTube adds nodes in bursts
            clearTimeout(moTimer);
            moTimer = setTimeout(applyFilters, 100);
        });
        mo.observe(grid, { childList: true, subtree: false });
        log('observer installed on grid');
    }
    let observedGrid = null;
    let moTimer = null;
    let lastCounts = { shown: 0, total: 0 };

    /* ---------------- UI ---------------- */

    const CSS = `
        #ytsubsfilter-bar {
            display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
            padding: 8px 16px; margin: 0;
            background: var(--yt-spec-general-background-a, #0f0f0f);
            border-bottom: 1px solid var(--yt-spec-10-percent-overlay, #272727);
            font-family: "Roboto", Arial, sans-serif; font-size: 13px;
            color: var(--yt-spec-text-primary, #f1f1f1);
        }
        #ytsubsfilter-bar select, #ytsubsfilter-bar button {
            background: var(--yt-spec-badge-chip-background, #272727);
            color: var(--yt-spec-text-primary, #f1f1f1);
            border: 1px solid var(--yt-spec-10-percent-overlay, #3d3d3d);
            border-radius: 18px; padding: 6px 12px; font-size: 13px; cursor: pointer;
        }
        #ytsubsfilter-panel {
            position: absolute; z-index: 9999; max-height: 420px; overflow-y: auto;
            background: var(--yt-spec-menu-background, #282828);
            border: 1px solid #3d3d3d; border-radius: 12px; padding: 8px;
            box-shadow: 0 4px 16px rgba(0,0,0,.5); color: #f1f1f1; font-size: 13px;
            min-width: 240px;
        }
        #ytsubsfilter-panel label {
            display: flex; align-items: center; gap: 8px; padding: 4px 8px;
            border-radius: 6px; cursor: pointer;
        }
        #ytsubsfilter-panel label:hover { background: rgba(255,255,255,.08); }
        #ytsubsfilter-panel .ytsf-actions {
            display: flex; gap: 6px; padding-top: 8px; margin-top: 6px;
            border-top: 1px solid #3d3d3d;
        }
        #ytsubsfilter-panel button {
            flex: 1; background: transparent; color: #3ea6ff; border: none;
            cursor: pointer; padding: 4px; font-size: 13px;
        }
    `;

    let panel = null;
    let list = null;
    let status = null;
    let watchedSel = null;

    function findAnchor() {
        // Prefer the video grid itself; bar goes right above it
        return (
            document.querySelector('ytd-rich-grid-renderer') ||
            document.querySelector('yt-page-header-portal') ||
            document.querySelector('ytd-browse[page-subtype="subscriptions"]')
        );
    }

    function buildUI() {
        if (document.getElementById('ytsubsfilter-bar')) return;
        const anchor = findAnchor();
        if (!anchor) { log('no anchor yet'); return; }

        if (!document.getElementById('ytsubsfilter-style')) {
            const style = el('style', { id: 'ytsubsfilter-style' });
            style.textContent = CSS;
            document.head.appendChild(style);
        }

        const channels = getChannelsOnPage();
        log('channels found:', channels.length, channels);

        const bar = el('div', { id: 'ytsubsfilter-bar' });
        bar.appendChild(el('span', { style: 'font-weight:500' }, 'Filter:'));

        watchedSel = el('select', { id: 'ytsf-watched' });
        [['all', 'All videos'], ['unwatched', 'Unwatched'], ['watched', 'Watched']].forEach(([v, t]) => {
            watchedSel.appendChild(el('option', { value: v }, t));
        });
        watchedSel.value = state.watched;
        watchedSel.addEventListener('change', () => {
            state.watched = watchedSel.value;
            saveState(); applyFilters(); updateStatus();
        });
        bar.appendChild(watchedSel);

        const btn = el('button', { id: 'ytsf-channels-btn' }, 'Channels \u25BE');
        bar.appendChild(btn);

        const resetBtn = el('button', { id: 'ytsf-reset' }, 'Reset');
        resetBtn.addEventListener('click', () => {
            state = { ...DEFAULT_STATE };
            saveState();
            watchedSel.value = 'all';
            renderChannelList();
            applyFilters(); updateStatus();
        });
        bar.appendChild(resetBtn);

        status = el('span', { id: 'ytsf-status', style: 'opacity:.7' });
        bar.appendChild(status);

        // floating channel panel
        panel = el('div', { id: 'ytsubsfilter-panel' });
        panel.style.display = 'none';

        const actTop = el('div', { class: 'ytsf-actions', style: 'border:none;margin:0;padding:0 8px 6px' });
        const selAll = el('button', null, 'All');
        const selNone = el('button', null, 'None');
        selAll.addEventListener('click', () => list.querySelectorAll('input').forEach(i => { i.checked = true; }));
        selNone.addEventListener('click', () => list.querySelectorAll('input').forEach(i => { i.checked = false; }));
        actTop.appendChild(selAll); actTop.appendChild(selNone);
        panel.appendChild(actTop);

        list = el('div', {
            id: 'ytsf-channel-list',
            style: 'display:flex;flex-direction:column;gap:4px'
        });
        panel.appendChild(list);

        const actBottom = el('div', { class: 'ytsf-actions' });
        const applyBtn = el('button', null, 'Apply');
        applyBtn.addEventListener('click', () => {
            state.channels = [...list.querySelectorAll('input:checked')].map(i => i.value);
            saveState(); applyFilters(); updateStatus();
            panel.style.display = 'none';
        });
        actBottom.appendChild(applyBtn);
        panel.appendChild(actBottom);

        document.body.appendChild(panel);

        // insert bar above the grid
        anchor.parentNode.insertBefore(bar, anchor);

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = panel.style.display !== 'none';
            panel.style.display = open ? 'none' : 'block';
            if (!open) {
                const r = btn.getBoundingClientRect();
                panel.style.top = (r.bottom + window.scrollY + 6) + 'px';
                panel.style.left = Math.max(8, Math.min(r.left + window.scrollX, window.scrollX + window.innerWidth - 280)) + 'px';
            }
        });
        document.addEventListener('click', (e) => {
            if (panel && !panel.contains(e.target) && e.target !== btn) panel.style.display = 'none';
        });

        renderChannelList();
        updateStatus();
        applyFilters();
        installObserver();
        log('UI built');
    }

    function renderChannelList() {
        const selected = new Set(state.channels);
        list.textContent = '';
        for (const ch of getChannelsOnPage()) {
            const label = el('label');
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.value = ch;
            cb.checked = selected.size === 0 || selected.has(ch);
            label.appendChild(cb);
            label.appendChild(document.createTextNode(ch));
            list.appendChild(label);
        }
    }

    // Channel list: individual names; collab participants included separately
    function getChannelsOnPage() {
        const names = new Set();
        for (const item of getItems()) {
            for (const n of getChannelNames(item)) names.add(n);
        }
        return [...names].sort((a, b) => a.localeCompare(b));
    }

    function updateStatus() {
        const parts = [];
        if (state.channels.length > 0 || state.watched !== 'all') {
            parts.push(lastCounts.shown + ' / ' + lastCounts.total + ' shown');
        }
        if (state.channels.length > 0) parts.push(state.channels.length + ' channel(s)');
        if (state.watched !== 'all') parts.push(state.watched);
        status.textContent = parts.length ? '(' + parts.join(' \u00b7 ') + ')' : '';
    }

    /* ---------------- lifecycle ---------------- */

    function ready() {
        return getItems().length > 0 && !!findAnchor();
    }

    function tryInit() {
        if (location.pathname !== '/feed/subscriptions') return;
        let tries = 0;
        const t = setInterval(() => {
            tries++;
            if (ready()) {
                clearInterval(t);
                buildUI();
                installObserver();
                applyFilters();
            } else if (tries > 60) { clearInterval(t); log('gave up waiting for feed'); }
        }, 250);
    }

    document.addEventListener('yt-navigate-finish', tryInit);
    document.addEventListener('yt-page-data-updated', tryInit);
    setTimeout(tryInit, 1000);
})();
