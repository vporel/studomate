import {
	CounterBlockParams,
	TimerBlockParams,
	UserProgramBlockParams,
} from "@/schemas/ladder/block.schema";

/**
 * État d'une création de bloc système en attente de validation (voir `LadderStoreState.
 * pendingSystemBlockCreation`) — une entrée par famille de bloc **à fenêtre de configuration**
 * (tempo, compteur, appel de programme), discriminée par `blockType`. Les blocs `"compare"`/`"assign"`/`"arithmetic"`/`"convert"`
 * n'y figurent pas : leur dépose insère directement un bloc vide, configuré ensuite sur le canevas.
 */
export type PendingSystemBlockCreation =
	| { blockType: "timer"; insert: (params: TimerBlockParams) => void }
	| { blockType: "counter"; insert: (params: CounterBlockParams) => void }
	| {
			blockType: "user-program";
			insert: (params: UserProgramBlockParams) => void;
	  };

/**
 * État d'une édition de bloc système en attente de validation (voir `LadderStoreState.
 * pendingSystemBlockEdit`), ouverte depuis le menu contextuel d'une instance dans l'explorateur —
 * `initial` porte les valeurs actuelles pour préremplir la fenêtre, `elementId` cible l'élément
 * à modifier via `ElementUpdateCommand`. Mêmes familles que ci-dessus.
 */
export type PendingSystemBlockEdit =
	| { blockType: "timer"; elementId: string; initial: TimerBlockParams }
	| { blockType: "counter"; elementId: string; initial: CounterBlockParams };
