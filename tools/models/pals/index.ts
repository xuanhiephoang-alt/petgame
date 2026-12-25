import type { PalModel } from "./pal.ts";
import { bogbloom } from "./bogbloom.ts";
import { boss, boulderhorn } from "./boulderhorn.ts";
import { bubbloon } from "./bubbloon.ts";
import { cactoad } from "./cactoad.ts";
import { coralcrab } from "./coralcrab.ts";
import { emberpup } from "./emberpup.ts";
import { frostfang } from "./frostfang.ts";
import { leafkit } from "./leafkit.ts";
import { mothlume } from "./mothlume.ts";
import { pebblet } from "./pebblet.ts";
import { ripplefin } from "./ripplefin.ts";
import { scorchtail } from "./scorchtail.ts";
import { voltmouse } from "./voltmouse.ts";

/** Every pal that has a model. */
export const PALS: PalModel[] = [emberpup, voltmouse, bubbloon, scorchtail, bogbloom, cactoad, coralcrab, mothlume, leafkit, frostfang, ripplefin, pebblet, boulderhorn, boss];
