import React from "react";
import "./ReviewCommentLink.scss";

interface ReviewCommentLinkProps {
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  style?: React.CSSProperties;
  dataTestId?: string;
  commentCount?: number; // total comments + replies
  unreadCount?: number;
}

const ReviewCommentLink = ({
  onClick,
  style,
  dataTestId = "review-comments-link",
  commentCount,
  unreadCount,
}: ReviewCommentLinkProps) => {
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    // Story scope: link is visible but does not perform a comments action yet.
    event.preventDefault();
    onClick?.(event);
  };

  return (
    <button
      style={style}
      type="button"
      data-testid={dataTestId}
      className="review-comments-link-button"
      onClick={handleClick}
    >
      {commentCount === undefined ? "Comments" : `Comments (${commentCount})`}
      {unreadCount > 0 && (
        <span
          className="review-comments-unread-chip"
          aria-label={`${unreadCount} unread`}
          data-testid="review-comments-unread-count"
        >
          {unreadCount}
        </span>
      )}
    </button>
  );
};

export default ReviewCommentLink;
