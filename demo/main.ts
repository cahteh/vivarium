import "../environments/murky-depths/murky-depths.css";
import { murkyDepths } from "../environments/murky-depths/murky-depths";
import { shark } from "../creatures/shark/shark";

// An environment first, then the creature that lives in it.
const water = murkyDepths(document.getElementById("tank")!);
shark(water);
