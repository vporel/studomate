/**
 * @jest-environment jsdom
 */
import { Dialect } from "@/expression-language/dialect.enum";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createTimerBlockElement } from "@/schemas/ladder/function-blocks/timer.schema";
import Project from "@/schemas/project/project.schema";
import Variable from "@/schemas/variable/variable.schema";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { selectorImplementation } from "@tests/utils/store-mocks";
import { i18nWrapper } from "@tests/utils/i18n";
import { GrafcetFactory } from "@tests/utils/grafcet-factory";
import { ProjectFactory } from "@tests/utils/project-factory";
import VariableSelector, { VariableSelectorHandle } from "./VariableSelector";
import { createRef } from "react";

jest.mock("@/ui/components/projects/ProjectContext");

function setup({
	value = "",
	variables = [] as Variable[],
	project,
	typeFilter,
	excludeDirection,
	excludeBehaviorKinds,
	acceptedLiterals,
	cols,
	onCommit = jest.fn(),
	ref,
	mode = ProjectMode.DESIGN,
	editingEnabled = true,
	simulationVariablesStates = {} as Record<string, { value: unknown }>,
	showSimulationValue,
	simulationValueProps,
	align,
	label,
	suppressStatus,
	validate,
}: {
	value?: string;
	variables?: Variable[];
	/** Remplace le projet construit depuis `variables` — pour un projet avec des blocs, par exemple. */
	project?: Project;
	typeFilter?: Variable["type"][];
	excludeDirection?: "IN" | "OUT" | "INOUT";
	excludeBehaviorKinds?: import("@/schemas/variable/input-behavior").InputBehaviorKind[];
	acceptedLiterals?: import("@/expression-language/literals/kind").LiteralKind[];
	cols?: ("address" | "mnemonic" | "type" | "scope")[];
	onCommit?: (next: string) => void;
	ref?: React.Ref<VariableSelectorHandle>;
	mode?: ProjectMode;
	editingEnabled?: boolean;
	simulationVariablesStates?: Record<string, { value: unknown }>;
	showSimulationValue?: boolean;
	simulationValueProps?: { position?: "TOP" | "BOTTOM" };
	align?: "left" | "center" | "right";
	label?: string;
	suppressStatus?: boolean;
	validate?: (variable: Variable) => string | null;
} = {}) {
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			project: project ?? ProjectFactory.createWithVariables(variables),
			mode,
			editingEnabled,
			simulationVariablesStates,
		}),
	);

	render(
		<VariableSelector
			value={value}
			onCommit={onCommit}
			typeFilter={typeFilter}
			excludeDirection={excludeDirection}
			excludeBehaviorKinds={excludeBehaviorKinds}
			acceptedLiterals={acceptedLiterals}
			cols={cols}
			ref={ref}
			showSimulationValue={showSimulationValue}
			simulationValueProps={simulationValueProps}
			align={align}
			label={label}
			suppressStatus={suppressStatus}
			validate={validate}
		/>,
		{ wrapper: i18nWrapper() },
	);

	return { onCommit };
}

describe("VariableSelector — lecture seule", () => {
	it("n'est pas éditable sur un projet en lecture seule", () => {
		setup({ value: "X1", editingEnabled: false });

		expect(screen.getByRole("combobox")).toHaveAttribute("readonly");
	});

	it("n'est pas éditable en simulation", () => {
		setup({ value: "X1", mode: ProjectMode.SIMULATION });

		expect(screen.getByRole("combobox")).toHaveAttribute("readonly");
	});

	it("est éditable en conception", () => {
		setup({ value: "X1" });

		expect(screen.getByRole("combobox")).not.toHaveAttribute("readonly");
	});
});

