"use client";

import JunctionHelper from "@/schemas/grafcet/helpers/junction.helper";
import { useT } from "@/ui/i18n/useT";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { useGrafcetStore } from "../context/GrafcetContext";
import type { JunctionNodeType } from "../flow/grafcet-nodes-definitions";

export default function JunctionProperties({
	node,
}: {
	node: JunctionNodeType;
}) {
	const t = useT("grafcetEditor.properties");
	const tMenu = useT("grafcetEditor.menu");
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const { branchesOrder } = node.data;
	const removable = JunctionHelper.canRemoveBranch(node.data);

	return (
		<Box>
			{branchesOrder.map((branchId, index) => (
				<Box
					key={branchId}
					sx={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
					}}
				>
					<Typography variant="body2">
						{tMenu("branch", { n: index + 1 })}
					</Typography>
					<IconButton
						size="small"
						aria-label={t("deleteBranch", { n: index + 1 })}
						disabled={!removable}
						onClick={() =>
							workflowManager.deleteJunctionBranch(node.id, branchId)
						}
					>
						<DeleteOutlineIcon fontSize="small" />
					</IconButton>
				</Box>
			))}
			<Button
				size="small"
				startIcon={<AddIcon />}
				onClick={() =>
					workflowManager.addJunctionBranch(node.id, branchesOrder.length)
				}
			>
				{t("addBranch")}
			</Button>
		</Box>
	);
}
