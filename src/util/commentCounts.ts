import { Comment } from "@madie/madie-models";
import { normalizeUserId } from "./reviewCommentVisibility";

// replies count as comments, so a thread contributes the comment plus its replies
export const countCommentThread = (comment: Comment): number =>
  1 + (comment.replies?.length ?? 0);

export const countComments = (
  comments?: Comment[],
  // the "marked as Ready for Review" note shown in General > Review reads as a
  // comment, so it counts as one wherever comment totals are shown
  hasReviewNote?: boolean
): number =>
  (comments ?? []).reduce(
    (total, comment) => total + countCommentThread(comment),
    hasReviewNote ? 1 : 0
  );

export const isCommentUnread = (
  // Service read receipts include timestamps; older frontend models expose only IDs.
  comment: Comment & { readBy?: Array<{ harpId: string; readAt?: string }> },
  currentUserId?: string
): boolean => {
  const userId = normalizeUserId(currentUserId);
  return (
    comment.content !== null &&
    (!userId || normalizeUserId(comment.harpId) !== userId) &&
    (!userId ||
      (!(comment.readByUsers ?? []).some(
        (reader) => normalizeUserId(reader) === userId
      ) &&
        !(comment.readBy ?? []).some(
          (reader) => normalizeUserId(reader.harpId) === userId
        )))
  );
};

export const countUnreadComments = (
  comments?: Comment[],
  currentUserId?: string,
  hasUnreadReviewNote?: boolean
): number =>
  (comments ?? []).reduce(
    (total, comment) =>
      total +
      Number(isCommentUnread(comment, currentUserId)) +
      (comment.replies ?? []).filter((reply) =>
        isCommentUnread(reply, currentUserId)
      ).length,
    hasUnreadReviewNote ? 1 : 0
  );