describe("VariableSelector — validation différée", () => {
	it("commite la saisie en cours au démontage", () => {
		const onCommit = jest.fn();
		(useProjectStore as unknown as jest.Mock).mockImplementation(
			selectorImplementation({
				project: ProjectFactory.createWithVariables([]),
				mode: ProjectMode.DESIGN,
				editingEnabled: true,
				simulationVariablesStates: {},
			}),
		);
		const { unmount } = render(
			<VariableSelector value="" onCommit={onCommit} />,
			{ wrapper: i18nWrapper() },
		);
		fireEvent.change(screen.getByRole("combobox"), {
			target: { value: "Capteur" },
		});
		unmount();
		expect(onCommit).toHaveBeenCalledWith("Capteur");
	});

	it("ne commite rien au démontage sans saisie en cours", () => {
		const onCommit = jest.fn();
		(useProjectStore as unknown as jest.Mock).mockImplementation(
			selectorImplementation({
				project: ProjectFactory.createWithVariables([]),
				mode: ProjectMode.DESIGN,
				editingEnabled: true,
				simulationVariablesStates: {},
			}),
		);
		const { unmount } = render(
			<VariableSelector value="X1" onCommit={onCommit} />,
			{ wrapper: i18nWrapper() },
		);
		unmount();
		expect(onCommit).not.toHaveBeenCalled();
	});
});

function input(): HTMLInputElement {
	return screen.getByRole("combobox") as HTMLInputElement;
}

describe("VariableSelector — statut affiché", () => {
	it("n'affiche aucun statut quand le mnémonique est vide", () => {
		setup({ value: "" });
		expect(input()).not.toHaveAttribute("data-variable-status");
	});

	it("undeclared : le mnémonique ne correspond à aucune variable connue", () => {
		setup({
			value: "INCONNUE",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
		});
		expect(input()).toHaveAttribute("data-variable-status", "undeclared");
	});

	it("shows no status with suppressStatus, even for an unknown mnemonic", () => {
		setup({
			value: "INCONNUE",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			suppressStatus: true,
		});
		expect(input()).not.toHaveAttribute("data-variable-status");
	});

	it("wrong-type : la variable existe mais hors du typeFilter", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "INT",
					dialect: Dialect.FR,
				}),
			],
			typeFilter: ["BOOL"],
		});
		expect(input()).toHaveAttribute("data-variable-status", "wrong-type");
	});

	it("excluded-direction : la variable existe mais sa direction est exclue", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "logic-input",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			excludeDirection: "IN",
		});
		expect(input()).toHaveAttribute(
			"data-variable-status",
			"excluded-direction",
		);
	});

	it("ok : la variable existe, respecte le typeFilter et n'a pas la direction exclue", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "logic-output",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			typeFilter: ["BOOL"],
			excludeDirection: "IN",
		});
		expect(input()).toHaveAttribute("data-variable-status", "ok");
	});

	it("ok : une constante TIME (T#...) n'est jamais signalée non déclarée, si 'time' est accepté", () => {
		setup({ value: "T#5s", variables: [], acceptedLiterals: ["time"] });
		expect(input()).toHaveAttribute("data-variable-status", "ok");
	});

	it("undeclared : une constante TIME reste non déclarée si 'time' n'est pas accepté", () => {
		setup({ value: "T#5s", variables: [] });
		expect(input()).toHaveAttribute("data-variable-status", "undeclared");
	});

	it("ok : une variable exposée par une instance de bloc (t_etoile.Q) est reconnue, même hors du ladder qui la contient", () => {
		const project = ProjectFactory.createEmpty();
		const ladder = project.createLadder("L1");
		ladder.addElements(ladder.sections[0].id, [
			createTimerBlockElement(
				{ name: "t_etoile", timerType: "TON", pt: "T#5s" },
				0,
				0,
			),
		]);

		setup({ value: "t_etoile.Q", project });

		expect(input()).toHaveAttribute("data-variable-status", "ok");
	});
});

