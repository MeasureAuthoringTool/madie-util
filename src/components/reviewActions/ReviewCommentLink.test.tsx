import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ReviewCommentLink from "./ReviewCommentLink";

describe("ReviewCommentLink", () => {
  it("renders Comments as the accessible control name", () => {
    render(<ReviewCommentLink />);
    expect(
      screen.getByRole("button", { name: "Comments" })
    ).toBeInTheDocument();
  });

  it("uses default data-testid", () => {
    render(<ReviewCommentLink />);
    expect(screen.getByTestId("review-comments-link")).toBeInTheDocument();
  });

  it("shows the comment count when one is given", () => {
    render(<ReviewCommentLink commentCount={0} />);
    expect(
      screen.getByRole("button", { name: "Comments (0)" })
    ).toBeInTheDocument();
  });

  it("shows a non-zero comment count", () => {
    render(<ReviewCommentLink commentCount={16} />);
    expect(
      screen.getByRole("button", { name: "Comments (16)" })
    ).toBeInTheDocument();
  });

  it("shows an unread chip only for a positive unread count", () => {
    const { rerender } = render(
      <ReviewCommentLink commentCount={4} unreadCount={2} />
    );
    expect(
      screen.getByTestId("review-comments-unread-count")
    ).toHaveTextContent("2");
    expect(
      screen.getByRole("button", { name: "Comments (4) 2 unread" })
    ).toBeInTheDocument();

    rerender(<ReviewCommentLink commentCount={4} unreadCount={0} />);
    expect(
      screen.queryByTestId("review-comments-unread-count")
    ).not.toBeInTheDocument();
  });

  it("invokes optional click callback", () => {
    const onClick = jest.fn();
    render(<ReviewCommentLink onClick={onClick} />);

    fireEvent.click(screen.getByTestId("review-comments-link"));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
