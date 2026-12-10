import Grafcet from "../grafcet.schema";
import { Dimensions, XYPosition } from "../shared-types";
import AbstractGrafcetCommand from "./abstract-grafcet.command";

/**
 * Resizes the page of a grafcet. `offset` moves the whole content, for a page that grows or
 * shrinks by its left or top side.
 */
export default class PageResizeCommand extends AbstractGrafcetCommand<{
	size: Dimensions;
	previousSize: Dimensions;
	offset: XYPosition;
}> {
	getType(): string {
		return "grafcet-page-resize";
	}

	execute(grafcet: Grafcet): [grafcet: Grafcet, isCommandValid: boolean] {
		const { size, previousSize, offset } = this.payload;
		if (
			size.width === previousSize.width &&
			size.height === previousSize.height &&
			offset.x === 0 &&
			offset.y === 0
		)
			return [grafcet, false];
		grafcet.setPageSize(size);
		grafcet.translateContent(offset);
		return [grafcet, true];
	}

	cancel(grafcet: Grafcet): Grafcet {
		const { previousSize, offset } = this.payload;
		grafcet.setPageSize(previousSize);
		grafcet.translateContent({ x: -offset.x, y: -offset.y });
		return grafcet;
	}
}