describe("VariableSelector — variables d'étape", () => {
	const projectWithGrafcet = (excluded = false) => {
		const grafcet = GrafcetFactory.createSimpleCycle("g1", "VRAI", "VRAI", 0);
		grafcet.excludedFromExecution = excluded;
		return ProjectFactory.create([], [grafcet]);
	};
	const proposedMnemonics = () => {
		fireEvent.mouseDown(input());
		return screen
			.getAllByRole("option")
			.map((option) => option.textContent ?? "");
	};

	it("propose les variables d'étape d'un grafcet exécuté", () => {
		setup({ project: projectWithGrafcet() });

		const options = proposedMnemonics();

		expect(options.some((text) => text.includes("X0"))).toBe(true);
		expect(options.some((text) => text.includes("X1"))).toBe(true);
	});

	it("reconnaît une variable d'étape saisie comme déclarée", () => {
		setup({ value: "X1", project: projectWithGrafcet() });

		expect(input()).toHaveAttribute("data-variable-status", "ok");
	});

	it("ne propose pas celles d'un grafcet exclu de l'exécution", () => {
		setup({ project: projectWithGrafcet(true) });

		const options = proposedMnemonics();

		expect(options.some((text) => /X[01](?!\d)/.test(text))).toBe(false);
	});
});

describe("VariableSelector — validate", () => {
	const variable = (mnemonic: string) =>
		new Variable({
			id: mnemonic,
			mnemonic,
			zone: "memory",
			type: "INT",
			dialect: Dialect.FR,
		});

	it("invalid : le message de validate est affiché en infobulle et le champ signalé", () => {
		setup({
			value: "A",
			variables: [variable("A")],
			validate: () => "Type attendu : REAL",
		});
		expect(input()).toHaveAttribute("data-variable-status", "invalid");
		expect(input()).toHaveAttribute("title", "Type attendu : REAL");
	});

	it("ok : validate renvoyant null ne signale rien", () => {
		setup({ value: "A", variables: [variable("A")], validate: () => null });
		expect(input()).toHaveAttribute("data-variable-status", "ok");
		expect(input()).not.toHaveAttribute("title");
	});

	it("reçoit la variable déclarée correspondant au mnémonique", () => {
		const validate = jest.fn(() => null);
		setup({ value: "A", variables: [variable("A")], validate });
		expect(validate).toHaveBeenCalledWith(
			expect.objectContaining({ mnemonic: "A" }),
		);
	});

	it("n'est pas appelé pour un mnémonique non déclaré, qui reste undeclared", () => {
		const validate = jest.fn(() => "x");
		setup({ value: "INCONNUE", variables: [variable("A")], validate });
		expect(validate).not.toHaveBeenCalled();
		expect(input()).toHaveAttribute("data-variable-status", "undeclared");
	});

	it("ne restreint pas les suggestions", () => {
		setup({
			value: "",
			variables: [variable("A"), variable("B")],
			validate: () => "non",
		});
		fireEvent.mouseDown(input());
		const options = screen.getAllByRole("option").map((o) => o.textContent);
		expect(options).toEqual(
			expect.arrayContaining([
				expect.stringContaining("A"),
				expect.stringContaining("B"),
			]),
		);
		expect(options.length).toBeGreaterThanOrEqual(2);
	});
});

