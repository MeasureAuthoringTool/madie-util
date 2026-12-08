import * as React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useFeatureFlags } from "../../../../hooks/useFeatureFlags";
import { CqlLibrary } from "@madie/madie-models";
import ChangeVersionDialog, {
  VERSION_CHANGE_CRITERIA,
  VERSION_DUPLICATE_ERROR,
  NEW_DRAFT_VERSION_DUPLICATE_ERROR,
  INTENDED_FINAL_VERSION_DUPLICATE_ERROR,
} from "./ChangeVersionDialog";
import {
  VERSION_LOWER_ERROR,
  NEW_DRAFT_VERSION_FORMAT_ERROR,
  NEW_DRAFT_VERSION_LOWER_ERROR,
  INTENDED_FINAL_VERSION_FORMAT_ERROR,
  NEW_DRAFT_LOWER_THAN_INTENDED_FINAL_ERROR,
} from "../../../../util/versionUtils";

const mockGetLibrariesByLibrarySetId = jest.fn();
jest.mock("../../../../hooks/useFeatureFlags", () => ({
  useFeatureFlags: jest.fn(() => ({ LibraryChangeVersion: true })),
}));
jest.mock("../../../../api/useCqlLibraryServiceApi", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    getLibrariesByLibrarySetId: (...args: unknown[]) =>
      mockGetLibrariesByLibrarySetId(...args),
  })),
}));

const library = (overrides: any = {}) =>
  ({
    id: "l-latest",
    librarySetId: "set-1",
    cqlLibraryName: "AmbulatorySensitiveConditionsLibrary",
    version: "3.2.003",
    lastModifiedAt: "2026-05-10T12:00:00.000Z",
    draft: false,
    ...overrides,
  } as unknown as CqlLibrary);

const selectedLibrary = library();
const librarySet = [
  library({ id: "l-1", version: "3.2.001", lastModifiedAt: "2026-04-12" }),
  selectedLibrary,
  library({ id: "l-2", version: "3.2.002", lastModifiedAt: "2026-04-13" }),
];

const enterVersions = async (draftVersion: string, finalVersion: string) => {
  const draftInput = screen.getByTestId("new-version-number-input");
  const finalInput = screen.getByTestId("intended-final-version-number-input");
  await userEvent.clear(draftInput);
  if (draftVersion) await userEvent.type(draftInput, draftVersion);
  draftInput.blur();
  await userEvent.clear(finalInput);
  if (finalVersion) await userEvent.type(finalInput, finalVersion);
  finalInput.blur();
};

const waitForVersionsLoaded = async (count: number) =>
  waitFor(() =>
    expect(screen.getByTestId("library-versions-toggle")).toHaveTextContent(
      `Library Versions (${count})`
    )
  );

