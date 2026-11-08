export type LabelState = "suggestion" | "applied";

export function confirmLabel(state: "suggestion"): "applied" {
  if (state !== "suggestion") throw new Error("only a suggestion can be applied");
  return "applied";
}
