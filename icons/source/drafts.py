# Cogito icon drafts (rounds 2–7). Run it in a scratch folder: it writes index.html (a gallery) and the SVGs there.
import html

INK, WHITE, INDIGO, SOFT = '#11121a', '#ffffff', '#7c6cff', '#c9c2ff'
VARIANTS = [
    ('Ink tile', INK, WHITE, INDIGO),
    ('Indigo tile', '#6a5af9', WHITE, INK),
]

def tile(bg, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="{bg}"/>{body}</svg>'

def star(cx, cy, r, pinch=0.12):
    # a four-pointed spark with curved sides
    k = r * pinch
    f = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
    pts = [(cx, cy-r), (cx+k, cy-k), (cx+r, cy), (cx+k, cy+k), (cx, cy+r), (cx-k, cy+k), (cx-r, cy), (cx-k, cy-k)]
    p = [f'{f(x)} {f(y)}' for x, y in pts]
    return f'M{p[0]}C{p[1]} {p[1]} {p[2]}C{p[3]} {p[3]} {p[4]}C{p[5]} {p[5]} {p[6]}C{p[7]} {p[7]} {p[0]}Z'

import math
def arc(r, start, end, cx=256, cy=256):
    # an arc from angle `start` to `end` (degrees, clockwise on screen, 0 = right), drawn clockwise
    a, b = math.radians(start), math.radians(end)
    x1, y1, x2, y2 = cx + r*math.cos(a), cy + r*math.sin(a), cx + r*math.cos(b), cy + r*math.sin(b)
    large = 1 if (end - start) % 360 > 180 else 0
    return f'M{x1:.1f} {y1:.1f}A{r} {r} 0 {large} 1 {x2:.1f} {y2:.1f}'

def ring(d, fg, w):
    return f'<path d="{d}" fill="none" stroke="{fg}" stroke-width="{w}" stroke-linecap="round"/>'

def maze_c(bg, fg, ac):
    # the outer wall is a C (open to the right), an inner wall opens to the left: a maze; spark at its heart
    return tile(bg, ring(arc(160, 40, 320), fg, 46) + ring(arc(104, 215, 145), fg, 32) + f'<path d="{star(256, 256, 60, 0.18)}" fill="{ac}"/>')

def maze_cc(bg, fg, ac):
    # two Cs inside each other, both open to the right, the spark in the middle
    return tile(bg, ring(arc(160, 40, 320), fg, 46) + ring(arc(104, 50, 310), fg, 32) + f'<path d="{star(256, 256, 60, 0.18)}" fill="{ac}"/>')

def maze_walls(bg, fg, ac):
    # a real little maze: C-shaped outer wall, an inner ring with a gap and a wall linking them
    link = f'<path d="M256 360V418" stroke="{fg}" stroke-width="34" stroke-linecap="round"/>'
    return tile(bg, ring(arc(162, 40, 320), fg, 44) + ring(arc(104, 120, 60), fg, 32) + link + f'<path d="{star(256, 256, 58, 0.18)}" fill="{ac}"/>')

def maze_bold(bg, fg, ac):
    # a bold C with a thin inner ring segment: the C first, the maze second
    return tile(bg, ring(arc(150, 45, 315), fg, 64) + ring(arc(88, 200, 160), fg, 22) + f'<path d="{star(256, 256, 54, 0.18)}" fill="{ac}"/>')

def c_arc(fg, r=150, open_deg=45, w=58, cx=256, cy=256):
    return ring(arc(r, open_deg, 360 - open_deg, cx, cy), fg, w)

def c4_inside(bg, fg, ac):
    # the C holds a big spark in its bowl
    return tile(bg, c_arc(fg) + f'<path d="{star(268, 256, 92, 0.16)}" fill="{ac}"/>')

def c4_opening(bg, fg, ac):
    # a big spark bursting out of the C's opening
    return tile(bg, c_arc(fg, r=140, cx=236) + f'<path d="{star(330, 256, 104, 0.15)}" fill="{ac}"/>')

def c4_pair(bg, fg, ac):
    # like 6: a big spark (in the C) and a small one outside, top right
    return tile(bg, c_arc(fg, r=150, cx=246, cy=270) + f'<path d="{star(256, 270, 80, 0.16)}" fill="{fg}"/>' + f'<path d="{star(392, 130, 52)}" fill="{ac}"/>')

def c4_pair_lit(bg, fg, ac):
    # like 6, but the big spark is the lit one
    return tile(bg, c_arc(fg, r=150, cx=246, cy=270) + f'<path d="{star(256, 270, 80, 0.16)}" fill="{ac}"/>' + f'<path d="{star(392, 128, 48)}" fill="{fg}"/>')

def c4_end(bg, fg, ac):
    # the C ends in a spark: its upper end bursts into light
    a = math.radians(-50)
    x, y = 246 + 150 * math.cos(a), 256 + 150 * math.sin(a)
    return tile(bg, ring(arc(150, 60, 310, 246, 256), fg, 58) + f'<path d="{star(round(x), round(y), 74, 0.15)}" fill="{ac}"/>')

def c4_thin(bg, fg, ac):
    # a slimmer C around a big spark: the spark leads
    return tile(bg, c_arc(fg, r=160, w=36, open_deg=50) + f'<path d="{star(262, 256, 112, 0.15)}" fill="{ac}"/>')

# --- round 5: D, the spark kept clear of the C, in different shapes -------------------------------
# A spark shape takes (cx, cy, r, colour) and returns SVG
def sh_classic(cx, cy, r, c):
    return f'<path d="{star(cx, cy, r, 0.16)}" fill="{c}"/>'

def sh_rounded(cx, cy, r, c):
    w = r * 0.18
    return f'<path d="{star(cx, cy, r - w / 2, 0.16)}" fill="{c}" stroke="{c}" stroke-width="{w:.0f}" stroke-linejoin="round"/>'

def sh_soft(cx, cy, r, c):
    return f'<path d="{star(cx, cy, r, 0.32)}" fill="{c}"/>'

def sh_eight(cx, cy, r, c):
    small = star(0, 0, r * 0.58, 0.2)
    return f'<path d="{star(cx, cy, r, 0.14)}" fill="{c}"/><path d="{small}" fill="{c}" transform="translate({cx} {cy}) rotate(45)"/>'

def sh_burst(cx, cy, r, c):
    w = r * 0.2
    rays = []
    for k in range(8):
        a = math.radians(k * 45)
        inner, outer = (r * 0.38, r) if k % 2 == 0 else (r * 0.38, r * 0.72)
        rays.append(f'<path d="M{cx + inner*math.cos(a):.1f} {cy + inner*math.sin(a):.1f}L{cx + (outer - w/2)*math.cos(a):.1f} {cy + (outer - w/2)*math.sin(a):.1f}" stroke="{c}" stroke-width="{w:.0f}" stroke-linecap="round"/>')
    return ''.join(rays)

def sh_twinkle(cx, cy, r, c):
    # a plus with rounded arms that taper: like a twinkle of light
    k = r * 0.22
    d = (f'M{cx} {cy-r}Q{cx+k} {cy-k} {cx+r} {cy}Q{cx+k} {cy+k} {cx} {cy+r}Q{cx-k} {cy+k} {cx-r} {cy}Q{cx-k} {cy-k} {cx} {cy-r}Z')
    return f'<path d="{d}" fill="{c}" stroke="{c}" stroke-width="{r*0.12:.0f}" stroke-linejoin="round"/>'

def d_variant(shape, opening=50, big=78, small=40, small_at=(414, 100), cx=236, cy=278):
    def draw(bg, fg, ac):
        return tile(bg, c_arc(fg, r=150, open_deg=opening, cx=cx, cy=cy) + shape(cx + 8, cy, big, ac) + shape(small_at[0], small_at[1], small, fg))
    return draw

ROUND5 = [
    ('d5classic', 'A. D, with room', 'The same sparks as D, the small one moved away from the C.', d_variant(sh_classic)),
    ('d5wide', 'B. Small spark in the opening', 'A wider C opening; the small spark sits in the gap.', d_variant(sh_classic, opening=62, small=38, small_at=(388, 262))),
    ('d5rounded', 'C. Rounded tips', 'Same shape, the points slightly rounded: friendlier.', d_variant(sh_rounded)),
    ('d5soft', 'D. Soft sparkle', 'Fuller, softer curves.', d_variant(sh_soft)),
    ('d5eight', 'E. Eight points', 'A long four-point star over a short one: a glint.', d_variant(sh_eight)),
    ('d5burst', 'F. Burst', 'Rays around an empty centre: a flash of insight.', d_variant(sh_burst)),
    ('d5twinkle', 'G. Twinkle', 'Plump, rounded arms: a twinkle of light.', d_variant(sh_twinkle)),
]

def scaled(draw, factor):
    # the whole composition scaled about its own centre (its content spans about x 57–454, y 60–457)
    def out(bg, fg, ac):
        svg = draw(bg, fg, ac)
        head, rest = svg.split('/>', 1)
        body = rest.rsplit('</svg>', 1)[0]
        return f'{head}/><g transform="translate(256 256) scale({factor}) translate(-255.5 -258.5)">{body}</g></svg>'
    return out

ROUND6 = [(f'c6s{round(f*100)}', f'{round(f*100)} %', 'C (rounded tips) at this size' + (' (as before)' if f == 1 else ''), scaled(d_variant(sh_rounded), f)) for f in (1.0, 1.06, 1.12, 1.18, 1.24)]

C112 = scaled(d_variant(sh_rounded), 1.12)
ACCENTS = [('#7c6cff', 'Indigo (as before)'), ('#8566ff', 'Indigo-violet'), ('#8f60ff', 'Violet'), ('#9a5cf5', 'Soft purple'), ('#a259ff', 'Purple'), ('#b05cf0', 'Orchid')]
TILES = [('#11121a', 'Ink (as before)'), ('#14111d', 'Ink, a hint of purple'), ('#181225', 'Deep purple ink')]
ROUND4 = [
    ('c4inside', 'A. Spark in the C', 'The C holds a big spark in its bowl.', c4_inside),
    ('c4opening', 'B. Bursting out', 'A big spark bursting out of the C’s opening.', c4_opening),
    ('c4pair', 'C. Like 6', 'A big spark inside the C and a small lit one outside, as in 6.', c4_pair),
    ('c4pairlit', 'D. Like 6, big one lit', 'As C, but the big spark is the lit one.', c4_pair_lit),
    ('c4end', 'E. C ends in a spark', 'The C’s upper end bursts into a spark.', c4_end),
    ('c4thin', 'F. Spark first', 'A slimmer C around a large spark: the spark leads.', c4_thin),
]

ROUND3 = [
    ('mazec', 'A. C maze', 'The outer wall is the C; an inner wall opens the other way, so it reads as a maze. Spark at the heart.', maze_c),
    ('mazecc', 'B. C within a C', 'Two Cs nested, both open to the right: the C reads strongest.', maze_cc),
    ('mazewalls', 'C. Little maze', 'Most maze-like: an inner ring with a gap at the top, linked to the outer C by a wall.', maze_walls),
    ('mazebold', 'D. Bold C', 'A bold C first, a thin inner wall second: simplest at small sizes.', maze_bold),
]

def piece(bg, fg, ac):
    # a jigsaw piece, slightly turned, with a lit dot: "a puzzle", no particular one
    p = ('M146 166H226A36 36 0 1 1 286 166H366V246A36 36 0 1 1 366 306V386H146V306'
         'A36 36 0 1 0 146 246Z')
    return tile(bg, f'<g transform="rotate(-8 256 276) translate(0 -14)"><path d="{p}" fill="{fg}"/><circle cx="256" cy="276" r="34" fill="{ac}"/></g>')

def two_pieces(bg, fg, ac):
    # two jigsaw pieces fitting together (one lit): things clicking into place
    # (the hole is the knob's circle widened by the 16-unit gap between the pieces)
    left = 'M102 156H246V226A34 34 0 1 1 246 286V356H102Z'
    right = 'M262 156H410V356H262V306A50 50 0 0 0 262 206Z'
    return tile(bg, f'<path d="{left}" fill="{fg}"/><path d="{right}" fill="{ac}"/>')

def bulb(bg, fg, ac):
    # a lightbulb: the "aha" moment
    return tile(bg, f'<path d="M256 96a122 122 0 0 0-72 220c14 11 22 26 22 42v10h100v-10c0-16 8-31 22-42a122 122 0 0 0-72-220Z" fill="{fg}"/>'
                    f'<rect x="206" y="384" width="100" height="26" rx="13" fill="{fg}"/><rect x="222" y="420" width="68" height="22" rx="11" fill="{fg}"/>'
                    f'<path d="M256 162l14 40 40 14-40 14-14 40-14-40-40-14 40-14Z" fill="{ac}"/>')

def thought(bg, fg, ac):
    # a thought bubble with three dots, the middle one lit: "thinking…"
    return tile(bg, f'<rect x="88" y="116" width="336" height="216" rx="108" fill="{fg}"/><circle cx="156" cy="372" r="30" fill="{fg}"/><circle cx="112" cy="420" r="16" fill="{fg}"/>'
                    f'<circle cx="186" cy="224" r="26" fill="{bg}"/><circle cx="256" cy="224" r="26" fill="{ac}"/><circle cx="326" cy="224" r="26" fill="{bg}"/>')

def question(bg, fg, ac):
    # a question mark whose dot is lit: a question, and the answer
    return tile(bg, f'<path d="M190 196a66 66 0 1 1 100 56c-22 14-34 30-34 56v8" fill="none" stroke="{fg}" stroke-width="54" stroke-linecap="round" stroke-linejoin="round"/>'
                    f'<circle cx="256" cy="392" r="34" fill="{ac}"/>')

def spark(bg, fg, ac):
    # a four-pointed spark, a small one lit: insight
    star = lambda cx, cy, r: (f'M{cx} {cy-r}C{cx+r*0.12} {cy-r*0.12} {cx+r*0.12} {cy-r*0.12} {cx+r} {cy}'
                              f'C{cx+r*0.12} {cy+r*0.12} {cx+r*0.12} {cy+r*0.12} {cx} {cy+r}'
                              f'C{cx-r*0.12} {cy+r*0.12} {cx-r*0.12} {cy+r*0.12} {cx-r} {cy}'
                              f'C{cx-r*0.12} {cy-r*0.12} {cx-r*0.12} {cy-r*0.12} {cx} {cy-r}Z')
    return tile(bg, f'<path d="{star(232, 280, 150)}" fill="{fg}"/><path d="{star(372, 148, 58)}" fill="{ac}"/>')

def c_spark(bg, fg, ac):
    # the C monogram (as liked in round 1), with a spark in its opening instead of a game cell
    star = 'M362 196C366 236 372 242 412 246C372 250 366 256 362 296C358 256 352 250 312 246C352 242 358 236 362 196Z'
    return tile(bg, f'<path d="M352 150A148 148 0 1 0 352 362" fill="none" stroke="{fg}" stroke-width="60" stroke-linecap="round"/>'
                    f'<path d="{star}" fill="{ac}" transform="translate(-20 10) scale(1.0)"/>')

def c_dot(bg, fg, ac):
    # the C monogram with a lit dot at its end: minimal, like a cursor or a "click"
    return tile(bg, f'<path d="M360 162A140 140 0 1 0 360 350" fill="none" stroke="{fg}" stroke-width="64" stroke-linecap="round"/>'
                    f'<circle cx="360" cy="162" r="44" fill="{ac}"/>')

def knot(bg, fg, ac):
    # an endless loop, half lit: thinking in circles until it clicks
    left = 'M256 256C212 186 120 186 120 256C120 326 212 326 256 256'
    right = 'M256 256C300 186 392 186 392 256C392 326 300 326 256 256'
    return tile(bg, f'<path d="{left}" fill="none" stroke="{fg}" stroke-width="48" stroke-linecap="round"/><path d="{right}" fill="none" stroke="{ac}" stroke-width="48" stroke-linecap="round"/>')

def die(bg, fg, ac):
    # a die, slightly turned, centre pip lit: "games"
    pips = [(196, 196), (316, 196), (256, 256), (196, 316), (316, 316)]
    body = f'<rect x="136" y="136" width="240" height="240" rx="52" fill="{fg}"/>' + ''.join(f'<circle cx="{x}" cy="{y}" r="24" fill="{ac if (x, y) == (256, 256) else bg}"/>' for x, y in pips)
    return tile(bg, f'<g transform="rotate(-12 256 256)">{body}</g>')

def blocks(bg, fg, ac):
    # four rounded blocks, the last one falling into place: something comes together
    return tile(bg, f'<rect x="120" y="248" width="124" height="124" rx="30" fill="{fg}"/><rect x="268" y="248" width="124" height="124" rx="30" fill="{fg}"/>'
                    f'<rect x="120" y="100" width="124" height="124" rx="30" fill="{fg}"/>'
                    f'<g transform="rotate(14 330 150)"><rect x="268" y="76" width="124" height="124" rx="30" fill="{ac}"/></g>')

def maze(bg, fg, ac):
    # a round maze with its centre lit: finding the way
    return tile(bg, f'<path d="M256 96A160 160 0 1 1 112 186" fill="none" stroke="{fg}" stroke-width="34" stroke-linecap="round"/>'
                    f'<path d="M256 166A90 90 0 1 0 344 236" fill="none" stroke="{fg}" stroke-width="34" stroke-linecap="round"/>'
                    f'<circle cx="256" cy="256" r="30" fill="{ac}"/>')

CONCEPTS = [
    ('piece', 'Puzzle piece', 'The universal sign for "puzzle", without naming a game.', piece),
    ('pieces', 'Two pieces', 'Two pieces fitting together: the moment it clicks.', two_pieces),
    ('bulb', 'Lightbulb', 'The "aha" moment; a spark as the filament.', bulb),
    ('thought', 'Thinking', 'A thought bubble, "…" with one dot lit.', thought),
    ('question', 'Question mark', 'A question, its dot lit as the answer.', question),
    ('spark', 'Spark', 'A spark of insight; very simple, very legible.', spark),
    ('cspark', 'C with a spark', 'Round 1’s C, now with a spark instead of a game cell.', c_spark),
    ('cdot', 'C with a dot', 'The C as a pure monogram, its end lit.', c_dot),
    ('knot', 'Endless loop', 'Thinking in circles until it clicks; half lit.', knot),
    ('die', 'Die', 'Says "games" directly; the centre pip lit.', die),
    ('blocks', 'Coming together', 'Blocks, the last one dropping into place.', blocks),
    ('maze', 'Maze', 'A round maze with its centre lit: finding the way.', maze),
]

out = ['<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cogito icon drafts</title>',
       '''<style>
body{font:15px/1.45 system-ui,sans-serif;margin:0;padding:24px;background:#f4f5f7;color:#16181d}
@media (prefers-color-scheme:dark){body{background:#0e0f12;color:#e8e9ec}.card{background:#17191e!important;border-color:#2a2d34!important}.muted{color:#9aa0aa!important}}
h1{margin:0 0 4px}h2{margin:0;font-size:18px}.muted{color:#5b6270}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:16px;margin-top:20px}
.card{background:#fff;border:1px solid #e1e4ea;border-radius:14px;padding:16px}
.row{display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap;margin-top:12px}
.row svg{display:block}.big svg{width:120px;height:120px}.home svg{width:60px;height:60px}.small svg{width:32px;height:32px}.fav svg{width:16px;height:16px}
.label{font-size:12px}
.phone{display:flex;gap:18px;padding:18px;border-radius:18px;background:linear-gradient(135deg,#3b4a6b,#7a5c8f);margin-top:12px;flex-wrap:wrap}
.phone div{display:grid;justify-items:center;gap:4px;color:#fff;font-size:11px;width:76px;text-align:center}
.phone svg{width:58px;height:58px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))}
</style>''',
       '<h1>Cogito: icon drafts</h1><p class="muted">Generic marks for puzzles, thinking and games (no particular game), in the indigo scheme: each on an ink tile and on an indigo tile. Sizes: 120 px, home screen 60 px, 32 px and the 16 px browser tab. Round 1 is in <code>round1/</code>.</p>',
       '<h2 style="margin-top:20px">Round 7: colours (C at 112 %, ink tile)</h2>']
def colour_section():
    out.append('<p class="muted">Accent (the large spark, and the app’s highlight colour) on the ink tile:</p><div class="row">')
    for ac, name in ACCENTS:
        svg = C112(INK, WHITE, ac)
        open(f'c7-{ac[1:]}.svg', 'w').write(svg)
        out.append(f'<div class="card" style="padding:10px"><div class="row" style="margin:0"><div class="big">{svg}</div><div class="home">{svg}</div><div class="small">{svg}</div></div><div class="label"><b>{name}</b> <code>{ac}</code></div></div>')
    out.append('</div><p class="muted">The tile with a touch of purple too (accent: Violet):</p><div class="row">')
    for bg, name in TILES:
        svg = C112(bg, WHITE, '#8f60ff')
        out.append(f'<div class="card" style="padding:10px"><div class="row" style="margin:0"><div class="big">{svg}</div><div class="home">{svg}</div><div class="small">{svg}</div></div><div class="label"><b>{name}</b> <code>{bg}</code></div></div>')
    out.append('</div><div class="phone">' + ''.join(f'<div>{C112(INK, WHITE, ac)}<span>{n}</span></div>' for ac, n in ACCENTS) + ''.join(f'<div>{C112(bg, WHITE, "#8f60ff")}<span>{n}</span></div>' for bg, n in TILES[1:]) + '</div>')
colour_section()
out.append('<h2 style="margin-top:28px">Round 6: C at different sizes</h2><div class="grid">')
def section(items):
  for key, title, text, fn in items:
    out.append(f'<section class="card"><h2>{html.escape(title)}</h2><p class="muted" style="margin:4px 0 0">{html.escape(text)}</p>')
    for vname, bg, fg, ac in VARIANTS:
        svg = fn(bg, fg, ac)
        open(f'{key}-{vname.split()[0].lower()}.svg', 'w').write(svg)
        out.append(f'<div class="row"><div class="big">{svg}</div><div class="home">{svg}</div><div class="small">{svg}</div><div class="fav">{svg}</div><span class="muted label">{vname}</span></div>')
    out.append('</section>')
  out.append('</div><div class="phone">' + ''.join(f'<div>{fn(*v[1:])}<span>{html.escape(t)}</span></div>' for k, t, _, fn in items for v in VARIANTS) + '</div>')
section(ROUND6)
out.append('<h2 style="margin-top:28px">Round 5: D, the spark clear of the C, in different shapes</h2><div class="grid">')
section(ROUND5)
out.append('<h2 style="margin-top:28px">Round 4: C with a spark</h2><div class="grid">')
section(ROUND4)
out.append('<h2 style="margin-top:28px">Round 3: maze with a C and a spark</h2><div class="grid">')
for key, title, text, fn in ROUND3:
    out.append(f'<section class="card"><h2>{html.escape(title)}</h2><p class="muted" style="margin:4px 0 0">{html.escape(text)}</p>')
    for vname, bg, fg, ac in VARIANTS:
        svg = fn(bg, fg, ac)
        open(f'{key}-{vname.split()[0].lower()}.svg', 'w').write(svg)
        out.append(f'<div class="row"><div class="big">{svg}</div><div class="home">{svg}</div><div class="small">{svg}</div><div class="fav">{svg}</div><span class="muted label">{vname}</span></div>')
    out.append('</section>')
out.append('</div><div class="phone">' + ''.join(f'<div>{fn(*v[1:])}<span>{html.escape(t)}</span></div>' for k, t, _, fn in ROUND3 for v in VARIANTS) + '</div>')
out.append('<h2 style="margin-top:28px">Round 2</h2><div class="grid">')
for i, (key, title, text, fn) in enumerate(CONCEPTS, 1):
    out.append(f'<section class="card"><h2>{i}. {html.escape(title)}</h2><p class="muted" style="margin:4px 0 0">{html.escape(text)}</p>')
    for vname, bg, fg, ac in VARIANTS:
        svg = fn(bg, fg, ac)
        open(f'{key}-{vname.split()[0].lower()}.svg', 'w').write(svg)
        out.append(f'<div class="row"><div class="big">{svg}</div><div class="home">{svg}</div><div class="small">{svg}</div><div class="fav">{svg}</div><span class="muted label">{vname}</span></div>')
    out.append('</section>')
out.append('</div><h2 style="margin-top:24px">On a home screen</h2>')
for vname, bg, fg, ac in VARIANTS:
    out.append('<div class="phone">' + ''.join(f'<div>{fn(bg, fg, ac)}<span>{i}. {html.escape(t)}</span></div>' for i, (k, t, _, fn) in enumerate(CONCEPTS, 1)) + f'</div><p class="muted" style="margin:4px 0 0">{vname}</p>')
open('index.html', 'w').write('\n'.join(out))
