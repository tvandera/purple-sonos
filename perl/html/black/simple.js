// DOM updates and playback display
// Set an element's text when its content changes.
function updateText(name, text) {
    var element = document.getElementById(name);
    if (element && (!element.innerHTML || element.innerHTML != text)) {
        element.innerHTML = text;
    }
}

// Show an image, or hide it when no source is available.
function updateSrc(name, src) {
    var element = document.getElementById(name);
    if (!element) return;
    if (!src) {
        element.style.display = "none"
    } else {
        element.src = src
        element.style.display = "inline"
    }
}

// Display one of two mutually exclusive controls.
function updateToggle(first, second, doFirst) {
    document.getElementById(first).style.display = (doFirst ? "inline" : "none");
    document.getElementById(second).style.display = (doFirst ? "none" : "inline");
}

// Render the current track, transport, volume, and artwork.
function drawControl() {
    if (!zone_info) {
        return;
    }

    var info = "";

    if (zone_info.av.title) {
        info += zone_info.av.title + '<br>';
    }

    if (zone_info.av.isradio) {
        info += zone_info.av.current_track.stream_content + '<br>';
    } else if (zone_info.av.current_track) {
        if (zone_info.av.current_track.album) {
            info += "&nbsp;<em>album:</em> ";
            info += zone_info.av.current_track.album + '<br>';
        }
        if (zone_info.av.current_track.artist) {
            info += "&nbsp;<em>artist:</em> " + zone_info.av.current_track.artist + '<br>';
        }
    }

    if (!info) {
        info = "<em>Not playing</em>";
    }

    updateText('info', info);

    updateToggle("pause", "play", zone_info.av.transport_state == "PLAYING");
    updateToggle("muteoff", "muteon", zone_info.render.muted);
    updateText("volume", "" + zone_info.render.volume + "%");
    var image = zone_info.av.current_track.albumart;
    if (!image) image = "tiles/missingaa_lite.svg";
    updateSrc('albumart', image);

    renderQueue();
    update();
}

// Render the queue from zone_info data.
function renderQueue() {
    var queueList = document.getElementById("queue-list");
    if (!queueList) {
        return;
    }

    queueList.innerHTML = "";

    // If zone_info isn't loaded or no queue, leave the list empty
    if (!zone_info || !zone_info.queue) {
        return;
    }

    // Create and append queue items
    var queueItems = zone_info.queue.items || [];
    for (var i = 0; i < queueItems.length; i++) {
        var item = queueItems[i];

        // Create list item
        var li = document.createElement('li');
        li.setAttribute('onclick', "seek('" + escapeHtml(item.arg) + "');");

        // Create image
        var img = document.createElement('img');
        img.className = 'albumart';
        img.src = escapeHtml(item.albumart || 'tiles/missingaa_lite.svg');
        li.appendChild(img);

        // Create content div
        var contentDiv = document.createElement('div');

        // Create title
        var titleP = document.createElement('p');
        titleP.className = 'title';
        titleP.textContent = item.title || '';
        contentDiv.appendChild(titleP);

        // Create artist
        var artistP = document.createElement('p');
        artistP.className = 'artist';
        artistP.textContent = item.artist || '';
        contentDiv.appendChild(artistP);

        // Add content div to list item
        li.appendChild(contentDiv);

        // Add list item to queue list
        queueList.appendChild(li);
    }
}

// Escape HTML special characters for safe rendering.
function escapeHtml(text) {
    if (!text) return '';
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}


// Navigation and view selection
// Navigate to a section or load a URL with additional query arguments.
function goto(base, extra) {
    if (typeof extra !== 'undefined') {
        window.location.href = 'index.html?' + zone_arg + music_arg + extra;
        return;
    }

    var section = document.getElementById(base);
    if (section) section.scrollIntoView();
}

// Expand or collapse the queue panel.
function toggleQueue() {
    var queue = document.getElementById("queue");
    if (queue) queue.classList.toggle("open");
}

// Open the music browser for the selected query.
function browse(music_arg) {
    window.location.href = "index.html?" + zone_arg + music_arg;
}
// Select a zone and preserve the current music query.
function zone(name) {
    window.location.href = "index.html?zone=" + name + "&" + music_arg;
}

// Startup and zone refresh
// Prepare the page for the selected zone and fetch its current state.
function initialize() {
    if (!zone_arg && default_zone_arg) {
        window.location.replace("index.html?" + default_zone_arg + music_arg);
        return;
    }

    var hasZone = Boolean(zone_arg);
    document.getElementById("no-zone").style.display = hasZone ? "none" : "block";
    var controls = ["current-track-info", "control", "mute", "volumes", "queueicon"];
    for (var i = 0; i < controls.length; i++) {
        document.getElementById(controls[i]).style.display = hasZone ? "" : "none";
    }

    update();
}

var zone_info = null;

// Fetch the latest zone state and redraw the controls.
function update() {
    if (!zone_arg) return;

    cmd = zone_info ? "Wait" : "None";
    r = send(cmd, "", function () {
        zone_info = JSON.parse(this.responseText);
        last_update = zone_info.last_update;
        drawControl();
    }, "zone");
}

// Send an API request and optionally invoke a callback on completion.
function send(cmd, params, callback, what) {
    if (typeof params === "undefined") params = "";
    if (typeof callback === "undefined") callback = null;
    if (typeof what === "undefined") what = "none";

    var timeout = callback ? 5 : 0;
    var url = '/api?what=' + what + '&timeout=' + timeout + '&' + zone_arg + 'action=' + cmd;
    if (params) url += '&' + params;
    if (last_update) url += '&lastupdate=' + last_update;
    var r = new XMLHttpRequest();
    r.open("GET", url, true);
    if (callback) {
        r.onreadystatechange = function () {
            if (r.readyState === 4) callback.call(r);
        };
    }

    r.send();
    return r;
}

//---
// Queue actions
//---

// Clear every item from the queue.
function removeall() { send("RemoveAll"); }
// Seek to the supplied queue position or time.
function seek(queue_arg) { send("Seek", queue_arg); }
// Start playback of the selected music query.
function play(music_arg) { send("play", music_arg); }
// Add the selected music query to the queue and open playback.
function add(music_arg) { send("add", music_arg); }

//--
//  Volume controls
// --

// Lower volume by five points, clamped to the minimum.
function softer() {
    if (!zone_info || !zone_info.render) return;
    zone_info.render.volume -= 5;
    if (zone_info.render.volume < 0) zone_info.render.volume = 0;
    send('SetVolume', 'volume=' + zone_info.render.volume);
    updateText("volume", "" + zone_info.render.volume + "%");
}

// Raise volume by five points, clamped to the maximum.
function louder() {
    if (!zone_info || !zone_info.render) return;
    zone_info.render.volume = Number(zone_info.render.volume) + 5;
    if (zone_info.render.volume > 100) zone_info.render.volume = 100;
    send('SetVolume', 'volume=' + zone_info.render.volume);
    updateText("volume", "" + zone_info.render.volume + "%");
}


