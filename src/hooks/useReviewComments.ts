import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Comment, CqlLibraryReview, MeasureReview } from "@madie/madie-models";
import useMeasureReviewServiceApi from "../api/useMeasureReviewServiceApi";
import useCqlLibraryReviewServiceApi from "../api/useCqlLibraryReviewServiceApi";
import { REVIEW_SAVED_EVENTS, ReviewEntityType } from "../util/reviewReadiness";
import useOktaTokens from "./useOktaTokens";
import { isCommentUnread } from "../util/commentCounts";
import { normalizeUserId } from "../util/reviewCommentVisibility";

export type EntityReview = MeasureReview | CqlLibraryReview;

export const REVIEW_LOAD_ERROR =
  "Error loading review information. Please try again.";
export const COMMENT_SAVE_ERROR = "Error updating comments. Please try again.";
export const COMMENT_READ_ERROR =
  "Error marking comments as read. Please click the comment or reply again to try again.";
export const COMMENT_NOT_FOUND_ERROR =
  "This comment has been deleted, so the change was not saved.";

const isSameComment = (a: Comment, b: Comment): boolean =>
  Boolean(a.id) && a.id === b.id;

export interface ReviewComments {
  review: EntityReview | null;
  comments: Comment[];
  addComment: (comment: Comment) => Promise<boolean>;
  updateComment: (comment: Comment) => Promise<boolean>;
  deleteComment: (comment: Comment) => Promise<boolean>;
  addReply: (parent: Comment, reply: Comment) => Promise<boolean>;
  updateReply: (parent: Comment, reply: Comment) => Promise<boolean>;
  deleteReply: (parent: Comment, reply: Comment) => Promise<boolean>;
  reloadReview: () => Promise<void>;
  markCommentsRead: (comments: Comment[]) => Promise<boolean>;
  hasUnreadReviewNote: boolean;
  markReviewNoteRead: () => Promise<boolean>;
}

type CommentChange = (latestComments: Comment[]) => Comment[] | null;

// applies a change to one comment's replies, or returns null when that comment no longer exists
const changeReplies =
  (parent: Comment, change: (replies: Comment[]) => Comment[]): CommentChange =>
  (latestComments) =>
    latestComments.some((comment) => isSameComment(comment, parent))
      ? latestComments.map((comment) =>
          isSameComment(comment, parent)
            ? { ...comment, replies: change(comment.replies ?? []) }
            : comment
        )
      : null;

