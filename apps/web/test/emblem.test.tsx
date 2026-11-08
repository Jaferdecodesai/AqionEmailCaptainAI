import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GraffitiEmblem } from "../src/brand/GraffitiEmblem";
import { paletteStatus } from "../src/brand/tokens";

describe("provisional brand", () => {
  it("marks the palette unreviewed and the emblem provisional", () => {
    expect(paletteStatus).toBe("unreviewed");
    render(<GraffitiEmblem />);
    expect(screen.getByRole("img", { name: "Provisional emblem, pending visual review" })).toBeTruthy();
    expect(document.querySelector("[data-palette-status='unreviewed']")).toBeTruthy();
  });
});
