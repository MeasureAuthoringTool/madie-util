import React from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Typography,
} from "@mui/material";
import { ChevronRight } from "lucide-react";
import CommentCountChip from "./CommentCountChip";
import UnreadDot from "./UnreadDot";

export interface CommentSubSectionProps {
  title: string;
  children?: React.ReactNode;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: (expanded: boolean) => void;
  highlighted?: boolean;
  commentCount?: number; // comments + replies in this sub-section
  hasUnread?: boolean;
  "data-testid"?: string;
}

const CommentSubSection = ({
  title,
  children,
  defaultExpanded = true,
  expanded,
  onToggle,
  highlighted = false,
  commentCount,
  hasUnread,
  "data-testid": dataTestId,
}: CommentSubSectionProps) => {
  const expandedProps =
    expanded === undefined ? { defaultExpanded } : { expanded };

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
      data-testid={dataTestId}
    >
      <AccordionSummary
        expandIcon={<ChevronRight size={18} />}
        className="comments-flyout-panel-subsection-summary"
      >
        {hasUnread && <UnreadDot testId={`subsection-unread-${title}`} />}
        <Typography className="comments-flyout-panel-subsection-title">
          {title}
        </Typography>
        {commentCount !== undefined && (
          <CommentCountChip
            label={commentCount}
            data-testid={`subsection-comment-count-${title}`}
          />
        )}
      </AccordionSummary>
      <AccordionDetails className="comments-flyout-panel-subsection-details">
        {children}
      </AccordionDetails>
    </Accordion>
  );
};

export default CommentSubSection;
