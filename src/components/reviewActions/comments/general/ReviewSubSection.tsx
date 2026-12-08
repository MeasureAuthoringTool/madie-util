import React from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Typography,
} from "@mui/material";
import { ChevronRight } from "lucide-react";
import type { CommentSubSectionProps } from "../CommentSubSection";
import CommentCountChip from "../CommentCountChip";
import UnreadDot from "../UnreadDot";
import {
  formatReviewCommentDate,
  getReadyForReviewMessage,
  ReviewEntityType,
} from "../../../../util/reviewReadiness";

export interface ReviewSubSectionProps {
  entityType: ReviewEntityType;
  markedForReviewBy?: string;
  markedForReviewAt?: string;
  expanded?: boolean;
  onToggle?: CommentSubSectionProps["onToggle"];
  highlighted?: boolean;
  unread?: boolean;
  onSelectNote?: () => void;
  commentCount?: number;
  hasUnreadComments?: boolean;
  children?: React.ReactNode;
}

const ReviewSubSection = ({
  entityType,
  markedForReviewBy,
  markedForReviewAt,
  expanded,
  onToggle,
  highlighted = true,
  unread = true,
  onSelectNote,
  commentCount = markedForReviewAt ? 1 : 0,
  hasUnreadComments = false,
  children,
}: ReviewSubSectionProps) => {
  const performedAt = formatReviewCommentDate(markedForReviewAt);
  const expandedProps =
    expanded === undefined ? { defaultExpanded: true } : { expanded };

  return (
    <Accordion
      disableGutters
      square
      elevation={0}
      {...expandedProps}
      onChange={
        onToggle
          ? (event, isExpanded: boolean) => onToggle(isExpanded)
          : undefined
      }
      className={`comments-flyout-panel-subsection${
        highlighted ? " comments-flyout-panel-subsection--current" : ""
      }`}
      data-testid="comments-review-subsection"
    >
      <AccordionSummary
        expandIcon={<ChevronRight size={18} />}
        className="comments-flyout-panel-subsection-summary"
      >
        {((markedForReviewAt && unread) || hasUnreadComments) && (
          <UnreadDot testId="subsection-unread-Review" />
        )}
        <Typography className="comments-flyout-panel-subsection-title">
          Review
        </Typography>
        <CommentCountChip
          label={commentCount}
          data-testid="subsection-comment-count-Review"
        />
      </AccordionSummary>
      <AccordionDetails className="comments-flyout-panel-subsection-details">
        {markedForReviewAt && (
          <Box
            className={`comments-flyout-panel-comment${
              onSelectNote ? " comments-flyout-panel-comment--selectable" : ""
            }`}
            data-testid="ready-for-review-comment"
            role={onSelectNote ? "button" : undefined}
            tabIndex={onSelectNote ? 0 : undefined}
            aria-label={
              onSelectNote ? "View Ready for Review comment" : undefined
            }
            onClick={onSelectNote}
            onKeyDown={(event) => {
              if (
                onSelectNote &&
                (event.key === "Enter" || event.key === " ")
              ) {
                event.preventDefault();
                onSelectNote();
              }
            }}
          >
            <Box className="comments-flyout-panel-comment-meta">
              {unread && <UnreadDot testId="ready-for-review-comment-unread" />}
              <Typography
                component="span"
                className="comments-flyout-panel-comment-author"
                data-testid="ready-for-review-comment-author"
              >
                {markedForReviewBy}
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
                data-testid="ready-for-review-comment-date"
              >
                {performedAt}
              </Typography>
            </Box>
            <Typography
              className="comments-flyout-panel-comment-body"
              data-testid="ready-for-review-comment-body"
            >
              {getReadyForReviewMessage(entityType)}
            </Typography>
          </Box>
        )}
        {children}
      </AccordionDetails>
    </Accordion>
  );
};

export default ReviewSubSection;
