import { markPlans, mount } from "./common.tsx";
import { Guide } from "./Guide.tsx";
import { Verbs } from "./Verbs.tsx";

mount("verbs", <Verbs />);
mount("guide", <Guide />);
markPlans();
