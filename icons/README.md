# Icons

`app-icon.svg` is the master (chosen with the user, 2026-11-27): a white C with a large spark in it
("soft purple" `#9a5cf5`, rounded tips) and a small white spark outside, on a black tile `#000000` (user 2026-12-03, like the other apps; was the ink `#11121a`);
the mark at 112 %. `app-icon-square.svg` is the same on a full square for the iPhone (it rounds the
corners itself), `app-icon-maskable.svg` a smaller one (80 %, inside Android's safe circle) for
Android, which cuts a circle or another shape out of it. `source/drafts.py` has the drafts the
choice was made from (`d_variant(sh_rounded)`, scaled 1.12) — useful to redraw them at other sizes. `public/favicon.svg` is a copy of the master. Change
them together; everything else is made from them:

```sh
npx tauri icon icons/app-icon.svg -o <a temporary folder>   # then copy the files src-tauri/icons has
                                                            # (32x32, 128x128, 128x128@2x .png, icon.icns, icon.ico)
rsvg-convert -w 192 -h 192 icons/app-icon.svg -o public/icon-192.png
rsvg-convert -w 512 -h 512 icons/app-icon.svg -o public/icon-512.png
rsvg-convert -w 512 -h 512 icons/app-icon-maskable.svg -o public/icon-maskable-512.png
rsvg-convert -w 180 -h 180 icons/app-icon-square.svg -o public/apple-touch-icon.png
cp icons/app-icon.svg public/favicon.svg
```
