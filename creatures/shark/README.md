# Shark

A shark's shadow, seen from straight above, far below the surface. One file: [shark.ts](shark.ts).

```ts
const remove = shark(environment);
```

## What it does

| Mode | What starts it | What it does |
|---|---|---|
| `wander` | Default | Rests 4 to 9 s, then swims to a new spot. 85% of spots are at the left or right edge |
| `notice` | Pointer moving within half the width | Turns to face the pointer for 3 s |
| `through` | Pointer moving closer than that | Swims straight through the pointer |
| `hang` | After `through`, half the time | Floats where the pointer was for 6 to 12 s |
| `cross` | After `through`, the other half | Carries on to the far edge |
| `look` | After `cross` | One look back at where the pointer was |
| `run` | Now and then, by itself | A fast lap along one side |

## How it moves

- **Burst and glide.** A few tail beats build speed, then it glides, then it beats again.
- **Head first.** The spine is laid along the path the snout has just travelled (`trail`), so the tail comes round after the head in a turn.
- **No turning without speed.** Its turning circle is `Rt`: 0.3 body lengths when slow, 0.9 at speed. A goal too close to turn to makes it swim clear first, then come back.
- **At rest** it does not turn. It may drift very slowly along its own line.

## Depth

Two layers show depth. The body sits under the environment's light. The shadow it casts sits over the light, offset away from where the light comes from. High in the box the gap is wide and the shark reads as shallow. Low in the box the gap closes and it reads as deep.

## Dials

| To change | Look for | Now |
|---|---|---|
| Size | `L = Math.max(150, Math.min(W * 0.2, 300))` | A fifth of the width, 150 to 300 px |
| Outline | `PROFILE` | Half-width at 14 points, snout to tail |
| Tail swing | `0.09` in `sway` | 9% of length at the tail tip |
| Speed | `effort * L * 0.16` and drag `0.42` | About 0.38 lengths per second |
| Turning circle | `Rt` | 0.3 to 0.9 lengths |
| Rest length | `until = 4 + Math.random() * 5` | 4 to 9 s |
| Notice radius | `R = Math.max(360, W / 2)` | Half the width |
| Water distortion | `bend` and `amp` | Low. Zero removes it |

## What it needs from an environment

`box`, `light` (a canvas to sit around), `through(canvas)`, `shafts(lean)`, `size()` and `draw(t, lean)`. See [murky-depths.ts](../../environments/murky-depths/murky-depths.ts) for the type.
