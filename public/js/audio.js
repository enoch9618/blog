/* 音频播放器：封面即播放按钮，同一时间只响一个；播放列表自动续播 */
(function () {
  'use strict';

  function init() {
    var players = Array.prototype.slice.call(document.querySelectorAll('[data-audio-player]'));
    players.forEach(function (root) {
      var audio = root.querySelector('audio.media-native');
      var play = root.querySelector('[data-play]');
      if (!audio || !play) return;
      play.hidden = false;

      var sync = function () {
        root.classList.toggle('is-playing', !audio.paused && !audio.ended);
      };
      play.addEventListener('click', function () {
        if (audio.paused) {
          /* 暂停其它播放器（单实例播放） */
          document.querySelectorAll('[data-audio-player] audio').forEach(function (a) {
            if (a !== audio && !a.paused) a.pause();
          });
          audio.play();
        } else {
          audio.pause();
        }
      });
      audio.addEventListener('play', sync);
      audio.addEventListener('pause', sync);
      audio.addEventListener('ended', function () {
        sync();
        /* 播放列表：自动播下一首 */
        var list = root.closest('[data-playlist]');
        if (list) {
          var rows = list.querySelectorAll('[data-audio-player]');
          var idx = Array.prototype.indexOf.call(rows, root);
          if (idx >= 0 && idx < rows.length - 1) {
            var next = rows[idx + 1].querySelector('audio');
            if (next) next.play();
          }
        }
      });
      /* 高亮当前播放行 */
      audio.addEventListener('play', function () {
        var list = root.closest('[data-playlist]');
        if (list) {
          list.querySelectorAll('[data-audio-player]').forEach(function (r) {
            r.classList.toggle('is-current', r === root);
          });
        }
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
