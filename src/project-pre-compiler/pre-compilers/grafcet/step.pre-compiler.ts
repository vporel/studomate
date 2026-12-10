import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import Step from "@/schemas/grafcet/step.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import { IdentifierNode } from "@/expression-language/ast/nodes/identifiers";

export type PreCompiledStep = {
	node: IdentifierNode;
	initial: boolean;
};

export default class StepPreCompiler {
	static preCompile(step: Step, grafcet: Grafcet): PreCompiledStep {
		const mnemonic = StepHelper.getVariableMnemonic(step, grafcet);
		if (mnemonic === null)
			throw new Error(`Step ${step.id} has no valid number`);
		const node = IdentifiersBuilder.buildIdentifierNode(mnemonic, 0);

		return {
			node,
			initial: step.data.initial === true,
		};
	}
}