describe("Library ChangeVersionDialog", () => {
  const renderDialog = (
    overrides: Partial<React.ComponentProps<typeof ChangeVersionDialog>> = {}
  ) => {
    const onClose = jest.fn();
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(
      <ChangeVersionDialog
        libraries={[selectedLibrary]}
        open
        onClose={onClose}
        onSubmit={onSubmit}
        {...overrides}
      />
    );
    return { onClose, onSubmit };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useFeatureFlags as jest.Mock).mockReturnValue({
      LibraryChangeVersion: true,
    });
    mockGetLibrariesByLibrarySetId.mockResolvedValue(librarySet);
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <ChangeVersionDialog
        libraries={[selectedLibrary]}
        open={false}
        onClose={jest.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
    expect(mockGetLibrariesByLibrarySetId).not.toHaveBeenCalled();
  });

  it("renders nothing when more than one library is selected", () => {
    const { container } = render(
      <ChangeVersionDialog
        libraries={[selectedLibrary, library({ id: "other" })]}
        open
        onClose={jest.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders the title, criteria, selected library and version fields", async () => {
    renderDialog();

    await waitForVersionsLoaded(3);
    expect(mockGetLibrariesByLibrarySetId).toHaveBeenCalledWith("set-1", true);

    expect(screen.getByText("Change Version #")).toBeInTheDocument();
    expect(screen.getByText("Indicates required field")).toBeInTheDocument();

    expect(screen.getByTestId("selected-library-name")).toHaveTextContent(
      selectedLibrary.cqlLibraryName
    );

    expect(screen.getByText("Version-change criteria:")).toBeInTheDocument();
    const criteria = within(
      screen.getByTestId("version-change-criteria")
    ).getAllByRole("listitem");
    expect(criteria.map((item) => item.textContent)).toEqual(
      VERSION_CHANGE_CRITERIA
    );
    expect(within(criteria[0]).getByText("#.#.###").tagName).toBe("STRONG");
    expect(within(criteria[1]).getByText("#.#.###").tagName).toBe("STRONG");

    expect(screen.getByText("Current Version #")).toBeInTheDocument();
    expect(screen.getByTestId("current-version-value")).toHaveTextContent(
      "3.2.003"
    );
    expect(screen.getByTestId("new-version-number-input")).toHaveValue("");
    expect(screen.getByLabelText(/New Draft Version #/)).toBeRequired();
    expect(screen.getByLabelText(/Intended Final Version #/)).toHaveValue("");
    expect(screen.getByLabelText(/Intended Final Version #/)).toBeRequired();
    expect(screen.getByTestId("library-versions-toggle")).toHaveTextContent(
      "Previous Library Versions (3)"
    );

    expect(
      screen.getByTestId("change-version-cancel-button")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("change-version-save-button")
    ).toBeInTheDocument();
  });

  it("preserves the legacy admin screen when the flag is disabled", async () => {
    (useFeatureFlags as jest.Mock).mockReturnValue({
      LibraryChangeVersion: false,
    });
    renderDialog();
    await waitForVersionsLoaded(3);
    expect(screen.getByLabelText(/New Version #/)).toBeRequired();
    expect(
      screen.queryByTestId("intended-final-version-number-input")
    ).not.toBeInTheDocument();
  });

  it("shows the legacy lower version error when the flag is disabled", async () => {
    (useFeatureFlags as jest.Mock).mockReturnValue({
      LibraryChangeVersion: false,
    });
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("new-version-number-input");
    await userEvent.type(input, "3.2.003");
    input.blur();

    expect(await screen.findByText(VERSION_LOWER_ERROR)).toBeInTheDocument();
  });

  it.each(["", "3.1.999", "invalid"])(
    "always allows Cancel without submitting list-view values: %s",
    async (value) => {
      const { onClose } = renderDialog({ onSubmit: undefined });
      await waitForVersionsLoaded(3);

      if (value) {
        await userEvent.type(
          screen.getByTestId("new-version-number-input"),
          value
        );
        await userEvent.type(
          screen.getByTestId("intended-final-version-number-input"),
          value
        );
        await userEvent.tab();
      }
      expect(screen.getByTestId("new-version-number-input")).toHaveValue(value);
      expect(
        screen.getByTestId("intended-final-version-number-input")
      ).toHaveValue(value);
      expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
      expect(screen.getByTestId("change-version-cancel-button")).toBeEnabled();
      expect(
        screen.queryByText(VERSION_DUPLICATE_ERROR)
      ).not.toBeInTheDocument();
      await userEvent.click(screen.getByTestId("change-version-cancel-button"));
      expect(onClose).toHaveBeenCalled();
    }
  );

  it("accepts input in the New Draft Version # field", async () => {
    renderDialog();

    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("new-version-number-input");
    userEvent.type(input, "4.0.000");
    await waitFor(() => expect(input).toHaveValue("4.0.000"));
  });

  it("toggles the library versions panel and lists versions newest first", async () => {
    renderDialog();

    await waitForVersionsLoaded(3);
    const toggle = screen.getByTestId("library-versions-toggle");
    expect(
      screen.queryByTestId("library-versions-panel")
    ).not.toBeInTheDocument();

    userEvent.click(toggle);

    const panel = await screen.findByTestId("library-versions-panel");
    expect(within(panel).getByText("Version #")).toBeInTheDocument();
    expect(within(panel).getByText("Library Name")).toBeInTheDocument();
    expect(within(panel).getByText("Version Date")).toBeInTheDocument();

    const rows = within(panel).getAllByTestId(/version-row-/);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("3.2.003 (Current)");
    expect(rows[0]).toHaveTextContent("5/10/2026");
    expect(rows[1]).toHaveTextContent("3.2.002");
    expect(rows[2]).toHaveTextContent("3.2.001");

    userEvent.click(toggle);
    await waitFor(() =>
      expect(
        screen.queryByTestId("library-versions-panel")
      ).not.toBeInTheDocument()
    );
  });

  it("shows an empty panel when the library set lookup fails", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockGetLibrariesByLibrarySetId.mockRejectedValue(new Error("boom"));

    renderDialog();

    await waitFor(() => expect(consoleError).toHaveBeenCalled());
    userEvent.click(screen.getByTestId("library-versions-toggle"));
    expect(await screen.findByText("No versions found.")).toBeInTheDocument();
    consoleError.mockRestore();
  });

  it("closes when Cancel is clicked", async () => {
    const { onClose } = renderDialog();

    await waitForVersionsLoaded(3);
    userEvent.click(screen.getByTestId("change-version-cancel-button"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("keeps Save disabled on initial render", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });

  it("shows a format error for a malformed New Draft Version # on blur", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("new-version-number-input");
    await userEvent.type(input, "3.2.03");
    input.blur();

    expect(
      await screen.findByText(NEW_DRAFT_VERSION_FORMAT_ERROR)
    ).toBeInTheDocument();
    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });

  it("shows lower version error when entered version is equal to current on blur", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("new-version-number-input");
    await userEvent.type(input, "3.2.003");
    input.blur();

    expect(
      await screen.findByText(NEW_DRAFT_VERSION_LOWER_ERROR)
    ).toBeInTheDocument();
    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });

  it("shows lower version error when entered version is higher than current", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("new-version-number-input");
    await userEvent.type(input, "3.2.004");
    input.blur();

    expect(
      await screen.findByText(NEW_DRAFT_VERSION_LOWER_ERROR)
    ).toBeInTheDocument();
    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });

  it("shows duplicate version error when entered version already exists in the library set", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("new-version-number-input");
    await userEvent.type(input, "3.2.002");
    input.blur();

    expect(
      await screen.findByText(NEW_DRAFT_VERSION_DUPLICATE_ERROR)
    ).toBeInTheDocument();
    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });

  it("shows a format error for a malformed Intended Final Version # on blur", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("intended-final-version-number-input");
    await userEvent.type(input, "4.0.0");
    input.blur();

    expect(
      await screen.findByText(INTENDED_FINAL_VERSION_FORMAT_ERROR)
    ).toBeInTheDocument();
    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });

  it("shows a duplicate error for an Intended Final Version # already in the library set", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("intended-final-version-number-input");
    await userEvent.type(input, "3.2.002");
    input.blur();

    expect(
      await screen.findByText(INTENDED_FINAL_VERSION_DUPLICATE_ERROR)
    ).toBeInTheDocument();
    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });

  it("errors when the New Draft Version # is not lower than the Intended Final Version #", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    await enterVersions("3.1.999", "3.1.999");

    expect(
      await screen.findByText(NEW_DRAFT_LOWER_THAN_INTENDED_FINAL_ERROR)
    ).toBeInTheDocument();
    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
    expect(
      screen.queryByTestId("version-change-summary")
    ).not.toBeInTheDocument();
  });

  it("keeps Save disabled for malformed input", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("new-version-number-input");
    await userEvent.type(input, "not a version");
    input.blur();

    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });

  it("shows the summary panel and enables Save once both versions are valid", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    expect(
      screen.queryByTestId("version-change-summary")
    ).not.toBeInTheDocument();

    await enterVersions("3.1.999", "3.3.000");

    const summary = await screen.findByTestId("version-change-summary");
    expect(summary).toHaveTextContent(
      "After saving, this library will have a version of 3.1.999 in a Draft state"
    );
    expect(summary).toHaveTextContent(
      "You will still need to version the library again to create version 3.3.000."
    );
    expect(within(summary).getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen.getByTestId("version-change-summary-draft-version").tagName
    ).toBe("STRONG");
    expect(
      screen.getByTestId("version-change-summary-final-version").tagName
    ).toBe("STRONG");
    await waitFor(() =>
      expect(screen.getByTestId("change-version-save-button")).toBeEnabled()
    );
  });

  it("enables Save for a lower and unique version and clears stale errors", async () => {
    renderDialog();
    await waitForVersionsLoaded(3);

    const input = screen.getByTestId("new-version-number-input");
    await userEvent.type(input, "3.2.002");
    input.blur();
    expect(
      await screen.findByText(NEW_DRAFT_VERSION_DUPLICATE_ERROR)
    ).toBeInTheDocument();

    await enterVersions("3.1.999", "3.3.000");

    await waitFor(() => {
      expect(
        screen.queryByText(NEW_DRAFT_VERSION_DUPLICATE_ERROR)
      ).not.toBeInTheDocument();
    });
    await waitFor(() =>
      expect(screen.getByTestId("change-version-save-button")).toBeEnabled()
    );
  });

  it("does not treat the selected current library row as a duplicate", async () => {
    mockGetLibrariesByLibrarySetId.mockResolvedValue([
      { ...selectedLibrary, version: "3.1.999" },
      library({ id: "l-2", version: "3.1.998" }),
    ]);
    renderDialog({
      libraries: [{ ...selectedLibrary, version: "3.2.003" } as CqlLibrary],
    });
    await waitForVersionsLoaded(2);

    await enterVersions("3.1.999", "3.3.000");

    await waitFor(() => {
      expect(
        screen.queryByText(NEW_DRAFT_VERSION_DUPLICATE_ERROR)
      ).not.toBeInTheDocument();
    });
    await waitFor(() =>
      expect(screen.getByTestId("change-version-save-button")).toBeEnabled()
    );
  });

  it("calls submit with expected payload when Save is clicked", async () => {
    const { onSubmit } = renderDialog();
    await waitForVersionsLoaded(3);

    await enterVersions("3.1.999", "3.3.000");
    await waitFor(() =>
      expect(screen.getByTestId("change-version-save-button")).toBeEnabled()
    );

    await userEvent.click(screen.getByTestId("change-version-save-button"));

    expect(onSubmit).toHaveBeenCalledWith({
      library: selectedLibrary,
      inCorrectVersion: "3.2.003",
      draftVersion: "3.1.999",
      intendedFinalVersion: "3.3.000",
    });
  });

  it("disables Save while submit is in flight to prevent duplicate clicks", async () => {
    renderDialog({ isSubmitting: true });
    await waitForVersionsLoaded(3);

    await enterVersions("3.1.999", "3.3.000");

    expect(screen.getByTestId("change-version-save-button")).toBeDisabled();
  });
});
