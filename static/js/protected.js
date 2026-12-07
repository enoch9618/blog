/* 受保护文章解锁：PBKDF2-SHA-256 + AES-256-GCM（配合 tools/protect/seal.mjs） */
(function () {
  'use strict';

  var MAGIC_V1 = 'PLB1';
  var MAGIC_V2 = 'PLB2';
  var encoder = new TextEncoder();
  var decoder = new TextDecoder();

  var root = document.querySelector('[data-protected]');
  if (!root) return;
  var lock = root.querySelector('[data-protected-lock]');
  var form = root.querySelector('[data-protected-form]');
  var input = form && form.querySelector('input[type="password"]');
  var button = form && form.querySelector('button[type="submit"]');
  var status = root.querySelector('[data-protected-status]');
  var slot = root.querySelector('[data-protected-content]');
  if (!lock || !form || !input || !button || !status || !slot) return;
  var text = root.dataset;
  var blobURLs = [];

  function readJSON(raw) { try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }

  function base64ToBytes(value) {
    var binary = atob(String(value).replace(/\s+/g, ''));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  var decodeBase64Text = function (value) { return decoder.decode(base64ToBytes(value)); };

  function normalizeRoute(path) {
    var route = path.indexOf('/') === 0 ? path : '/' + path;
    try { route = decodeURI(route); } catch (e) {}
    route = route.replace(/\/index\.html$/, '/');
    return route.charAt(route.length - 1) === '/' ? route : route + '/';
  }

  function setState(state, message) {
    lock.dataset.state = state;
    status.textContent = message;
    var working = state === 'working';
    input.disabled = working;
    button.disabled = working;
  }
  function fail(message) { setState('error', message); input.focus(); input.select(); }

  function safeDecode(path) { try { return decodeURI(path); } catch (e) { return path; } }

  function render(html, files) {
    var assets = new Map();
    files.forEach(function (file) {
      var url = URL.createObjectURL(new Blob([file.bytes], { type: file.mime }));
      blobURLs.push(url);
      assets.set(safeDecode(file.url), { url: url, download: !/^(image|audio|video)\//.test(file.mime), name: file.name.split('/').pop() });
    });
    var template = document.createElement('template');
    template.innerHTML = html;
    if (assets.size) rewriteReferences(template.content, assets);
    slot.replaceChildren(template.content);
    slot.hidden = false;
    lock.hidden = true;
    slot.focus({ preventScroll: true });
  }

  function parseSrcset(value) {
    var candidates = [];
    var i = 0;
    while (i < value.length) {
      while (i < value.length && /[\s,]/.test(value[i])) i++;
      if (i >= value.length) break;
      var from = i;
      while (i < value.length && !/\s/.test(value[i])) i++;
      var url = value.slice(from, i);
      var descriptor = '';
      if (url.charAt(url.length - 1) === ',') {
        url = url.replace(/,+$/, '');
      } else {
        var start = i;
        while (i < value.length && value[i] !== ',') i++;
        descriptor = value.slice(start, i).trim();
        i++;
      }
      if (url) candidates.push(descriptor ? url + ' ' + descriptor : url);
    }
    return candidates;
  }

  function rewriteReferences(rootEl, assets) {
    function swap(value) {
      if (!value || /^(#|data:|blob:)/.test(value)) return null;
      try {
        var url = new URL(value, document.baseURI);
        var asset = assets.get(safeDecode(url.pathname));
        return asset ? { value: asset.url + url.hash, asset: asset } : null;
      } catch (e) { return null; }
    }
    rootEl.querySelectorAll('*').forEach(function (el) {
      ['src', 'href', 'poster'].forEach(function (name) {
        var hit = swap(el.getAttribute(name));
        if (!hit) return;
        el.setAttribute(name, hit.value);
        if (name === 'href' && el.tagName === 'A' && hit.asset.download) el.setAttribute('download', hit.asset.name);
      });
      var srcset = el.getAttribute('srcset');
      if (srcset) {
        el.setAttribute('srcset', parseSrcset(srcset).map(function (candidate) {
          var space = candidate.search(/\s/);
          var hit = swap(space === -1 ? candidate : candidate.slice(0, space));
          return hit ? hit.value + (space === -1 ? '' : candidate.slice(space)) : candidate;
        }).join(', '));
      }
      Array.prototype.slice.call(el.attributes).forEach(function (attr) {
        if (!attr.name.indexOf('data-') === 0) return;
        var hit = swap(attr.value);
        if (hit) el.setAttribute(attr.name, hit.value);
      });
      var style = el.getAttribute('style');
      if (style && style.indexOf('url(') !== -1) {
        el.setAttribute('style', style.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, function (full, q, src) {
          var hit = swap(src);
          return hit ? 'url(' + q + hit.value + q + ')' : full;
        }));
      }
    });
  }

  function createPayloadLoader(url) {
    var pending = null;
    return function () {
      if (!pending) {
        pending = (function () {
          return fetch(url, { cache: 'no-cache' }).then(function (response) {
            if (!response.ok) throw new Error('unavailable');
            return response.arrayBuffer();
          }).then(function (buffer) {
            var bytes = new Uint8Array(buffer);
            if (bytes.length < 9) throw new Error('format');
            var magic = decoder.decode(bytes.subarray(0, 4));
            if (magic !== MAGIC_V1 && magic !== MAGIC_V2) throw new Error('format');
            var headerLength = new DataView(bytes.buffer, bytes.byteOffset + 4, 4).getUint32(0);
            var header = readJSON(decoder.decode(bytes.subarray(8, 8 + headerLength)));
            var expectedVersion = magic === MAGIC_V2 ? 2 : 1;
            if (header && header.version !== expectedVersion) throw new Error('format');
            if (!header || header.kdf !== 'PBKDF2-SHA-256' || header.iterations < 100000 || header.iterations > 10000000) throw new Error('format');
            if (normalizeRoute(header.route) !== normalizeRoute(location.pathname)) throw new Error('format');
            return { header: header, ciphertext: bytes.subarray(8 + headerLength) };
          });
        })().catch(function (error) { pending = null; throw error; });
      }
      return pending;
    };
  }

  function decryptPayload(load, password) {
    return load().then(function (payload) {
      var header = payload.header;
      var material = crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
      return material.then(function (m) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', hash: 'SHA-256', salt: base64ToBytes(header.salt), iterations: header.iterations },
          m, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
        );
      }).then(function (key) {
        var aadPrefix = header.version === 2 ? 'hugo-protected:v2:' : 'hugo-protected:v1:';
        return crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: base64ToBytes(header.iv), tagLength: 128, additionalData: encoder.encode(aadPrefix + header.route) },
          key, payload.ciphertext
        );
      }).then(function (plaintextBuf) {
        var plaintext = new Uint8Array(plaintextBuf);
        var manifestLength = new DataView(plaintext.buffer, plaintext.byteOffset, 4).getUint32(0);
        var manifest = readJSON(decoder.decode(plaintext.subarray(4, 4 + manifestLength)));
        if (!manifest || !manifest.html || !Array.isArray(manifest.files)) throw new Error('format');
        var data = plaintext.subarray(4 + manifestLength);
        function part(ref) {
          if (!Number.isSafeInteger(ref.offset) || !Number.isSafeInteger(ref.length) || ref.offset < 0 || ref.offset + ref.length > data.length) throw new Error('format');
          return data.subarray(ref.offset, ref.offset + ref.length);
        }
        var html = decoder.decode(part(manifest.html));
        if (manifest.version === 2) {
          return { html: html, files: [], blobs: manifest.files };
        }
        return {
          html: html,
          files: manifest.files.map(function (f) { return { url: f.url, name: f.name, mime: f.mime, bytes: part(f) }; }),
          blobs: []
        };
      });
    });
  }

  function decryptMediaBlobs(blobs, onProgress) {
    var results = new Array(blobs.length);
    var next = 0;
    var done = 0;
    function worker() {
      while (next < blobs.length) {
        var index = next++;
        var entry = blobs[index];
        var promise = fetch(new URL(entry.blob, location.origin)).then(function (response) {
          if (!response.ok) throw new Error('unavailable');
          return response.arrayBuffer();
        }).then(function (buffer) {
          var ciphertext = new Uint8Array(buffer);
          return crypto.subtle.importKey('raw', base64ToBytes(entry.key), { name: 'AES-GCM' }, false, ['decrypt']).then(function (key) {
            return crypto.subtle.decrypt(
              { name: 'AES-GCM', iv: base64ToBytes(entry.iv), tagLength: 128, additionalData: encoder.encode('hugo-protected:v2:asset:' + entry.url) },
              key, ciphertext
            );
          });
        }).then(function (bytes) {
          results[index] = { url: entry.url, name: entry.name, mime: entry.mime, bytes: new Uint8Array(bytes) };
          onProgress(++done);
        });
        /* Serialize within a worker slot (keep it simple & robust). */
        return promise.then(worker);
      }
      return Promise.resolve();
    }
    var concurrency = Math.min(3, blobs.length);
    var tasks = [];
    for (var i = 0; i < concurrency; i++) tasks.push(worker());
    return Promise.all(tasks).then(function () { return results; });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var password = input.value;
    if (!password) return fail(text.textEmpty);

    var sealed = readJSON(document.getElementById('icy-protected-config') ? document.getElementById('icy-protected-config').textContent : null);

    if (sealed && sealed.payload) {
      if (!globalThis.crypto || !crypto.subtle) return fail(text.textUnsupported);
      setState('working', text.textWorking);
      var loader = createPayloadLoader(new URL(sealed.payload, location.origin + normalizeRoute(location.pathname)));
      decryptPayload(loader, password).then(function (result) {
        var filesPromise = result.blobs && result.blobs.length
          ? decryptMediaBlobs(result.blobs, function (done) {
              setState('working', (text.textLoadingMedia || text.textWorking) + ' (' + done + '/' + result.blobs.length + ')');
            })
          : Promise.resolve(result.files);
        return filesPromise.then(function (files) {
          setState('done', '');
          render(result.html, files);
        });
      }).catch(function (error) {
        var wrong = error && error.name === 'OperationError';
        fail(wrong ? text.textWrong : text.textUnavailable);
      });
      return;
    }

    /* 未封存（hugo server）的开发预览 */
    var buildRaw = document.getElementById('icy-protected-build');
    var sourceRaw = document.getElementById('icy-protected-source');
    var build = readJSON(buildRaw ? decodeBase64Text(buildRaw.textContent) : null);
    if (!build || !sourceRaw) return fail(text.textUnavailable);
    if (password !== build.password) return fail(text.textWrong);
    setState('working', text.textWorking);
    render(decodeBase64Text(sourceRaw.textContent), []);
    setState('done', '');
  });

  window.addEventListener('pagehide', function (event) {
    if (!event.persisted) {
      blobURLs.forEach(function (url) { URL.revokeObjectURL(url); });
      blobURLs = [];
    }
  });
})();
