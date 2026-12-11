# Vivarium

Code creatures with their own behaviour, and the environments they live in.

![A shark's shadow in murky water, seen from above](docs/shark-murky-depths.png)

A creature is a small program that senses, decides and moves by itself. An environment is the place it lives in: it draws the surroundings and tells the creature what it needs to know about them, such as where the light comes from. A creature is always put into an environment.

```
creatures/
  shark/            the first creature
environments/
  murky-depths/     dark water seen from above
demo/               one page that puts the shark in the water
```

## Observe

```sh
npm install
npm run dev
```

Then open the address it prints.

## Introduce a creature

```ts
import "./environments/murky-depths/murky-depths.css";
import { murkyDepths } from "./environments/murky-depths/murky-depths";
import { shark } from "./creatures/shark/shark";

const water = murkyDepths(document.getElementById("tank")!); // the habitat: any element with a height
const remove = shark(water);                                 // the inhabitant; remove() takes it out
```

The code is plain TypeScript with no runtime dependencies. It needs a browser with canvas; WebGL adds the light and the ripple.

## Creatures

### Shark

A great white, seen as a shadow far below the surface. Details are in [creatures/shark](creatures/shark).

- **Behaviour.** It rests, then roams. Mostly it keeps to the edges.
- **Senses.** A moving pointer. It turns to look, then swims straight through it.
- **Motion.** Its head leads and its body follows. It is only pushed by its tail, so it cannot slide sideways or turn on the spot.
- **Habitat.** Murky depths.
- With reduced motion set, it is one still frame.

## Environments

### Murky depths

Dark water seen from straight above. Details are in [environments/murky-depths](environments/murky-depths).

- **Light.** A net on the surface in drifting patches, and shafts fanning down from above the frame, with dust in them.
- **Conditions.** Anything living in it is seen through the moving water and throws a shadow away from the light.
- **Inhabitants.** Shark.

## Licence

MIT. See [LICENSE](LICENSE).
