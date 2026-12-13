import { markPlans, mount } from "./common.tsx";
import { Contexts } from "./Contexts.tsx";
import { KeyLab } from "./KeyLab.tsx";

mount("key-lab", <KeyLab />);
mount("contexts", <Contexts />);
markPlans();
