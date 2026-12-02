import React, { useEffect, useMemo, useRef, useState } from "react";
import { Divider } from "@mui/material";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import { MadieDialog, TextField } from "@madie/madie-design-system/dist/react";
import { CqlLibrary } from "@madie/madie-models";
import useCqlLibraryServiceApi from "../../../../api/useCqlLibraryServiceApi";
import { useFeatureFlags } from "../../../../hooks/useFeatureFlags";
import {
  compareVersions,
  validateIntendedFinalVersion,
  validateNewDraftVersion,
  validateNewVersion,
} from "../../../../util/versionUtils";
import "./ChangeVersionDialog.scss";

interface ChangeVersionDialogProps {
  libraries: CqlLibrary[];
  open: boolean;
  onClose: () => void;
  onSubmit?: (payload: {
    library: CqlLibrary;
    inCorrectVersion: string;
    draftVersion: string;
    intendedFinalVersion?: string;
  }) => Promise<void>;
  isSubmitting?: boolean;
}

export const VERSION_CHANGE_CRITERIA = [
  "Enter a New Draft Version # in the format #.#.###.",
  "Enter an Intended Final Version # in the format #.#.###.",
  "The New Draft Version # must be lower than your Intended Final Version #.",
  "The New Draft Version # must be higher than the previous version in the library's history.",
  "The New Draft Version # must not conflict with an existing version.",
];

const LEGACY_VERSION_CHANGE_CRITERIA = [
  "Enter a version number that comes before your intended final version.",
  "The version number you enter must not be one that has been used previously for this library.",
  "After this version # change is complete, you may version the draft library again to produce the intended final version.",
];

export const NEW_VERSION_TOOLTIP =
  "Enter the version number you wish to change this library to.";

export const INTENDED_FINAL_VERSION_TOOLTIP =
  "Enter the version number you intend this library to have the next time you version it.";

/*
 * Renders a criterion with its version format token emphasized, as in the
 * approved design.
 */
export const renderCriterion = (criterion: string): React.ReactNode => {
  const token = "#.#.###";
  const segments = criterion.split(token);
  return segments.map((segment, index) => (
    <React.Fragment key={`${criterion}-${index}`}>
      {segment}
      {index < segments.length - 1 && <strong>{token}</strong>}
    </React.Fragment>
  ));
};

export const VERSION_DUPLICATE_ERROR =
  "New version # must not be one that has been used previously for this library";

export const NEW_DRAFT_VERSION_DUPLICATE_ERROR =
  "New Draft Version # must not be a version that has been used previously for this library";

export const INTENDED_FINAL_VERSION_DUPLICATE_ERROR =
  "Intended Final Version # must not be a version that has been used previously for this library";

export const formatVersionDate = (date: string): string =>
  date ? new Date(date).toLocaleDateString("en-US") : "";

