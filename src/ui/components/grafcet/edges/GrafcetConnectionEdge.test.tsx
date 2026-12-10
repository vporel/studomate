/**
 * @jest-environment jsdom
 */
import { render } from "@testing-library/react";
import { ReactFlowProvider } from "@xyflow/react";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { useGrafcetStore } from "../context/GrafcetContext";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { selectorImplementation } from "@tests/utils/store-mocks";
import GrafcetConnectionEdge, {
	GrafcetConnectionEdgeType,
} from "./GrafcetConnectionEdge";

jest.mock("@/ui/components/projects/ProjectContext");
jest.mock("../context/GrafcetContext");

function setup({
	points,
	selected = false,
	mode = ProjectMode.DESIGN,
	sourceHandleId,
	target = [100, 100],
	sourceType = "transition",
	targetType = "step",
}: {
	points?: [number, number][];
	selected?: boolean;
	mode?: ProjectMode;
	sourceHandleId?: string;
	target?: [number, number];
	sourceType?: string;
	targetType?: string;
}) {
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({ mode }),
	);
	(useGrafcetStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({ workflowManager: { updateEdgeData: jest.fn() } }),
	);

	const props = {
		id: "e1",
		source: "from",
		target: "to",
		sourceX: 0,
		sourceY: 0,
		targetX: target[0],
		targetY: target[1],
		sourceHandleId,
		data: points ? { points } : undefined,
		selected,
	} as unknown as GrafcetConnectionEdgeType & Record<string, any>;

	const nodes = [
		{ id: "from", type: sourceType, position: { x: 0, y: 0 }, data: {} },
		{ id: "to", type: targetType, position: { x: 0, y: 0 }, data: {} },
	];

	return render(
		<ReactFlowProvider initialNodes={nodes}>
			<svg>
				<GrafcetConnectionEdge {...(props as any)} />
			</svg>
		</ReactFlowProvider>,
	);
}