describe("VariableSelector — suggestions", () => {
	it("respecte typeFilter et excludeDirection dans les suggestions proposées", () => {
		const variables = [
			new Variable({
				id: "v1",
				mnemonic: "Bonne",
				zone: "logic-output",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
			new Variable({
				id: "v2",
				mnemonic: "MauvaisType",
				zone: "memory",
				type: "INT",
				dialect: Dialect.FR,
			}),
			new Variable({
				id: "v3",
				mnemonic: "MauvaiseDirection",
				zone: "logic-input",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
		];
		setup({
			value: "",
			variables,
			typeFilter: ["BOOL"],
			excludeDirection: "IN",
		});

		fireEvent.focus(input());

		expect(screen.getByText("Bonne")).toBeInTheDocument();
		expect(screen.queryByText("MauvaisType")).not.toBeInTheDocument();
		expect(screen.queryByText("MauvaiseDirection")).not.toBeInTheDocument();
	});

	it("écarte des suggestions les entrées dont le comportement est exclu", () => {
		const variables = [
			new Variable({
				id: "v1",
				mnemonic: "Libre",
				zone: "logic-input",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
			new Variable({
				id: "v2",
				mnemonic: "Commutateur",
				zone: "logic-input",
				type: "BOOL",
				dialect: Dialect.FR,
			}).update(
				{
					behavior: { kind: "toggle-switch-no", params: null },
				},
				Dialect.FR,
			),
			new Variable({
				id: "v3",
				mnemonic: "Poussoir",
				zone: "logic-input",
				type: "BOOL",
				dialect: Dialect.FR,
			}).update(
				{
					behavior: { kind: "push-button-no", params: null },
				},
				Dialect.FR,
			),
		];
		setup({
			value: "",
			variables,
			excludeBehaviorKinds: ["toggle-switch-no", "toggle-switch-nc"],
		});

		fireEvent.focus(input());

		expect(screen.getByText("Libre")).toBeInTheDocument();
		expect(screen.getByText("Poussoir")).toBeInTheDocument();
		expect(screen.queryByText("Commutateur")).not.toBeInTheDocument();
	});

	it("n'affiche aucun popup de suggestions quand rien ne correspond au texte saisi", () => {
		const variables = [
			new Variable({
				id: "v1",
				mnemonic: "Bonne",
				zone: "memory",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
		];
		setup({ value: "", variables });

		fireEvent.focus(input());
		expect(screen.getByText("Bonne")).toBeInTheDocument();

		fireEvent.change(input(), { target: { value: "T#5s" } });
		expect(screen.queryByText("Bonne")).not.toBeInTheDocument();
		expect(screen.queryByText("Mnémonique")).not.toBeInTheDocument();
	});

	it("ne démonte pas la liste de suggestions entre deux frappes qui la gardent non vide", () => {
		const variables = [
			new Variable({
				id: "v1",
				mnemonic: "Moteur",
				zone: "memory",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
			new Variable({
				id: "v2",
				mnemonic: "Marche",
				zone: "memory",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
		];
		setup({ value: "", variables });

		fireEvent.focus(input());
		const listboxBefore = screen.getByRole("listbox");

		fireEvent.change(input(), { target: { value: "M" } });
		fireEvent.change(input(), { target: { value: "Ma" } });

		expect(screen.getByRole("listbox")).toBe(listboxBefore);
		expect(screen.getByText("Marche")).toBeInTheDocument();
		expect(screen.getByText("Mnémonique")).toBeInTheDocument();
	});
});

describe("VariableSelector — validation au clavier", () => {
	it("Entrée sur une suggestion surlignée au clavier la commite", async () => {
		const variables = [
			new Variable({
				id: "v1",
				mnemonic: "E0",
				zone: "logic-input",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
			new Variable({
				id: "v2",
				mnemonic: "E1",
				zone: "logic-input",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
		];
		const { onCommit } = setup({ value: "", variables });

		act(() => input().focus());
		fireEvent.keyDown(input(), { key: "ArrowDown" });
		fireEvent.keyDown(input(), { key: "ArrowDown" });
		fireEvent.keyDown(input(), { key: "Enter" });
		await act(async () => {});

		expect(onCommit).toHaveBeenCalledTimes(1);
		expect(onCommit).toHaveBeenCalledWith("E1");
	});

	it("Entrée sur une suggestion surlignée après une saisie partielle la commite", async () => {
		const variables = ["Moteur", "Marche", "Mode"].map(
			(mnemonic, i) =>
				new Variable({
					id: `v${i}`,
					mnemonic,
					zone: "logic-input",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
		);
		const { onCommit } = setup({ value: "", variables });

		act(() => input().focus());
		fireEvent.change(input(), { target: { value: "M" } });
		fireEvent.keyDown(input(), { key: "ArrowDown" });
		fireEvent.keyDown(input(), { key: "ArrowDown" });
		fireEvent.keyDown(input(), { key: "Enter" });
		await act(async () => {});

		expect(onCommit).toHaveBeenCalledTimes(1);
		expect(onCommit).toHaveBeenCalledWith("Marche");
	});
});

describe("VariableSelector — colonnes", () => {
	it("restreint les colonnes affichées mais garde toujours mnemonic", () => {
		const variables = [
			new Variable({
				id: "v1",
				mnemonic: "A",
				zone: "logic-input",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
		];
		setup({ value: "", variables, cols: ["type"] });

		fireEvent.focus(input());

		expect(screen.getByText("Type")).toBeInTheDocument();
		expect(screen.getByText("Mnémonique")).toBeInTheDocument();
		expect(screen.queryByText("Scope")).not.toBeInTheDocument();
	});
});

describe("VariableSelector — menu contextuel", () => {
	function setupMenu({
		value,
		variables,
		disableContextMenu,
	}: {
		value: string;
		variables: Variable[];
		disableContextMenu?: boolean;
	}) {
		const setCrossReferenceFilter = jest.fn();
		const setCrossReferenceResultVisible = jest.fn();
		const openPage = jest.fn();
		const setVariableToReveal = jest.fn();
		(useProjectStore as unknown as jest.Mock).mockImplementation(
			selectorImplementation({
				project: ProjectFactory.createWithVariables(variables),
				mode: ProjectMode.DESIGN,
				editingEnabled: true,
				simulationVariablesStates: {},
				setCrossReferenceFilter,
				setCrossReferenceResultVisible,
				pagesManager: { openPage },
				setVariableToReveal,
			}),
		);
		render(
			<VariableSelector
				value={value}
				onCommit={jest.fn()}
				disableContextMenu={disableContextMenu}
			/>,
			{ wrapper: i18nWrapper() },
		);
		return {
			setCrossReferenceFilter,
			setCrossReferenceResultVisible,
			openPage,
			setVariableToReveal,
		};
	}

	it("ouvre le menu au clic droit quand le champ contient une variable réelle", () => {
		setupMenu({
			value: "M0",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "M0",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
		});

		input().focus();
		const event = fireEvent.contextMenu(input());

		expect(event).toBe(false); // preventDefault appelé
		expect(screen.getByText("Références croisées")).toBeInTheDocument();
		// le champ est blurré → le popper de suggestions se ferme au profit du menu contextuel
		expect(document.activeElement).not.toBe(input());
	});

	it("ignore le clic droit quand le contenu n'est pas une variable déclarée", () => {
		setupMenu({
			value: "PASUNEVAR",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "M0",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
		});

		const event = fireEvent.contextMenu(input());

		expect(event).toBe(true); // menu natif laissé au navigateur
		expect(screen.queryByText("Références croisées")).not.toBeInTheDocument();
	});

	it("n'ouvre aucun menu quand disableContextMenu est vrai", () => {
		setupMenu({
			value: "M0",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "M0",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			disableContextMenu: true,
		});

		fireEvent.contextMenu(input());

		expect(screen.queryByText("Références croisées")).not.toBeInTheDocument();
	});

	it("« Ouvrir la déclaration » ouvre la page de la zone et cible la ligne", () => {
		const { openPage, setVariableToReveal } = setupMenu({
			value: "M0",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "M0",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
		});

		fireEvent.contextMenu(input());
		fireEvent.click(screen.getByText("Ouvrir la déclaration"));

		expect(openPage).toHaveBeenCalledWith(
			expect.objectContaining({ id: "memory-variables" }),
		);
		expect(setVariableToReveal).toHaveBeenCalledWith("v1");
	});

	it("« Références croisées » filtre sur le mnémonique et ouvre le panneau", () => {
		const { setCrossReferenceFilter, setCrossReferenceResultVisible } =
			setupMenu({
				value: "M0",
				variables: [
					new Variable({
						id: "v1",
						mnemonic: "M0",
						zone: "memory",
						type: "BOOL",
						dialect: Dialect.FR,
					}),
				],
			});

		fireEvent.contextMenu(input());
		fireEvent.click(screen.getByText("Références croisées"));

		expect(setCrossReferenceFilter).toHaveBeenCalledWith("M0", true);
		expect(setCrossReferenceResultVisible).toHaveBeenCalledWith(true);
	});
});

describe("VariableSelector — startEditing", () => {
	it("donne le focus au champ via la ref", () => {
		const ref = createRef<VariableSelectorHandle>();
		setup({ ref });

		ref.current!.startEditing();

		expect(document.activeElement).toBe(input());
	});
});

describe("VariableSelector — valeur de simulation", () => {
	it("n'affiche rien en mode DESIGN", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.DESIGN,
			simulationVariablesStates: { v1: { value: true } },
		});
		expect(screen.queryByText("VRAI")).not.toBeInTheDocument();
	});

	it("affiche la valeur BOOL formatée en simulation", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: true } },
		});
		expect(screen.getByText("VRAI")).toBeInTheDocument();
	});

	it("affiche la valeur TIME formatée en simulation", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "TIME",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: 5000 } },
		});
		expect(screen.getByText("5s")).toBeInTheDocument();
	});

	it("affiche la valeur INT telle quelle en simulation", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "INT",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: 42 } },
		});
		expect(screen.getByText("42")).toBeInTheDocument();
	});

	it("n'affiche rien quand showSimulationValue vaut false", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: true } },
			showSimulationValue: false,
		});
		expect(screen.queryByText("VRAI")).not.toBeInTheDocument();
	});

	it("n'affiche rien quand le mnémonique ne correspond à aucune variable déclarée", () => {
		setup({
			value: "INCONNUE",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: true } },
		});
		expect(screen.queryByText("VRAI")).not.toBeInTheDocument();
	});

	it("n'affiche rien tant que la valeur n'est pas encore connue", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: {},
		});
		expect(screen.queryByText("VRAI")).not.toBeInTheDocument();
		expect(screen.queryByText("FAUX")).not.toBeInTheDocument();
	});
});

