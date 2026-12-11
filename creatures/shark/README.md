# Shark

A shark's shadow, seen from straight above, far below the surface. One file: [shark.ts](shark.ts).

```ts
const remove = shark(habitat);
```

## Species

Great white, *Carcharodon carcharias*. A cone of a snout, a heavy torpedo body widest just behind the gills, broad pointed pectoral fins held out like wings, and a narrow tail stalk with a flat keel on each side. It is drawn about a fifth as long as its water is wide, and soft at the edges, so it reads as a large animal a long way down.

## Anatomy

| Part | In the code | Notes |
|---|---|---|
| Body | `PROFILE` | Half-width at 16 points from snout to tail. Widest just behind the gills. The bump near the tail is the keel |
| Spine | `spine`, 30 points | Laid along the path the head swam |
| Pectoral fins | `fin(0.26, 0.375, 0.445, 0.255, ...)` | Long and broad, held straight out like wings, tips swept back. They bank in a turn |
| Pelvic fins | `fin(0.6, 0.655, 0.7, 0.088, ...)` | A small pair two thirds of the way back, tips just clear of the body |
| First dorsal | `blade(0.37, ...)` in `details()` | Upright, so a dark blade on the midline. It leans into a turn. Its full triangle shows in the cast shadow |
| Second dorsal | `blade(0.77, ...)` | Tiny, just ahead of the tail stalk. A small bump in the cast shadow |
| Anal fin | cast shadow only | Under the body, so never seen from above. A small bump on the other side of the shadow |
| Tail fin | end of `shape()`, `details()` | A tall crescent. Upright, so a thin blade from above, with a sliver of its face on each sweep. The full crescent shows in the cast shadow |
| Wake | `wakes` | Two faint trails, left only while it is working. Gone in 9 s |

## Senses

It has one sense: a moving pointer, anywhere in its water. A pointer that stops is forgotten after 2.5 s. After a pass it ignores the pointer for 4 s.

## Behaviour

| Mode | Trigger | What it does |
|---|---|---|
| `wander` | Default | Rests 4 to 9 s, then swims to a new spot. 85% of spots are at the left or right edge |
| `notice` | A pointer moves, far off | Turns to face it for 3 s |
| `through` | A pointer moves, nearer | Swims straight through it |
| `hang` | After `through`, half the time | Floats where the pointer was for 6 to 12 s |
| `cross` | After `through`, the other half | Carries on to the far edge |
| `look` | After `cross` | One look back at where the pointer was |
| `run` | Now and then, unprompted | A fast lap along one side |

The current mode is written to `data-shark` on the habitat's element.

## Motion

- **Stiff body.** The front two thirds hardly bend. The tail stalk does the work, in a slow, heavy beat.
- **Burst and glide.** A few tail beats build speed, then it glides, then it beats again.
- **Head first.** The spine follows the path the snout has just travelled (`trail`), so the tail comes round after the head in a turn.
- **No turning without speed.** Its turning circle is `Rt`: 0.3 body lengths when slow, 0.9 at speed. A goal too close to turn to makes it swim clear first, then come back.
- **At rest** it does not turn. It may drift very slowly along its own line.

## Depth

Two layers show depth. The body sits under the habitat's light. The shadow it casts sits over the light, offset away from where the light comes from. Because the light comes in at a slant, the shadow also shows what cannot be seen from above: the dorsal fin and the crescent of the tail. High in the water the gap is wide and the shark reads as shallow. Low in the water the gap closes and it reads as deep.

## Habitat

Murky depths. It can live in any environment that gives it `box`, `light`, `through(canvas)`, `shafts(lean)`, `size()` and `draw(t, lean)`. See [murky-depths.ts](../../environments/murky-depths/murky-depths.ts) for the type.

## Traits

Numbers to change for one visible result each.

| Trait | Look for | Now |
|---|---|---|
| Size | `L = Math.max(150, Math.min(W * 0.2, 300))` | A fifth of the width, 150 to 300 px |
| Outline | `PROFILE` | 16 points |
| Tail swing | `0.085` in `sway` | 8.5% of length at the tail tip |
| Speed | `effort * L * 0.16` and drag `0.42` | About 0.38 lengths per second |
| Agility | `Rt` | Turning circle of 0.3 to 0.9 lengths |
| Rest | `until = 4 + Math.random() * 5` | 4 to 9 s |
| Curiosity | `pd < R * 0.8`, `cool = 4`, `pace = 1.9` | Comes from most of the water, at nearly twice cruising speed |
| Shimmer | `bend` and `amp` | Low. Zero removes it |
