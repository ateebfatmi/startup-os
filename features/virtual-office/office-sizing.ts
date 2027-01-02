export type OfficeSizingTier = "compact" | "studio" | "growth" | "scale";

export interface Desk3DPlacement {
  deskIndex: number;
  x: number;
  z: number;
  scale: number;
}

export interface Desk2DPlacement {
  deskIndex: number;
  x: number;
  y: number;
  facing: "south" | "north";
  scale: number;
}

export interface OfficeSizingPlan {
  teamSize: number;
  tier: OfficeSizingTier;
  tierLabel: string;
  deskCount: number;
  desks3D: Desk3DPlacement[];
  desks2D: Desk2DPlacement[];
}

function centerPositions(count: number, span: number): number[] {
  if (count <= 1) return [0];
  const step = span / (count - 1);
  return Array.from({ length: count }, (_, i) => Number((-span / 2 + i * step).toFixed(2)));
}

export function getOfficeSizingForTeamSize(rawTeamSize: number): OfficeSizingPlan {
  const teamSize = Number.isFinite(rawTeamSize) && rawTeamSize >= 1 ? Math.round(rawTeamSize) : 8;
  const deskCount = Math.max(2, Math.min(24, teamSize));

  let tier: OfficeSizingTier = "studio";
  let tierLabel = "Remote HQ";
  if (teamSize <= 5) {
    tier = "compact";
    tierLabel = "Compact Studio";
  } else if (teamSize <= 15) {
    tier = "studio";
    tierLabel = "Remote HQ";
  } else if (teamSize <= 30) {
    tier = "growth";
    tierLabel = "Growth Floor";
  } else {
    tier = "scale";
    tierLabel = "Scale Campus";
  }

  // Distribute desks cleanly inside Workstations Area bounds (X: -4.5..4.5, Z: -3.0..3.0)
  let rowZs: number[];
  let scale = 1;
  if (deskCount <= 4) {
    rowZs = [0];
  } else if (deskCount <= 8) {
    rowZs = [-1.15, 1.15];
  } else if (deskCount <= 12) {
    rowZs = [-1.85, 0, 1.85];
    scale = 0.88;
  } else if (deskCount <= 16) {
    rowZs = [-2.05, -0.7, 0.7, 2.05];
    scale = 0.82;
  } else {
    rowZs = [-2.1, -0.7, 0.7, 2.1];
    scale = 0.72;
  }

  const rowCounts: number[] = [];
  let remaining = deskCount;
  for (let r = 0; r < rowZs.length; r++) {
    const rowsLeft = rowZs.length - r;
    const countForRow = Math.ceil(remaining / rowsLeft);
    rowCounts.push(countForRow);
    remaining -= countForRow;
  }

  const desks3D: Desk3DPlacement[] = [];
  const desks2D: Desk2DPlacement[] = [];
  let deskIndex = 0;

  // 2D SVG Workstations carpet spans x: 412..794 (center 603, usable width 356), y: 344..568
  rowZs.forEach((z, rowIdx) => {
    const count = rowCounts[rowIdx] ?? 0;
    const span3D = count <= 4 ? Math.min(6.0, (count - 1) * 2.0) : Math.min(6.8, (count - 1) * 1.36);
    const xs3D = centerPositions(count, span3D);
    const svgRowY =
      rowZs.length === 1
        ? 428
        : rowZs.length === 2
          ? rowIdx === 0
            ? 394
            : 458
          : Math.round(350 + (rowIdx / (rowZs.length - 1)) * 165);
    const facing: "south" | "north" = rowIdx % 2 === 0 ? "south" : "north";

    xs3D.forEach((x3d, colIdx) => {
      const span2D = count <= 4 ? Math.min(282, (count - 1) * 94) : Math.min(316, (count - 1) * 63);
      const xs2D = centerPositions(count, span2D);
      const x2d = 560 + (xs2D[colIdx] ?? 0);

      desks3D.push({ deskIndex, x: x3d, z, scale });
      desks2D.push({ deskIndex, x: x2d, y: svgRowY, facing, scale });
      deskIndex += 1;
    });
  });

  return {
    teamSize,
    tier,
    tierLabel,
    deskCount,
    desks3D,
    desks2D,
  };
}
