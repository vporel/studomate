import Grafcet from "@/schemas/grafcet/grafcet.schema";

export function selectorImplementation<T extends object>(state: T) {
	return (selector: (state: T) => unknown) => selector(state);
}

export function fakeStoreApi<T extends object>(state: T) {
	return {
		getState: () => state,
		setState: (partial: Partial<T>) => Object.assign(state, partial),
		subscribe: jest.fn(() => jest.fn()),
	};
}

/** A mocked grafcet store state: a blank grafcet unless `state` gives one. */
export function grafcetStoreState<T extends object>(state: T) {
	return selectorImplementation({ grafcet: new Grafcet("g1", "G"), ...state });
}
