import { act, renderHook } from "@testing-library/react-hooks";
import useReviewComments, {
  COMMENT_NOT_FOUND_ERROR,
  COMMENT_SAVE_ERROR,
  COMMENT_READ_ERROR,
  REVIEW_LOAD_ERROR,
} from "./useReviewComments";

const mockMeasureApi = {
  getMeasureReview: jest.fn(),
  updateMeasureReview: jest.fn(),
  markCommentsRead: jest.fn(),
  isReviewNoteRead: jest.fn(),
  markReviewNoteRead: jest.fn(),
};
const mockLibraryApi = {
  getCqlLibraryReview: jest.fn(),
  updateCqlLibraryReview: jest.fn(),
  markCommentsRead: jest.fn(),
  isReviewNoteRead: jest.fn(),
  markReviewNoteRead: jest.fn(),
};

jest.mock("../api/useMeasureReviewServiceApi", () => () => mockMeasureApi);
jest.mock("../api/useCqlLibraryReviewServiceApi", () => () => mockLibraryApi);
jest.mock("./useOktaTokens", () => () => ({
  getUserName: () => "user1",
}));

const existing = {
  id: "c1",
  mainSection: "Details",
  subSection: "Description",
  authorName: "user2",
  createdAt: "2025-06-18T10:42:00.000Z",
  content: "<p>first</p>",
};

const measureReview = {
  id: "r1",
  measureId: "m1",
  measureSetId: "s1",
  status: "READY_FOR_REVIEW",
  reviewers: ["reviewer"],
  comments: [existing],
};

