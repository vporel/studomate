import SceneChannel, {
	type SceneTransport,
} from "@/3d-scenes/link/scene-channel";
import {
	EDITOR_TO_SCENE_TYPES,
	type EditorToSceneMessage,
	type SceneSimulationStatus,
	type SceneToEditorMessage,
} from "@/3d-scenes/link/scene-messages";
import StateInterpolator from "@/3d-scenes/state-interpolator";
import AbstractTabView, { type TabViewPhase } from "../tab-view/abstract-tab-view";

export type SceneViewPhase = TabViewPhase | SceneSimulationStatus;

export type SceneViewSnapshot = {
	phase: SceneViewPhase;
	sceneId: string | null;
	sceneVersion: number | null;
	projectName: string | null;
};

type Lerp = (from: unknown, to: unknown, ratio: number) => unknown;

export interface SceneViewDeps {
	transport: SceneTransport;
	now(): number;
	/** Interpolation of the states of a scene; absent for a scene unknown to this version. */
	getLerp(sceneId: string, sceneVersion: number): Lerp | undefined;
	onClose(): void;
}

/**
 * Scene tab side of the link: holds the latest state received from the editor. It holds no
 * physics and no simulation clock.
 */
export default class SceneView extends AbstractTabView<
	SceneToEditorMessage,
	EditorToSceneMessage,
	SceneViewSnapshot
> {
	private interpolator: StateInterpolator<unknown> | null = null;

	constructor(private readonly deps: SceneViewDeps) {
		super(
			new SceneChannel(deps.transport),
			EDITOR_TO_SCENE_TYPES,
			() => deps.now(),
			() => deps.onClose(),
			{
				phase: "waiting",
				sceneId: null,
				sceneVersion: null,
				projectName: null,
			},
		);
		this.start();
	}

	/** Latest state of the model, blended for the current frame. */
	sampleState(): unknown {
		return this.interpolator?.sample(this.deps.now()) ?? null;
	}

	/** Forwards an interaction of the user; ignored unless the simulation is running or paused. */
	sendInteraction(interaction: unknown): void {
		const { phase } = this.snapshot;
		if (phase !== "running" && phase !== "paused") return;
		this.send({ type: "interaction", interaction });
	}

	protected handleViewMessage(message: EditorToSceneMessage): void {
		switch (message.type) {
			case "config":
				this.useScene(message.sceneId, message.sceneVersion);
				this.update({ projectName: message.projectName });
				break;
			case "state":
				this.useScene(message.sceneId, message.sceneVersion);
				this.interpolator?.push(
					{ simTimeMs: message.simTimeMs, state: message.state },
					this.deps.now(),
				);
				this.setPhase(message.status);
				break;
		}
	}

	private useScene(sceneId: string, sceneVersion: number): void {
		if (
			this.snapshot.sceneId === sceneId &&
			this.snapshot.sceneVersion === sceneVersion
		) {
			return;
		}
		const lerp = this.deps.getLerp(sceneId, sceneVersion);
		this.interpolator = lerp ? new StateInterpolator(lerp) : null;
		this.update({ sceneId, sceneVersion });
	}
}
