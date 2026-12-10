"use client";

import {
	getGrafcetPropertiesVisible,
	setGrafcetPropertiesVisible,
} from "@/persistence/preferences.storage";
import {
	createContext,
	Dispatch,
	SetStateAction,
	useContext,
	useEffect,
	useState,
} from "react";

export type ViewAppearance = {
	explorer: boolean;
	grafcetProperties: boolean;
};

type ContextType = {
	viewAppearance: ViewAppearance;
	setViewAppearance: Dispatch<SetStateAction<ViewAppearance>>;
};

const AppContext = createContext<ContextType>({
	viewAppearance: {
		explorer: true,
		grafcetProperties: true,
	},
	setViewAppearance: () => {},
});

export function AppContextProvider({
	children,
}: {
	children: React.ReactNode;
}) {
	const [viewAppearance, setViewAppearance] = useState<ViewAppearance>(() => ({
		explorer: true,
		grafcetProperties: getGrafcetPropertiesVisible(),
	}));

	useEffect(() => {
		setGrafcetPropertiesVisible(viewAppearance.grafcetProperties);
	}, [viewAppearance.grafcetProperties]);

	return (
		<AppContext.Provider value={{ viewAppearance, setViewAppearance }}>
			{children}
		</AppContext.Provider>
	);
}

export const useAppContext = () => useContext(AppContext);