describe("useReviewComments", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMeasureApi.getMeasureReview.mockResolvedValue(measureReview);
    mockMeasureApi.updateMeasureReview.mockImplementation((_id, review) =>
      Promise.resolve(review)
    );
    mockLibraryApi.getCqlLibraryReview.mockResolvedValue(null);
    mockMeasureApi.markCommentsRead.mockResolvedValue(undefined);
    mockLibraryApi.markCommentsRead.mockResolvedValue(undefined);
    mockMeasureApi.isReviewNoteRead.mockResolvedValue(false);
    mockLibraryApi.isReviewNoteRead.mockResolvedValue(false);
    mockMeasureApi.markReviewNoteRead.mockResolvedValue(undefined);
    mockLibraryApi.markReviewNoteRead.mockResolvedValue(undefined);
  });

  it("loads the measure review and exposes its comments", async () => {
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("measure", "m1")
    );
    await waitForNextUpdate();

    expect(mockMeasureApi.getMeasureReview).toHaveBeenCalledWith("m1");
    expect(result.current.review).toEqual(measureReview);
    expect(result.current.comments).toEqual([existing]);
  });

  it.each(["measure", "library"] as const)(
    "persists %s read receipts before updating only the exposed items",
    async (entityType) => {
      const unreadReply = { ...existing, id: "reply" };
      const hidden = { ...existing, id: "hidden" };
      const previousReceipt = {
        harpId: "another-user",
        readAt: "2026-12-01T00:00:00Z",
      };
      const loaded = {
        ...measureReview,
        comments: [
          { ...existing, readBy: [previousReceipt], replies: [unreadReply] },
          hidden,
        ],
      };
      mockMeasureApi.getMeasureReview.mockResolvedValue(loaded);
      mockLibraryApi.getCqlLibraryReview.mockResolvedValue(loaded);
      const api = entityType === "measure" ? mockMeasureApi : mockLibraryApi;
      let finish: () => void;
      api.markCommentsRead.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          })
      );
      const { result, waitForNextUpdate } = renderHook(() =>
        useReviewComments(entityType, "m1")
      );
      await waitForNextUpdate();
      let saving: Promise<boolean>;
      act(() => {
        saving = result.current.markCommentsRead([
          existing,
          unreadReply,
          existing,
        ]);
      });
      expect(result.current.comments[0].readBy).toEqual([previousReceipt]);
      await act(() => result.current.markCommentsRead([existing]));
      expect(api.markCommentsRead).toHaveBeenCalledTimes(1);
      expect(api.markCommentsRead).toHaveBeenCalledWith("m1", ["c1", "reply"]);
      await act(async () => {
        finish();
        await saving;
      });
      expect(result.current.comments[0].readBy).toEqual([
        previousReceipt,
        { harpId: "user1", readAt: expect.any(String) },
      ]);
      expect(result.current.comments[0].replies[0].readBy).toEqual([
        { harpId: "user1", readAt: expect.any(String) },
      ]);
      expect(result.current.comments[1].readBy).toBeUndefined();
      await act(() =>
        result.current.markCommentsRead(result.current.comments.slice(0, 1))
      );
      expect(api.markCommentsRead).toHaveBeenCalledTimes(1);
    }
  );

  it("reports failed read updates without clearing unread indicators and allows retry", async () => {
    const onError = jest.fn();
    mockMeasureApi.markCommentsRead.mockRejectedValueOnce(new Error("offline"));
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("measure", "m1", onError)
    );
    await waitForNextUpdate();
    await act(async () => {
      expect(await result.current.markCommentsRead([existing])).toBe(false);
    });
    expect(onError).toHaveBeenCalledWith(COMMENT_READ_ERROR);
    expect(result.current.comments[0].readBy).toBeUndefined();
    await act(() => result.current.markCommentsRead([existing]));
    expect(result.current.comments[0].readBy).toEqual([
      { harpId: "user1", readAt: expect.any(String) },
    ]);
  });

  it("ignores read responses for an entity the user has left", async () => {
    let finish: () => void;
    mockMeasureApi.markCommentsRead.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );
    const { result, waitForNextUpdate, rerender } = renderHook(
      ({ id }) => useReviewComments("measure", id),
      { initialProps: { id: "m1" } }
    );
    await waitForNextUpdate();
    let saving: Promise<boolean>;
    act(() => {
      saving = result.current.markCommentsRead([existing]);
    });
    mockMeasureApi.getMeasureReview.mockResolvedValue({
      ...measureReview,
      measureId: "m2",
    });
    rerender({ id: "m2" });
    await waitForNextUpdate();
    await act(async () => {
      finish();
      await saving;
    });
    expect(result.current.comments[0].readBy).toBeUndefined();
  });

  it.each(["measure", "library"] as const)(
    "persists the %s generated review note read state and resets for a new event",
    async (entityType) => {
      const stamp = "2026-12-02T00:00:00Z";
      const api = entityType === "measure" ? mockMeasureApi : mockLibraryApi;
      const get =
        entityType === "measure"
          ? mockMeasureApi.getMeasureReview
          : mockLibraryApi.getCqlLibraryReview;
      get.mockResolvedValue({ ...measureReview, markedForReviewAt: stamp });
      const hook = renderHook(() => useReviewComments(entityType, "m1"));
      await hook.waitFor(() =>
        expect(api.isReviewNoteRead).toHaveBeenCalledWith("m1", stamp)
      );
      expect(hook.result.current.hasUnreadReviewNote).toBe(true);
      await act(() => hook.result.current.markReviewNoteRead());
      expect(api.markReviewNoteRead).toHaveBeenCalledWith("m1", stamp);
      expect(hook.result.current.hasUnreadReviewNote).toBe(false);
      hook.unmount();
      api.isReviewNoteRead.mockResolvedValue(true);
      const reloaded = renderHook(() => useReviewComments(entityType, "m1"));
      await reloaded.waitFor(() => {
        expect(reloaded.result.current.review?.markedForReviewAt).toBe(stamp);
        expect(reloaded.result.current.hasUnreadReviewNote).toBe(false);
      });
      const nextStamp = "2026-12-03T00:00:00Z";
      api.isReviewNoteRead.mockResolvedValue(false);
      get.mockResolvedValue({ ...measureReview, markedForReviewAt: nextStamp });
      await act(() => reloaded.result.current.reloadReview());
      await reloaded.waitFor(() =>
        expect(api.isReviewNoteRead).toHaveBeenLastCalledWith("m1", nextStamp)
      );
      expect(reloaded.result.current.hasUnreadReviewNote).toBe(true);
    }
  );

  it("does not clear the review note when persistence fails", async () => {
    mockMeasureApi.getMeasureReview.mockResolvedValue({
      ...measureReview,
      markedForReviewAt: "2026-12-02T00:00:00Z",
    });
    mockMeasureApi.markReviewNoteRead.mockRejectedValueOnce(
      new Error("offline")
    );
    const onError = jest.fn();
    const { result, waitFor } = renderHook(() =>
      useReviewComments("measure", "m1", onError)
    );
    await waitFor(() =>
      expect(mockMeasureApi.isReviewNoteRead).toHaveBeenCalled()
    );
    await act(async () => {
      expect(await result.current.markReviewNoteRead()).toBe(false);
    });
    expect(onError).toHaveBeenCalledWith(COMMENT_READ_ERROR);
    expect(result.current.hasUnreadReviewNote).toBe(true);
  });

  it("uses the library api for a library", async () => {
    const libraryReview = { id: "r2", libraryId: "l1", comments: [] };
    mockLibraryApi.getCqlLibraryReview.mockResolvedValue(libraryReview);

    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("library", "l1")
    );
    await waitForNextUpdate();

    expect(mockLibraryApi.getCqlLibraryReview).toHaveBeenCalledWith("l1");
    expect(mockMeasureApi.getMeasureReview).not.toHaveBeenCalled();
    expect(result.current.review).toEqual(libraryReview);
  });

  it("does not fetch without an entity id", () => {
    const { result } = renderHook(() =>
      useReviewComments("measure", undefined)
    );

    expect(mockMeasureApi.getMeasureReview).not.toHaveBeenCalled();
    expect(result.current.review).toBeNull();
    expect(result.current.comments).toEqual([]);
  });

  it("adds a comment by sending the whole review back", async () => {
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("measure", "m1")
    );
    await waitForNextUpdate();

    const added = { ...existing, id: "c2", content: "<p>second</p>" };
    await act(() => result.current.addComment(added));

    expect(mockMeasureApi.updateMeasureReview).toHaveBeenCalledWith("m1", {
      ...measureReview,
      comments: [existing, added],
    });
    expect(result.current.comments).toEqual([existing, added]);
  });

  it("updates and deletes a comment by id", async () => {
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("measure", "m1")
    );
    await waitForNextUpdate();

    const edited = { ...existing, content: "<p>edited</p>", edited: true };
    await act(() => result.current.updateComment(edited));
    expect(result.current.comments).toEqual([edited]);

    await act(() => result.current.deleteComment(edited));
    expect(result.current.comments).toEqual([]);
    expect(mockMeasureApi.updateMeasureReview).toHaveBeenLastCalledWith("m1", {
      ...measureReview,
      comments: [],
    });
  });

  it("preserves a library comment's latest replies when deleting it", async () => {
    const parent = { ...existing, replies: [{ ...existing, id: "reply1" }] };
    const libraryReview = { id: "r2", libraryId: "l1", comments: [parent] };
    mockLibraryApi.getCqlLibraryReview.mockResolvedValue(libraryReview);
    mockLibraryApi.updateCqlLibraryReview.mockImplementation((_id, updated) =>
      Promise.resolve(updated)
    );
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("library", "l1")
    );
    await waitForNextUpdate();

    await act(() => result.current.deleteComment(parent));

    const deleted = { ...parent, content: null, edited: false };
    expect(result.current.comments).toEqual([deleted]);
    expect(mockLibraryApi.updateCqlLibraryReview).toHaveBeenCalledWith("l1", {
      ...libraryReview,
      comments: [deleted],
    });
  });

  it("removes a library comment without replies", async () => {
    const libraryReview = { id: "r2", libraryId: "l1", comments: [existing] };
    mockLibraryApi.getCqlLibraryReview.mockResolvedValue(libraryReview);
    mockLibraryApi.updateCqlLibraryReview.mockImplementation((_id, updated) =>
      Promise.resolve(updated)
    );
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("library", "l1")
    );
    await waitForNextUpdate();

    await act(() => result.current.deleteComment(existing));

    expect(result.current.comments).toEqual([]);
  });

  it("never treats comments without an id as the same comment", async () => {
    const [first, second] = [
      { ...existing, id: undefined, content: "<p>first</p>" },
      { ...existing, id: undefined, content: "<p>second</p>" },
    ];
    mockMeasureApi.getMeasureReview.mockResolvedValue({
      ...measureReview,
      comments: [first, second],
    });
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("measure", "m1")
    );
    await waitForNextUpdate();

    await act(() =>
      result.current.updateComment({ ...first, content: "<p>edited</p>" })
    );
    expect(result.current.comments).toEqual([first, second]);

    await act(() => result.current.deleteComment(first));
    expect(result.current.comments).toEqual([first, second]);
  });

  it("does not write when there is no review to write to", async () => {
    mockMeasureApi.getMeasureReview.mockResolvedValue(null);
    const { result } = renderHook(() => useReviewComments("measure", "m1"));
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockMeasureApi.getMeasureReview).toHaveBeenCalledWith("m1");

    await act(() => result.current.addComment(existing));

    expect(mockMeasureApi.updateMeasureReview).not.toHaveBeenCalled();
  });

  it("reports a load failure instead of treating it as no review", async () => {
    mockMeasureApi.getMeasureReview.mockRejectedValue(new Error("boom"));
    const onError = jest.fn();

    const { result, waitFor } = renderHook(
      () => useReviewComments("measure", "m1", onError) // #nosec
    );
    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(REVIEW_LOAD_ERROR)
    );

    expect(result.current.review).toBeNull();
  });

  it("reports a save failure and keeps the previous comments", async () => {
    mockMeasureApi.updateMeasureReview.mockRejectedValue(new Error("boom"));
    const onError = jest.fn();

    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("measure", "m1", onError)
    );
    await waitForNextUpdate();

    let saved: boolean;
    await act(async () => {
      saved = await result.current.deleteComment(existing);
    });

    expect(saved).toBe(false);
    expect(onError).toHaveBeenCalledWith(COMMENT_SAVE_ERROR);
    expect(result.current.comments).toEqual([existing]);
  });

  it("resolves true once the comments are saved", async () => {
    mockMeasureApi.updateMeasureReview.mockResolvedValue({
      ...measureReview,
      comments: [],
    });
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("measure", "m1")
    );
    await waitForNextUpdate();

    let saved: boolean;
    await act(async () => {
      saved = await result.current.deleteComment(existing);
    });

    expect(saved).toBe(true);
    expect(result.current.comments).toEqual([]);
  });

  it("takes the review broadcast by the review dialogs", async () => {
    const { result, waitForNextUpdate } = renderHook(() =>
      useReviewComments("measure", "m1")
    );
    await waitForNextUpdate();

    const saved = { ...measureReview, status: "IN_PROGRESS" };
    act(() => {
      window.dispatchEvent(
        new CustomEvent("review-measure-saved", { detail: saved })
      );
    });

    expect(result.current.review).toEqual(saved);
  });

  describe("saving from the latest review", () => {
    const theirs = {
      ...existing,
      id: "c9",
      authorName: "user2",
      content: "<p>added by another user after the page loaded</p>",
    };
    const reply = (id: string, content: string) => ({
      id,
      authorName: "user2",
      createdAt: "2025-06-19T10:00:00.000Z",
      content,
    });

    const loadThenServe = async (latestReview: any) => {
      const hook = renderHook(() => useReviewComments("measure", "m1")); // #nosec
      await hook.waitForNextUpdate();
      mockMeasureApi.getMeasureReview.mockResolvedValue(latestReview);
      return hook.result;
    };

    it("keeps comments and review details other users saved since the page loaded", async () => {
      const latest = {
        ...measureReview,
        status: "IN_PROGRESS",
        comments: [existing, theirs],
      };
      const result = await loadThenServe(latest);

      const mine = { ...existing, id: undefined, content: "<p>mine</p>" };
      await act(() => result.current.addComment(mine));

      expect(mockMeasureApi.updateMeasureReview).toHaveBeenCalledWith("m1", {
        ...latest,
        comments: [existing, theirs, mine],
      });
      expect(result.current.comments).toEqual([existing, theirs, mine]);
    });

    it("edits a comment's own fields and keeps the latest replies", async () => {
      const latestReply = reply("r1", "<p>newer reply</p>");
      const result = await loadThenServe({
        ...measureReview,
        comments: [{ ...existing, replies: [latestReply] }],
      });

      await act(() =>
        result.current.updateComment({
          ...existing,
          content: "<p>edited</p>",
          edited: true,
          replies: [],
        })
      );

      expect(result.current.comments).toEqual([
        {
          ...existing,
          content: "<p>edited</p>",
          edited: true,
          replies: [latestReply],
        },
      ]);
    });

    it("preserves newer read markers when editing comments and replies", async () => {
      const originalReply = reply("r1", "<p>reply</p>");
      const readBy = [{ harpId: "reader", readAt: "2026-12-02T00:00:00Z" }];
      const result = await loadThenServe({
        ...measureReview,
        comments: [
          {
            ...existing,
            readBy,
            replies: [{ ...originalReply, readBy }],
          },
        ],
      });

      await act(() =>
        result.current.updateComment({ ...existing, content: "<p>edited</p>" })
      );
      expect(result.current.comments[0].readBy).toEqual(readBy);
      mockMeasureApi.getMeasureReview.mockResolvedValue(result.current.review);
      await act(() =>
        result.current.updateReply(existing, {
          ...originalReply,
          content: "<p>edited reply</p>",
        })
      );
      expect(result.current.comments[0].replies[0].readBy).toEqual(readBy);
    });

    it("adds a reply next to replies other users saved meanwhile", async () => {
      const theirReply = reply("r1", "<p>their reply</p>");
      const result = await loadThenServe({
        ...measureReview,
        comments: [{ ...existing, replies: [theirReply] }],
      });

      const myReply = { ...reply(undefined, "<p>my reply</p>") };
      await act(() => result.current.addReply(existing, myReply));

      expect(result.current.comments[0].replies).toEqual([theirReply, myReply]);
    });

    it("deletes only the original text and keeps the latest replies and metadata in order", async () => {
      const latestReply = reply("r1", "<p>newer reply</p>");
      const latestParent = {
        ...existing,
        edited: true,
        replies: [latestReply],
      };
      const result = await loadThenServe({
        ...measureReview,
        comments: [theirs, latestParent],
      });

      await act(() => result.current.deleteComment(existing));

      const deleted = { ...latestParent, content: null, edited: false };
      expect(result.current.comments).toEqual([theirs, deleted]);
      expect(mockMeasureApi.updateMeasureReview).toHaveBeenCalledWith("m1", {
        ...measureReview,
        comments: [theirs, deleted],
      });
    });

    it("does not restore text when editing a comment deleted since it was loaded", async () => {
      const onError = jest.fn();
      const hook = renderHook(() =>
        useReviewComments("measure", "m1", onError)
      );
      await hook.waitForNextUpdate();
      const deleted = {
        ...existing,
        content: null,
        replies: [reply("r1", "reply")],
      };
      mockMeasureApi.getMeasureReview.mockResolvedValue({
        ...measureReview,
        comments: [deleted],
      });

      await act(async () => {
        expect(
          await hook.result.current.updateComment({
            ...existing,
            content: "stale edit",
          })
        ).toBe(false);
      });

      expect(mockMeasureApi.updateMeasureReview).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(COMMENT_NOT_FOUND_ERROR);
      expect(hook.result.current.comments).toEqual([deleted]);
    });

    it("allows replies to a deleted parent and retains the placeholder after the last reply is deleted", async () => {
      const deleted = {
        ...existing,
        content: null,
        edited: false,
        replies: [],
      };
      const result = await loadThenServe({
        ...measureReview,
        comments: [deleted],
      });
      const addedReply = reply("r1", "<p>continuing discussion</p>");

      await act(() => result.current.addReply(existing, addedReply));
      expect(result.current.comments).toEqual([
        { ...deleted, replies: [addedReply] },
      ]);

      mockMeasureApi.getMeasureReview.mockResolvedValue(result.current.review);
      await act(() => result.current.deleteReply(existing, addedReply));
      expect(result.current.comments).toEqual([deleted]);

      mockMeasureApi.getMeasureReview.mockResolvedValue(result.current.review);
      await act(() => result.current.deleteComment(existing));
      expect(result.current.comments).toEqual([deleted]);
    });

    it("updates and deletes only the reply it is given", async () => {
      const [first, second] = [
        reply("r1", "<p>first</p>"),
        reply("r2", "<p>second</p>"),
      ];
      const result = await loadThenServe({
        ...measureReview,
        comments: [{ ...existing, replies: [first, second] }],
      });

      const edited = { ...first, content: "<p>edited</p>", edited: true };
      await act(() => result.current.updateReply(existing, edited));
      expect(result.current.comments[0].replies).toEqual([edited, second]);

      mockMeasureApi.getMeasureReview.mockResolvedValue(result.current.review);
      await act(() => result.current.deleteReply(existing, second));
      expect(result.current.comments[0].replies).toEqual([edited]);
    });

    it("does not save a reply to a comment that was deleted meanwhile", async () => {
      const onError = jest.fn();
      const hook = renderHook(
        () => useReviewComments("measure", "m1", onError) // #nosec
      );
      await hook.waitForNextUpdate();
      mockMeasureApi.getMeasureReview.mockResolvedValue({
        ...measureReview,
        comments: [],
      });

      let saved: boolean;
      await act(async () => {
        saved = await hook.result.current.addReply(
          existing,
          reply(undefined, "<p>too late</p>")
        );
      });

      expect(saved).toBe(false);
      expect(mockMeasureApi.updateMeasureReview).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(COMMENT_NOT_FOUND_ERROR);
      expect(hook.result.current.comments).toEqual([]);
    });
  });

  describe("reloading the review", () => {
    const theirs = {
      ...existing,
      id: "c9",
      content: "<p>added by another user</p>",
    };

    it("shows comments other users saved since the page loaded", async () => {
      const { result, waitForNextUpdate } = renderHook(
        () => useReviewComments("measure", "m1") // #nosec
      );
      await waitForNextUpdate();
      mockMeasureApi.getMeasureReview.mockResolvedValue({
        ...measureReview,
        comments: [existing, theirs],
      });

      await act(() => result.current.reloadReview());

      expect(result.current.comments).toEqual([existing, theirs]);
    });

    it("ignores a reload that finishes after a newer save", async () => {
      const { result, waitForNextUpdate } = renderHook(
        () => useReviewComments("measure", "m1") // #nosec
      );
      await waitForNextUpdate();

      let finishReload: (review: any) => void;
      mockMeasureApi.getMeasureReview.mockReturnValueOnce(
        new Promise((resolve) => {
          finishReload = resolve;
        })
      );
      let reload: Promise<void>;
      act(() => {
        reload = result.current.reloadReview();
      });

      const added = { ...existing, id: "c2", content: "<p>second</p>" };
      await act(() => result.current.addComment(added));
      expect(result.current.comments).toEqual([existing, added]);

      await act(async () => {
        finishReload(measureReview);
        await reload;
      });

      expect(result.current.comments).toEqual([existing, added]);
    });

    it("keeps the loaded comments and reports a failed reload", async () => {
      const onError = jest.fn();
      const { result, waitForNextUpdate } = renderHook(
        () => useReviewComments("measure", "m1", onError) // #nosec
      );
      await waitForNextUpdate();
      mockMeasureApi.getMeasureReview.mockRejectedValue(new Error("boom"));

      await act(() => result.current.reloadReview());

      expect(onError).toHaveBeenCalledWith(REVIEW_LOAD_ERROR);
      expect(result.current.comments).toEqual([existing]);
    });
  });
});