export default function useReviewComments(
  entityType: ReviewEntityType,
  entityId: string | undefined,
  onError?: (message: string) => void
): ReviewComments {
  const { getUserName } = useOktaTokens();
  const currentUserId = normalizeUserId(getUserName());
  const measureReviewApi = useRef(useMeasureReviewServiceApi()).current;
  const libraryReviewApi = useRef(useCqlLibraryReviewServiceApi()).current;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const [review, setReview] = useState<EntityReview | null>(null);
  // counts every change to the review, so a reload that finishes after a newer save is ignored
  const reviewChangeCount = useRef(0);
  const replaceReview = useCallback((nextReview: EntityReview | null) => {
    reviewChangeCount.current += 1;
    setReview(nextReview);
  }, []);
  const isMounted = useRef(true);
  useEffect(
    () => () => {
      isMounted.current = false;
    },
    []
  );

  const reviewApi = useMemo(
    () =>
      entityType === "library"
        ? {
            isReviewNoteRead: (id: string, stamp: string) =>
              libraryReviewApi.isReviewNoteRead(id, stamp),
            markReviewNoteRead: (id: string, stamp: string) =>
              libraryReviewApi.markReviewNoteRead(id, stamp),
            markRead: (id: string, ids: string[]) =>
              libraryReviewApi.markCommentsRead(id, ids),
            get: (id: string): Promise<EntityReview | null> =>
              libraryReviewApi.getCqlLibraryReview(id),
            update: (
              id: string,
              updatedReview: EntityReview
            ): Promise<EntityReview> =>
              libraryReviewApi.updateCqlLibraryReview(
                id,
                updatedReview as CqlLibraryReview
              ),
          }
        : {
            isReviewNoteRead: (id: string, stamp: string) =>
              measureReviewApi.isReviewNoteRead(id, stamp),
            markReviewNoteRead: (id: string, stamp: string) =>
              measureReviewApi.markReviewNoteRead(id, stamp),
            markRead: (id: string, ids: string[]) =>
              measureReviewApi.markCommentsRead(id, ids),
            get: (id: string): Promise<EntityReview | null> =>
              measureReviewApi.getMeasureReview(id),
            update: (
              id: string,
              updatedReview: EntityReview
            ): Promise<EntityReview> =>
              measureReviewApi.updateMeasureReview(
                id,
                updatedReview as MeasureReview
              ),
          },
    [entityType, measureReviewApi, libraryReviewApi]
  );

  const readContext = useMemo(
    () => ({
      entityType,
      entityId,
      currentUserId,
      pending: new Set<string>(),
      notePending: new Set<string>(),
    }),
    [entityType, entityId, currentUserId]
  );
  const currentReadContext = useRef(readContext);
  currentReadContext.current = readContext;

  const noteStamp = review?.markedForReviewAt;
  const currentNoteStamp = useRef(noteStamp);
  currentNoteStamp.current = noteStamp;
  const [noteReadState, setNoteReadState] = useState<{
    context: typeof readContext;
    stamp: string;
    read: boolean;
  } | null>(null);
  const noteChangeCount = useRef(0);
  const hasUnreadReviewNote =
    Boolean(noteStamp) &&
    !(
      noteReadState?.context === readContext &&
      noteReadState?.stamp === noteStamp &&
      noteReadState?.read
    );

  useEffect(() => {
    if (!entityId || !noteStamp || !currentUserId) {
      return;
    }
    let current = true;
    const changeAtStart = noteChangeCount.current;
    reviewApi
      .isReviewNoteRead(entityId, noteStamp)
      .then((read) => {
        if (current && noteChangeCount.current === changeAtStart) {
          setNoteReadState({ context: readContext, stamp: noteStamp, read });
        }
      })
      .catch(() => {
        if (current) onErrorRef.current?.(REVIEW_LOAD_ERROR);
      });
    return () => {
      current = false;
    };
  }, [entityId, noteStamp, currentUserId, readContext, reviewApi]);

  const markReviewNoteRead = useCallback(async (): Promise<boolean> => {
    if (
      !entityId ||
      !noteStamp ||
      !currentUserId ||
      readContext.notePending.has(noteStamp)
    ) {
      return false;
    }
    readContext.notePending.add(noteStamp);
    try {
      await reviewApi.markReviewNoteRead(entityId, noteStamp);
      if (
        isMounted.current &&
        currentReadContext.current === readContext &&
        currentNoteStamp.current === noteStamp
      ) {
        noteChangeCount.current += 1;
        setNoteReadState({
          context: readContext,
          stamp: noteStamp,
          read: true,
        });
      }
      return true;
    } catch {
      if (
        isMounted.current &&
        currentReadContext.current === readContext &&
        currentNoteStamp.current === noteStamp
      ) {
        onErrorRef.current?.(COMMENT_READ_ERROR);
      }
      return false;
    } finally {
      readContext.notePending.delete(noteStamp);
    }
  }, [entityId, noteStamp, currentUserId, readContext, reviewApi]);

  const markCommentsRead = useCallback(
    async (visibleComments: Comment[]): Promise<boolean> => {
      if (!entityId || !currentUserId) {
        return false;
      }
      const ids = [
        ...new Set(
          visibleComments
            .filter(
              (comment) => comment.id && isCommentUnread(comment, currentUserId)
            )
            .map((comment) => comment.id)
        ),
      ].filter((id) => !readContext.pending.has(id));
      if (!ids.length) {
        return true;
      }
      ids.forEach((id) => readContext.pending.add(id));
      try {
        await reviewApi.markRead(entityId, ids);
        if (isMounted.current && currentReadContext.current === readContext) {
          reviewChangeCount.current += 1;
          const readAt = new Date().toISOString();
          const markRead = (comment: Comment): Comment =>
            ids.includes(comment.id) && isCommentUnread(comment, currentUserId)
              ? {
                  ...comment,
                  readBy: [
                    ...(comment.readBy ?? []),
                    { harpId: currentUserId, readAt },
                  ],
                }
              : comment;
          setReview(
            (latest) =>
              latest && {
                ...latest,
                comments: (latest.comments ?? []).map((comment) => ({
                  ...markRead(comment),
                  replies: comment.replies?.map(markRead),
                })),
              }
          );
        }
        return true;
      } catch {
        if (isMounted.current && currentReadContext.current === readContext) {
          onErrorRef.current?.(COMMENT_READ_ERROR);
        }
        return false;
      } finally {
        ids.forEach((id) => readContext.pending.delete(id));
      }
    },
    [entityId, currentUserId, readContext, reviewApi]
  );

  useEffect(() => {
    if (!entityId) {
      replaceReview(null);
      return;
    }
    let isCurrentEntity = true;
    reviewApi
      .get(entityId)
      .then((loadedReview) => {
        if (isCurrentEntity) {
          replaceReview(loadedReview);
        }
      })
      .catch(() => {
        if (isCurrentEntity) {
          replaceReview(null);
          onErrorRef.current?.(REVIEW_LOAD_ERROR);
        }
      });

    return () => {
      isCurrentEntity = false;
    };
  }, [reviewApi, entityId, replaceReview]);

  const reloadReview = useCallback(async (): Promise<void> => {
    if (!entityId) {
      return;
    }
    const changeCountAtStart = reviewChangeCount.current;
    try {
      const loadedReview = await reviewApi.get(entityId);
      if (
        isMounted.current &&
        reviewChangeCount.current === changeCountAtStart
      ) {
        replaceReview(loadedReview);
      }
    } catch {
      // keep showing the comments already loaded
      if (isMounted.current) {
        onErrorRef.current?.(REVIEW_LOAD_ERROR);
      }
    }
  }, [reviewApi, entityId, replaceReview]);

  useEffect(() => {
    const eventName = REVIEW_SAVED_EVENTS[entityType];
    const handleReviewSaved = (event: Event) =>
      replaceReview((event as CustomEvent<EntityReview>).detail ?? null);

    window.addEventListener(eventName, handleReviewSaved);
    return () => {
      window.removeEventListener(eventName, handleReviewSaved);
    };
  }, [entityType, replaceReview]);

  const saveComments = useCallback(
    async (applyChange: CommentChange): Promise<boolean> => {
      if (!review || !entityId) {
        return false;
      }
      try {
        const latestReview = (await reviewApi.get(entityId)) ?? review;
        const changedComments = applyChange(latestReview.comments ?? []);
        if (changedComments === null) {
          replaceReview(latestReview);
          onErrorRef.current?.(COMMENT_NOT_FOUND_ERROR);
          return false;
        }
        replaceReview(
          await reviewApi.update(entityId, {
            ...latestReview,
            comments: changedComments,
          })
        );
        return true;
      } catch {
        onErrorRef.current?.(COMMENT_SAVE_ERROR);
        return false;
      }
    },
    [reviewApi, entityId, review, replaceReview]
  );

  const comments = review?.comments ?? [];

  return {
    review,
    comments,
    reloadReview,
    markCommentsRead,
    hasUnreadReviewNote,
    markReviewNoteRead,
    addComment: (comment) =>
      saveComments((latestComments) => [...latestComments, comment]),
    updateComment: (comment) =>
      saveComments((latestComments) =>
        latestComments.some(
          (existing) =>
            isSameComment(existing, comment) && existing.content !== null
        )
          ? latestComments.map((existing) =>
              isSameComment(existing, comment)
                ? {
                    ...comment,
                    readBy: existing.readBy,
                    replies: existing.replies,
                  }
                : existing
            )
          : null
      ),
    deleteComment: (comment) =>
      saveComments((latestComments) =>
        latestComments.reduce<Comment[]>((remaining, existing) => {
          if (!isSameComment(existing, comment)) {
            remaining.push(existing);
          } else if (existing.content === null || existing.replies?.length) {
            remaining.push({ ...existing, content: null, edited: false });
          }
          return remaining;
        }, [])
      ),
    addReply: (parent, reply) =>
      saveComments(changeReplies(parent, (replies) => [...replies, reply])),
    updateReply: (parent, reply) =>
      saveComments(
        changeReplies(parent, (replies) =>
          replies.map((existing) =>
            isSameComment(existing, reply)
              ? { ...reply, readBy: existing.readBy }
              : existing
          )
        )
      ),
    deleteReply: (parent, reply) =>
      saveComments(
        changeReplies(parent, (replies) =>
          replies.filter((existing) => !isSameComment(existing, reply))
        )
      ),
  };
}
