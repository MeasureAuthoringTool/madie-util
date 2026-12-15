import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Drawer,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import { MessageSquare, X, ChevronRight } from "lucide-react";
import {
  Button,
  RichTextEditor,
  Toast,
} from "@madie/madie-design-system/dist/react";
import { Comment } from "@madie/madie-models";
import ReviewSubSection from "./general/ReviewSubSection";
import CommentSubSection from "./CommentSubSection";
import CommentCountChip from "./CommentCountChip";
import CommentThread from "./CommentThread";
import {
  countComments,
  countCommentThread,
  countUnreadComments,
  isCommentUnread,
} from "../../../util/commentCounts";
import UnreadDot from "./UnreadDot";
import DeleteCommentDialog from "./DeleteCommentDialog";
import { richTextHasContent, sanitizeRichText } from "../../../util/richText";
import { normalizeUserId } from "../../../util/reviewCommentVisibility";

import { ReviewEntityType } from "../../../util/reviewReadiness";
import "./CommentsFlyoutPanel.scss";

const GENERAL_SECTION = "General";
const GENERAL_REVIEW_LOCATION: CommentSectionLocation = {
  activeMainSection: GENERAL_SECTION,
  activeSubSection: "Review",
};

export interface CommentSubSectionItem {
  id?: string;
  name: string;
}

export interface CommentSection {
  name: string;
  subSections: Array<string | CommentSubSectionItem>;
}

export interface CommentSectionLocation {
  activeMainSection?: string;
  activeSubSection: string;
  activeSubSectionId?: string;
}

export interface CommentsFlyoutPanelProps {
  open: boolean;
  onClose: () => void;
  // called each time the panel opens, so the latest comments can be fetched
  onOpen?: () => void;
  onMarkCommentsRead?: (comments: Comment[]) => Promise<boolean>;
  reviewNoteUnread?: boolean;
  onMarkReviewNoteRead?: () => Promise<boolean>;
  onNavigateToSection?: (location: CommentSectionLocation) => void;
  entityType: ReviewEntityType;
  sections: CommentSection[];
  activeSection: CommentSectionLocation;
  comments?: Comment[];
  currentUserId?: string;
  onAddComment?: (comment: Comment) => void;
  onUpdateComment?: (comment: Comment) => void | Promise<boolean | void>;
  onDeleteComment?: (comment: Comment) => void | Promise<boolean | void>;
  onAddReply?: (
    parent: Comment,
    reply: Comment
  ) => void | Promise<boolean | void>;
  onUpdateReply?: (
    parent: Comment,
    reply: Comment
  ) => void | Promise<boolean | void>;
  onDeleteReply?: (
    parent: Comment,
    reply: Comment
  ) => void | Promise<boolean | void>;
  currentUserName?: string;
  markedForReviewBy?: string;
  markedForReviewAt?: string;
}

const MAX_LABEL_LENGTH = 50;
const getAddCommentLabel = (subSectionName: string) => {
  const fullLabel = `Add a comment to ${subSectionName}`;
  const isLabelTruncated = fullLabel.length > MAX_LABEL_LENGTH;

  if (!isLabelTruncated) {
    return fullLabel;
  }

  const displayLabel = `${fullLabel.slice(0, MAX_LABEL_LENGTH)}...`;
  return (
    <Tooltip title={fullLabel} arrow>
      <span>{displayLabel}</span>
    </Tooltip>
  );
};

const toSubSectionItem = (
  entry: string | CommentSubSectionItem
): CommentSubSectionItem =>
  typeof entry === "string" ? { name: entry } : entry;

const subSectionKey = (
  section: string,
  subSection: string,
  subSectionId?: string
) =>
  subSectionId ? `${section}::#${subSectionId}` : `${section}::${subSection}`;

interface DeleteTarget {
  comment: Comment;
  parent?: Comment;
}

