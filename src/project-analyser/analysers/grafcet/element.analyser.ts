import { Dialect } from "@/expression-language/dialect.enum";
import { Environment } from "@/simulator/interpreter/environment/environment";
import Element from "@/schemas/grafcet/element.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import Program from "@/schemas/program/program.schema";
import ProjectAnalyserIssue from "@/project-analyser/project.analyser.issue";

export type ElementAnalyseIsolatedOptions = {
	/**
	 * When true, relaxes rules that would normally require the element to have non-empty content.
	 * @default false
	 */
	allowEmptyContent?: boolean;
	/**
	 * Dialecte dans lequel les expressions de l'élément sont écrites.
	 */
	dialect: Dialect;
};

export default abstract class GrafcetElementAnalyser<E extends Element<any>> {
	/**
	 * Rules that apply to the element's own data, independently of the grafcet.
	 */
	abstract analyseIsolated(
		element: E,
		options: ElementAnalyseIsolatedOptions,
	): ProjectAnalyserIssue[];

	/**
	 * Rules that require knowledge of the grafcet and the project.
	 */
	/**
	 * @param dialect Dialecte des expressions. Les implémentations qui n'en ont pas besoin
	 * peuvent l'omettre de leur signature.
	 */
	abstract analyseInContext(
		element: E,
		grafcet: Grafcet,
		environment: Environment,
		dialect: Dialect,
		programs: Record<string, Program>,
	): ProjectAnalyserIssue[];
}
