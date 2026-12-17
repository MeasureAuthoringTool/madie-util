import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import ExportAction, { EXPORT_MEASURE, NOTHING_SELECTED } from "./ExportAction";
import { Measure, MeasureSet, Model } from "@madie/madie-models";
import userEvent from "@testing-library/user-event";

const mockUser = "test user";

const mockMeasureSet = {
  cmsId: "124",
  measureSetId: "1-2-3-4",
  owner: mockUser,
} as unknown as MeasureSet;

const qdmMeasure = {
  model: Model.QDM_5_6,
  measureSet: mockMeasureSet,
  measureSetId: "1-2-3-4",
} as Measure;

const qiCoreMeasure = {
  model: Model.QICORE,
  measureSet: { ...mockMeasureSet, cmsId: null },
  measureSetId: "1-2-3-4",
  measureMetaData: { draft: true },
} as Measure;

describe("ExportAction", () => {
  it("Should disable action btn if no measure selected", async () => {
    render(<ExportAction measures={[]} onClick={() => {}} />);
    const exportButton = screen.getByTestId("export-action-btn");
    const exportTooltip = screen.getByTestId("export-action-tooltip");

    await expect(exportButton).toBeDisabled();
    expect(exportButton).toHaveAccessibleName(EXPORT_MEASURE);
    expect(exportTooltip.tagName).toBe("DIV");
    await expect(exportTooltip).toHaveAttribute("aria-label", NOTHING_SELECTED);
  });

  it("Should enable action btn if user select one measure ", () => {
    render(<ExportAction measures={[qiCoreMeasure]} onClick={() => {}} />);
    expect(screen.getByTestId("export-action-btn")).not.toBeDisabled();
    expect(screen.getByTestId("export-action-tooltip")).toHaveAttribute(
      "aria-label",
      EXPORT_MEASURE
    );
  });

  it("Should disable btn if user selects two measures", () => {
    const measure2 = { ...qiCoreMeasure, model: Model.QDM_5_6 };
    render(
      <ExportAction measures={[qdmMeasure, measure2]} onClick={() => {}} />
    );
    expect(screen.getByTestId("export-action-btn")).toBeDisabled();
    expect(screen.getByTestId("export-action-tooltip")).toHaveAttribute(
      "aria-label",
      NOTHING_SELECTED
    );
  });

  it("opens the export dialog and exports the default Executable option", async () => {
    const handleClick = jest.fn();
    render(<ExportAction measures={[qiCoreMeasure]} onClick={handleClick} />);

    userEvent.click(screen.getByTestId("export-action-btn"));
    expect(
      await screen.findByRole("radio", { name: "Executable Export" })
    ).toBeChecked();
    userEvent.click(screen.getByTestId("export-measure-export-button"));

    expect(handleClick).toHaveBeenCalledWith("Executable Export");
    await waitFor(() =>
      expect(
        screen.queryByTestId("export-measure-dialog")
      ).not.toBeInTheDocument()
    );
  });

  it("closes the export dialog on Cancel without exporting", async () => {
    const handleClick = jest.fn();
    render(<ExportAction measures={[qiCoreMeasure]} onClick={handleClick} />);

    userEvent.click(screen.getByTestId("export-action-btn"));
    userEvent.click(await screen.findByTestId("export-measure-cancel-button"));

    await waitFor(() =>
      expect(
        screen.queryByTestId("export-measure-dialog")
      ).not.toBeInTheDocument()
    );
    expect(handleClick).not.toHaveBeenCalled();
  });
});
