import { act, render, screen } from "@testing-library/react";
import * as React from "react";
import clearAllMocks = jest.clearAllMocks;
import ViewHRModal from "./ViewHRModal";
import { MeasureServiceApi } from "../../../../api/useMeasureServiceApi";
import userEvent from "@testing-library/user-event";

jest.mock("../../../../api/useMeasureServiceApi", () => ({
  __esModule: true,
  default: jest.fn(() => mockMeasureServiceApi),
}));

const mockMeasureServiceApi = {
  useMeasureServiceApi: jest.fn(() => mockMeasureServiceApi),

  fetchHumanReadable: jest
    .fn()
    .mockResolvedValueOnce("<html>test human readable</html>")
    .mockRejectedValueOnce("error"),
} as unknown as MeasureServiceApi;

const onCloseFn = jest.fn();
const exportMeasure = jest.fn();

describe("View Human Readable Modal component", () => {
  beforeEach(() => {
    clearAllMocks();
  });

  const renderComponent = () => {
    render(
      <ViewHRModal
        open={true}
        onClose={onCloseFn}
        exportMeasure={exportMeasure}
        measureId="testMeasureId"
      />
    );
  };

  it("should display human readable modal", async () => {
    render(
      <ViewHRModal
        open={true}
        onClose={onCloseFn}
        exportMeasure={exportMeasure}
        measureId=""
      />
    );
    expect(screen.getByTestId("hr-modal-container")).toBeInTheDocument();
    expect(screen.getByTestId("close-button")).toBeInTheDocument();
    expect(screen.getByText(/Close/i)).toBeInTheDocument();
    expect(screen.getByText("Export")).toBeInTheDocument();
  });

  it("should still display human readable modal when it has error", async () => {
    renderComponent();
    expect(screen.getByTestId("hr-modal-container")).toBeInTheDocument();
  });

  it("should call onClose when the Close button is clicked", async () => {
    renderComponent();
    expect(screen.getByTestId("hr-modal-container")).toBeInTheDocument();
    act(() => {
      userEvent.click(screen.getByTestId("close-button"));
      expect(onCloseFn).toHaveBeenCalled();
    });
  });

  it("should call onClose when the Close button is clicked", async () => {
    renderComponent();
    userEvent.click(screen.getByText(/Close/i));
    expect(onCloseFn).toHaveBeenCalled();
  });

  it("should export the selected Publishable Export only once", async () => {
    const exportListener = jest.fn();
    window.addEventListener("export-measure", exportListener);
    renderComponent();
    expect(
      screen.getByText(
        "A publishable export provides a clean export of the measure designed for publication and distribution"
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("radio", { checked: true })
    ).not.toBeInTheDocument();
    const exportButton = screen.getByTestId("human-readable-export-button");
    expect(exportButton).toHaveProperty("disabled", true);

    userEvent.click(screen.getByTestId("publishable-export-option"));
    userEvent.click(exportButton);
    userEvent.click(exportButton);
    expect(exportMeasure).toHaveBeenCalledTimes(1);
    expect(exportMeasure).toHaveBeenCalledWith("Error");
    expect(exportListener.mock.calls[0][0].detail).toEqual({
      elmErrorSeverity: "Error",
      bundleType: "publish",
    });
    window.removeEventListener("export-measure", exportListener);
  });

  it("should export the selected Executable Export", async () => {
    renderComponent();
    expect(
      screen.getByText(
        "An executable export bundles all measure and library resources necessary for an external system to execute the measure as intended"
      )
    ).toBeInTheDocument();
    userEvent.click(screen.getByTestId("executable-export-option"));
    userEvent.click(screen.getByTestId("human-readable-export-button"));
    expect(exportMeasure).toHaveBeenCalledWith("Info");
  });

  it("should clear the selected export type when reopened", async () => {
    const modal = (open: boolean) => (
      <ViewHRModal
        open={open}
        onClose={onCloseFn}
        exportMeasure={exportMeasure}
        measureId="testMeasureId"
      />
    );
    const { rerender } = render(modal(true));
    userEvent.click(screen.getByRole("radio", { name: "Executable Export" }));
    expect(screen.getByRole("radio", { checked: true })).toBeInTheDocument();
    rerender(modal(false));
    rerender(modal(true));
    expect(
      screen.queryByRole("radio", { checked: true })
    ).not.toBeInTheDocument();
  });
});
