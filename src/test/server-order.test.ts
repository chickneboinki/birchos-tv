import { describe, expect, it } from "vitest";
import { orderServers, withPreferredServer } from "@/lib/server-order";

describe("player server order", () => {
  it("tries Super Barbarian first for movies, TV and anime sub", () => {
    expect(new URL(withPreferredServer("https://framextv.cc/embed/550?autoplay=1")).searchParams.get("provider")).toBe("super_barbarian");
    expect(new URL(withPreferredServer("https://framextv.cc/embed/1399/1/2?autoplay=1")).searchParams.get("provider")).toBe("super_barbarian");
  });
  it("keeps Royal Champion as the last server", () => {
    expect(orderServers([{ id: "royal_champion" }, { id: "headhunter" }, { id: "super_barbarian" }, { id: "miner" }]).map(s => s.id)).toEqual(["super_barbarian", "headhunter", "miner", "royal_champion"]);
  });
});
