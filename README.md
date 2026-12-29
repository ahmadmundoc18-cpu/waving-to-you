# Waving to You

A tiny 8-bit beach with a guy waving while a song plays.

**Live:** https://ahmadmundoc18-cpu.github.io/waving-to-you/

Plain HTML, CSS and JavaScript. No build step and no dependencies. The whole scene is drawn pixel by pixel on a small canvas and scaled up.

## Run it locally

```
python -m http.server 8000
```

Open http://localhost:8000. Use `localhost`, not `127.0.0.1`: YouTube refuses to play this song on a bare IP address.

## Change how the guy looks

Edit `LOOK` at the top of `scene.js` for skin, hair, glasses, shirt and shorts colours. His face and hair are the `HEAD` grid in the same file, one letter per pixel.

## Credits

The song is "Waving to You (feat. Rebecca Sugar)" from *Adventure Time: Come Along with Me (Original Soundtrack)*, written by Rebecca Sugar and Tim Kiefer, (P) 2018 Warner Bros. Entertainment. It streams from the [official YouTube upload](https://www.youtube.com/watch?v=KA81tt1ifaA). No audio is stored in this repo.

A fan project, not affiliated with Cartoon Network, Warner Bros. or YouTube.
