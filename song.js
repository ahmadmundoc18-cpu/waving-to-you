'use strict';
// On this computer the song plays from song.mp3. On the public site, which
// doesn't carry the file, it plays from the official YouTube upload in the TV.
(() => {
  const VIDEO_ID = 'KA81tt1ifaA';
  const startButton = document.getElementById('start');
  const tv = document.getElementById('tv');
  const onThisComputer = ['', 'localhost', '127.0.0.1'].includes(location.hostname);
  let player = null;
  let ready = false;
  let wantPlay = false;
  let playing = false;
  let failed = false;

  function begin() {
    startButton.hidden = true;
    window.beach.start();
  }

  function play() {
    wantPlay = true;
    if (!ready || failed) return;
    player.playVideo();
    // Some browsers only allow sound after a tap on the player itself.
    setTimeout(() => {
      // Buffering, or an ad running first, is not a block: the clock moves.
      const busy = player.getPlayerState() === YT.PlayerState.BUFFERING || player.getCurrentTime() > 0;
      if (!playing && !failed && !busy) tv.classList.add('nudge');
    }, 3000);
  }

  function showLink() {
    const link = document.createElement('a');
    link.href = 'https://www.youtube.com/watch?v=' + VIDEO_ID;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Open the song on YouTube';
    tv.classList.remove('nudge');
    tv.querySelector('.screen').replaceChildren(link);
    playing = false;
    failed = true;
    window.beach.setPlaying(false);
    window.beach.carryOn();
  }

  function useFile() {
    const song = new Audio('song.mp3');
    song.loop = true;
    tv.hidden = true;
    const toggle = () => {
      window.beach.start();
      if (song.paused) song.play().catch(() => {}); // a missing file is handled below
      else song.pause();
    };
    startButton.addEventListener('click', toggle);
    song.addEventListener('playing', () => {
      startButton.setAttribute('aria-label', 'Pause the song');
      window.beach.setPlaying(true);
    });
    song.addEventListener('pause', () => {
      startButton.setAttribute('aria-label', 'Play the song');
      window.beach.setPlaying(false);
    });
    song.addEventListener('error', () => {
      startButton.removeEventListener('click', toggle);
      tv.hidden = false;
      useYouTube();
    }, { once: true });
  }

  function useYouTube() {
    startButton.addEventListener('click', () => { begin(); play(); });
    const api = document.createElement('script');
    api.src = 'https://www.youtube.com/iframe_api';
    api.onerror = showLink;
    document.head.append(api);
  }

  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player('player', {
      width: '100%',
      height: '100%',
      videoId: VIDEO_ID,
      playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady() {
          ready = true;
          if (wantPlay) play();
        },
        onStateChange({ data }) {
          playing = data === YT.PlayerState.PLAYING;
          window.beach.setPlaying(playing);
          if (playing) {
            tv.classList.remove('nudge');
            begin(); // covers pressing play on the TV instead of "press start"
          }
          if (data === YT.PlayerState.ENDED) {
            player.seekTo(0);
            player.playVideo();
          }
        },
        onError: showLink,
      },
    });
  };

  if (onThisComputer) useFile();
  else useYouTube();
})();