const CommentsFlyoutPanel = ({
  open,
  onClose,
  onOpen,
  onMarkCommentsRead,
  reviewNoteUnread = true,
  onMarkReviewNoteRead,
  onNavigateToSection,
  entityType,
  sections,
  activeSection,
  comments = [],
  currentUserName,
  currentUserId,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onAddReply,
  onUpdateReply,
  onDeleteReply,
  markedForReviewBy,
  markedForReviewAt,
}: CommentsFlyoutPanelProps) => {
  const {
    activeMainSection: mainSection,
    activeSubSection: subSection,
    activeSubSectionId: subSectionId,
  } = activeSection;
  const [draftComment, setDraftComment] = useState("");
  const [commentTarget, setCommentTarget] = useState(activeSection);
  const [expandedSections, setExpandedSections] = useState<string[]>([]);
  const [expandedSubSection, setExpandedSubSection] = useState<{
    section: string;
    key: string;
  }>(null);
  const [selectedSubSectionKey, setSelectedSubSectionKey] =
    useState<string>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletedToastMessage, setDeletedToastMessage] = useState<string | null>(
    null
  );
  const sectionsRef = useRef<HTMLDivElement>(null);

  const authorName = currentUserName || currentUserId || "Unknown user";

  const activeSubSectionKey = mainSection
    ? subSectionKey(mainSection, subSection, subSectionId)
    : null;
  const hasDraftContent = richTextHasContent(draftComment);

  const commentsBySubSectionKey = useMemo(() => {
    const buckets = comments.reduce<Record<string, Comment[]>>(
      (grouped, comment) => {
        const key = subSectionKey(
          comment.mainSection,
          comment.subSection,
          comment.subSectionId
        );
        if (!grouped[key]) {
          grouped[key] = [];
        }
        grouped[key].push(comment);
        return grouped;
      },
      {}
    );

    Object.values(buckets).forEach((bucket) =>
      bucket.sort((a, b) =>
        (a.createdAt ?? "").localeCompare(b.createdAt ?? "")
      )
    );
    return buckets;
  }, [comments]);

  const hasReviewNote = Boolean(markedForReviewAt);
  const hasUnreadReviewNote = hasReviewNote && reviewNoteUnread;
  const reviewNoteCount = hasReviewNote ? 1 : 0;
  const generalComments =
    commentsBySubSectionKey[subSectionKey(GENERAL_SECTION, "Review")] ?? [];
  const totalCommentCount = useMemo(
    () => countComments(comments, hasReviewNote),
    [comments, hasReviewNote]
  );
  const totalUnreadCount = useMemo(
    () => countUnreadComments(comments, currentUserId, hasUnreadReviewNote),
    [comments, currentUserId, hasUnreadReviewNote]
  );
  const commentCountsByMainSection = useMemo(
    () =>
      comments.reduce<Record<string, number>>((counts, comment) => {
        counts[comment.mainSection] =
          (counts[comment.mainSection] ?? 0) + countCommentThread(comment);
        return counts;
      }, {}),
    [comments]
  );
  const mainSectionCount = (sectionName: string) =>
    (commentCountsByMainSection[sectionName] ?? 0) +
    (sectionName === GENERAL_SECTION ? reviewNoteCount : 0);
  const mainSectionHasUnread = (sectionName: string) =>
    countUnreadComments(
      comments.filter((comment) => comment.mainSection === sectionName),
      currentUserId,
      sectionName === GENERAL_SECTION && hasUnreadReviewNote
    ) > 0;

  useEffect(() => {
    setExpandedSections(mainSection ? [mainSection] : []);
    setExpandedSubSection(
      activeSubSectionKey
        ? { section: mainSection, key: activeSubSectionKey }
        : null
    );
    setSelectedSubSectionKey(activeSubSectionKey);
    setCommentTarget({
      activeMainSection: mainSection,
      activeSubSection: subSection,
      activeSubSectionId: subSectionId,
    });
  }, [mainSection, subSection, subSectionId, activeSubSectionKey, open]);

  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  useEffect(() => {
    if (open) {
      onOpenRef.current?.();
    }
  }, [open]);

  const selectedSubSectionIsExpanded = Boolean(
    expandedSubSection?.key === selectedSubSectionKey &&
      expandedSections.includes(expandedSubSection.section)
  );
  const selectedSubSectionActivityCount =
    selectedSubSectionKey === subSectionKey(GENERAL_SECTION, "Review")
      ? reviewNoteCount
      : countComments(commentsBySubSectionKey[selectedSubSectionKey]);

  const scrollSelectedSubSection = useCallback(() => {
    if (!open || !selectedSubSectionIsExpanded) {
      return;
    }

    const scrollContainer = sectionsRef.current;
    const targetSubSection = scrollContainer?.querySelector<HTMLElement>(
      ".comments-flyout-panel-subsection--current"
    );
    if (!scrollContainer || !targetSubSection) {
      return;
    }

    const visibleHeight = scrollContainer.clientHeight;
    if (visibleHeight <= 0) {
      return;
    }

    const scrollTo = (top: number) =>
      scrollContainer.scrollTo({
        top,
        behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)")
          .matches
          ? "auto"
          : "smooth",
      });
    const containerBounds = scrollContainer.getBoundingClientRect();
    const contentTop = (element: HTMLElement) =>
      element.getBoundingClientRect().top -
      containerBounds.top +
      scrollContainer.scrollTop;
    const contentBottom = (element: HTMLElement) =>
      element.getBoundingClientRect().bottom -
      containerBounds.top +
      scrollContainer.scrollTop;
    const commentItems = Array.from(
      targetSubSection.querySelectorAll<HTMLElement>(
        ".comments-flyout-panel-comment"
      )
    );

    if (commentItems.length === 0) {
      const summary = targetSubSection.querySelector<HTMLElement>(
        ".comments-flyout-panel-subsection-summary"
      );
      if (!summary) {
        return;
      }
      const summaryTop = contentTop(summary);
      const summaryBottom = contentBottom(summary);
      if (summaryTop < scrollContainer.scrollTop) {
        scrollTo(summaryTop);
      } else if (summaryBottom > scrollContainer.scrollTop + visibleHeight) {
        scrollTo(summaryBottom - visibleHeight);
      }
      return;
    }

    const firstCommentTop = contentTop(commentItems[0]);
    const lastCommentBottom = contentBottom(
      commentItems[commentItems.length - 1]
    );
    const newestComment = commentItems.reduce((newest, item) =>
      (item.dataset.commentCreatedAt ?? "").localeCompare(
        newest.dataset.commentCreatedAt ?? ""
      ) >= 0
        ? item
        : newest
    );
    const oversizedComment = [...commentItems].reverse().find((item) => {
      const top = contentTop(item);
      const bottom = contentBottom(item);
      return bottom - top > visibleHeight;
    });
    const newestCommentTop = contentTop(newestComment);
    const newestCommentBottom = contentBottom(newestComment);
    const conversationHeight = lastCommentBottom - firstCommentTop;

    if (oversizedComment) {
      scrollTo(contentTop(oversizedComment));
    } else if (conversationHeight <= visibleHeight) {
      scrollTo(firstCommentTop);
    } else {
      scrollTo(newestCommentBottom - visibleHeight);
    }
  }, [open, selectedSubSectionIsExpanded]);

  useEffect(() => {
    if (!open || !selectedSubSectionIsExpanded) {
      return;
    }

    const positionOnRender = window.setTimeout(scrollSelectedSubSection, 0);
    const positionAfterTransition = window.setTimeout(
      scrollSelectedSubSection,
      300
    );
    return () => {
      window.clearTimeout(positionOnRender);
      window.clearTimeout(positionAfterTransition);
    };
  }, [
    open,
    scrollSelectedSubSection,
    selectedSubSectionIsExpanded,
    selectedSubSectionKey,
    selectedSubSectionActivityCount,
  ]);

  const toggleSection = (section: string, expanded: boolean) =>
    setExpandedSections((sections) =>
      expanded
        ? [...sections, section]
        : sections.filter((expandedSection) => expandedSection !== section)
    );

  const toggleSubSection = (
    section: string,
    key: string,
    expanded: boolean,
    location?: CommentSectionLocation
  ) => {
    setSelectedSubSectionKey(key);
    if (location) {
      setCommentTarget(location);
    }
    setExpandedSubSection(expanded ? { section, key } : null);
    if (expanded && expandedSubSection?.section !== section) {
      setExpandedSections((sections) => [
        ...sections.filter(
          (name) => name !== expandedSubSection?.section && name !== section
        ),
        section,
      ]);
    }
  };

  const handleAddComment = () => {
    const targetKey = subSectionKey(
      commentTarget.activeMainSection,
      commentTarget.activeSubSection,
      commentTarget.activeSubSectionId
    );
    if (commentTarget.activeMainSection) {
      setExpandedSections([commentTarget.activeMainSection]);
      setExpandedSubSection({
        section: commentTarget.activeMainSection,
        key: targetKey,
      });
      setSelectedSubSectionKey(targetKey);
    }

    const newComment: Comment = {
      id: undefined,
      mainSection: commentTarget.activeMainSection,
      subSection: commentTarget.activeSubSectionId
        ? undefined
        : commentTarget.activeSubSection,
      subSectionId: commentTarget.activeSubSectionId,
      harpId: currentUserId,
      authorName,
      createdAt: new Date().toISOString(),
      edited: false,
      content: sanitizeRichText(draftComment),
    };

    onAddComment?.(newComment);
    setDraftComment("");
  };

  const handleUpdateComment = (
    commentToUpdate: Comment,
    updatedContent: string
  ) => {
    onUpdateComment?.({
      ...commentToUpdate,
      content: updatedContent,
      edited: true,
    });
  };

  const handleAddReply = (parent: Comment, content: string) => {
    const reply: Comment = {
      id: undefined,
      harpId: currentUserId,
      authorName,
      createdAt: new Date().toISOString(),
      edited: false,
      content,
    };
    return onAddReply?.(parent, reply);
  };

  const handleUpdateReply = (
    parent: Comment,
    replyToUpdate: Comment,
    updatedContent: string
  ) => {
    onUpdateReply?.(parent, {
      ...replyToUpdate,
      content: updatedContent,
      edited: true,
    });
  };

  const isCurrentUserAuthor = (comment: Comment) => {
    const harpId = normalizeUserId(comment.harpId);
    if (harpId) {
      return harpId === normalizeUserId(currentUserId);
    }
    const author = normalizeUserId(comment.authorName);
    return (
      author.length > 0 &&
      [currentUserName, currentUserId].some(
        (candidate) => normalizeUserId(candidate) === author
      )
    );
  };

  const handleClose = () => {
    setDeleteTarget(null);
    setDraftComment("");
    onClose();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    const { comment, parent } = deleteTarget;
    setIsDeleting(true);
    try {
      const deleted = parent
        ? await onDeleteReply?.(parent, comment)
        : await onDeleteComment?.(comment);
      if (deleted !== false) {
        setDeleteTarget(null);
        setDeletedToastMessage(
          parent ? "Reply has been deleted." : "Comment has been deleted."
        );
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const selectLocation = (location: CommentSectionLocation) => {
    setCommentTarget(location);
    const key = subSectionKey(
      location.activeMainSection,
      location.activeSubSection,
      location.activeSubSectionId
    );
    setSelectedSubSectionKey(key);
    if (
      location.activeMainSection !== GENERAL_SECTION &&
      key !== activeSubSectionKey
    ) {
      onNavigateToSection?.(location);
    }
  };

  const renderThreads = (
    entries: Comment[],
    location: CommentSectionLocation
  ) =>
    entries.map((comment) => (
      <CommentThread
        key={comment.id}
        comment={comment}
        currentUserId={currentUserId}
        onSelect={(entry) => {
          selectLocation(location);
          if (isCommentUnread(entry, currentUserId)) {
            onMarkCommentsRead?.([entry]);
          }
        }}
        isAuthor={isCurrentUserAuthor}
        onSaveComment={handleUpdateComment}
        onDeleteComment={(toDelete) => setDeleteTarget({ comment: toDelete })}
        onAddReply={onAddReply ? handleAddReply : undefined}
        onSaveReply={handleUpdateReply}
        onDeleteReply={(parent, reply) =>
          setDeleteTarget({ comment: reply, parent })
        }
      />
    ));

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={handleClose}
      data-testid="comments-flyout"
    >
      <Box
        role="dialog"
        aria-label="Comments"
        className="comments-flyout-panel"
      >
        <Box className="comments-flyout-panel-header">
          <Box>
            <Box className="comments-flyout-panel-title-row">
              <MessageSquare color="#0096f4" size={14} />
              <Typography
                variant="h6"
                className="comments-flyout-panel-title"
                data-testid="comments-flyout-total-count"
              >
                Comments ({totalCommentCount})
              </Typography>
            </Box>
            <Typography
              className="comments-flyout-panel-unread-count"
              data-testid="comments-flyout-unread-count"
            >
              {totalUnreadCount} unread
            </Typography>
          </Box>
          <IconButton
            aria-label="Close comments"
            data-testid="comments-flyout-close"
            onClick={handleClose}
          >
            <X />
          </IconButton>
        </Box>

        <Box
          className="comments-flyout-panel-sections"
          ref={sectionsRef}
          onTransitionEnd={scrollSelectedSubSection}
        >
          <Accordion
            disableGutters
            elevation={0}
            expanded={expandedSections.includes(GENERAL_SECTION)}
            onChange={(event, expanded) =>
              toggleSection(GENERAL_SECTION, expanded)
            }
            className="comments-flyout-panel-accordion"
          >
            <AccordionSummary
              expandIcon={<ChevronRight />}
              className="comments-flyout-panel-accordion-summary"
            >
              {mainSectionHasUnread(GENERAL_SECTION) && (
                <UnreadDot testId={`section-unread-${GENERAL_SECTION}`} />
              )}
              <Typography className="comments-flyout-panel-section-title">
                {GENERAL_SECTION}
              </Typography>
              <CommentCountChip
                label={mainSectionCount(GENERAL_SECTION)}
                data-testid={`section-comment-count-${GENERAL_SECTION}`}
              />
            </AccordionSummary>
            <AccordionDetails className="comments-flyout-panel-section-details">
              <ReviewSubSection
                entityType={entityType}
                markedForReviewBy={markedForReviewBy}
                markedForReviewAt={markedForReviewAt}
                unread={hasUnreadReviewNote}
                onSelectNote={() => {
                  selectLocation(GENERAL_REVIEW_LOCATION);
                  if (hasUnreadReviewNote) {
                    onMarkReviewNoteRead?.();
                  }
                }}
                commentCount={countComments(generalComments, hasReviewNote)}
                hasUnreadComments={
                  countUnreadComments(generalComments, currentUserId) > 0
                }
                expanded={
                  expandedSubSection?.key ===
                  subSectionKey(GENERAL_SECTION, "Review")
                }
                highlighted={
                  selectedSubSectionKey ===
                  subSectionKey(GENERAL_SECTION, "Review")
                }
                onToggle={(expanded) =>
                  toggleSubSection(
                    GENERAL_SECTION,
                    subSectionKey(GENERAL_SECTION, "Review"),
                    expanded,
                    GENERAL_REVIEW_LOCATION
                  )
                }
              >
                {renderThreads(generalComments, GENERAL_REVIEW_LOCATION)}
              </ReviewSubSection>
            </AccordionDetails>
          </Accordion>

          {sections.map((section) => {
            const isCurrentSection = section.name === mainSection;
            const keyForSubSection = (subSectionItem: CommentSubSectionItem) =>
              subSectionKey(
                section.name,
                subSectionItem.name,
                subSectionItem.id
              );
            const subSections = section.subSections
              .map(toSubSectionItem)
              .filter(
                (subSectionItem) =>
                  keyForSubSection(subSectionItem) in commentsBySubSectionKey ||
                  (isCurrentSection &&
                    keyForSubSection(subSectionItem) === activeSubSectionKey)
              );
            if (
              isCurrentSection &&
              !subSections.some(
                (subSectionItem) =>
                  keyForSubSection(subSectionItem) === activeSubSectionKey
              )
            ) {
              subSections.push({ id: subSectionId, name: subSection });
            }

            return (
              <Accordion
                key={section.name}
                disableGutters
                elevation={0}
                expanded={expandedSections.includes(section.name)}
                onChange={(event, expanded) =>
                  toggleSection(section.name, expanded)
                }
                className="comments-flyout-panel-accordion"
              >
                <AccordionSummary
                  expandIcon={<ChevronRight />}
                  className="comments-flyout-panel-accordion-summary"
                >
                  {mainSectionHasUnread(section.name) && (
                    <UnreadDot testId={`section-unread-${section.name}`} />
                  )}
                  <Typography className="comments-flyout-panel-section-title">
                    {section.name}
                  </Typography>
                  <CommentCountChip
                    label={mainSectionCount(section.name)}
                    data-testid={`section-comment-count-${section.name}`}
                  />
                </AccordionSummary>
                <AccordionDetails className="comments-flyout-panel-section-details">
                  {subSections.map((subSectionItem) => {
                    const key = keyForSubSection(subSectionItem);

                    return (
                      <CommentSubSection
                        key={key}
                        title={subSectionItem.name}
                        commentCount={countComments(
                          commentsBySubSectionKey[key]
                        )}
                        hasUnread={
                          countUnreadComments(
                            commentsBySubSectionKey[key],
                            currentUserId
                          ) > 0
                        }
                        highlighted={selectedSubSectionKey === key}
                        expanded={expandedSubSection?.key === key}
                        onToggle={(expanded) =>
                          toggleSubSection(section.name, key, expanded, {
                            activeMainSection: section.name,
                            activeSubSection: subSectionItem.name,
                            activeSubSectionId: subSectionItem.id,
                          })
                        }
                        data-testid={
                          key === activeSubSectionKey
                            ? "comments-current-subsection"
                            : undefined
                        }
                      >
                        {renderThreads(commentsBySubSectionKey[key] ?? [], {
                          activeMainSection: section.name,
                          activeSubSection: subSectionItem.name,
                          activeSubSectionId: subSectionItem.id,
                        })}
                      </CommentSubSection>
                    );
                  })}
                </AccordionDetails>
              </Accordion>
            );
          })}
        </Box>

        <Box className="comments-flyout-panel-composer">
          <RichTextEditor
            id="comments-flyout-input"
            name="comments-flyout-input"
            data-testid="comments-flyout-input"
            label={getAddCommentLabel(commentTarget.activeSubSection)}
            content={draftComment}
            onChange={(value: string) => setDraftComment(value)}
          />
          <Box className="comments-flyout-panel-actions">
            <Button
              variant="outline-secondary"
              disabled={!hasDraftContent}
              onClick={() => setDraftComment("")}
              data-testid="comments-flyout-cancel"
            >
              Cancel
            </Button>
            <Button
              variant="outline-cyan"
              disabled={!hasDraftContent}
              onClick={handleAddComment}
              data-testid="comments-flyout-add"
            >
              Add Comment
            </Button>
          </Box>
        </Box>

        <DeleteCommentDialog
          open={deleteTarget !== null}
          itemLabel={deleteTarget?.parent ? "reply" : "comment"}
          isDeleting={isDeleting}
          onCancel={() => setDeleteTarget(null)}
          onDelete={handleConfirmDelete}
        />
      </Box>
      <Toast
        toastKey="comments-flyout-deleted-toast"
        toastType="success"
        testId="comments-flyout-deleted-toast"
        open={deletedToastMessage !== null}
        message={deletedToastMessage ?? ""}
        closeButtonProps={{
          "data-testid": "comments-flyout-deleted-toast-close-button",
        }}
        onClose={() => setDeletedToastMessage(null)}
        autoHideDuration={6000}
      />
    </Drawer>
  );
};

export default CommentsFlyoutPanel;
