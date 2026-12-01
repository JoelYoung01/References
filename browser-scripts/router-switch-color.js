// ==UserScript==
// @name         GL-MT6000 Green Active Switches
// @namespace    https://github.com/local/gl-mt6000-userscripts
// @version      1.0.0
// @description  Makes the active (checked) switch tracks green across the GL.iNet admin panel. Nothing else is changed.
// @author       jyoung
// @match        http://192.168.1.1/*
// @match        http://192.168.8.1/*
// @match        *://*.gl-inet.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    var css = [
        /* Active (checked) switch track */
        '.gl-switch.is-checked {',
        '    background-color: #0bb07b !important;',
        '    box-shadow: none !important;',
        '}',
        /* Checked but disabled switches (still "on") */
        '.gl-switch.is-disabled.is-checked {',
        '    background-color: #0bb07b !important;',
        '}'
    ].join('\n');

    function injectStyle() {
        var style = document.createElement('style');
        style.id = 'gl-mt6000-green-switches';
        style.textContent = css;
        (document.head || document.documentElement).appendChild(style);
    }

    // document-start: head may not exist yet on first run
    if (document.head) {
        injectStyle();
    } else {
        new MutationObserver(function (obs, mo) {
            if (document.head) {
                mo.disconnect();
                injectStyle();
            }
        }).observe(document.documentElement, { childList: true });
    }
})();
