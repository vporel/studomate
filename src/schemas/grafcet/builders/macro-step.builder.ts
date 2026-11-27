import MacroStep, { MacroStepData } from "../macro-step.schema";
import { Dimensions, XYPosition } from "../shared-types";

export default class MacroStepBuilder {
	private _id: string = "";
	private _data: MacroStepData = MacroStep.generateDefaultData();
	private _position: XYPosition = { x: 0, y: 0 };
	private _size: Dimensions = { ...MacroStep.DEFAULT_DIMENSIONS };

	id(id: string): MacroStepBuilder {
		this._id = id;
		return this;
	}

	expansionId(expansionId: string): MacroStepBuilder {
		this._data.expansionId = expansionId;
		return this;
	}

	position(x: number, y: number): MacroStepBuilder {
		this._position = { x, y };
		return this;
	}

	build(): MacroStep {
		return new MacroStep(
			this._id,
			{ ...this._data },
			{ ...this._position },
			{ ...this._size },
		);
	}
}
