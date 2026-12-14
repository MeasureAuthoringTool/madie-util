import React, { useState } from "react";
import { Chip, FormControlLabel, Radio, RadioGroup } from "@mui/material";
import { MadieDialog } from "@madie/madie-design-system/dist/react";
import { isFhirModel, Measure } from "@madie/madie-models";
import { formatCmsId } from "../../../../util/cmsIdFormatter";
import "./ExportMeasureDialog.scss";

export type ExportType = "Executable Export" | "Publishable Export";

interface ExportItem {
  text: string;
  italic?: boolean;
  children?: ExportItem[];
}

interface ExportOption {
  type: ExportType;
  description: string;
  items: ExportItem[];
}

interface ExportMeasureDialogProps {
  open: boolean;
  measure: Measure;
  onClose: () => void;
  onExport: (exportType: ExportType) => void;
}

const EXECUTABLE_DESCRIPTION =
  "An executable export bundles all measure and library resources necessary for an external system to execute the measure as intended";
const PUBLISHABLE_DESCRIPTION =
  "A publishable export provides a clean export of the measure designed for publication and distribution";

const qdmItems = (executable: boolean): ExportItem[] => [
  { text: "HQMF XML file" },
  { text: "CQL Libraries" },
  {
    text: "ELM files in JSON/XML formats",
    children: [
      {
        text: executable
          ? "Includes error, warning, and info messages, if applicable"
          : "Only includes error messages, if applicable",
        italic: true,
      },
    ],
  },
  { text: "Human Readable HTML file" },
];

const QDM_EXPORT_OPTIONS: ExportOption[] = [
  {
    type: "Executable Export",
    description: EXECUTABLE_DESCRIPTION,
    items: qdmItems(true),
  },
  {
    type: "Publishable Export",
    description: PUBLISHABLE_DESCRIPTION,
    items: qdmItems(false),
  },
];

const fhirItems = (executable: boolean): ExportItem[] => [
  {
    text: "Measure Bundle in XML/JSON formats",
    children: [{ text: "Contains the measure and library resources" }],
  },
  {
    text: "Measure resource",
    children: [
      { text: "Contains effective data requirements library" },
      {
        text: "Note: A Composite measure will contain one to many measure resources",
        italic: true,
      },
    ],
  },
  {
    text: "Library resource(s)",
    children: executable
      ? [
          {
            text: "Contains base64 encoded CQL and ELM JSON/XML",
            children: [
              {
                text: "ELM JSON/XML data includes applicable info, warning or error messages",
              },
            ],
          },
        ]
      : [
          { text: "Contains base64 encoded CQL and ELM JSON/XML" },
          {
            text: "Only includes libraries from MADiE namespace. No libraries from npm are provided",
          },
        ],
  },
  { text: "CQL Libraries" },
  { text: "Human Readable HTML file" },
];

const FHIR_EXPORT_OPTIONS: ExportOption[] = [
  {
    type: "Executable Export",
    description: `${EXECUTABLE_DESCRIPTION} (includes NPM libraries)`,
    items: fhirItems(true),
  },
  {
    type: "Publishable Export",
    description: `${PUBLISHABLE_DESCRIPTION} (excludes NPM libraries)`,
    items: fhirItems(false),
  },
];

const ItemList = ({ items }: { items: ExportItem[] }) => (
  <ul>
    {items.map((item) => (
      <li key={item.text}>
        {item.italic ? <em>{item.text}</em> : item.text}
        {item.children && <ItemList items={item.children} />}
      </li>
    ))}
  </ul>
);

export default function ExportMeasureDialog({
  open,
  measure,
  onClose,
  onExport,
}: ExportMeasureDialogProps) {
  const [exportType, setExportType] = useState<ExportType>("Executable Export");
  const fhir = isFhirModel(measure?.model);
  const options = fhir ? FHIR_EXPORT_OPTIONS : QDM_EXPORT_OPTIONS;
  const cmsId = formatCmsId(measure?.measureSet?.cmsId, measure?.model);

  return (
    <MadieDialog
      title={fhir ? "Export Measure - FHIR" : "Export Measure"}
      dialogProps={{
        open,
        onClose,
        maxWidth: "md",
        "data-testid": "export-measure-dialog",
        disableScrollLock: true,
        // reset after dialog closes so the next open defaults to Executable Export option
        TransitionProps: {
          onExited: () => setExportType("Executable Export"),
        },
      }}
      cancelButtonProps={{
        variant: "outline",
        cancelText: "Cancel",
        "data-testid": "export-measure-cancel-button",
      }}
      continueButtonProps={{
        variant: "cyan",
        continueText: "Export",
        "data-testid": "export-measure-export-button",
        onClick: () => onExport(exportType),
      }}
    >
      <div className="export-measure-dialog">
        <p className="selected-measure-label">Selected Measure</p>
        <p className="selected-measure-name">{measure?.measureName}</p>
        <div className="measure-chips">
          <Chip label={`Version ${measure?.version}`} />
          {measure?.measureMetaData?.draft && (
            <Chip label="Draft" className="draft-chip" />
          )}
          <Chip label={`Model ${measure?.model}`} />
          {cmsId && (
            <Chip label={`CMS ID ${cmsId}`} data-testid="export-cms-id-chip" />
          )}
        </div>

        <p id="export-type-label" className="download-option-heading">
          Select a download option:
        </p>
        <p className="download-option-hint">
          Choose the type of export you want to download.
        </p>
        <RadioGroup
          aria-labelledby="export-type-label"
          value={exportType}
          onChange={(e) => setExportType(e.target.value as ExportType)}
        >
          {options.map((option) => {
            const selected = option.type === exportType;
            const idBase = option.type.toLowerCase().replace(" ", "-");
            return (
              <div
                key={option.type}
                role="presentation"
                data-testid={`${idBase}-option`}
                className={`export-option${selected ? " selected" : ""}`}
                onClick={() => setExportType(option.type)}
              >
                <FormControlLabel
                  value={option.type}
                  label={option.type}
                  className="export-option-title"
                  control={
                    <Radio
                      autoFocus={selected}
                      inputProps={{
                        "aria-describedby": `${idBase}-details`,
                      }}
                    />
                  }
                />
                <div id={`${idBase}-details`} className="export-option-details">
                  <p>{option.description}</p>
                  {selected && <ItemList items={option.items} />}
                </div>
              </div>
            );
          })}
        </RadioGroup>
      </div>
    </MadieDialog>
  );
}
