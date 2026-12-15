import { Comment } from "@madie/madie-models";
import {
  countComments,
  countCommentThread,
  countUnreadComments,
  isCommentUnread,
} from "./commentCounts";

const comment = (id: string, replies?: Comment[]): Comment =>
  ({ id, replies } as Comment);

describe("commentCounts", () => {
  it("honors timestamped read receipts returned by the services", () => {
    const stored = {
      id: "c1",
      content: "Comment",
      readBy: [{ harpId: " User1 ", readAt: "2026-12-02T00:00:00Z" }],
    };
    expect(isCommentUnread(stored, "USER1")).toBe(false);
    expect(isCommentUnread(stored, "user2")).toBe(true);
    expect(countUnreadComments([stored], "user1")).toBe(0);
  });
  it("counts nothing as zero", () => {
    expect(countComments(undefined)).toBe(0);
    expect(countComments([])).toBe(0);
  });

  it("counts a thread as the comment plus its replies", () => {
    expect(countCommentThread(comment("a"))).toBe(1);
    expect(
      countCommentThread(comment("a", [comment("r1"), comment("r2")]))
    ).toBe(3);
  });

  it("totals comments and replies across threads", () => {
    expect(
      countComments([
        comment("a", [comment("r1"), comment("r2")]),
        comment("b"),
        comment("c", []),
      ])
    ).toBe(5);
  });

  it("adds the ready-for-review note to the comment total", () => {
    expect(countComments([], true)).toBe(1);
    expect(
      countComments([comment("a", [comment("r1")]), comment("b")], true)
    ).toBe(4);
    // nothing added while the entity has not been marked for review
    expect(countComments([comment("a")])).toBe(1);
  });

  it("counts unread comments and replies for the current user independently", () => {
    const comments: Comment[] = [
      {
        id: "read",
        readBy: [{ harpId: " User1 ", readAt: "2026-12-02T00:00:00Z" }],
        replies: [
          {
            id: "unread-reply",
            readBy: [{ harpId: "user2", readAt: "2026-12-02T00:00:00Z" }],
          },
          {
            id: "read-reply",
            readBy: [{ harpId: "USER1", readAt: "2026-12-02T00:00:00Z" }],
          },
        ],
      },
      { id: "unread", replies: [{ id: "another-reply" }] },
      {
        id: "deleted",
        content: null,
        replies: [{ id: "reply-to-deleted" }],
      },
    ];
    expect(countUnreadComments(comments, "user1")).toBe(4);
    expect(countUnreadComments(comments, "user2")).toBe(5);
    expect(countUnreadComments(comments, undefined)).toBe(6);
  });

  it("excludes the current user's own comments and replies independently", () => {
    const comments: Comment[] = [
      {
        id: "own-comment",
        harpId: " USER1 ",
        replies: [
          { id: "other-reply", harpId: "user2" },
          { id: "own-reply", harpId: "user1" },
        ],
      },
      {
        id: "other-comment",
        harpId: "user2",
        replies: [{ id: "another-own-reply", harpId: "user1" }],
      },
    ];

    expect(countUnreadComments(comments, "user1")).toBe(2);
    expect(countUnreadComments(comments, "user2")).toBe(3);
    expect(countUnreadComments(comments, undefined)).toBe(5);
    expect(isCommentUnread({ id: "unknown-author", harpId: "" }, "")).toBe(
      true
    );
    expect(isCommentUnread({ id: "unknown-author" }, "user1")).toBe(true);
  });

  it("counts the ready-for-review note as unread when present", () => {
    expect(countUnreadComments([], "user1")).toBe(0);
    expect(countUnreadComments([], "user1", true)).toBe(1);
  });
});
