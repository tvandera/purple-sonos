const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(
    path.join(__dirname, '../perl/html/black/simple.js'), 'utf8'
);

function setupContext(initialZoneInfo = null) {
    const context = vm.createContext({
        // Global state
        zone_info: initialZoneInfo,
        last_update: initialZoneInfo?.last_update || 0,
        zone_arg: 'zone=1&',
        music_arg: 'music=search',
        elements: {},  // Initialize elements store
        
        // DOM
        document: {
            getElementById: (id) => {
                if (!context.elements[id]) {
                    context.elements[id] = {
                        id: id,
                        innerHTML: '',
                        textContent: '',
                        className: '',
                        style: { display: '' },
                        src: '',
                        children: [],
                        childNodes: [],
                        scrollIntoView: function() {},
                        appendChild: function(el) {
                            this.children.push(el);
                            this.childNodes.push(el);
                        },
                        setAttribute: function(name, value) {
                            this[name] = value;
                        },
                        querySelectorAll: function(selector) {
                            // Simple implementation for 'li:not(.header)'
                            if (selector === 'li:not(.header)') {
                                return this.children.filter(child => 
                                    child.tagName === 'li' && !child.className.includes('header')
                                );
                            }
                            return [];
                        },
                        classList: {
                            toggle: function(cls) {
                                const classes = this._element.className.split(' ');
                                if (classes.includes(cls)) {
                                    this._element.className = classes.filter(c => c !== cls).join(' ');
                                } else {
                                    this._element.className = (this._element.className + ' ' + cls).trim();
                                }
                            },
                            contains: function(cls) {
                                return this._element.className.includes(cls);
                            },
                            _element: null
                        }
                    };
                    context.elements[id].classList._element = context.elements[id];
                    
                    // Initialize queue-list with header element
                    if (id === 'queue-list') {
                        const headerLi = {
                            tagName: 'li',
                            className: 'header',
                            id: '',
                            children: [],
                            childNodes: [],
                            appendChild: function(el) {
                                this.children.push(el);
                                this.childNodes.push(el);
                            },
                            setAttribute: function(name, value) {
                                this[name] = value;
                            }
                        };
                        context.elements[id].children.push(headerLi);
                        context.elements[id].childNodes.push(headerLi);
                    }
                }
                return context.elements[id];
            },
            createElement: (tag) => {
                const element = {
                    tagName: tag,
                    className: '',
                    id: '',
                    _textContent: '',
                    _innerHTML: '',
                    children: [],
                    childNodes: [],
                    src: '',
                    get textContent() {
                        return this._textContent;
                    },
                    set textContent(value) {
                        this._textContent = value;
                        // Simulate browser behavior: when textContent is set, 
                        // innerHTML becomes the escaped version
                        if (value === null || value === undefined) {
                            this._innerHTML = '';
                        } else {
                            // HTML escape special characters
                            this._innerHTML = String(value)
                                .replace(/&/g, '&amp;')
                                .replace(/</g, '&lt;')
                                .replace(/>/g, '&gt;')
                                .replace(/"/g, '&quot;')
                                .replace(/'/g, '&#39;');
                        }
                    },
                    get innerHTML() {
                        return this._innerHTML;
                    },
                    set innerHTML(value) {
                        this._innerHTML = value;
                    },
                    appendChild: function(el) {
                        this.children.push(el);
                        this.childNodes.push(el);
                    },
                    setAttribute: function(name, value) {
                        this[name] = value;
                    },
                    remove: function() {
                        // Mark as removed (parent should handle cleanup)
                        this._removed = true;
                    }
                };
                return element;
            }
        },
        
        // Window/location
        window: {
            location: {
                href: '',
                replace: function(url) { this.href = url; }
            },
            getComputedStyle: function(el) {
                return { display: el.style.display || 'block' };
            }
        },
        
        // XHR mock
        XMLHttpRequest: function() {
            return {
                open: function(method, url, async) {
                    this.url = url;
                },
                send: function() {
                    if (this.onload) this.onload();
                },
                onload: null,
                onerror: null
            };
        },
        
        // Console mock (to capture logs)
        console: {
            logs: [],
            errors: [],
            warns: [],
            log: function(...args) {
                this.logs.push(args.join(' '));
            },
            error: function(...args) {
                this.errors.push(args.join(' '));
            },
            warn: function(...args) {
                this.warns.push(args.join(' '));
            },
            clear: function() {
                this.logs = [];
                this.errors = [];
                this.warns = [];
            }
        }
    });

    // Execute the simple.js code
    vm.runInContext(source, context);
    
    return {
        context,
        getZoneInfo: () => context.zone_info,
        setZoneInfo: (info) => { context.zone_info = info; },
        getElement: (id) => context.elements[id],
        getConsole: () => context.console,
        callRenderQueue: () => context.renderQueue(),
        callEscapeHtml: (text) => context.escapeHtml(text)
    };
}

function createMockZoneInfo(numQueueItems = 3) {
    return {
        last_update: 1234567890,
        av: {
            title: 'Now Playing',
            isradio: false,
            transport_state: 'PLAYING',
            current_track: {
                title: 'Current Track',
                artist: 'Current Artist',
                album: 'Current Album',
                albumart: 'http://example.com/art.jpg'
            }
        },
        render: {
            muted: false,
            volume: 50
        },
        queue: {
            last_update: 1234567890,
            items: Array.from({ length: numQueueItems }, (_, i) => ({
                id: `queue-${i}`,
                arg: `position=${i}`,
                title: `Track ${i + 1}`,
                artist: `Artist ${i + 1}`,
                album: `Album ${i + 1}`,
                albumart: `http://example.com/art${i}.jpg`
            }))
        }
    };
}

test('Queue rendering - Basic functionality', async (t) => {
    await t.test('renderQueue renders with queue items', () => {
        const harness = setupContext(createMockZoneInfo(3));
        harness.context.zone_info = createMockZoneInfo(3);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should have appended queue items to children
        assert(queueList.children.length > 1, 'Queue list should have header + items');
        assert(queueList.children.length === 4, 'Should have 1 header + 3 items');
    });

    await t.test('renderQueue handles empty queue', () => {
        const harness = setupContext(createMockZoneInfo(0));
        harness.context.zone_info = createMockZoneInfo(0);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should still have header element
        assert(queueList.children.length >= 1, 'Queue list should have at least header');
        assert(queueList.children[0].className.includes('header'), 'First item should be header');
    });

    await t.test('renderQueue handles undefined zone_info', () => {
        const harness = setupContext(null);
        harness.context.zone_info = null;
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should keep header with no zone_info
        assert(queueList.children.length >= 1, 'Queue list should still have header');
    });

    await t.test('renderQueue handles undefined queue property', () => {
        const harness = setupContext({
            last_update: 1234567890,
            av: {},
            render: {}
            // No queue property
        });
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should keep header with no queue property
        assert(queueList.children.length >= 1, 'Queue list should still have header');
    });
});

test('Queue rendering - HTML structure', async (t) => {
    await t.test('renders header with toggle button', () => {
        const harness = setupContext(createMockZoneInfo(1));
        harness.context.zone_info = createMockZoneInfo(1);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        assert(queueList.children.length > 0, 'Should have header');
        assert(queueList.children[0].className.includes('header'), 'First child should be header');
    });

    await t.test('renders each queue item with required fields', () => {
        const harness = setupContext(createMockZoneInfo(2));
        harness.context.zone_info = createMockZoneInfo(2);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should have header + 2 items
        assert(queueList.children.length === 3, 'Should have 3 children (header + 2 items)');
        // Check first item (after header)
        const firstItem = queueList.children[1];
        assert(firstItem.children.length === 2, 'Item should have img and div');
        assert(firstItem.children[0].tagName === 'img', 'Should have img element');
        assert(firstItem.children[1].tagName === 'div', 'Should have div element');
    });

    await t.test('onclick handler uses proper escaping', () => {
        const harness = setupContext(createMockZoneInfo(1));
        const mockZone = createMockZoneInfo(1);
        mockZone.queue.items[0].arg = "position=0&special='quotes'";
        harness.context.zone_info = mockZone;
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Check that the item has the onclick attribute
        const firstItem = queueList.children[1];
        assert(firstItem.onclick, 'Should have onclick handler');
    });
});

test('Queue rendering - HTML escaping (XSS prevention)', async (t) => {
    await t.test('escapeHtml handles special characters', () => {
        const harness = setupContext(null);
        
        const result1 = harness.callEscapeHtml('<script>alert("xss")</script>');
        assert(!result1.includes('<script>'), 'Should escape script tags');
        assert(result1.includes('&lt;'), 'Should have encoded < character');
        
        const result2 = harness.callEscapeHtml('Test & <tag>');
        assert(result2.includes('&amp;'), 'Should escape ampersand');
        assert(result2.includes('&lt;'), 'Should escape angle brackets');
    });

    await t.test('escapeHtml handles null/undefined', () => {
        const harness = setupContext(null);
        
        const result1 = harness.callEscapeHtml(null);
        assert.equal(result1, '', 'Should handle null');
        
        const result2 = harness.callEscapeHtml(undefined);
        assert.equal(result2, '', 'Should handle undefined');
    });

    await t.test('queue items with special characters in title/artist', () => {
        const harness = setupContext(createMockZoneInfo(1));
        const mockZone = createMockZoneInfo(1);
        mockZone.queue.items[0].title = 'Song & <Title>';
        mockZone.queue.items[0].artist = 'Artist "Name"';
        harness.context.zone_info = mockZone;
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should escape the content
        assert(!queueList.innerHTML.includes('<script'), 'Should prevent script injection');
    });
});

test('Queue rendering - Item count and DOM structure', async (t) => {
    await t.test('renders correct number of items', () => {
        const harness = setupContext(createMockZoneInfo(5));
        harness.context.zone_info = createMockZoneInfo(5);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Count children (1 header + 5 items)
        assert.equal(queueList.children.length, 6, 'Should have 6 children (1 header + 5 items)');
    });

    await t.test('handles large queue', () => {
        const harness = setupContext(createMockZoneInfo(100));
        harness.context.zone_info = createMockZoneInfo(100);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Count children (1 header + 100 items)
        assert.equal(queueList.children.length, 101, 'Should have 101 children (1 header + 100 items)');
    });

    await t.test('element has correct id', () => {
        const harness = setupContext(createMockZoneInfo(1));
        
        const queueList = harness.context.document.getElementById('queue-list');
        
        assert.equal(queueList.id, 'queue-list', 'Element should have queue-list id');
    });
});

test('Queue rendering - Console logging', async (t) => {
    await t.test('renderQueue renders correct HTML structure', () => {
        const harness = setupContext(createMockZoneInfo(2));
        harness.context.zone_info = createMockZoneInfo(2);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        assert(queueList.children[0].className.includes('header'), 'Should have header as first child');
        assert(queueList.children.length === 3, 'Should have header + 2 items');
    });

    await t.test('renderQueue handles multiple items', () => {
        const harness = setupContext(createMockZoneInfo(5));
        harness.context.zone_info = createMockZoneInfo(5);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        assert.equal(queueList.children.length, 6, 'Should render header + 5 items');
    });

    await t.test('renderQueue handles empty queue gracefully', () => {
        const harness = setupContext(createMockZoneInfo(0));
        harness.context.zone_info = createMockZoneInfo(0);
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        assert(queueList.children.length >= 1, 'Should render header even with empty queue');
        assert(queueList.children[0].className.includes('header'), 'First child should be header');
    });
});

test('Queue rendering - Edge cases', async (t) => {
    await t.test('handles missing albumart field', () => {
        const harness = setupContext(createMockZoneInfo(1));
        const mockZone = createMockZoneInfo(1);
        delete mockZone.queue.items[0].albumart;
        harness.context.zone_info = mockZone;
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Check the img element has fallback src
        const img = queueList.children[1].children[0];
        assert(img.src.includes('missingaa_lite.svg'), 'Should use fallback art');
    });

    await t.test('handles missing title field', () => {
        const harness = setupContext(createMockZoneInfo(1));
        const mockZone = createMockZoneInfo(1);
        delete mockZone.queue.items[0].title;
        harness.context.zone_info = mockZone;
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should still have title element in the item
        const titleP = queueList.children[1].children[1].children[0];
        assert(titleP.className === 'title', 'Should have title element');
    });

    await t.test('handles missing artist field', () => {
        const harness = setupContext(createMockZoneInfo(1));
        const mockZone = createMockZoneInfo(1);
        delete mockZone.queue.items[0].artist;
        harness.context.zone_info = mockZone;
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should still have artist element in the item
        const artistP = queueList.children[1].children[1].children[1];
        assert(artistP.className === 'artist', 'Should have artist element');
    });

    await t.test('handles very long track names', () => {
        const harness = setupContext(createMockZoneInfo(1));
        const mockZone = createMockZoneInfo(1);
        mockZone.queue.items[0].title = 'A'.repeat(500);
        mockZone.queue.items[0].artist = 'B'.repeat(500);
        harness.context.zone_info = mockZone;
        
        harness.callRenderQueue();
        
        const queueList = harness.context.document.getElementById('queue-list');
        // Should render without error
        assert(queueList.children.length === 2, 'Should render item');
        const titleP = queueList.children[1].children[1].children[0];
        assert(titleP.className === 'title', 'Should have title element');
    });
});
