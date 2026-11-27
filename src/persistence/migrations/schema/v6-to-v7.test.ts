import v6ToV7 from "./v6-to-v7";

const migrate = (programs: unknown) =>
	v6ToV7.migrate({ schemaVersion: 6, programs }) as unknown as {
		schemaVersion: number;
		programs: Record<string, Record<string, unknown>>;
	};

describe("v6ToV7", () => {
	it("gives every grafcet the macro-step fields", () => {
		const { schemaVersion, programs } = migrate({
			g: { type: "grafcet", id: "g" },
		});

		expect(schemaVersion).toBe(7);
		expect(programs.g).toMatchObject({
			role: "standard",
			macroNumber: "",
			macroSteps: {},
		});
	});

	it("marks the existing referrals as designating a step", () => {
		const { programs } = migrate({
			g: {
				type: "grafcet",
				stepsReferralsSources: { a: { data: { targetStepNumber: 2 } } },
				stepsReferralsTargets: { b: { data: { sourceStepNumber: 3 } } },
			},
		});

		expect(programs.g.stepsReferralsSources).toEqual({
			a: { data: { targetStepNumber: 2, targetKind: "step" } },
		});
		expect(programs.g.stepsReferralsTargets).toEqual({
			b: { data: { sourceStepNumber: 3, sourceKind: "step" } },
		});
	});

	it("leaves ladders untouched", () => {
		const ladder = { type: "ladder", id: "l" };

		expect(migrate({ l: ladder }).programs.l).toBe(ladder);
	});

	it("only bumps the version of a project without programs", () => {
		expect(v6ToV7.migrate({ schemaVersion: 6 })).toEqual({ schemaVersion: 7 });
	});
});
