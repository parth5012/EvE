import { describe, expect, it } from "vite-plus/test";

import { unreadCount, useDioModeStore } from "./dioModeStore";

describe("Dio Mode read tracking", () => {
  it("tracks unread messages per thread and resets only the current thread", () => {
    const store = useDioModeStore;
    store.setState({ readByThread: {}, messageIdsByThread: {} });
    store.getState().rememberMessageIds("thread-a", ["a1", "a2", "a3"]);
    store.getState().rememberMessageIds("thread-b", ["b1"]);

    expect(unreadCount("thread-a", store.getState())).toBe(3);
    store.getState().setMessageRead("thread-a", "a1", true);
    expect(unreadCount("thread-a", store.getState())).toBe(2);
    expect(unreadCount("thread-b", store.getState())).toBe(1);

    store.getState().markAllRead("thread-a");
    expect(unreadCount("thread-a", store.getState())).toBe(0);
    expect(unreadCount("thread-b", store.getState())).toBe(1);

    store.getState().setMessageRead("thread-a", "a1", false);
    expect(unreadCount("thread-a", store.getState())).toBe(1);
    store.getState().resetRead("thread-a");
    expect(unreadCount("thread-a", store.getState())).toBe(3);
    expect(unreadCount("thread-b", store.getState())).toBe(1);
  });
});
