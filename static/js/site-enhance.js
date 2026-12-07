/* 站点质感增强：阅读进度条 + 图片查看器（支持翻页） */
(function () {
  'use strict';

  /* —— 阅读进度条 —— */
  function initReadingProgress() {
    var bar = document.createElement('div');
    bar.className = 'reading-progress';
    document.body.appendChild(bar);

    var update = function () {
      var doc = document.documentElement;
      var max = doc.scrollHeight - doc.clientHeight;
      var p = max > 0 ? doc.scrollTop / max : 0;
      bar.style.width = (p * 100).toFixed(2) + '%';
    };

    var ticking = false;
    window.addEventListener('scroll', function () {
      if (!ticking) {
        window.requestAnimationFrame(function () {
          update();
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* —— 图片查看器 —— */
  function initViewer() {
    var links = Array.prototype.slice.call(document.querySelectorAll('a[data-viewer]'));
    if (!links.length) return;

    var lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.setAttribute('hidden', '');
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.innerHTML =
      '<button type="button" class="lightbox-button lightbox-close" aria-label="关闭">×</button>' +
      '<button type="button" class="lightbox-button lightbox-prev" aria-label="上一张">‹</button>' +
      '<button type="button" class="lightbox-button lightbox-next" aria-label="下一张">›</button>' +
      '<p class="lightbox-counter" aria-live="polite"></p>' +
      '<figure><img alt=""><figcaption></figcaption></figure>';
    document.body.appendChild(lb);

    var lbImg = lb.querySelector('img');
    var lbCap = lb.querySelector('figcaption');
    var lbCounter = lb.querySelector('.lightbox-counter');
    var items = [];
    var index = 0;

    function collect() {
      items = links.map(function (link) {
        var figure = link.closest('figure');
        var img = link.querySelector('img');
        return {
          link: link,
          href: link.getAttribute('href'),
          alt: img ? (img.getAttribute('alt') || '') : '',
          caption: figure && figure.querySelector(':scope > figcaption')
            ? figure.querySelector(':scope > figcaption').textContent.trim()
            : '',
          width: Number(link.getAttribute('data-width')) || 0,
          height: Number(link.getAttribute('data-height')) || 0
        };
      });
    }

    function show(i) {
      index = (i + items.length) % items.length;
      var item = items[index];
      if (item.width && item.height) {
        lbImg.width = item.width;
        lbImg.height = item.height;
      } else {
        lbImg.removeAttribute('width');
        lbImg.removeAttribute('height');
      }
      lbImg.src = item.href;
      lbImg.alt = item.alt;
      lbCap.textContent = item.caption;
      lbCap.style.display = item.caption ? '' : 'none';
      lbCounter.textContent = items.length > 1 ? (index + 1) + ' / ' + items.length : '';
      lbCounter.style.display = items.length > 1 ? '' : 'none';
    }

    function open(link) {
      collect();
      lb.hidden = false;
      document.body.classList.add('lightbox-open');
      show(Math.max(0, items.map(function (x) { return x.link; }).indexOf(link)));
    }

    function close() {
      lb.hidden = true;
      lbImg.src = '';
      document.body.classList.remove('lightbox-open');
    }

    function next() { show(index + 1); }
    function prev() { show(index - 1); }

    document.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a[data-viewer]') : null;
      if (!link || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      open(link);
    });

    lb.querySelector('.lightbox-close').addEventListener('click', close);
    lb.querySelector('.lightbox-prev').addEventListener('click', prev);
    lb.querySelector('.lightbox-next').addEventListener('click', next);

    lb.addEventListener('click', function (e) {
      if (e.target === lb) close();
    });

    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') { close(); }
      else if (e.key === 'ArrowLeft') { prev(); }
      else if (e.key === 'ArrowRight') { next(); }
      else if (e.key === 'Home') { show(0); }
      else if (e.key === 'End') { show(items.length - 1); }
    });

    /* 触屏滑动翻页 */
    var startX = null;
    lb.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' && e.isPrimary) startX = e.clientX;
    });
    lb.addEventListener('pointerup', function (e) {
      if (startX === null) return;
      var dx = e.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 48 && items.length > 1) {
        if (dx < 0) next(); else prev();
      }
    });
    lb.addEventListener('pointercancel', function () { startX = null; });
  }

  /* —— 代码复制按钮 —— */
  function initCodeCopy() {
    var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-code-copy]'));
    if (!buttons.length) return;

    function copyText(text, button) {
      if (navigator.clipboard) return navigator.clipboard.writeText(text);
      var area = document.createElement('textarea');
      area.value = text;
      area.readOnly = true;
      area.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.body.appendChild(area);
      area.select();
      try {
        if (!document.execCommand('copy')) throw new Error('copy refused');
      } finally {
        document.body.removeChild(area);
        button.focus({ preventScroll: true });
      }
      return Promise.resolve();
    }

    buttons.forEach(function (button) {
      var block = button.closest('[data-code-block]');
      var timer = 0;
      button.addEventListener('click', function () {
        var code = block && block.querySelector('pre code');
        if (!code) return;
        var clone = code.cloneNode(true);
        Array.prototype.forEach.call(clone.querySelectorAll('.ln, .lnt'), function (el) { el.remove(); });
        var text = clone.textContent.replace(/\n$/, '');
        var set = function (state) {
          delete button.dataset.state;
          void button.offsetWidth;
          button.dataset.state = state;
          window.clearTimeout(timer);
          timer = window.setTimeout(function () { delete button.dataset.state; }, 2000);
        };
        copyText(text, button).then(function () { set('copied'); }, function () { set('failed'); });
      });
    });
  }

  function init() {
    initReadingProgress();
    initViewer();
    initCodeCopy();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
