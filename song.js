'use strict';
// Plays the music: one track after the other, then round again.
(() => {
  const TRACKS = ['music/1.mp3', 'music/2.mp3'];
  // On this computer, a song.mp3 next to the page plays instead (see README).
  const onThisComputer = ['', 'localhost', '127.0.0.1'].includes(location.hostname);
  const button = document.getElementById('start');

  let queue = onThisComputer ? ['song.mp3'] : TRACKS;
  let at = 0;
  let wanted = false; // pressed start, and not paused since
  let failures = 0;

  const song = new Audio(queue[0]);
  song.preload = 'auto';

  function play() {
    song.play().catch(() => {}); // a track that won't load is handled by 'error'
  }

  function goTo(index) {
    at = index % queue.length;
    song.src = queue[at];
    if (wanted) play();
  }

  button.addEventListener('click', () => {
    window.beach.start();
    wanted = song.paused;
    if (wanted) play();
    else song.pause();
  });

  song.addEventListener('playing', () => {
    failures = 0;
    button.setAttribute('aria-label', 'Pause the music');
    window.beach.setPlaying(true);
  });
  song.addEventListener('pause', () => {
    button.setAttribute('aria-label', 'Play the music');
    window.beach.setPlaying(false);
  });
  song.addEventListener('ended', () => goTo(at + 1));
  song.addEventListener('error', () => {
    if (queue !== TRACKS) {
      queue = TRACKS;
      goTo(0);
    } else if (++failures < queue.length) {
      goTo(at + 1);
    }
  });

  if (window.startPressed) button.click();
})();
