import { beforeEach, describe, expect, it } from "vitest";
import { useOfficeStore } from "./store";

describe("single-desk claim enforcement", () => {
  beforeEach(() => {
    useOfficeStore.setState((state) => ({
      claimedDesks: {},
      player: { ...state.player, id: "user-ateeb", name: "Ateeb Fatmi", claimedDeskIndex: null },
    }));
  });

  it("releases a player's previously claimed desk when claiming a new desk", () => {
    const store = useOfficeStore.getState();

    store.claimDesk(4);
    expect(useOfficeStore.getState().claimedDesks).toEqual({
      4: { odId: "user-ateeb", name: "Ateeb Fatmi" },
    });
    expect(useOfficeStore.getState().player.claimedDeskIndex).toBe(4);

    store.claimDesk(5);
    const afterMove = useOfficeStore.getState();
    expect(afterMove.claimedDesks).toEqual({
      5: { odId: "user-ateeb", name: "Ateeb Fatmi" },
    });
    expect(afterMove.claimedDesks[4]).toBeUndefined();
    expect(afterMove.player.claimedDeskIndex).toBe(5);
  });

  it("does not allow claiming a desk already occupied by another player", () => {
    useOfficeStore.setState({
      claimedDesks: {
        2: { odId: "user-other", name: "Teammate" },
      },
    });

    useOfficeStore.getState().claimDesk(2);
    const state = useOfficeStore.getState();
    expect(state.claimedDesks[2]).toEqual({ odId: "user-other", name: "Teammate" });
    expect(state.player.claimedDeskIndex).toBeNull();
  });

  it("deduplicates remote desk claims so a remote player only holds one desk", () => {
    const store = useOfficeStore.getState();

    store.syncRemoteDeskClaim(1, { odId: "remote-1", name: "Dev AI" });
    store.syncRemoteDeskClaim(6, { odId: "remote-1", name: "Dev AI" });

    expect(useOfficeStore.getState().claimedDesks).toEqual({
      6: { odId: "remote-1", name: "Dev AI" },
    });
  });

  it("clears claimedDeskIndex on unclaimDesk", () => {
    const store = useOfficeStore.getState();
    store.claimDesk(3);
    store.unclaimDesk(3);

    const state = useOfficeStore.getState();
    expect(state.claimedDesks[3]).toBeUndefined();
    expect(state.player.claimedDeskIndex).toBeNull();
  });
});
