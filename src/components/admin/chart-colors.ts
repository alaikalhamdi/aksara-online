// Hex values of the DESIGN.md tokens, for SVG charts that cannot read CSS variables.
export const CHART_COLORS = {
  plum: "#75212e",
  ochre: "#b46b1e",
  ink: "#2b1a14",
  inkMuted: "#5c4433",
  lineSoft: "#ddbf92",
  ok: "#2f7a4c",
  err: "#b3261e",
} as const;

export type ChartColor = keyof typeof CHART_COLORS;