describe("VariableSelector — position de la valeur de simulation", () => {
	it("positionne la valeur au-dessus du champ par défaut (TOP)", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: true } },
		});
		expect(screen.getByText("VRAI")).toHaveStyle({ bottom: "100%" });
	});

	it("positionne la valeur en dessous du champ avec position: BOTTOM", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: true } },
			simulationValueProps: { position: "BOTTOM" },
		});
		expect(screen.getByText("VRAI")).toHaveStyle({ top: "60%" });
	});
});

describe("VariableSelector — alignement", () => {
	it("centre le texte par défaut en apparence compacte (sans label)", () => {
		setup({ value: "A", variables: [] });
		expect(input()).toHaveStyle({ textAlign: "center" });
	});

	it("aligne le texte à gauche par défaut en apparence bordée (avec label)", () => {
		setup({ value: "A", variables: [], label: "Variable" });
		expect(input()).toHaveStyle({ textAlign: "left" });
	});

	it("respecte align quand il est fourni", () => {
		setup({ value: "A", variables: [], align: "right" });
		expect(input()).toHaveStyle({ textAlign: "right" });
	});

	it("cale la valeur de simulation sur le même bord que le texte (align: right)", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: true } },
			align: "right",
		});
		expect(screen.getByText("VRAI")).toHaveStyle({
			right: "0px",
			marginRight: "3px",
		});
	});

	it("cale la valeur de simulation sur le même bord que le texte (align: left)", () => {
		setup({
			value: "A",
			variables: [
				new Variable({
					id: "v1",
					mnemonic: "A",
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
			],
			mode: ProjectMode.SIMULATION,
			simulationVariablesStates: { v1: { value: true } },
			align: "left",
		});
		expect(screen.getByText("VRAI")).toHaveStyle({
			left: "0px",
			marginLeft: "3px",
		});
	});
});
