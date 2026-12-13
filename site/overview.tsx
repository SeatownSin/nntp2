import { markPlans, mount } from "./common.tsx";
import { Keys } from "./Keys.tsx";
import { Mix } from "./Mix.tsx";

mount("mix", <Mix />);
mount("keys", <Keys />);
markPlans();
