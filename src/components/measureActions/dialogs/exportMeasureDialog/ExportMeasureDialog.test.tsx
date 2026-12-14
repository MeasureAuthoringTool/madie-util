import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Measure, Model } from "@madie/madie-models";
import ExportMeasureDialog from "./ExportMeasureDialog";

const qdmMeasure = {
  measureName: "QDM Measure",
  version: "1.1.010",
  model: Model.QDM_5_6,
  measureSet: { cmsId: 4321 },
  measureMetaData: { draft: true },
} as unknown as Measure;

const fhirMeasure = {
  ...qdmMeasure,
  measureName: "FHIR Measure",
  model: Model.QICORE,
  measureSet: { cmsId: 2134 },
} as unknown as Measure;

const renderDialog = (measure: Measure, onExport = jest.fn()) =>
  render(
    <ExportMeasureDialog
      open
      measure={measure}
      onClose={jest.fn()}
      onExport={onExport}
    />
  );

describe("ExportMeasureDialog", () => {
  it("shows the QDM content with Executable selected by default", () => {
    renderDialog(qdmMeasure);
    expect(screen.getByText("Export Measure")).toBeInTheDocument();
    expect(screen.getByTestId("export-cms-id-chip")).toHaveTextContent(
      "CMS ID 4321"
    );
    expect(
      screen.getByRole("radio", { name: "Executable Export" })
    ).toBeChecked();
    expect(
      screen.getByText(
        "Includes error, warning, and info messages, if applicable"
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/NPM libraries/)).not.toBeInTheDocument();
  });

  it("shows the FHIR content and exports the selected option", () => {
    const onExport = jest.fn();
    renderDialog(fhirMeasure, onExport);
    expect(screen.getByText("Export Measure - FHIR")).toBeInTheDocument();
    expect(screen.getByTestId("export-cms-id-chip")).toHaveTextContent(
      "CMS ID 2134FHIR"
    );

    userEvent.click(screen.getByRole("radio", { name: "Publishable Export" }));
    expect(
      screen.getByRole("radio", { name: "Publishable Export" })
    ).toHaveAccessibleDescription(/excludes NPM libraries/);
    userEvent.click(screen.getByTestId("export-measure-export-button"));
    expect(onExport).toHaveBeenCalledWith("Publishable Export");
  });
});
