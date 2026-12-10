import Grafcet from "@/schemas/grafcet/grafcet.schema";
import Ladder from "@/schemas/ladder/ladder.schema";
import { Scene } from "@/ui/lib/drawing/draw-op";
import grafcetToScene from "./grafcet-scene";
import { GrafcetRenderContext } from "./grafcet-render-context";
import { LadderRenderContext } from "./ladder-render-context";
import ladderToSectionScenes from "./ladder-scene";

export type ProgramSceneConfig =
	{ type: "grafcet"; program: Grafcet } | { type: "ladder"; program: Ladder };

export type ProgramRenderContext = LadderRenderContext & GrafcetRenderContext;

/** An export page: its drawing scene and, for a ladder section, the heading to append to the
 * page title and its description. */
export type ProgramScenePage = {
	heading?: string;
	description?: string;
	scene: Scene;
};

/**
 * Drawing pages of a program. A grafcet fits on one page; a ladder gives one page per section
 * (the zoom stays the same whatever the number of sections).
 * `context` provides the labels the schema alone does not hold (see `LadderRenderContext`).
 */
export default function renderProgramScenes(
	config: ProgramSceneConfig,
	context?: ProgramRenderContext,
): ProgramScenePage[] {
	return config.type === "grafcet"
		? [{ scene: grafcetToScene(config.program, context) }]
		: ladderToSectionScenes(config.program, context);
}
