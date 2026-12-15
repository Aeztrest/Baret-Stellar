import { describe, expect, it } from "vitest";
import { INITIAL_STATE } from "./machine";
import { getSnapshot, rehydrate, subscribe } from "./store";

describe("store.rehydrate", () => {
  it("tells listeners when cold boot finds a wallet on disk", () => {
    const seen: string[] = [];
    const off = subscribe((next) => seen.push(next.phase));
    rehydrate({ ...INITIAL_STATE, phase: "locked", walletAddress: "GTEST" });
    off();
    expect(seen).toEqual(["locked"]);
    expect(getSnapshot().phase).toBe("locked");
  });

  it("stays quiet when nothing changed", () => {
    rehydrate({ ...INITIAL_STATE, phase: "uninitialized" });
    const seen: string[] = [];
    const off = subscribe((next) => seen.push(next.phase));
    rehydrate({ ...INITIAL_STATE, phase: "uninitialized" });
    off();
    expect(seen).toEqual([]);
  });
});
