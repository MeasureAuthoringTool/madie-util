import React from "react";

const UnreadDot = ({ testId }: { testId: string }) => (
  <span
    className="comments-unread-dot"
    role="img"
    aria-label="Unread"
    data-testid={testId}
  />
);

export default UnreadDot;
