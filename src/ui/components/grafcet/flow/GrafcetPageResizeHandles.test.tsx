/**
 * @jest-environment jsdom
 */
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { fireEvent, render, screen } from "@testing-library/react";
import { selectorImplementation } from "@tests/utils/store-mocks";
import { useGrafcetStore } from "../context/GrafcetContext";
import { getGrafcetContentBounds } from "@/ui/utils/grafcet/grafcet-page-resize";
import GrafcetPageResizeHandles from "./GrafcetPageResizeHandles";

jest.mock("../context/GrafcetContext");

jest.mock("@/ui/utils/grafcet/grafcet-page-resize", () => {
	const actual = jest.requireActual("@/ui/utils/grafcet/grafcet-page-resize");
	return {
		...actual,
		getGrafcetContentBounds: jest.fn(actual.getGrafcetContentBounds),
	};
});

const resizePage = jest.fn();

function setup(zoom = 1) {
	(useGrafcetStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			grafcet: new Grafcet("g1", "G"),
			workflowManager: { resizePage },
		}),
	);
	const { container } = render(<GrafcetPageResizeHandles zoom={zoom} />);
	return container.querySelector('[data-page-resize-handle="se"]')!;
}

//jsdom drops the coordinates of the events it builds as `PointerEvent`.
const pointer = (target: Element, type: string, x: number, y: number) =>
	fireEvent(
		target,
		new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }),
	);

afterEach(() => jest.clearAllMocks());

describe("GrafcetPageResizeHandles", () => {
	it("montre la future taille pendant le glissement, sans l'appliquer", () => {
		const handle = setup();

		pointer(handle, "pointerdown", 0, 0);
		pointer(handle, "pointermove", 100, 50);

		expect(screen.getByTestId("page-resize-outline")).toHaveStyle({
			width: "894px",
			height: "1173px",
		});
		expect(screen.getByText("894 × 1173")).toBeInTheDocument();
		expect(resizePage).not.toHaveBeenCalled();
	});

	it("applique au relâchement la taille, rapportée au zoom", () => {
		const handle = setup(2);

		pointer(handle, "pointerdown", 0, 0);
		pointer(handle, "pointerup", 200, 100);

		expect(resizePage).toHaveBeenCalledWith({
			size: { width: 894, height: 1173 },
			offset: { x: 0, y: 0 },
		});
		expect(screen.queryByTestId("page-resize-outline")).not.toBeInTheDocument();
	});

	it("computes the content bounds once for the whole gesture", () => {
		const handle = setup();

		pointer(handle, "pointerdown", 0, 0);
		pointer(handle, "pointermove", 10, 10);
		pointer(handle, "pointermove", 50, 30);
		pointer(handle, "pointermove", 100, 50);
		pointer(handle, "pointerup", 100, 50);

		expect(getGrafcetContentBounds).toHaveBeenCalledTimes(1);
		expect(resizePage).toHaveBeenCalledWith({
			size: { width: 894, height: 1173 },
			offset: { x: 0, y: 0 },
		});
	});

	it("abandonne un geste annulé", () => {
		const handle = setup();

		pointer(handle, "pointerdown", 0, 0);
		pointer(handle, "pointermove", 100, 50);
		pointer(handle, "pointercancel", 100, 50);
		pointer(handle, "pointerup", 100, 50);

		expect(resizePage).not.toHaveBeenCalled();
		expect(screen.queryByTestId("page-resize-outline")).not.toBeInTheDocument();
	});

	it("abandonne le geste sur Échap, sans rien appliquer au relâchement", () => {
		const handle = setup();

		pointer(handle, "pointerdown", 0, 0);
		pointer(handle, "pointermove", 100, 50);
		fireEvent.keyDown(window, { key: "Escape" });

		expect(screen.queryByTestId("page-resize-outline")).not.toBeInTheDocument();

		pointer(handle, "pointermove", 150, 80);
		pointer(handle, "pointerup", 150, 80);

		expect(screen.queryByTestId("page-resize-outline")).not.toBeInTheDocument();
		expect(resizePage).not.toHaveBeenCalled();
	});

	it("laisse Échap sans effet hors d'un geste", () => {
		const handle = setup();
		const escape = new KeyboardEvent("keydown", {
			key: "Escape",
			cancelable: true,
		});

		window.dispatchEvent(escape);
		pointer(handle, "pointerdown", 0, 0);
		pointer(handle, "pointerup", 100, 50);

		expect(escape.defaultPrevented).toBe(false);
		expect(resizePage).toHaveBeenCalledTimes(1);
	});
});
