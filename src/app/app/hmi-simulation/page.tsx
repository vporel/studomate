"use client";

import { PreferredLocaleProvider } from "@/ui/i18n/LocaleProvider";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

const HmiTabApp = dynamic(
	() => import("@/ui/components/hmi/tab/HmiTabApp"),
	{ ssr: false },
);

function HmiSimulationTab() {
	const session = useSearchParams().get("session");
	if (!session) return null;
	return <HmiTabApp session={session} />;
}

export default function Page() {
	return (
		<PreferredLocaleProvider>
			<Suspense>
				<HmiSimulationTab />
			</Suspense>
		</PreferredLocaleProvider>
	);
}
