import React, { useState } from "react";
import {
  Box,
  ClickAwayListener,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import { CornerDownRight, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { Button, RichTextEditor } from "@madie/madie-design-system/dist/react";
import { Comment } from "@madie/madie-models";
import { formatReviewCommentDate } from "../../../util/reviewReadiness";
import { richTextHasContent, sanitizeRichText } from "../../../util/richText";
import { isCommentUnread } from "../../../util/commentCounts";
import UnreadDot from "./UnreadDot";

export interface CommentEntryProps {
  comment: Comment;
  canEdit?: boolean;
  onSave?: (comment: Comment, content: string) => void;
  onDelete?: (comment: Comment) => void;
  // shows the Reply icon on a top-level comment
  onReply?: (comment: Comment) => void;
  isReply?: boolean;
  currentUserId?: string;
  onSelect?: (comment: Comment) => void;
}

const CommentEntry = ({
  comment,
  canEdit = false,
  onSave,
  onDelete,
  onReply,
  isReply = false,
  currentUserId,
  onSelect,
}: CommentEntryProps) => {
  const kind = isReply ? "reply" : "comment";
  const testId = (part: string) =>
    part ? `${kind}-${part}-${comment.id}` : `${kind}-${comment.id}`;
  const showReply = Boolean(onReply) && !isReply;
  const isDeleted = comment.content === null;
  const showActions = canEdit && !isDeleted;
  const [isEditing, setIsEditing] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [draftContent, setDraftContent] = useState(comment.content ?? "");
  const editing = isEditing && !isDeleted;
  const selectable = Boolean(onSelect) && !editing && !isDeleted;

  const startEditing = () => {
    setDraftContent(comment.content ?? "");
    setActionsOpen(false);
    setIsEditing(true);
  };

  const deleteComment = () => {
    setActionsOpen(false);
    onDelete?.(comment);
  };

  const cancelEditing = () => {
    setDraftContent(comment.content ?? "");
    setIsEditing(false);
  };

  const saveEdit = () => {
    onSave?.(comment, sanitizeRichText(draftContent));
    setIsEditing(false);
  };

  return (
    <Box
      className={`comments-flyout-panel-comment${
        isReply ? " comments-flyout-panel-comment--reply" : ""
      }${editing ? " comments-flyout-panel-comment--editing" : ""}${
        isDeleted ? " comments-flyout-panel-comment--deleted" : ""
      }${selectable ? " comments-flyout-panel-comment--selectable" : ""}`}
      data-testid={testId("")}
      data-comment-created-at={comment.createdAt ?? ""}
      onClick={(event) => {
        if (
          selectable &&
          event.target instanceof Element &&
          !event.target.closest(
            "a, button, input, textarea, [contenteditable], .comments-flyout-panel-comment-toolbar, .comments-flyout-panel-comment-editor"
          )
        ) {
          onSelect(comment);
        }
      }}
    >
      <Box className="comments-flyout-panel-comment-meta">
        <Box
          className="comments-flyout-panel-comment-selection"
          role={selectable ? "button" : undefined}
          tabIndex={selectable ? 0 : undefined}
          aria-label={
            selectable
              ? `View ${kind} by ${comment.authorName || comment.harpId}`
              : undefined
          }
          onKeyDown={(event) => {
            if (
              selectable &&
              event.target === event.currentTarget &&
              (event.key === "Enter" || event.key === " ")
            ) {
              event.preventDefault();
              onSelect(comment);
            }
          }}
        >
          {isCommentUnread(comment, currentUserId) && (
            <UnreadDot testId={testId("unread")} />
          )}
          <Typography
            component="span"
            className="comments-flyout-panel-comment-author"
          >
            {comment.authorName || comment.harpId}
          </Typography>
          <Typography
            component="span"
            className="comments-flyout-panel-comment-separator"
            aria-hidden="true"
          >
            &middot;
          </Typography>
          <Typography
            component="span"
            className="comments-flyout-panel-comment-date"
          >
            {formatReviewCommentDate(comment.createdAt)}
          </Typography>
          {comment.edited && !isDeleted && (
            <Typography
              component="span"
              className="comments-flyout-panel-comment-edited"
              data-testid={testId("edited")}
            >
              (edited)
            </Typography>
          )}
        </Box>

        {!editing && (showReply || showActions) && (
          <Box className="comments-flyout-panel-comment-toolbar">
            {showReply && (
              <Tooltip title="Reply">
                <IconButton
                  size="small"
                  aria-label="Reply"
                  className="comments-flyout-panel-comment-reply"
                  data-testid={testId("reply")}
                  onClick={() => onReply(comment)}
                >
                  <CornerDownRight size={16} />
                </IconButton>
              </Tooltip>
            )}
            {showActions && (
              <ClickAwayListener onClickAway={() => setActionsOpen(false)}>
                <Box
                  className="comments-flyout-panel-comment-actions"
                  data-testid={testId("actions")}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setActionsOpen(false);
                  }}
                >
                  {actionsOpen && (
                    <>
                      <Tooltip title={`Edit ${kind}`}>
                        <IconButton
                          size="small"
                          aria-label={`Edit ${kind}`}
                          className="comments-flyout-panel-comment-action"
                          data-testid={testId("edit")}
                          onClick={startEditing}
                        >
                          <Pencil size={16} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={`Delete ${kind}`}>
                        <IconButton
                          size="small"
                          aria-label={`Delete ${kind}`}
                          className="comments-flyout-panel-comment-action"
                          data-testid={testId("delete")}
                          onClick={deleteComment}
                        >
                          <Trash2 size={16} />
                        </IconButton>
                      </Tooltip>
                    </>
                  )}
                  <Tooltip title="More actions">
                    <IconButton
                      size="small"
                      aria-label="More actions"
                      aria-expanded={actionsOpen}
                      className={`comments-flyout-panel-comment-more${
                        actionsOpen
                          ? " comments-flyout-panel-comment-more--open"
                          : ""
                      }`}
                      data-testid={testId("more-actions")}
                      onClick={() => setActionsOpen((open) => !open)}
                    >
                      <Ellipsis size={18} />
                    </IconButton>
                  </Tooltip>
                </Box>
              </ClickAwayListener>
            )}
          </Box>
        )}
      </Box>

      {editing ? (
        <Box className="comments-flyout-panel-comment-editor">
          <RichTextEditor
            id={testId("editor")}
            name={testId("editor")}
            data-testid={testId("editor")}
            label=""
            content={draftContent}
            onChange={(value: string) => setDraftContent(value)}
          />
          <Box className="comments-flyout-panel-comment-editor-actions">
            <Button
              variant="outline-secondary"
              onClick={cancelEditing}
              data-testid={testId("edit-cancel")}
            >
              Cancel
            </Button>
            <Button
              variant="outline-cyan"
              disabled={!richTextHasContent(draftContent)}
              onClick={saveEdit}
              data-testid={testId("edit-save")}
            >
              Save
            </Button>
          </Box>
        </Box>
      ) : isDeleted ? (
        <Typography
          component="div"
          className="comments-flyout-panel-comment-body"
        >
          <em>This comment has been deleted</em>
        </Typography>
      ) : (
        <Typography
          component="div"
          className="comments-flyout-panel-comment-body"
          dangerouslySetInnerHTML={{
            __html: sanitizeRichText(comment.content),
          }}
        />
      )}
    </Box>
  );
};

export default CommentEntry;
