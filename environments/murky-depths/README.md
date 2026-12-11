# Murky depths

Dark water seen from straight above. Two files: [murky-depths.ts](murky-depths.ts) and [murky-depths.css](murky-depths.css).

```ts
const water = murkyDepths(element);
const stop = water.play(); // only when nothing lives in it
```

A creature living in the water draws it each frame, so `play()` is only for empty water.

## Light

One fragment shader (`LIGHT_FRAG`) on one canvas, added together from four parts:

1. **Net.** Thin bright lines of light, in two sizes, coarser toward the bottom.
2. **Patches.** The net only shows in slow drifting areas. This is what makes the water murky.
3. **Shafts.** Rays fanning down from a point above the frame, right of centre. They lean toward the pointer.
4. **Dust.** Slow specks that only show inside a shaft.

## Conditions

What the water gives anything living in it.

| Name | What it is |
|---|---|
| `through(canvas)` | Refraction. A layer shown through the moving water (`WATER_FRAG`). The creature draws flat; the water bends it |
| `shafts(lean)` | Sun. Where the light comes from, in pixels, so a shadow can fall away from it |
| `draw(t, lean)` | Time. Draw the light at water time `t` |
| `size()` | Extent. Follow the element's size |

## Inhabitants

[Shark](../../creatures/shark).

## Traits

| Trait | Look for | Now |
|---|---|---|
| Net size | `9.5` and `16.0` in `LIGHT_FRAG` | Two layers |
| Murkiness | `smoothstep(0.34, 0.72, ...)` for `patch` | Light in about half the water |
| Sun | `src` in the shader, `shafts()` in the code | Above the frame, right of centre |
| Colour | `vec3(0.30, 0.74, 1.0)` | Pale blue |
| Brightness | `.murky-depths > .light` in the CSS | Opacity 0.2, 4 px blur |
| Water colour | `.murky-depths` background in the CSS | Near black to deep blue |