describe("GrafcetConnectionEdge", () => {
	it("trace une liaison d'action horizontalement, sans boucle, même quand la cible est plus haute", () => {
		const { container } = setup({
			sourceHandleId: "source:action",
			target: [80, -60],
		});

		expect(
			container.querySelector(".react-flow__edge-path")!.getAttribute("d"),
		).toBe("M 0,0 L 40,0 L 40,-60 L 80,-60");
	});

	it("trace une liaison issue d'une autre poignée avec la boucle de retour quand la cible est plus haute", () => {
		const { container } = setup({
			sourceHandleId: "source:successor",
			target: [80, -60],
		});

		expect(
			container.querySelector(".react-flow__edge-path")!.getAttribute("d"),
		).toContain("L -40,");
	});

	it("affiche une flèche sur la boucle de retour qui remonte", () => {
		const { container } = setup({
			sourceHandleId: "source:successor",
			target: [0, -200],
			points: [
				[0, 20],
				[-100, 20],
				[-100, -220],
				[0, -220],
			],
		});

		expect(container.querySelectorAll(".grafcet-edge-arrow")).toHaveLength(1);
	});

	it("affiche une flèche sur une liaison remontant vers une macro-étape", () => {
		const { container } = setup({
			target: [0, -100],
			targetType: "macro-step",
		});

		expect(container.querySelectorAll(".grafcet-edge-arrow")).toHaveLength(1);
	});

	it.each([
		["step", "transition"],
		["transition", "junction-or-end"],
		["junction-or-end", "step"],
	])(
		"n'affiche pas de flèche sur une liaison montante %s → %s",
		(sourceType, targetType) => {
			const { container } = setup({
				target: [0, -100],
				sourceType,
				targetType,
			});

			expect(container.querySelector(".grafcet-edge-arrow")).toBeNull();
		},
	);

	it("n'affiche pas de flèche sur une liaison qui descend", () => {
		const { container } = setup({ target: [0, 100] });

		expect(container.querySelector(".grafcet-edge-arrow")).toBeNull();
	});

	it("colore la flèche comme la liaison", () => {
		const { container } = setup({ target: [0, -100], selected: false });

		expect(
			container.querySelector(".grafcet-edge-arrow")!.getAttribute("fill"),
		).toBe("black");
	});

	it("trace le tracé (path) reliant la source à la cible", () => {
		const { container } = setup({ points: [] });
		expect(
			container.querySelector(".react-flow__edge-path"),
		).toBeInTheDocument();
	});

	it("n'affiche aucun point de coude quand data.points est vide", () => {
		const { container } = setup({ points: [] });
		expect(container.querySelectorAll('circle[fill="black"]')).toHaveLength(0);
	});

	it("affiche un point de coude par coude déclaré dans data.points", () => {
		const { container } = setup({ points: [[50, 50]] });
		expect(container.querySelectorAll('circle[fill="black"]')).toHaveLength(1);
	});

	it("colore les points de coude en noir quand non sélectionné", () => {
		const { container } = setup({ points: [[50, 50]], selected: false });
		expect(container.querySelectorAll('circle[fill="black"]')).toHaveLength(1);
	});

	it("recalcule ses points depuis sourceX/Y et targetX/Y quand aucune donnée n'est fournie", () => {
		const { container } = setup({ points: undefined });
		expect(
			container.querySelector(".react-flow__edge-path")!.getAttribute("d"),
		).toBeTruthy();
	});

	it("garde une ligne source → cible après déplacement d'un nœud quand la connexion n'a pas de coude", () => {
		(useProjectStore as unknown as jest.Mock).mockImplementation(
			selectorImplementation({ mode: ProjectMode.DESIGN }),
		);
		(useGrafcetStore as unknown as jest.Mock).mockImplementation(
			selectorImplementation({
				workflowManager: { updateEdgeData: jest.fn() },
			}),
		);
		const baseProps = { id: "e1", selected: false } as any;

		const { container, rerender } = render(
			<ReactFlowProvider>
				<svg>
					<GrafcetConnectionEdge
						{...baseProps}
						sourceX={0}
						sourceY={0}
						targetX={100}
						targetY={100}
						data={{ points: [] }}
					/>
				</svg>
			</ReactFlowProvider>,
		);

		rerender(
			<ReactFlowProvider>
				<svg>
					<GrafcetConnectionEdge
						{...baseProps}
						sourceX={0}
						sourceY={0}
						targetX={300}
						targetY={50}
						data={{ points: [] }}
					/>
				</svg>
			</ReactFlowProvider>,
		);

		const d = container
			.querySelector(".react-flow__edge-path")!
			.getAttribute("d")!;
		// Un segment de ligne complet source → cible, pas un simple `M` effondré sur un point.
		expect(d).toMatch(/M\s*0,0/);
		expect(d).toMatch(/L\s*300,50/);
		expect(container.querySelectorAll('circle[fill="black"]')).toHaveLength(0);
	});

	it("suit data.points quand ses valeurs changent, mais reste stable si un nouvel objet data porte les mêmes valeurs", () => {
		(useProjectStore as unknown as jest.Mock).mockImplementation(
			selectorImplementation({ mode: ProjectMode.DESIGN }),
		);
		(useGrafcetStore as unknown as jest.Mock).mockImplementation(
			selectorImplementation({
				workflowManager: { updateEdgeData: jest.fn() },
			}),
		);
		const baseProps = {
			id: "e1",
			sourceX: 0,
			sourceY: 0,
			targetX: 100,
			targetY: 100,
			selected: false,
		} as any;

		const { container, rerender } = render(
			<ReactFlowProvider>
				<svg>
					<GrafcetConnectionEdge {...baseProps} data={{ points: [[50, 50]] }} />
				</svg>
			</ReactFlowProvider>,
		);
		expect(container.querySelectorAll('circle[fill="black"]')).toHaveLength(1);

		// Nouvel objet data, mêmes valeurs : la garde `samePoints` évite de réinitialiser l'état.
		rerender(
			<ReactFlowProvider>
				<svg>
					<GrafcetConnectionEdge {...baseProps} data={{ points: [[50, 50]] }} />
				</svg>
			</ReactFlowProvider>,
		);
		expect(container.querySelectorAll('circle[fill="black"]')).toHaveLength(1);

		// Valeurs réellement différentes (2 coudes) : l'état suit.
		rerender(
			<ReactFlowProvider>
				<svg>
					<GrafcetConnectionEdge
						{...baseProps}
						data={{
							points: [
								[30, 30],
								[60, 60],
							],
						}}
					/>
				</svg>
			</ReactFlowProvider>,
		);
		expect(container.querySelectorAll('circle[fill="black"]')).toHaveLength(2);
	});
});
