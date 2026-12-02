/* =========================================================================
 * UI 全链路集成测试（模拟浏览器 DOM 加载全部脚本并交互验证三大工作台）
 * 运行：node tests/ui.test.js
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

class MockEl {
    constructor(tag) {
        this.tagName = (tag || 'div').toUpperCase();
        this.children = [];
        this.attributes = {};
        this.dataset = {};
        this.style = {};
        this.classList = {
            _set: new Set(),
            add: (...xs) => xs.forEach(x => this.classList._set.add(x)),
            remove: (...xs) => xs.forEach(x => this.classList._set.delete(x)),
            toggle: (x, force) => {
                if (force === true) this.classList._set.add(x);
                else if (force === false) this.classList._set.delete(x);
                else if (this.classList._set.has(x)) this.classList._set.delete(x);
                else this.classList._set.add(x);
            },
            contains: x => this.classList._set.has(x)
        };
        this.listeners = {};
        this._innerHTML = '';
        this.textContent = '';
        this.value = '';
        this.hidden = false;
        this.disabled = false;
        this.parentElement = null;
        this.id = '';
    }
    set className(v) { this.classList._set = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get className() { return Array.from(this.classList._set).join(' '); }
    set innerHTML(v) { this._innerHTML = String(v); this.children = []; parseFragmentInto(this._innerHTML, this); }
    get innerHTML() { return this._innerHTML; }
    appendChild(ch) { ch.parentElement = this; this.children.push(ch); return ch; }
    remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(c => c !== this); }
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
    removeEventListener(ev, fn) { if (this.listeners[ev]) this.listeners[ev] = this.listeners[ev].filter(f => f !== fn); }
    dispatchEvent(ev) { (this.listeners[ev.type] || []).forEach(fn => fn(ev)); }
    click() { this.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {}, target: this, currentTarget: this }); }
    scrollIntoView() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 400 }; }
    querySelectorAll(sel) { return queryAll(this, sel); }
    querySelector(sel) { return queryAll(this, sel)[0] || null; }
}

function decodeAttr(s) {
    return s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function parseFragmentInto(markup, parent) {
    const tagRe = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g;
    const stack = [parent];
    const voidTags = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'line', 'circle', 'path', 'rect', 'polygon', 'stop']);
    let m;
    while ((m = tagRe.exec(markup)) !== null) {
        const isClose = m[1] === '/';
        const tag = m[2].toLowerCase();
        const attrsStr = m[3];
        const selfClose = attrsStr.endsWith('/') || voidTags.has(tag);
        if (isClose) { if (stack.length > 1) stack.pop(); continue; }
        const el = new MockEl(tag);
        const attrRe = /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
        let a;
        while ((a = attrRe.exec(attrsStr)) !== null) {
            const k = a[1];
            const v = a[2] != null ? decodeAttr(a[2]) : (a[3] != null ? decodeAttr(a[3]) : (a[4] || ''));
            el.attributes[k] = v;
            if (k === 'id') el.id = v;
            else if (k === 'class') el.className = v;
            else if (k === 'value') el.value = v;
            else if (k === 'hidden') el.hidden = true;
            else if (k.startsWith('data-')) {
                const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
                el.dataset[camel] = v;
            }
        }
        stack[stack.length - 1].appendChild(el);
        if (!selfClose && tag !== 'script' && tag !== 'style') stack.push(el);
    }
}

function matchesSingle(el, sel) {
    if (!sel) return true;
    const parts = sel.trim().match(/\[[^\]]+\]|[.#]?[^.#\[]+/g) || [];
    for (const p of parts) {
        if (p.startsWith('#')) { if (el.id !== p.slice(1)) return false; }
        else if (p.startsWith('.')) { if (!el.classList.contains(p.slice(1))) return false; }
        else if (p.startsWith('[')) {
            const m = /^\[([a-zA-Z0-9-]+)(?:="([^"]*)")?\]$/.exec(p);
            if (!m) return false;
            if (!Object.prototype.hasOwnProperty.call(el.attributes, m[1])) return false;
            if (m[2] != null && el.attributes[m[1]] !== m[2]) return false;
        } else if (p) { if (el.tagName !== p.toUpperCase()) return false; }
    }
    return true;
}

function queryAll(root, selector) {
    const out = [];
    const segs = selector.trim().split(/\s+/);
    function walk(node, matchFn) {
        for (const ch of node.children) { if (matchFn(ch)) out.push(ch); walk(ch, matchFn); }
    }
    if (segs.length === 1) walk(root, el => matchesSingle(el, segs[0]));
    else if (segs.length === 2) {
        const parents = [];
        walk(root, el => { if (matchesSingle(el, segs[0])) parents.push(el); return false; });
        const seen = new Set();
        parents.forEach(p => {
            function w2(n) {
                for (const c of n.children) {
                    if (matchesSingle(c, segs[1]) && !seen.has(c)) { seen.add(c); out.push(c); }
                    w2(c);
                }
            }
            w2(p);
        });
    }
    return out;
}

const rootDoc = new MockEl('document');
parseFragmentInto(html, rootDoc);
const store = {}, winListeners = {}, docListeners = {};

const sandbox = {
    console, Math, Date, JSON, Number, String, Array, Object, Boolean, RegExp, Error, Set, Map,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout, clearTimeout, TextEncoder, TextDecoder,
    innerWidth: 390,
    isSecureContext: true,
    screen: { orientation: { angle: 0 } },
    scrollTo() {},
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); } },
    location: { origin: 'https://localhost:8000', pathname: '/', hash: '' },
    history: { replaceState() {} },
    navigator: {},
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    document: {
        getElementById: id => queryAll(rootDoc, '#' + id)[0] || null,
        querySelectorAll: sel => queryAll(rootDoc, sel),
        querySelector: sel => queryAll(rootDoc, sel)[0] || null,
        createElement: tag => {
            if (tag === 'template') {
                const t = new MockEl('template');
                return { set innerHTML(h) { t.innerHTML = h; }, get content() { return { get firstChild() { return t.children[0] || new MockEl('div'); } }; } };
            }
            return new MockEl(tag);
        },
        body: rootDoc,
        addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); }
    },
    window: null
};
sandbox.window = sandbox;
sandbox.addEventListener = (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); };
sandbox.removeEventListener = (ev, fn) => { if (winListeners[ev]) winListeners[ev] = winListeners[ev].filter(f => f !== fn); };
sandbox.dispatchEvent = ev => { (winListeners[ev.type] || []).forEach(fn => fn(ev)); };

const ctx = vm.createContext(sandbox);
['js/data-terms.js', 'js/data-lunar.js', 'js/data-cities.js', 'js/bazi.js', 'js/ziwei.js', 'js/luopan.js', 'js/app.js', 'js/app-ziwei.js', 'js/app-luopan.js']
    .forEach(s => vm.runInContext(fs.readFileSync(path.join(ROOT, s), 'utf8'), ctx, { filename: s }));

(docListeners['DOMContentLoaded'] || []).forEach(fn => fn({ type: 'DOMContentLoaded' }));
sandbox.document.getElementById('btnNowDemo').click();

if (!sandbox.document.getElementById('page-mingpan').innerHTML.includes('十二长生全盘矩阵')) throw new Error('八字命盘缺失');
if (!sandbox.document.getElementById('page-dynamic').innerHTML.includes('八字多柱动态推演')) throw new Error('八字动态推演缺失');
if (!sandbox.document.getElementById('page-liuyue').innerHTML.includes('流日择吉')) throw new Error('流日择吉缺失');
if (!sandbox.document.getElementById('page-suiyun').innerHTML.includes('life-curve-svg')) throw new Error('90年生命曲线缺失');
if (!sandbox.document.getElementById('inputCard').classList.contains('collapsed')) throw new Error('移动端排盘后未自动折叠录入卡');
sandbox.document.getElementById('btnToggleForm').click();
if (sandbox.document.getElementById('inputCard').classList.contains('collapsed')) throw new Error('生辰折叠按钮失效');

sandbox.AppShared.switchDomain('ziwei');
const zw = sandbox.document.getElementById('ziweiMount');
if (!zw.innerHTML.includes('zw-grid')) throw new Error('紫微方盘缺失');
sandbox.document.querySelector('[data-zm="cards"]').click();
if (!zw.innerHTML.includes('zw-mode-cards')) throw new Error('紫微移动端卡片视图切换失败');
sandbox.document.querySelector('[data-zm="compact"]').click();
['di', 'ren', 'tian'].forEach(p => { sandbox.document.querySelector('[data-zp="' + p + '"]').click(); });
['patterns', 'flying', 'dynamic', 'chart'].forEach(t => { sandbox.document.querySelector('[data-zt="' + t + '"]').click(); });

sandbox.AppShared.switchDomain('luopan');
const lp = sandbox.document.getElementById('luopanMount');
if (!lp.innerHTML.includes('lpSvgDial')) throw new Error('罗盘SVG缺失');
['sanhe', 'sanyuan', 'comprehensive', 'basic'].forEach(m => {
    const btn = sandbox.document.querySelector('[data-lpmode="' + m + '"]');
    if (!btn) throw new Error('缺少罗盘制式按钮: ' + m);
    btn.click();
});
if (!lp.innerHTML.includes('天心十道') && !lp.innerHTML.includes('lpRotDisc')) throw new Error('罗盘可转内盘缺失');
sandbox.document.querySelector('[data-lpzoom="1.4"]').click();
sandbox.document.getElementById('btnQuickSun').click();
['sanhe', 'locate', 'floorplan', 'geoopt', 'xuankong'].forEach(t => { sandbox.document.querySelector('[data-lt="' + t + '"]').click(); });
sandbox.document.querySelector('[data-step="5"]').click();
sandbox.document.getElementById('btnLpFlip').click();
sandbox.document.getElementById('btnLpSnap').click();

// 模拟手机电子罗盘传感器定向更新与锁定保护
sandbox.document.getElementById('btnQuickCompass').click();
const beforeSensorDeg = sandbox.LuopanUI.getState().facingDeg;
(winListeners['deviceorientationabsolute'] || []).forEach(fn => fn({ type: 'deviceorientationabsolute', absolute: true, alpha: 270, beta: 10, gamma: 0 }));
const afterSensorDeg = sandbox.LuopanUI.getState().facingDeg;
if (Math.abs(afterSensorDeg - beforeSensorDeg) < 1) throw new Error('电子罗盘传感器定向未响应');
sandbox.document.getElementById('btnQuickLock').click();
(winListeners['deviceorientationabsolute'] || []).forEach(fn => fn({ type: 'deviceorientationabsolute', absolute: true, alpha: 90, beta: 10, gamma: 0 }));
if (Math.abs(sandbox.LuopanUI.getState().facingDeg - afterSensorDeg) > 0.01) throw new Error('罗盘锁定功能未阻止度数漂移');
sandbox.document.getElementById('btnQuickCompass').click();

console.log('UI 全链路集成测试通过 ✓（移动端折叠/四制式豪华罗盘/倾角传感器/紫微双视图/八字全息）');