export default function ChangeVersionDialog({
  libraries,
  open,
  onClose,
  onSubmit,
  isSubmitting = false,
}: ChangeVersionDialogProps) {
  const cqlLibraryServiceApi = useRef(useCqlLibraryServiceApi()).current;
  const changeVersionEnabled = useFeatureFlags()?.LibraryChangeVersion;
  const selectedLibrary = libraries?.length === 1 ? libraries[0] : null;

  const [newVersion, setNewVersion] = useState("");
  const [intendedFinalVersion, setIntendedFinalVersion] = useState("");
  const [newVersionTouched, setNewVersionTouched] = useState(false);
  const [intendedFinalVersionTouched, setIntendedFinalVersionTouched] =
    useState(false);
  const [versionsExpanded, setVersionsExpanded] = useState(false);
  const [librarySetVersions, setLibrarySetVersions] = useState<CqlLibrary[]>(
    []
  );

  useEffect(() => {
    if (!open || !selectedLibrary?.librarySetId) {
      setNewVersion("");
      setIntendedFinalVersion("");
      setNewVersionTouched(false);
      setIntendedFinalVersionTouched(false);
      setVersionsExpanded(false);
      setLibrarySetVersions([]);
      return;
    }
    let cancelled = false;
    cqlLibraryServiceApi
      .getLibrariesByLibrarySetId(selectedLibrary.librarySetId, true)
      .then((results: CqlLibrary[]) => {
        if (!cancelled) setLibrarySetVersions(results ?? []);
      })
      .catch((error) => {
        if (!cancelled) {
          setLibrarySetVersions([]);
          console.error("Unable to load libraries for library set", error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedLibrary?.librarySetId, cqlLibraryServiceApi]);

  const sortedVersions = useMemo(
    () =>
      [...librarySetVersions].sort((a, b) =>
        compareVersions(b?.version, a?.version)
      ),
    [librarySetVersions]
  );

  const newVersionValidationError = changeVersionEnabled
    ? validateNewDraftVersion(
        newVersion,
        selectedLibrary,
        librarySetVersions,
        NEW_DRAFT_VERSION_DUPLICATE_ERROR
      )
    : validateNewVersion(
        newVersion,
        selectedLibrary,
        librarySetVersions,
        VERSION_DUPLICATE_ERROR
      );

  const intendedFinalVersionValidationError = changeVersionEnabled
    ? validateIntendedFinalVersion(
        intendedFinalVersion,
        newVersion,
        selectedLibrary,
        librarySetVersions,
        INTENDED_FINAL_VERSION_DUPLICATE_ERROR
      )
    : "";

  // Errors surface only once the field has been visited, per the blur-based
  // validation in the requirements, but clear as soon as the value is valid.
  const newVersionError = newVersionTouched ? newVersionValidationError : "";
  const intendedFinalVersionError = intendedFinalVersionTouched
    ? intendedFinalVersionValidationError
    : "";

  const versionsAreValid =
    !newVersionValidationError && !intendedFinalVersionValidationError;
  const showVersionChangeSummary = changeVersionEnabled && versionsAreValid;
  const isSaveDisabled = !onSubmit || isSubmitting || !versionsAreValid;

  const handleSave = async () => {
    if (!selectedLibrary || !onSubmit || isSaveDisabled) return;
    await onSubmit({
      library: selectedLibrary,
      inCorrectVersion: selectedLibrary.version,
      draftVersion: newVersion,
      intendedFinalVersion,
    });
  };

  if (!open || !selectedLibrary) return null;

  return (
    <MadieDialog
      form
      required
      title="Change Version #"
      dialogProps={{
        open,
        onClose,
        onSubmit: (event) => event.preventDefault(),
        "data-testid": "change-version-dialog",
        className: "library-change-version-modal",
      }}
      cancelButtonProps={{
        variant: "secondary",
        cancelText: "Cancel",
        "data-testid": "change-version-cancel-button",
      }}
      continueButtonProps={{
        variant: "cyan",
        type: "button",
        continueText: "Save",
        "data-testid": "change-version-save-button",
        disabled: isSaveDisabled,
        onClick: handleSave,
      }}
      maxWidth="sm"
    >
      <div className="change-version-dialog">
        <div className="selected-library" data-testid="selected-library">
          <div className="selected-library-label">Selected Library</div>
          <div
            className="selected-library-name"
            data-testid="selected-library-name"
          >
            {selectedLibrary.cqlLibraryName}
          </div>
        </div>

        <div className="criteria">
          <div className="criteria-label">Version-change criteria:</div>
          <ul data-testid="version-change-criteria">
            {(changeVersionEnabled
              ? VERSION_CHANGE_CRITERIA
              : LEGACY_VERSION_CHANGE_CRITERIA
            ).map((criterion) => (
              <li key={criterion}>{renderCriterion(criterion)}</li>
            ))}
          </ul>
        </div>

        <Divider sx={{ borderColor: "#8c8c8c", marginTop: "24px" }} />

        <div
          className={`version-fields${
            changeVersionEnabled ? " version-change-criteria" : ""
          }`}
        >
          <div className="current-version">
            <div className="current-version-label">Current Version #</div>
            <div
              className="current-version-value"
              data-testid="current-version-value"
            >
              {selectedLibrary.version}
            </div>
          </div>
          <div className="new-version">
            <TextField
              id="new-version-number"
              label={
                changeVersionEnabled ? "New Draft Version #" : "New Version #"
              }
              required
              tooltipText={NEW_VERSION_TOOLTIP}
              value={newVersion}
              onChange={(event) => setNewVersion(event.target.value)}
              onBlur={onSubmit ? () => setNewVersionTouched(true) : undefined}
              error={Boolean(newVersionError)}
              helperText={newVersionError}
              inputProps={{
                "data-testid": "new-version-number-input",
                "aria-required": true,
              }}
            />
          </div>
          {changeVersionEnabled && (
            <div className="new-version">
              <TextField
                id="intended-final-version-number"
                label="Intended Final Version #"
                required
                tooltipText={INTENDED_FINAL_VERSION_TOOLTIP}
                value={intendedFinalVersion}
                onChange={(event) =>
                  setIntendedFinalVersion(event.target.value)
                }
                onBlur={
                  onSubmit
                    ? () => setIntendedFinalVersionTouched(true)
                    : undefined
                }
                error={Boolean(intendedFinalVersionError)}
                helperText={intendedFinalVersionError}
                inputProps={{
                  "data-testid": "intended-final-version-number-input",
                  "aria-required": true,
                }}
              />
            </div>
          )}
        </div>

        {showVersionChangeSummary && (
          <div
            className="version-change-summary"
            data-testid="version-change-summary"
          >
            <ul>
              <li>
                After saving, this library will have a version of{" "}
                <strong data-testid="version-change-summary-draft-version">
                  {newVersion}
                </strong>{" "}
                in a <strong>Draft</strong> state
              </li>
              <li>
                You will still need to version the library again to create
                version{" "}
                <strong data-testid="version-change-summary-final-version">
                  {intendedFinalVersion}
                </strong>
                .
              </li>
            </ul>
          </div>
        )}

        <div className="library-versions">
          <button
            type="button"
            className="library-versions-toggle"
            data-testid="library-versions-toggle"
            aria-expanded={versionsExpanded}
            aria-controls="library-versions-panel"
            onClick={() => setVersionsExpanded((expanded) => !expanded)}
          >
            <span>
              {changeVersionEnabled
                ? "Previous Library Versions"
                : "Library Versions"}{" "}
              <span className="library-versions-count">
                ({sortedVersions.length})
              </span>
            </span>
            {versionsExpanded ? (
              <KeyboardArrowUpIcon />
            ) : (
              <KeyboardArrowDownIcon />
            )}
          </button>

          {versionsExpanded && (
            <div
              className="library-versions-panel"
              id="library-versions-panel"
              data-testid="library-versions-panel"
            >
              {sortedVersions.length === 0 ? (
                <div className="no-versions">No versions found.</div>
              ) : (
                <table data-testid="library-versions-table">
                  <thead>
                    <tr>
                      <th scope="col">Version #</th>
                      <th scope="col">Library Name</th>
                      <th scope="col">Version Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedVersions.map((library, index) => (
                      <tr key={library.id} data-testid={`version-row-${index}`}>
                        <td>
                          {library.version}
                          {library.id === selectedLibrary.id && " (Current)"}
                        </td>
                        <td>{library.cqlLibraryName}</td>
                        <td>{formatVersionDate(library.lastModifiedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </MadieDialog>
  );
}
