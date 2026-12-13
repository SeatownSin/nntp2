import { markPlans, mount } from "./common.tsx";
import { Guide } from "./Guide.tsx";
import { Roadmap } from "./Roadmap.tsx";

mount("guide", <Guide />);
mount("roadmap", <Roadmap />);
markPlans();
